-- Várias unidades na mesma conta
-- (desenho: docs/superpowers/specs/2026-12-06-stamply-unidades-design.md)
-- A unidade atual do dono fica em profiles.current_restaurant_id; my_restaurant_id() passa a
-- devolvê-la, então as regras existentes valem para a unidade escolhida sem mudança.

alter table public.restaurants drop constraint if exists restaurants_owner_id_key;
create index if not exists idx_restaurants_owner on public.restaurants (owner_id, created_at);

alter table public.profiles add column if not exists current_restaurant_id uuid references public.restaurants (id) on delete set null;

-- unidade atual do dono (ou a principal)
create or replace function public.my_owned_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select r.id from public.restaurants r
  where r.owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant')
  order by (r.id = (select p.current_restaurant_id from public.profiles p where p.id = auth.uid())) desc nulls last,
           r.created_at, r.id
  limit 1
$$;

-- unidade principal (a mais antiga do mesmo dono): é ela que tem a assinatura
create or replace function public.primary_restaurant_id(p_rid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select r2.id from public.restaurants r
  join public.restaurants r2 on r2.owner_id = r.owner_id
  where r.id = p_rid
  order by r2.created_at, r2.id
  limit 1
$$;

create or replace function public.unit_count(p_rid uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.restaurants r2
  where r2.owner_id = (select owner_id from public.restaurants where id = p_rid)
$$;

-- cobrança: a situação vem sempre da principal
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
      else
        case when s.paid_until is not null and now() <= s.paid_until then 'active' else 'blocked' end
    end
    from public.subscriptions s where s.restaurant_id = public.primary_restaurant_id(p_rid)
  ), 'trialing')
$$;

create or replace function public.restaurant_can(p_rid uuid, p_feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select case p_feature
    when 'core' then public.subscription_state(p_rid) <> 'blocked'
    when 'pro' then public.subscription_state(p_rid) <> 'blocked'
      and (public.subscription_state(p_rid) = 'trialing'
           or coalesce((select plan from public.subscriptions where restaurant_id = public.primary_restaurant_id(p_rid)), 'pro') = 'pro')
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
    'is_owner', (select owner_id from public.restaurants where id = r.id) = auth.uid(),
    'units', public.unit_count(r.id)
  )
  from public.restaurants r
  left join public.subscriptions s on s.restaurant_id = public.primary_restaurant_id(r.id)
  join public.plans p on p.id = coalesce(s.plan, 'pro')
  where r.id = public.my_restaurant_id()
$$;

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
  where s.restaurant_id = public.primary_restaurant_id(new.restaurant_id);
  if v_limit is not null and (select count(*) from public.restaurant_staff
      where restaurant_id = new.restaurant_id and revoked_at is null) >= v_limit then
    raise exception 'staff_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- nova unidade (só o dono, só Pro ou teste, até 20)
create or replace function public.create_unit(p_name text, p_city text, p_address text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_cur uuid := public.my_owned_restaurant_id();
  v_main public.restaurants%rowtype;
  v_name text := trim(coalesce(p_name, ''));
  v_slug text;
  v_id uuid;
begin
  if v_cur is null then return jsonb_build_object('ok', false, 'error', 'not_owner'); end if;
  if char_length(v_name) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'invalid_name'); end if;
  select * into v_main from public.restaurants where id = public.primary_restaurant_id(v_cur) for update;
  if not public.restaurant_can(v_main.id, 'pro') then return jsonb_build_object('ok', false, 'error', 'needs_pro'); end if;
  if public.unit_count(v_main.id) >= 20 then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;

  v_slug := trim(both '-' from regexp_replace(lower(translate(v_name,
              'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g'));
  v_slug := left(coalesce(nullif(v_slug, ''), 'loja'), 50) || '-' || lower(public.gen_short_code(4));

  insert into public.restaurants (owner_id, brand_id, name, slug, category, city, address, phone, brand_color, timezone)
  values (auth.uid(), v_main.brand_id, v_name, v_slug, v_main.category, nullif(trim(p_city), ''), nullif(trim(p_address), ''),
          v_main.phone, v_main.brand_color, v_main.timezone)
  returning id into v_id;
  insert into public.loyalty_goals (restaurant_id) values (v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'slug', v_slug);
end $$;

create or replace function public.switch_unit(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.restaurants where id = p_id and owner_id = auth.uid())
     or not public.has_role(auth.uid(), 'restaurant') then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.profiles set current_restaurant_id = p_id where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.my_units()
returns table (id uuid, name text, slug text, city text, is_active boolean, is_primary boolean, is_current boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.slug, r.city, r.is_active,
         r.id = public.primary_restaurant_id(r.id),
         r.id = public.my_owned_restaurant_id()
  from public.restaurants r
  where r.owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant')
  order by r.created_at, r.id
$$;

-- números por unidade no período (só o dono)
create or replace function public.units_summary(p_from timestamptz, p_to timestamptz)
returns table (id uuid, name text, visits int, stamps int, redemptions int, new_customers int)
language sql stable security definer set search_path = public as $$
  select r.id, r.name,
    (select count(*)::int from public.stamp_movements m where m.restaurant_id = r.id and m.kind = 'earn'
       and m.sale_qr_id is not null and m.created_at >= p_from and m.created_at < p_to),
    (select coalesce(sum(m.delta), 0)::int from public.stamp_movements m where m.restaurant_id = r.id and m.kind = 'earn'
       and m.created_at >= p_from and m.created_at < p_to),
    (select count(*)::int from public.redemptions x where x.restaurant_id = r.id and x.status = 'confirmed'
       and x.confirmed_at >= p_from and x.confirmed_at < p_to),
    (select count(*)::int from (
       select m.customer_id from public.stamp_movements m where m.restaurant_id = r.id and m.kind = 'earn'
       group by m.customer_id having min(m.created_at) >= p_from and min(m.created_at) < p_to) f)
  from public.restaurants r
  where r.owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant')
  order by r.created_at, r.id
$$;

revoke execute on function public.primary_restaurant_id(uuid), public.unit_count(uuid) from public, anon;
grant execute on function public.primary_restaurant_id(uuid), public.unit_count(uuid) to authenticated;
revoke execute on function public.create_unit(text, text, text), public.switch_unit(uuid), public.my_units(),
  public.units_summary(timestamptz, timestamptz) from public, anon;
grant execute on function public.create_unit(text, text, text), public.switch_unit(uuid), public.my_units(),
  public.units_summary(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
