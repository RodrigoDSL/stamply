-- Nível Diamante (opcional): acima do Ouro. tier_diamond_visits nulo = desligado.
-- Lojas que já usam níveis não mudam nada até o dono ligar o Diamante.

alter table public.restaurants add column if not exists tier_diamond_visits int;
alter table public.restaurants add column if not exists tier_diamond_bonus int not null default 2;
alter table public.restaurants drop constraint if exists restaurants_tier_diamond_check;
alter table public.restaurants add constraint restaurants_tier_diamond_check check (
  (tier_diamond_visits is null or (tier_diamond_visits > tier_gold_visits and tier_diamond_visits <= 500))
  and tier_diamond_bonus between 0 and 5
);
grant update (tier_diamond_visits, tier_diamond_bonus) on public.restaurants to authenticated;

alter table public.campaigns drop constraint if exists campaigns_audience_check;
alter table public.campaigns add constraint campaigns_audience_check
  check (audience in ('all', 'inactive_30', 'near_reward', 'new_30', 'frequent', 'tier_gold', 'tier_diamond'));

-- quarto parâmetro opcional: chamadas antigas com 3 argumentos continuam valendo
drop function if exists public.tier_for(int, int, int);
create or replace function public.tier_for(p_visits int, p_silver int, p_gold int, p_diamond int default null)
returns text language sql immutable as $$
  select case when p_diamond is not null and p_visits >= p_diamond then 'diamond'
              when p_visits >= p_gold then 'gold'
              when p_visits >= p_silver then 'silver' else 'bronze' end
$$;

create or replace function public.tier_label(p_tier text)
returns text language sql immutable as $$
  select case p_tier when 'diamond' then 'Diamante' when 'gold' then 'Ouro' when 'silver' then 'Prata' else 'Bronze' end
$$;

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
  v_tier := public.tier_for(v_visits, v_rest.tier_silver_visits, v_rest.tier_gold_visits, v_rest.tier_diamond_visits);
  v_prev := public.tier_for(v_visits - 1, v_rest.tier_silver_visits, v_rest.tier_gold_visits, v_rest.tier_diamond_visits);
  v_bonus := case v_tier when 'diamond' then v_rest.tier_diamond_bonus when 'gold' then v_rest.tier_gold_bonus
                         when 'silver' then v_rest.tier_silver_bonus else 0 end;

  if v_bonus > 0 then
    perform public.credit_bonus(new.customer_id, new.restaurant_id, new.program_id, v_bonus,
      'Bônus de nível ' || public.tier_label(v_tier), 'tier');
  end if;

  if v_tier <> v_prev then
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (new.customer_id, new.restaurant_id,
      'Você agora é ' || public.tier_label(v_tier) || ' em ' || v_rest.name || '!',
      case when v_bonus > 0 then 'A partir de agora você ganha ' || v_bonus || ' selo(s) extra em cada compra.'
           else 'Obrigado pela preferência. Continue vindo para subir de nível.' end);
  end if;
  return new;
end $$;

create or replace function public.my_tiers()
returns table (restaurant_id uuid, enabled boolean, tier text, visits int, next_tier text, missing int)
language sql stable security definer set search_path = public as $$
  select r.id, r.tiers_enabled, t.tier, v.visits,
         case t.tier when 'bronze' then 'silver' when 'silver' then 'gold'
                     when 'gold' then case when r.tier_diamond_visits is not null then 'diamond' end end,
         case t.tier when 'bronze' then r.tier_silver_visits - v.visits
                     when 'silver' then r.tier_gold_visits - v.visits
                     when 'gold' then coalesce(r.tier_diamond_visits - v.visits, 0) else 0 end
  from public.restaurants r
  cross join lateral (select public.brand_visits(auth.uid(), r.brand_id) as visits) v
  cross join lateral (select public.tier_for(v.visits, r.tier_silver_visits, r.tier_gold_visits, r.tier_diamond_visits) as tier) t
  where exists (select 1 from public.stamp_balances b join public.restaurants x on x.id = b.restaurant_id
                where b.customer_id = auth.uid() and x.brand_id = r.brand_id)
    and r.is_active
$$;
revoke execute on function public.my_tiers() from public, anon;
grant execute on function public.my_tiers() to authenticated;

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
         public.tier_for(v.visits, rs.tier_silver_visits, rs.tier_gold_visits, rs.tier_diamond_visits),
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

-- "Clientes Ouro" passa a incluir quem está acima (Diamante); novo público só Diamante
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
          when 'tier_diamond' then v_rest.tier_diamond_visits is not null
                                   and public.brand_visits(b.customer_id, v_rest.brand_id) >= v_rest.tier_diamond_visits
          else false
        end;
end $$;

notify pgrst, 'reload schema';
