-- Números do painel: 1 visita por cliente por dia (no fuso da loja).
-- Antes cada compra contava como visita, e duas compras no mesmo dia viravam "retorno".
-- Só recria funções de leitura: nenhuma linha gravada é alterada ou apagada.
-- Níveis de cliente e desafios NÃO mudam aqui (contam por compra), porque mexem em selos que o cliente ganha.
-- Junto:
--   * o período começa à meia-noite da loja (Início e Relatórios passam a bater) e o gráfico de 90 dias mostra os 90;
--   * selos emitidos incluem os de bônus, como a meta do mês;
--   * "perto de um prêmio" olha a próxima recompensa do cliente, e funciona nas unidades extras da marca.

-- Falta(m) 1 ou 2 selos para alguma recompensa disponível do programa.
create or replace function public.near_reward(p_program uuid, p_balance int)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.rewards r
                 where r.program_id = p_program and r.is_active and (r.stock is null or r.stock > 0)
                   and r.stamps_cost > p_balance and r.stamps_cost <= p_balance + 2)
$$;
revoke execute on function public.near_reward(uuid, int) from public, anon, authenticated;

-- Visitas do cliente no programa: dias diferentes com compra. O contador gravado (visits) continua sendo o de compras.
create or replace function public.balance_visits(b public.stamp_balances)
returns int language sql stable security definer set search_path = public as $$
  select case when b.visits = 0 then 0 else greatest(1, (
    select count(distinct (m.created_at at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))::date)::int
    from public.stamp_movements m join public.restaurants r on r.id = m.restaurant_id
    where m.customer_id = b.customer_id and m.program_id = b.program_id and m.kind = 'earn')) end
$$;
revoke execute on function public.balance_visits(public.stamp_balances) from public, anon, authenticated;

create or replace function public.get_restaurant_stats(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_rid uuid := public.my_restaurant_id();
  v_tz text;
  v_days int := greatest(1, least(coalesce(p_days, 30), 365));
  v_today date;
  v_from timestamptz;
  v_prev timestamptz;
  v_res jsonb;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select coalesce(nullif(timezone, ''), 'America/Sao_Paulo') into v_tz from public.restaurants where id = v_rid;
  -- dias inteiros no fuso da loja (hoje + os anteriores), como em Relatórios
  v_today := (now() at time zone v_tz)::date;
  v_from := (v_today - (v_days - 1))::timestamp at time zone v_tz;
  v_prev := (v_today - (v_days * 2 - 1))::timestamp at time zone v_tz;

  with m as (
    select * from public.stamp_movements where restaurant_id = v_rid and created_at >= v_from
  ), mp as (
    select * from public.stamp_movements where restaurant_id = v_rid and created_at >= v_prev and created_at < v_from
  ), earn as (select * from m where kind = 'earn'),
  -- todos os selos dados (compra e bônus); vencimento de selos é 'adjust' e fica fora
  issued as (select * from m where delta > 0 and kind <> 'adjust'),
  -- 1 visita por cliente por dia; a hora é a da primeira compra do dia
  vis as (select customer_id, (created_at at time zone v_tz)::date d, min(created_at) at time zone v_tz as first_at
          from earn group by 1, 2),
  visp as (select distinct customer_id, (created_at at time zone v_tz)::date d from mp where kind = 'earn'),
  per_c as (select customer_id, count(*) visits from vis group by customer_id),
  per_cp as (select customer_id, count(*) visits from visp group by customer_id)
  select jsonb_build_object(
    'ok', true,
    'period_days', v_days,
    'timezone', v_tz,
    'generated_at', now(),
    'customers_total', (select count(*) from public.stamp_balances where restaurant_id = v_rid),
    'active_customers', (select count(*) from per_c),
    'active_customers_prev', (select count(*) from per_cp),
    'new_customers', (select count(*) from public.stamp_balances where restaurant_id = v_rid and first_visit_at >= v_from),
    'returning_customers', (select count(*) from per_c where visits >= 2),
    'return_rate', (select case when count(*) = 0 then null
                         else round(100.0 * count(*) filter (where visits >= 2) / count(*), 1) end from per_c),
    'return_rate_prev', (select case when count(*) = 0 then null
                         else round(100.0 * count(*) filter (where visits >= 2) / count(*), 1) end from per_cp),
    'visits', (select count(*) from vis),
    'visits_prev', (select count(*) from visp),
    'stamps_issued', (select coalesce(sum(delta), 0) from issued),
    'stamps_issued_prev', (select coalesce(sum(delta), 0) from mp where delta > 0 and kind <> 'adjust'),
    'stamps_redeemed', (select coalesce(-sum(delta), 0) from m where kind = 'redeem'),
    'avg_stamps_per_visit', (select round((select sum(delta) from earn)::numeric / nullif(count(*), 0), 2) from vis),
    'redemptions_confirmed', (select count(*) from public.redemptions where restaurant_id = v_rid and status = 'confirmed' and confirmed_at >= v_from),
    'redemptions_pending', (select count(*) from public.redemptions where restaurant_id = v_rid and status = 'pending' and expires_at > now()),
    'sale_qr_created', (select count(*) from public.sale_qr_codes where restaurant_id = v_rid and created_at >= v_from),
    'sale_qr_used', (select count(*) from public.sale_qr_codes where restaurant_id = v_rid and created_at >= v_from and status = 'used'),
    'inactive_customers', (select count(*) from public.stamp_balances where restaurant_id = v_rid and last_visit_at < v_from),
    'near_reward_customers', (select count(*) from public.stamp_balances b
                              where b.restaurant_id = v_rid and public.near_reward(b.program_id, b.balance)),
    'by_hour', (select jsonb_agg(coalesce(x.n, 0) order by h.h) from generate_series(0, 23) h(h)
                left join (select extract(hour from first_at)::int hh, count(*) n from vis group by 1) x on x.hh = h.h),
    'by_weekday', (select jsonb_agg(coalesce(x.n, 0) order by d.d) from generate_series(0, 6) d(d)
                left join (select extract(dow from d)::int dd, count(*) n from vis group by 1) x on x.dd = d.d),
    'daily', (select jsonb_agg(jsonb_build_object('date', g.day::date, 'stamps', coalesce(x.s, 0), 'visits', coalesce(y.v, 0)) order by g.day)
              from generate_series(v_today - (v_days - 1), v_today, interval '1 day') g(day)
              left join (select (created_at at time zone v_tz)::date dday, sum(delta) s from issued group by 1) x on x.dday = g.day::date
              left join (select d, count(*) v from vis group by 1) y on y.d = g.day::date),
    'top_rewards', (select coalesce(jsonb_agg(jsonb_build_object('name', reward_name, 'count', n) order by n desc), '[]')
                    from (select reward_name, count(*) n from public.redemptions
                          where restaurant_id = v_rid and status = 'confirmed' and confirmed_at >= v_from
                          group by reward_name order by n desc limit 5) t)
  ) into v_res;

  return v_res;
end $$;

create or replace function public.restaurant_customers()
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
         b.balance, b.lifetime_earned, b.lifetime_spent, public.balance_visits(b),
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

create or replace function public.units_summary(p_from timestamptz, p_to timestamptz)
returns table (id uuid, name text, visits int, stamps int, redemptions int, new_customers int)
language sql stable security definer set search_path = public as $$
  select r.id, r.name,
    (select count(distinct (m.customer_id, (m.created_at at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))::date))::int
       from public.stamp_movements m where m.restaurant_id = r.id and m.kind = 'earn'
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

create or replace function public.customer_rfm(p_rid uuid)
returns table (customer_id uuid, full_name text, visits int, recency_days int, avg_gap_days numeric,
               spend numeric, balance int, risk_score int, segment text)
language sql stable security definer set search_path = public as $$
  with v as (
    select x.customer_id, x.d, x.last_at, lag(x.d) over (partition by x.customer_id order by x.d) as prev
    from (
      select m.customer_id, (m.created_at at time zone coalesce(nullif(r.timezone, ''), 'America/Sao_Paulo'))::date as d, max(m.created_at) as last_at
      from public.stamp_movements m join public.restaurants r on r.id = m.restaurant_id
      where m.restaurant_id = p_rid and m.kind = 'earn' and m.created_at >= now() - interval '180 days'
      group by 1, 2
    ) x
  ), agg as (
    select v.customer_id, count(*)::int as visits,
           max(v.last_at) as last_at,
           avg(v.d - v.prev) as gap
    from v group by v.customer_id
  ), money as (
    select q.used_by as customer_id, sum(q.amount) as spend
    from public.sale_qr_codes q
    where q.restaurant_id = p_rid and q.status = 'used' and q.used_at >= now() - interval '180 days'
    group by q.used_by
  ), base as (
    select a.customer_id, a.visits,
           floor(extract(epoch from (now() - a.last_at)) / 86400)::int as rec,
           round(a.gap::numeric, 1) as gap,
           coalesce(mo.spend, 0) as spend,
           coalesce((select b.balance from public.stamp_balances b where b.customer_id = a.customer_id and b.restaurant_id = p_rid
                     order by b.updated_at desc limit 1), 0) as bal
    from agg a left join money mo on mo.customer_id = a.customer_id
  )
  select b.customer_id, coalesce(p.full_name, 'Cliente'), b.visits, b.rec, b.gap, b.spend, b.bal,
         -- 0 = acabou de vir; 100 = passou muito do próprio ritmo
         least(100, greatest(0, round(100.0 * b.rec / (2 * greatest(coalesce(b.gap, 15), 7)))))::int,
         case
           when b.rec > 120 then 'perdido'
           when b.visits = 1 and b.rec > 30 then 'em_risco'
           when b.visits >= 2 and b.rec > greatest(14, 2 * coalesce(b.gap, 15)) then 'em_risco'
           when b.visits >= 4 and b.rec <= greatest(14, coalesce(b.gap, 15) * 1.2) then 'campeao'
           when b.visits = 1 then 'novo'
           else 'ativo'
         end
  from base b left join public.profiles p on p.id = b.customer_id
$$;

create or replace function public.campaign_audience(p_audience text)
returns table (customer_id uuid, full_name text, phone text, email text, marketing_opt_in boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_rest public.restaurants%rowtype;
begin
  if v_rid is null then return; end if;
  select * into v_rest from public.restaurants where id = v_rid;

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
          when 'near_reward' then public.near_reward(b.program_id, b.balance)
          when 'frequent' then (select count(distinct (m.created_at at time zone coalesce(nullif(v_rest.timezone, ''), 'America/Sao_Paulo'))::date) from public.stamp_movements m
                                where m.customer_id = b.customer_id and m.restaurant_id = v_rid
                                  and m.kind = 'earn' and m.created_at >= now() - interval '30 days') >= 4
          when 'tier_gold' then public.brand_visits(b.customer_id, v_rest.brand_id) >= v_rest.tier_gold_visits
          when 'tier_diamond' then v_rest.tier_diamond_visits is not null
                                   and public.brand_visits(b.customer_id, v_rest.brand_id) >= v_rest.tier_diamond_visits
          when 'at_risk' then exists (select 1 from public.customer_rfm(v_rid) f
                                      where f.customer_id = b.customer_id and f.segment = 'em_risco')
          else false
        end;
end $$;

create or replace function public.api_customers(p_rid uuid, p_updated_since timestamptz default null, p_limit int default 100, p_offset int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'updated_at'), '[]'::jsonb) from (
    select jsonb_build_object('customer_id', b.customer_id, 'name', coalesce(p.full_name, 'Cliente'),
             'email', case when p.marketing_opt_in then u.email::text end,
             'phone', case when p.marketing_opt_in then p.phone end,
             'balance', b.balance, 'lifetime_earned', b.lifetime_earned, 'visits', public.balance_visits(b),
             'first_visit_at', b.first_visit_at, 'last_visit_at', b.last_visit_at, 'updated_at', b.updated_at) as x
    from public.stamp_balances b
    left join public.profiles p on p.id = b.customer_id
    left join auth.users u on u.id = b.customer_id
    where b.restaurant_id = p_rid and (p_updated_since is null or b.updated_at > p_updated_since)
    order by b.updated_at
    limit greatest(1, least(coalesce(p_limit, 100), 500)) offset greatest(0, coalesce(p_offset, 0))
  ) t
$$;

notify pgrst, 'reload schema';
