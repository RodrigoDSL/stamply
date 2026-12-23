-- Painel do dono da plataforma, selos com validade por inatividade e meta mensal da loja.

-- ---------- Dono da plataforma ---------------------------------------
-- Quem está aqui vê o painel /admin. Ninguém escreve pelo app: inclua pelo SQL Editor
--   insert into public.platform_admins (user_id) select id from auth.users where email = '<seu e-mail>';
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid())
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- Visão do negócio: totais e uma linha por loja. Só números e nomes de loja, nada de clientes.
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_since timestamptz := now() - interval '30 days';
begin
  if not public.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'totals', jsonb_build_object(
      'stores', (select count(*) from public.restaurants),
      'customers', (select count(*) from public.user_roles where role = 'customer'),
      'active_subs', (select count(*) from public.subscriptions where status = 'active' and (paid_until is null or paid_until > now())),
      'trialing', (select count(*) from public.subscriptions where status = 'trialing' and (trial_ends_at is null or trial_ends_at > now())),
      'mrr_cents', coalesce((select sum(p.price_cents) from public.subscriptions s join public.plans p on p.id = s.plan
                             where s.status = 'active' and (s.paid_until is null or s.paid_until > now())), 0),
      'stamps_30d', (select coalesce(sum(delta), 0) from public.stamp_movements where delta > 0 and created_at >= v_since),
      'redemptions_30d', (select count(*) from public.redemptions where status = 'confirmed' and confirmed_at >= v_since),
      'new_customers_30d', (select count(*) from public.user_roles ur join auth.users u on u.id = ur.user_id
                            where ur.role = 'customer' and u.created_at >= v_since)
    ),
    'stores', coalesce((
      select jsonb_agg(row_to_json(x) order by x.created_at desc) from (
        select r.id, r.name, r.slug, r.city, r.category, r.created_at, r.is_active,
               s.plan, s.status, s.trial_ends_at, s.paid_until,
               (select max(m.created_at) from public.stamp_movements m where m.restaurant_id = r.id) as last_stamp_at,
               (select coalesce(sum(m.delta), 0) from public.stamp_movements m where m.restaurant_id = r.id and m.delta > 0 and m.created_at >= v_since) as stamps_30d,
               (select count(distinct b.customer_id) from public.stamp_balances b where b.restaurant_id = r.id) as customers
        from public.restaurants r
        left join public.subscriptions s on s.restaurant_id = r.id
      ) x
    ), '[]')
  );
end $$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- ---------- Selos com validade ---------------------------------------
-- null = nunca vencem (padrão). Com N meses: se o cliente ficar N meses sem visitar a loja, os selos zeram.
alter table public.loyalty_programs add column if not exists stamps_expire_months int
  check (stamps_expire_months is null or stamps_expire_months between 1 and 24);
alter table public.stamp_balances add column if not exists expiry_warned_at timestamptz;

-- Rodada diária: avisa 7 dias antes (uma vez por período sem visita) e zera o que venceu.
create or replace function public.expire_stamps()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_warned int := 0;
  v_expired int := 0;
  b record;
begin
  for b in
    select sb.id, sb.customer_id, sb.restaurant_id, sb.balance, r.name as store, p.stamps_expire_months as months
    from public.stamp_balances sb
    join public.loyalty_programs p on p.id = sb.program_id and p.stamps_expire_months is not null
    join public.restaurants r on r.id = sb.restaurant_id
    where sb.balance > 0 and sb.last_visit_at is not null
      and sb.last_visit_at < now() - make_interval(months => p.stamps_expire_months) + interval '7 days'
      and sb.last_visit_at >= now() - make_interval(months => p.stamps_expire_months)
      and (sb.expiry_warned_at is null or sb.expiry_warned_at < sb.last_visit_at)
    for update of sb skip locked
  loop
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (b.customer_id, b.restaurant_id, b.store || ': seus selos vencem em breve',
            'Você tem ' || b.balance || ' selo(s) que vencem em até 7 dias. Uma visita à loja renova a validade.');
    update public.stamp_balances set expiry_warned_at = now() where id = b.id;
    v_warned := v_warned + 1;
  end loop;

  for b in
    select sb.id, sb.customer_id, sb.restaurant_id, sb.program_id, sb.balance, r.name as store
    from public.stamp_balances sb
    join public.loyalty_programs p on p.id = sb.program_id and p.stamps_expire_months is not null
    join public.restaurants r on r.id = sb.restaurant_id
    where sb.balance > 0 and sb.last_visit_at is not null
      and sb.last_visit_at < now() - make_interval(months => p.stamps_expire_months)
    for update of sb skip locked
  loop
    update public.stamp_balances set balance = 0, updated_at = now() where id = b.id;
    insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, note)
    values (b.customer_id, b.restaurant_id, b.program_id, 'adjust', -b.balance, 0, 'Selos vencidos por falta de visita');
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (b.customer_id, b.restaurant_id, b.store || ': selos vencidos',
            'Seus ' || b.balance || ' selo(s) venceram por falta de visita. Na próxima compra você começa um cartão novo.');
    v_expired := v_expired + 1;
  end loop;

  return jsonb_build_object('warned', v_warned, 'expired', v_expired);
end $$;
revoke all on function public.expire_stamps() from public, anon, authenticated;
grant execute on function public.expire_stamps() to service_role;

-- ---------- Meta mensal da loja --------------------------------------
alter table public.restaurants add column if not exists monthly_stamp_goal int
  check (monthly_stamp_goal is null or monthly_stamp_goal between 1 and 1000000);
grant update (monthly_stamp_goal) on public.restaurants to authenticated;

-- Selos dados no mês corrente (fuso da loja), para a barra da meta no Início.
create or replace function public.my_month_stamps()
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(m.delta), 0)::int
  from public.stamp_movements m
  join public.restaurants r on r.id = m.restaurant_id
  where m.restaurant_id = public.my_restaurant_id()
    and m.delta > 0 and m.kind <> 'adjust'
    and m.created_at >= (date_trunc('month', now() at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))
                         at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))
$$;
revoke all on function public.my_month_stamps() from public, anon;
grant execute on function public.my_month_stamps() to authenticated;
