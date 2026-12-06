-- Fase B: aniversário com selos bônus, reativação automática e status do e-mail por destinatário.
-- Rodadas diárias: public.run_daily_automations(), chamada pela Edge Function daily-jobs (pg_cron).

-- ---------- Aniversário: tipo de movimento próprio ----------------------
alter type public.movement_kind add value if not exists 'birthday';

-- ---------- Cliente: data de nascimento (só com consentimento) ----------
alter table public.profiles add column if not exists birth_date date;
alter table public.profiles add column if not exists birth_date_consent_at timestamptz;
do $$ begin
  alter table public.profiles add constraint profiles_birth_date_consent
    check (birth_date is null or birth_date_consent_at is not null);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_birth_date_range
    check (birth_date is null or birth_date >= date '1900-01-01');
exception when duplicate_object then null; end $$;
grant update (birth_date, birth_date_consent_at) on public.profiles to authenticated;

-- ---------- Restaurante: configuração das automações --------------------
alter table public.restaurants add column if not exists reactivation_enabled boolean not null default false;
alter table public.restaurants add column if not exists reactivation_days int not null default 30;
alter table public.restaurants add column if not exists reactivation_title text not null default 'Sentimos sua falta!';
alter table public.restaurants add column if not exists reactivation_message text not null
  default 'Faz tempo que você não aparece. Seus selos estão esperando por você.';
alter table public.restaurants add column if not exists reactivation_email boolean not null default false;
alter table public.restaurants add column if not exists birthday_enabled boolean not null default false;
alter table public.restaurants add column if not exists birthday_stamps int not null default 1;
do $$ begin
  alter table public.restaurants add constraint restaurants_reactivation_days check (reactivation_days between 14 and 180);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.restaurants add constraint restaurants_reactivation_text
    check (char_length(reactivation_title) between 2 and 80 and char_length(reactivation_message) between 2 and 240);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.restaurants add constraint restaurants_birthday_stamps check (birthday_stamps between 1 and 10);
exception when duplicate_object then null; end $$;
grant update (reactivation_enabled, reactivation_days, reactivation_title, reactivation_message, reactivation_email,
              birthday_enabled, birthday_stamps) on public.restaurants to authenticated;

-- ---------- Registros das automações (garantem os limites) -------------
-- Um presente de aniversário por cliente, programa (marca) e ano.
create table if not exists public.birthday_grants (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  program_id uuid not null references public.loyalty_programs (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  year int not null,
  stamps int not null,
  created_at timestamptz not null default now(),
  unique (customer_id, program_id, year)
);

-- Reativação: no máximo uma a cada 30 dias por cliente e restaurante.
create table if not exists public.reactivation_sends (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  sent_on date not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_reactivation_recent on public.reactivation_sends (restaurant_id, customer_id, sent_on desc);

alter table public.birthday_grants enable row level security;
alter table public.reactivation_sends enable row level security;
revoke all on public.birthday_grants, public.reactivation_sends from anon, authenticated;
grant select on public.birthday_grants, public.reactivation_sends to authenticated;
drop policy if exists bday_select on public.birthday_grants;
create policy bday_select on public.birthday_grants for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());
drop policy if exists react_select on public.reactivation_sends;
create policy react_select on public.reactivation_sends for select to authenticated
  using (restaurant_id = public.my_restaurant_id());

-- ---------- E-mail de campanha: status por destinatário ----------------
create table if not exists public.campaign_deliveries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  channel public.campaign_channel not null,
  status text not null check (status in ('sent', 'failed')),
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (campaign_id, customer_id, channel)
);
alter table public.campaign_deliveries enable row level security;
revoke all on public.campaign_deliveries from anon, authenticated;
grant select on public.campaign_deliveries to authenticated;
drop policy if exists deliv_select on public.campaign_deliveries;
create policy deliv_select on public.campaign_deliveries for select to authenticated
  using (exists (select 1 from public.campaigns c where c.id = campaign_id and c.restaurant_id = public.my_restaurant_id()));

alter table public.campaigns add column if not exists email_sent int not null default 0;
alter table public.campaigns add column if not exists email_failed int not null default 0;

-- ---------- Aniversário no dia (29/02 comemora em 28/02 nos anos comuns) ----
create or replace function public.is_birthday(p_birth date, p_day date)
returns boolean language sql immutable as $$
  select p_birth is not null and (
    (extract(month from p_birth) = extract(month from p_day) and extract(day from p_birth) = extract(day from p_day))
    or (extract(month from p_birth) = 2 and extract(day from p_birth) = 29
        and extract(month from p_day) = 2 and extract(day from p_day) = 28
        and extract(day from (make_date(extract(year from p_day)::int, 3, 1) - 1)) = 28)
  )
$$;

-- ---------- Rodada diária -------------------------------------------------
-- Só a Edge Function daily-jobs (service_role) chama. Devolve o que foi criado,
-- para a função mandar push/e-mail a quem aceitou (marketing_opt_in).
create or replace function public.run_daily_automations(p_today date default (now() at time zone 'America/Sao_Paulo')::date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_out jsonb := '[]'::jsonb;
  r record;
  v_new int;
begin
  -- Aniversário: selos bônus no programa da marca, uma vez por ano.
  -- Se várias unidades da marca têm o benefício ligado, vale a primeira (unique por programa e ano).
  for r in
    select distinct on (b.customer_id, lp.id)
           b.customer_id, lp.id as program_id, rs.id as restaurant_id, rs.name, rs.slug, rs.birthday_stamps,
           coalesce(p.marketing_opt_in, false) as opt_in
    from public.restaurants rs
    join public.loyalty_programs lp on lp.brand_id = rs.brand_id and lp.is_default and lp.is_active
    join public.stamp_balances b on b.program_id = lp.id
    join public.profiles p on p.id = b.customer_id
    where rs.birthday_enabled and rs.is_active and public.is_birthday(p.birth_date, p_today)
    order by b.customer_id, lp.id, rs.created_at
  loop
    insert into public.birthday_grants (customer_id, program_id, restaurant_id, year, stamps)
    values (r.customer_id, r.program_id, r.restaurant_id, extract(year from p_today)::int, r.birthday_stamps)
    on conflict (customer_id, program_id, year) do nothing;
    if not found then continue; end if;

    update public.stamp_balances
      set balance = balance + r.birthday_stamps, lifetime_earned = lifetime_earned + r.birthday_stamps, updated_at = now()
      where customer_id = r.customer_id and program_id = r.program_id
      returning balance into v_new;
    insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, note)
    values (r.customer_id, r.restaurant_id, r.program_id, 'birthday', r.birthday_stamps, v_new, 'Presente de aniversário');
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (r.customer_id, r.restaurant_id, 'Feliz aniversário! 🎂',
            r.name || ' te deu ' || r.birthday_stamps || case when r.birthday_stamps = 1 then ' selo' else ' selos' end || ' de presente.');

    v_out := v_out || jsonb_build_object('kind', 'birthday', 'customer_id', r.customer_id, 'restaurant_id', r.restaurant_id,
      'title', 'Feliz aniversário! 🎂',
      'body', r.name || ' te deu ' || r.birthday_stamps || case when r.birthday_stamps = 1 then ' selo' else ' selos' end || ' de presente.',
      'url', '/app/loja/' || r.slug, 'opt_in', r.opt_in, 'email', false);
  end loop;

  -- Reativação: cliente sem visita há N dias recebe o aviso da loja, no máximo 1 a cada 30 dias.
  -- O aviso no app vai a todos (decisão de 2026-12-05); push e e-mail só com opt-in.
  for r in
    select b.customer_id, rs.id as restaurant_id, rs.name, rs.slug, rs.reactivation_title, rs.reactivation_message,
           rs.reactivation_email, coalesce(p.marketing_opt_in, false) as opt_in
    from public.restaurants rs
    join public.stamp_balances b on b.restaurant_id = rs.id
    left join public.profiles p on p.id = b.customer_id
    where rs.reactivation_enabled and rs.is_active
      and b.last_visit_at < (p_today - rs.reactivation_days)
      and not exists (select 1 from public.reactivation_sends s
                      where s.restaurant_id = rs.id and s.customer_id = b.customer_id
                        and s.sent_on > p_today - 30)
  loop
    insert into public.reactivation_sends (customer_id, restaurant_id, sent_on) values (r.customer_id, r.restaurant_id, p_today);
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (r.customer_id, r.restaurant_id, r.name || ': ' || r.reactivation_title, r.reactivation_message);

    v_out := v_out || jsonb_build_object('kind', 'reactivation', 'customer_id', r.customer_id, 'restaurant_id', r.restaurant_id,
      'title', r.name || ': ' || r.reactivation_title, 'body', r.reactivation_message,
      'url', '/app/loja/' || r.slug, 'opt_in', r.opt_in, 'email', r.reactivation_email and r.opt_in);
  end loop;

  return v_out;
end $$;

revoke execute on function public.run_daily_automations(date) from public, anon, authenticated;
grant execute on function public.run_daily_automations(date) to service_role;
