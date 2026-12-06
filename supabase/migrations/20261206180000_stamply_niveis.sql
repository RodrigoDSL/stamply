-- Níveis de cliente (Bronze, Prata, Ouro)
-- (desenho: docs/superpowers/specs/2026-12-06-stamply-niveis-design.md)
-- Nível = visitas com QR de venda nos últimos 365 dias na marca. Calculado na hora.

alter type public.movement_kind add value if not exists 'tier';

alter table public.restaurants add column if not exists tiers_enabled boolean not null default false;
alter table public.restaurants add column if not exists tier_silver_visits int not null default 5;
alter table public.restaurants add column if not exists tier_gold_visits int not null default 15;
alter table public.restaurants add column if not exists tier_silver_bonus int not null default 0;
alter table public.restaurants add column if not exists tier_gold_bonus int not null default 1;
alter table public.restaurants drop constraint if exists restaurants_tiers_check;
alter table public.restaurants add constraint restaurants_tiers_check check (
  tier_silver_visits >= 1 and tier_silver_visits < tier_gold_visits and tier_gold_visits <= 200
  and tier_silver_bonus between 0 and 5 and tier_gold_bonus between 0 and 5
);

alter table public.campaigns drop constraint if exists campaigns_audience_check;
alter table public.campaigns add constraint campaigns_audience_check
  check (audience in ('all', 'inactive_30', 'near_reward', 'new_30', 'frequent', 'tier_gold'));

create index if not exists idx_mov_customer_earn on public.stamp_movements (customer_id, created_at) where kind = 'earn';

-- credit_bonus passa a receber o tipo do movimento (indicação continua com o padrão)
drop function if exists public.credit_bonus(uuid, uuid, uuid, int, text);
create function public.credit_bonus(p_customer uuid, p_restaurant uuid, p_program uuid, p_stamps int, p_note text,
                                    p_kind public.movement_kind default 'referral')
returns void language plpgsql security definer set search_path = public as $$
declare v_new int;
begin
  insert into public.stamp_balances as b (customer_id, restaurant_id, program_id, balance, lifetime_earned)
  values (p_customer, p_restaurant, p_program, p_stamps, p_stamps)
  on conflict (customer_id, program_id) do update
    set balance = b.balance + excluded.balance,
        lifetime_earned = b.lifetime_earned + excluded.lifetime_earned,
        updated_at = now()
  returning balance into v_new;
  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, note)
  values (p_customer, p_restaurant, p_program, p_kind, p_stamps, v_new, p_note);
end $$;
revoke execute on function public.credit_bonus(uuid, uuid, uuid, int, text, public.movement_kind) from public, anon, authenticated;

create or replace function public.tier_for(p_visits int, p_silver int, p_gold int)
returns text language sql immutable as $$
  select case when p_visits >= p_gold then 'gold' when p_visits >= p_silver then 'silver' else 'bronze' end
$$;

create or replace function public.brand_visits(p_customer uuid, p_brand uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.stamp_movements m
  join public.restaurants r on r.id = m.restaurant_id
  where m.customer_id = p_customer and r.brand_id = p_brand and m.kind = 'earn'
    and m.sale_qr_id is not null and m.created_at >= now() - interval '365 days'
$$;

-- depois do selo do QR: bônus do nível e aviso quando sobe
create or replace function public.grant_tier_bonus()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_rest public.restaurants%rowtype;
  v_visits int;
  v_tier text;
  v_prev text;
  v_bonus int;
begin
  if new.kind <> 'earn' or new.sale_qr_id is null then return new; end if;
  select * into v_rest from public.restaurants where id = new.restaurant_id;
  if not v_rest.tiers_enabled then return new; end if;

  v_visits := public.brand_visits(new.customer_id, v_rest.brand_id);
  v_tier := public.tier_for(v_visits, v_rest.tier_silver_visits, v_rest.tier_gold_visits);
  v_prev := public.tier_for(v_visits - 1, v_rest.tier_silver_visits, v_rest.tier_gold_visits);
  v_bonus := case v_tier when 'gold' then v_rest.tier_gold_bonus when 'silver' then v_rest.tier_silver_bonus else 0 end;

  if v_bonus > 0 then
    perform public.credit_bonus(new.customer_id, new.restaurant_id, new.program_id, v_bonus,
      'Bônus de nível ' || case v_tier when 'gold' then 'Ouro' else 'Prata' end, 'tier');
  end if;

  if v_tier <> v_prev then
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (new.customer_id, new.restaurant_id,
      'Você agora é ' || case v_tier when 'gold' then 'Ouro' else 'Prata' end || ' em ' || v_rest.name || '!',
      case when v_bonus > 0 then 'A partir de agora você ganha ' || v_bonus || ' selo(s) extra em cada compra.'
           else 'Obrigado pela preferência. Continue vindo para subir de nível.' end);
  end if;
  return new;
end $$;

drop trigger if exists trg_tier_bonus on public.stamp_movements;
create trigger trg_tier_bonus after insert on public.stamp_movements
  for each row execute function public.grant_tier_bonus();

-- nível do cliente em cada loja onde tem saldo
create or replace function public.my_tiers()
returns table (restaurant_id uuid, enabled boolean, tier text, visits int, next_tier text, missing int)
language sql stable security definer set search_path = public as $$
  select r.id, r.tiers_enabled, t.tier, v.visits,
         case t.tier when 'bronze' then 'silver' when 'silver' then 'gold' end,
         case t.tier when 'bronze' then r.tier_silver_visits - v.visits
                     when 'silver' then r.tier_gold_visits - v.visits else 0 end
  from public.restaurants r
  cross join lateral (select public.brand_visits(auth.uid(), r.brand_id) as visits) v
  cross join lateral (select public.tier_for(v.visits, r.tier_silver_visits, r.tier_gold_visits) as tier) t
  where exists (select 1 from public.stamp_balances b join public.restaurants x on x.id = b.restaurant_id
                where b.customer_id = auth.uid() and x.brand_id = r.brand_id)
    and r.is_active
$$;

-- lista de clientes da loja, agora com o nível
drop function if exists public.restaurant_customers();
create function public.restaurant_customers()
returns table (
  customer_id uuid, full_name text, phone text, email text, marketing_opt_in boolean,
  balance int, lifetime_earned int, lifetime_spent int, visits int,
  first_visit_at timestamptz, last_visit_at timestamptz, redemptions bigint,
  tier text, visits_12m int
) language sql stable security definer set search_path = public as $$
  select b.customer_id, coalesce(p.full_name, 'Cliente'),
         case when p.marketing_opt_in then p.phone end,
         case when p.marketing_opt_in then u.email::text end,
         coalesce(p.marketing_opt_in, false),
         b.balance, b.lifetime_earned, b.lifetime_spent, b.visits,
         b.first_visit_at, b.last_visit_at,
         (select count(*) from public.redemptions r where r.customer_id = b.customer_id
            and r.restaurant_id = b.restaurant_id and r.status = 'confirmed'),
         public.tier_for(v.visits, rs.tier_silver_visits, rs.tier_gold_visits),
         v.visits
  from public.stamp_balances b
  join public.loyalty_programs lp on lp.id = b.program_id and lp.is_default
  join public.restaurants rs on rs.id = b.restaurant_id
  cross join lateral (select public.brand_visits(b.customer_id, rs.brand_id) as visits) v
  left join public.profiles p on p.id = b.customer_id
  left join auth.users u on u.id = b.customer_id
  where b.restaurant_id = public.my_restaurant_id()
  order by b.last_visit_at desc nulls last
$$;
revoke execute on function public.restaurant_customers() from public, anon;
grant execute on function public.restaurant_customers() to authenticated;

-- público de campanha: clientes Ouro
create or replace function public.campaign_audience(p_audience text)
returns table (customer_id uuid, full_name text, phone text, email text, marketing_opt_in boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_min int; v_rest public.restaurants%rowtype;
begin
  if v_rid is null then return; end if;
  select * into v_rest from public.restaurants where id = v_rid;
  select min(r.stamps_cost) into v_min from public.rewards r
  join public.loyalty_programs p on p.id = r.program_id and p.is_default
  where r.restaurant_id = v_rid and r.is_active;

  return query
  select b.customer_id, coalesce(p.full_name, 'Cliente'),
         case when p.marketing_opt_in then p.phone end,
         case when p.marketing_opt_in then u.email::text end,
         coalesce(p.marketing_opt_in, false)
  from public.stamp_balances b
  join public.loyalty_programs lp on lp.id = b.program_id and lp.is_default
  left join public.profiles p on p.id = b.customer_id
  left join auth.users u on u.id = b.customer_id
  where b.restaurant_id = v_rid
    and case coalesce(p_audience, 'all')
          when 'all' then true
          when 'inactive_30' then b.last_visit_at < now() - interval '30 days'
          when 'new_30' then b.first_visit_at >= now() - interval '30 days'
          when 'near_reward' then v_min is not null and b.balance < v_min and b.balance >= v_min - 2
          when 'frequent' then (select count(*) from public.stamp_movements m
                                where m.customer_id = b.customer_id and m.restaurant_id = v_rid
                                  and m.kind = 'earn' and m.created_at >= now() - interval '30 days') >= 4
          when 'tier_gold' then public.brand_visits(b.customer_id, v_rest.brand_id) >= v_rest.tier_gold_visits
          else false
        end;
end $$;

revoke execute on function public.brand_visits(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.my_tiers() from public, anon;
grant execute on function public.my_tiers() to authenticated;

notify pgrst, 'reload schema';
