-- Cobrança e planos (Asaas)
-- (desenho: docs/superpowers/specs/2026-12-06-stamply-cobranca-design.md)
-- A situação é calculada a partir das datas: o bloqueio vale mesmo se o cron falhar.
-- O cliente final nunca é bloqueado: só gerar QR novo, enviar campanha e convidar funcionário.

create table if not exists public.plans (
  id text primary key check (id in ('essencial', 'pro')),
  name text not null,
  price_cents int not null check (price_cents > 0),
  staff_limit int check (staff_limit is null or staff_limit >= 0)
);
insert into public.plans (id, name, price_cents, staff_limit) values
  ('essencial', 'Essencial', 7900, 2),
  ('pro', 'Pro', 14900, null)
on conflict (id) do nothing;

create table if not exists public.subscriptions (
  restaurant_id uuid primary key references public.restaurants (id) on delete cascade,
  plan text not null default 'pro' references public.plans (id),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'canceled')),
  trial_ends_at timestamptz,
  paid_until timestamptz,
  asaas_customer_id text,
  asaas_subscription_id text unique,
  trial_reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.billing_events (
  id text primary key,
  event text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);

drop trigger if exists trg_subscriptions_touch on public.subscriptions;
create trigger trg_subscriptions_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

-- restaurantes que já existem: 30 dias de teste a partir de hoje
insert into public.subscriptions (restaurant_id, trial_ends_at)
select id, now() + interval '30 days' from public.restaurants
on conflict (restaurant_id) do nothing;

-- restaurante novo: 14 dias de teste com tudo do Pro
create or replace function public.create_trial_subscription()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.subscriptions (restaurant_id, trial_ends_at)
  values (new.id, now() + interval '14 days')
  on conflict (restaurant_id) do nothing;
  return new;
end $$;
drop trigger if exists trg_restaurant_trial on public.restaurants;
create trigger trg_restaurant_trial after insert on public.restaurants
  for each row execute function public.create_trial_subscription();

-- trialing | active | past_due (7 dias de carência) | blocked
create or replace function public.subscription_state(p_rid uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when s.status = 'trialing' then
        case when now() <= s.trial_ends_at then 'trialing' else 'blocked' end
      when s.status = 'active' then
        case when s.paid_until is null then 'blocked'
             when now() <= s.paid_until then 'active'
             when now() <= s.paid_until + interval '7 days' then 'past_due'
             else 'blocked' end
      else -- canceled: acesso até o fim do período pago
        case when s.paid_until is not null and now() <= s.paid_until then 'active' else 'blocked' end
    end
    from public.subscriptions s where s.restaurant_id = p_rid
  ), 'trialing')
$$;

create or replace function public.restaurant_can(p_rid uuid, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_feature
    when 'core' then public.subscription_state(p_rid) <> 'blocked'
    when 'pro' then public.subscription_state(p_rid) <> 'blocked'
      and (public.subscription_state(p_rid) = 'trialing'
           or coalesce((select plan from public.subscriptions where restaurant_id = p_rid), 'pro') = 'pro')
    else false
  end
$$;

create or replace function public.my_subscription()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'plan', coalesce(s.plan, 'pro'),
    'plan_name', p.name,
    'price_cents', p.price_cents,
    'state', public.subscription_state(r.id),
    'trial_ends_at', s.trial_ends_at,
    'paid_until', s.paid_until,
    'has_subscription', s.asaas_subscription_id is not null and s.status <> 'canceled',
    'is_owner', public.my_owned_restaurant_id() = r.id
  )
  from public.restaurants r
  left join public.subscriptions s on s.restaurant_id = r.id
  join public.plans p on p.id = coalesce(s.plan, 'pro')
  where r.id = public.my_restaurant_id()
$$;

-- bloqueios no servidor
create or replace function public.guard_subscription_core()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.restaurant_can(new.restaurant_id, 'core') then
    raise exception 'subscription_blocked' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists trg_sale_qr_subscription on public.sale_qr_codes;
create trigger trg_sale_qr_subscription before insert on public.sale_qr_codes
  for each row execute function public.guard_subscription_core();

drop trigger if exists trg_campaign_subscription on public.campaigns;
create trigger trg_campaign_subscription before update of status on public.campaigns
  for each row when (new.status = 'sent' and old.status is distinct from 'sent')
  execute function public.guard_subscription_core();

create or replace function public.guard_staff_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_limit int;
begin
  if not public.restaurant_can(new.restaurant_id, 'core') then
    raise exception 'subscription_blocked' using errcode = 'P0001';
  end if;
  if public.subscription_state(new.restaurant_id) = 'trialing' then return new; end if;
  select p.staff_limit into v_limit
  from public.subscriptions s join public.plans p on p.id = s.plan
  where s.restaurant_id = new.restaurant_id;
  if v_limit is not null and (select count(*) from public.restaurant_staff
      where restaurant_id = new.restaurant_id and revoked_at is null) >= v_limit then
    raise exception 'staff_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists trg_staff_limit on public.restaurant_staff;
create trigger trg_staff_limit before insert on public.restaurant_staff
  for each row execute function public.guard_staff_limit();

-- evento do Asaas (só o servidor). Evento repetido não muda nada.
create or replace function public.apply_billing_event(
  p_event_id text, p_event text, p_subscription_id text, p_due_date date, p_payload jsonb default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  insert into public.billing_events (id, event, payload) values (p_event_id, p_event, p_payload)
  on conflict (id) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', true, 'duplicate', true); end if;
  if p_subscription_id is null then return jsonb_build_object('ok', true, 'found', false); end if;

  if p_event in ('PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED') and p_due_date is not null then
    update public.subscriptions set status = 'active',
      paid_until = greatest(coalesce(paid_until, now()), (p_due_date + interval '1 month')::timestamptz)
    where asaas_subscription_id = p_subscription_id;
  elsif p_event = 'SUBSCRIPTION_DELETED' then
    update public.subscriptions set status = 'canceled' where asaas_subscription_id = p_subscription_id;
  else
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'found', v_n = 1);
end $$;

-- lojas cujo teste termina em até 3 dias (marca para avisar uma vez só)
create or replace function public.trial_reminders(p_today date default current_date)
returns table (restaurant_id uuid, owner_id uuid, restaurant_name text, trial_ends_at timestamptz)
language sql security definer set search_path = public as $$
  update public.subscriptions s set trial_reminder_sent_at = now()
  from public.restaurants r
  where r.id = s.restaurant_id and s.status = 'trialing' and s.trial_reminder_sent_at is null
    and s.trial_ends_at::date <= p_today + 3 and s.trial_ends_at::date >= p_today
  returning s.restaurant_id, r.owner_id, r.name, s.trial_ends_at
$$;

-- segurança
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.billing_events enable row level security;

drop policy if exists plans_read on public.plans;
create policy plans_read on public.plans for select to anon, authenticated using (true);
drop policy if exists subscriptions_own on public.subscriptions;
create policy subscriptions_own on public.subscriptions for select to authenticated
  using (restaurant_id = public.my_restaurant_id());

revoke all on public.plans from anon, authenticated;
grant select on public.plans to anon, authenticated;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
revoke all on public.billing_events from anon, authenticated;
grant all on public.plans, public.subscriptions, public.billing_events to service_role;

revoke execute on function public.apply_billing_event(text, text, text, date, jsonb) from public, anon, authenticated;
grant execute on function public.apply_billing_event(text, text, text, date, jsonb) to service_role;
revoke execute on function public.trial_reminders(date) from public, anon, authenticated;
grant execute on function public.trial_reminders(date) to service_role;
revoke execute on function public.my_subscription() from public, anon;
grant execute on function public.my_subscription() to authenticated;

notify pgrst, 'reload schema';
