-- Inteligência e integrações:
-- 1) Clientes em risco: ritmo de visita de cada cliente (RFM) e público "at_risk" para campanha de volta.
-- 2) Anti-fraude: varredura de padrões estranhos nos selos, com alertas para o dono resolver.
-- 3) NPS pós-visita: pergunta 0 a 10 no app do cliente e painel de nota para a loja.
-- 4) API e webhooks: chaves por loja, eventos enviados ao sistema do parceiro (PDV/ERP), com assinatura.
-- Tudo novo é só de dono/gerente (my_restaurant_id); API e webhooks exigem o plano Pro.

-- =====================================================================
-- 1) Clientes em risco (RFM)
-- =====================================================================
-- Recência, frequência (visitas em 180 dias), valor (soma do valor dos QRs usados em 180 dias)
-- e o intervalo médio entre visitas. "Em risco" = sumiu há mais que o dobro do próprio ritmo
-- (mínimo 14 dias) e ainda não passou de 120 dias. Quem só veio uma vez entra após 30 dias.
create or replace function public.customer_rfm(p_rid uuid)
returns table (customer_id uuid, full_name text, visits int, recency_days int, avg_gap_days numeric,
               spend numeric, balance int, risk_score int, segment text)
language sql stable security definer set search_path = public as $$
  with v as (
    select m.customer_id, m.created_at,
           lag(m.created_at) over (partition by m.customer_id order by m.created_at) as prev
    from public.stamp_movements m
    where m.restaurant_id = p_rid and m.kind = 'earn' and m.created_at >= now() - interval '180 days'
  ), agg as (
    select v.customer_id, count(*)::int as visits,
           max(v.created_at) as last_at,
           avg(extract(epoch from (v.created_at - v.prev)) / 86400) filter (where v.prev is not null) as gap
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
revoke execute on function public.customer_rfm(uuid) from public, anon, authenticated;

-- Painel do dono: lista ordenada por risco e o resumo por segmento.
create or replace function public.customers_at_risk(p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id();
begin
  if v_rid is null then raise exception 'not_restaurant' using errcode = '42501'; end if;
  return jsonb_build_object(
    'summary', coalesce((select jsonb_object_agg(segment, n) from (
        select segment, count(*) as n from public.customer_rfm(v_rid) group by segment) s), '{}'::jsonb),
    'value_at_risk', coalesce((select sum(spend) from public.customer_rfm(v_rid) where segment = 'em_risco'), 0),
    'customers', coalesce((select jsonb_agg(to_jsonb(r) order by r.risk_score desc, r.spend desc) from (
        select * from public.customer_rfm(v_rid) where segment in ('em_risco', 'perdido')
        order by risk_score desc, spend desc limit greatest(1, least(coalesce(p_limit, 200), 1000))) r), '[]'::jsonb)
  );
end $$;
revoke execute on function public.customers_at_risk(int) from public, anon;
grant execute on function public.customers_at_risk(int) to authenticated;

-- Campanha para quem está em risco.
alter table public.campaigns drop constraint if exists campaigns_audience_check;
alter table public.campaigns add constraint campaigns_audience_check
  check (audience in ('all', 'inactive_30', 'near_reward', 'new_30', 'frequent', 'tier_gold', 'tier_diamond', 'at_risk'));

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
          when 'at_risk' then exists (select 1 from public.customer_rfm(v_rid) f
                                      where f.customer_id = b.customer_id and f.segment = 'em_risco')
          else false
        end;
end $$;

-- =====================================================================
-- 2) Anti-fraude
-- =====================================================================
create table if not exists public.fraud_alerts (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  kind text not null check (kind in ('staff_volume', 'customer_burst', 'self_stamp', 'staff_favorite', 'off_hours')),
  day date not null,
  -- quem o alerta envolve (funcionário, cliente ou os dois)
  staff_id uuid references auth.users (id) on delete set null,
  customer_id uuid references auth.users (id) on delete set null,
  subject_key text not null,
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution text check (resolution is null or resolution in ('ok', 'fraud')),
  unique (restaurant_id, kind, subject_key, day)
);
create index if not exists idx_fraud_open on public.fraud_alerts (restaurant_id, created_at desc) where resolved_at is null;
alter table public.fraud_alerts enable row level security;
revoke all on public.fraud_alerts from anon, authenticated;
grant select on public.fraud_alerts to authenticated;
drop policy if exists fraud_select on public.fraud_alerts;
create policy fraud_select on public.fraud_alerts for select to authenticated
  using (restaurant_id = public.my_restaurant_id());

-- Analisa um dia (no fuso da loja). Idempotente: o mesmo alerta não repete no mesmo dia.
create or replace function public.scan_fraud(p_rid uuid, p_day date)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_tz text;
  v_from timestamptz;
  v_to timestamptz;
  v_n int := 0;
  v_c int;
begin
  select coalesce(timezone, 'America/Sao_Paulo') into v_tz from public.restaurants where id = p_rid;
  if v_tz is null then return 0; end if;
  v_from := p_day::timestamp at time zone v_tz;
  v_to := (p_day + 1)::timestamp at time zone v_tz;

  -- funcionário dando muito mais selos que o normal dele (>= 20 e >= 3x a média dos 14 dias anteriores)
  insert into public.fraud_alerts (restaurant_id, kind, day, staff_id, subject_key, severity, detail)
  select p_rid, 'staff_volume', p_day, t.created_by, t.created_by::text,
         case when t.stamps >= 6 * greatest(t.avg14, 1) then 'high' else 'medium' end,
         jsonb_build_object('stamps', t.stamps, 'avg_14d', round(t.avg14, 1))
  from (
    select q.created_by, sum(q.stamps) filter (where q.used_at >= v_from) as stamps,
           coalesce(sum(q.stamps) filter (where q.used_at < v_from), 0) / 14.0 as avg14
    from public.sale_qr_codes q
    where q.restaurant_id = p_rid and q.status = 'used' and q.created_by is not null
      and q.used_at >= v_from - interval '14 days' and q.used_at < v_to
    group by q.created_by
  ) t
  where t.stamps >= 20 and t.stamps >= 3 * t.avg14
  on conflict do nothing;
  get diagnostics v_c = row_count; v_n := v_n + v_c;

  -- cliente recebendo selo 4+ vezes no mesmo dia
  insert into public.fraud_alerts (restaurant_id, kind, day, customer_id, subject_key, severity, detail)
  select p_rid, 'customer_burst', p_day, q.used_by, q.used_by::text,
         case when count(*) >= 8 then 'high' else 'medium' end,
         jsonb_build_object('times', count(*), 'stamps', sum(q.stamps))
  from public.sale_qr_codes q
  where q.restaurant_id = p_rid and q.status = 'used' and q.used_at >= v_from and q.used_at < v_to
  group by q.used_by having count(*) >= 4
  on conflict do nothing;
  get diagnostics v_c = row_count; v_n := v_n + v_c;

  -- a mesma pessoa gerou e usou o QR
  insert into public.fraud_alerts (restaurant_id, kind, day, staff_id, customer_id, subject_key, severity, detail)
  select p_rid, 'self_stamp', p_day, q.created_by, q.used_by, q.created_by::text, 'high',
         jsonb_build_object('times', count(*), 'stamps', sum(q.stamps))
  from public.sale_qr_codes q
  where q.restaurant_id = p_rid and q.status = 'used' and q.created_by = q.used_by
    and q.used_at >= v_from and q.used_at < v_to
  group by q.created_by, q.used_by
  on conflict do nothing;
  get diagnostics v_c = row_count; v_n := v_n + v_c;

  -- o mesmo funcionário dá selo ao mesmo cliente 6+ vezes em 7 dias (amigo, conta de parente)
  insert into public.fraud_alerts (restaurant_id, kind, day, staff_id, customer_id, subject_key, severity, detail)
  select p_rid, 'staff_favorite', p_day, q.created_by, q.used_by, q.created_by::text || ':' || q.used_by::text, 'medium',
         jsonb_build_object('times_7d', count(*))
  from public.sale_qr_codes q
  where q.restaurant_id = p_rid and q.status = 'used' and q.created_by is not null and q.created_by <> q.used_by
    and q.used_at >= v_to - interval '7 days' and q.used_at < v_to
  group by q.created_by, q.used_by having count(*) >= 6
  on conflict do nothing;
  get diagnostics v_c = row_count; v_n := v_n + v_c;

  -- selos de madrugada (0h às 5h no horário da loja)
  insert into public.fraud_alerts (restaurant_id, kind, day, subject_key, severity, detail)
  select p_rid, 'off_hours', p_day, 'store', 'low', jsonb_build_object('times', count(*), 'stamps', sum(q.stamps))
  from public.sale_qr_codes q
  where q.restaurant_id = p_rid and q.status = 'used' and q.used_at >= v_from and q.used_at < v_to
    and extract(hour from q.used_at at time zone v_tz) < 5
  having count(*) >= 3
  on conflict do nothing;
  get diagnostics v_c = row_count; v_n := v_n + v_c;

  return v_n;
end $$;
revoke execute on function public.scan_fraud(uuid, date) from public, anon, authenticated;

-- Rodada diária (daily-jobs): analisa ontem em todas as lojas ativas.
create or replace function public.run_fraud_scan(p_today date default (now() at time zone 'America/Sao_Paulo')::date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record; v_total int := 0; v_out jsonb := '[]'::jsonb; v_n int;
begin
  for r in select id, owner_id, name from public.restaurants where is_active loop
    v_n := public.scan_fraud(r.id, p_today - 1);
    if v_n > 0 then
      v_total := v_total + v_n;
      v_out := v_out || jsonb_build_object('restaurant_id', r.id, 'owner_id', r.owner_id, 'name', r.name, 'alerts', v_n);
    end if;
  end loop;
  return jsonb_build_object('total', v_total, 'stores', v_out);
end $$;
revoke execute on function public.run_fraud_scan(date) from public, anon, authenticated;
grant execute on function public.run_fraud_scan(date) to service_role;

-- Dono pede a análise na hora (últimos 7 dias).
create or replace function public.scan_fraud_now()
returns int language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_tz text; v_today date; v_n int := 0; i int;
begin
  if v_rid is null then raise exception 'not_restaurant' using errcode = '42501'; end if;
  select coalesce(timezone, 'America/Sao_Paulo') into v_tz from public.restaurants where id = v_rid;
  v_today := (now() at time zone v_tz)::date;
  for i in 0..6 loop v_n := v_n + public.scan_fraud(v_rid, v_today - i); end loop;
  return v_n;
end $$;
revoke execute on function public.scan_fraud_now() from public, anon;
grant execute on function public.scan_fraud_now() to authenticated;

create or replace function public.resolve_fraud_alert(p_id uuid, p_resolution text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_resolution not in ('ok', 'fraud') then raise exception 'invalid_resolution' using errcode = '22023'; end if;
  update public.fraud_alerts set resolved_at = now(), resolved_by = auth.uid(), resolution = p_resolution
  where id = p_id and restaurant_id = public.my_restaurant_id() and resolved_at is null;
  return found;
end $$;
revoke execute on function public.resolve_fraud_alert(uuid, text) from public, anon;
grant execute on function public.resolve_fraud_alert(uuid, text) to authenticated;

-- Lista com nomes (funcionário pelo e-mail do convite, cliente pelo perfil).
create or replace function public.fraud_alerts_list(p_open_only boolean default true)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'day', a.day, 'severity', a.severity, 'detail', a.detail,
      'created_at', a.created_at, 'resolved_at', a.resolved_at, 'resolution', a.resolution,
      'staff', coalesce((select s.email from public.restaurant_staff s where s.user_id = a.staff_id and s.restaurant_id = a.restaurant_id limit 1),
                        case when a.staff_id = r.owner_id then 'Dono' end),
      'customer', (select p.full_name from public.profiles p where p.id = a.customer_id)
    ) order by a.resolved_at nulls first, a.created_at desc), '[]'::jsonb)
  from public.fraud_alerts a join public.restaurants r on r.id = a.restaurant_id
  where a.restaurant_id = public.my_restaurant_id()
    and (not p_open_only or a.resolved_at is null)
    and a.created_at >= now() - interval '90 days'
$$;
revoke execute on function public.fraud_alerts_list(boolean) from public, anon;
grant execute on function public.fraud_alerts_list(boolean) to authenticated;

-- =====================================================================
-- 3) NPS pós-visita
-- =====================================================================
alter table public.restaurants add column if not exists nps_enabled boolean not null default true;
grant update (nps_enabled) on public.restaurants to authenticated;

create table if not exists public.nps_responses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  score int check (score is null or score between 0 and 10), -- nulo = cliente pulou a pergunta
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  followed_up_at timestamptz
);
create index if not exists idx_nps_store on public.nps_responses (restaurant_id, created_at desc);
create index if not exists idx_nps_customer on public.nps_responses (customer_id, restaurant_id, created_at desc);
alter table public.nps_responses enable row level security;
revoke all on public.nps_responses from anon, authenticated;
grant select on public.nps_responses to authenticated;
drop policy if exists nps_select on public.nps_responses;
create policy nps_select on public.nps_responses for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());

-- Lojas que o cliente visitou nos últimos 7 dias e ainda não avaliou (nem pulou) nos últimos 60.
create or replace function public.my_pending_nps()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('restaurant_id', x.id, 'name', x.name, 'logo_url', x.logo_url, 'visited_at', x.last_at)
                            order by x.last_at desc), '[]'::jsonb)
  from (
    select r.id, r.name, to_jsonb(r) ->> 'logo_url' as logo_url, max(m.created_at) as last_at
    from public.stamp_movements m join public.restaurants r on r.id = m.restaurant_id
    where m.customer_id = auth.uid() and m.kind = 'earn' and m.created_at >= now() - interval '7 days'
      and r.nps_enabled and r.is_active
      and not exists (select 1 from public.nps_responses n where n.customer_id = auth.uid() and n.restaurant_id = r.id
                        and n.created_at >= now() - interval '60 days')
    group by r.id
    limit 1
  ) x
$$;
revoke execute on function public.my_pending_nps() from public, anon;
grant execute on function public.my_pending_nps() to authenticated;

create or replace function public.submit_nps(p_restaurant_id uuid, p_score int, p_comment text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if p_score is not null and (p_score < 0 or p_score > 10) then return jsonb_build_object('ok', false, 'error', 'invalid_score'); end if;
  if not exists (select 1 from public.stamp_movements m where m.customer_id = v_uid and m.restaurant_id = p_restaurant_id
                   and m.kind = 'earn' and m.created_at >= now() - interval '7 days') then
    return jsonb_build_object('ok', false, 'error', 'no_recent_visit');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || p_restaurant_id::text || 'nps', 0));
  if exists (select 1 from public.nps_responses n where n.customer_id = v_uid and n.restaurant_id = p_restaurant_id
               and n.created_at >= now() - interval '60 days') then
    return jsonb_build_object('ok', false, 'error', 'already_answered');
  end if;
  insert into public.nps_responses (customer_id, restaurant_id, score, comment)
  values (v_uid, p_restaurant_id, p_score, nullif(left(trim(coalesce(p_comment, '')), 500), ''));
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.submit_nps(uuid, int, text) from public, anon;
grant execute on function public.submit_nps(uuid, int, text) to authenticated;

-- Painel: NPS = % promotores (9-10) − % detratores (0-6), no período; tendência por mês; comentários.
create or replace function public.nps_summary(p_days int default 90)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_days int := greatest(7, least(coalesce(p_days, 90), 365));
begin
  if v_rid is null then raise exception 'not_restaurant' using errcode = '42501'; end if;
  return (
    with a as (
      select * from public.nps_responses
      where restaurant_id = v_rid and score is not null and created_at >= now() - make_interval(days => v_days)
    )
    select jsonb_build_object(
      'answers', (select count(*) from a),
      'promoters', (select count(*) from a where score >= 9),
      'passives', (select count(*) from a where score between 7 and 8),
      'detractors', (select count(*) from a where score <= 6),
      'nps', (select case when count(*) = 0 then null
                     else round(100.0 * (count(*) filter (where score >= 9) - count(*) filter (where score <= 6)) / count(*)) end from a),
      'skipped', (select count(*) from public.nps_responses where restaurant_id = v_rid and score is null
                    and created_at >= now() - make_interval(days => v_days)),
      'by_month', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'nps', n, 'answers', c) order by m) from (
          select to_char(date_trunc('month', created_at), 'YYYY-MM') as m, count(*) as c,
                 round(100.0 * (count(*) filter (where score >= 9) - count(*) filter (where score <= 6)) / count(*)) as n
          from public.nps_responses where restaurant_id = v_rid and score is not null and created_at >= now() - interval '12 months'
          group by 1) t), '[]'::jsonb),
      'recent', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'score', x.score, 'comment', x.comment,
            'created_at', x.created_at, 'followed_up_at', x.followed_up_at,
            'customer', coalesce(p.full_name, 'Cliente'),
            'phone', case when p.marketing_opt_in then p.phone end)
          order by (x.score <= 6 and x.followed_up_at is null) desc, x.created_at desc)
        from (select * from a order by created_at desc limit 50) x left join public.profiles p on p.id = x.customer_id), '[]'::jsonb)
    )
  );
end $$;
revoke execute on function public.nps_summary(int) from public, anon;
grant execute on function public.nps_summary(int) to authenticated;

create or replace function public.nps_follow_up(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.nps_responses set followed_up_at = now()
  where id = p_id and restaurant_id = public.my_restaurant_id() and followed_up_at is null;
  return found;
end $$;
revoke execute on function public.nps_follow_up(uuid) from public, anon;
grant execute on function public.nps_follow_up(uuid) to authenticated;

-- =====================================================================
-- 4) API e webhooks para parceiros
-- =====================================================================
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  prefix text not null,               -- primeiros caracteres, para o dono reconhecer a chave
  key_hash text not null unique,      -- sha256 em hex; a chave inteira só aparece uma vez
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists idx_api_keys_store on public.api_keys (restaurant_id) where revoked_at is null;

create table if not exists public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  url text not null check (url ~ '^https://[^\s/$.?#].[^\s]*$' and char_length(url) <= 500),
  secret text not null,
  events text[] not null check (events <@ array['stamp.earned', 'reward.redeemed', 'nps.received', 'ping']::text[] and cardinality(events) > 0),
  is_active boolean not null default true,
  failures int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_webhooks_store on public.webhook_endpoints (restaurant_id) where is_active;

create table if not exists public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references public.webhook_endpoints (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  event text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  response_code int,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists idx_wh_due on public.webhook_deliveries (next_attempt_at) where status = 'pending';
create index if not exists idx_wh_store on public.webhook_deliveries (restaurant_id, created_at desc);

create table if not exists public.api_rate (
  key_id uuid not null references public.api_keys (id) on delete cascade,
  minute timestamptz not null,
  hits int not null default 0,
  primary key (key_id, minute)
);

alter table public.api_keys enable row level security;
alter table public.webhook_endpoints enable row level security;
alter table public.webhook_deliveries enable row level security;
alter table public.api_rate enable row level security;
revoke all on public.api_keys, public.webhook_endpoints, public.webhook_deliveries, public.api_rate from anon, authenticated;
-- o painel lê as chaves sem o hash e os webhooks sem o segredo
grant select (id, restaurant_id, name, prefix, created_at, last_used_at, revoked_at) on public.api_keys to authenticated;
grant select (id, restaurant_id, url, events, is_active, failures, created_at) on public.webhook_endpoints to authenticated;
grant select on public.webhook_deliveries to authenticated;
drop policy if exists api_keys_select on public.api_keys;
create policy api_keys_select on public.api_keys for select to authenticated using (restaurant_id = public.my_restaurant_id());
drop policy if exists wh_select on public.webhook_endpoints;
create policy wh_select on public.webhook_endpoints for select to authenticated using (restaurant_id = public.my_restaurant_id());
drop policy if exists whd_select on public.webhook_deliveries;
create policy whd_select on public.webhook_deliveries for select to authenticated using (restaurant_id = public.my_restaurant_id());

create or replace function public.api_hash(p_key text)
returns text language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
$$;
revoke execute on function public.api_hash(text) from public, anon, authenticated;

create or replace function public.require_pro_owner()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id();
begin
  if v_rid is null then raise exception 'not_restaurant' using errcode = '42501'; end if;
  if not public.restaurant_can(v_rid, 'pro') then raise exception 'plan_pro_required' using errcode = 'P0001'; end if;
  return v_rid;
end $$;
revoke execute on function public.require_pro_owner() from public, anon, authenticated;

create or replace function public.create_api_key(p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.require_pro_owner(); v_key text; v_id uuid;
begin
  if (select count(*) from public.api_keys where restaurant_id = v_rid and revoked_at is null) >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many_keys');
  end if;
  v_key := 'stp_live_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.api_keys (restaurant_id, name, prefix, key_hash, created_by)
  values (v_rid, left(coalesce(nullif(trim(p_name), ''), 'Integração'), 60), left(v_key, 13), public.api_hash(v_key), auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'key', v_key);
end $$;
revoke execute on function public.create_api_key(text) from public, anon;
grant execute on function public.create_api_key(text) to authenticated;

create or replace function public.revoke_api_key(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.api_keys set revoked_at = now()
  where id = p_id and restaurant_id = public.my_restaurant_id() and revoked_at is null;
  return found;
end $$;
revoke execute on function public.revoke_api_key(uuid) from public, anon;
grant execute on function public.revoke_api_key(uuid) to authenticated;

create or replace function public.create_webhook(p_url text, p_events text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.require_pro_owner(); v_secret text; v_id uuid;
begin
  if (select count(*) from public.webhook_endpoints where restaurant_id = v_rid) >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many_webhooks');
  end if;
  if p_url is null or p_url !~ '^https://[^\s/$.?#].[^\s]*$' then return jsonb_build_object('ok', false, 'error', 'invalid_url'); end if;
  -- não aceita endereço interno
  if p_url ~* '^https://(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|\[)' then
    return jsonb_build_object('ok', false, 'error', 'invalid_url');
  end if;
  if p_events is null or cardinality(p_events) = 0
     or not (p_events <@ array['stamp.earned', 'reward.redeemed', 'nps.received']::text[]) then
    return jsonb_build_object('ok', false, 'error', 'invalid_events');
  end if;
  v_secret := 'whsec_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.webhook_endpoints (restaurant_id, url, secret, events)
  values (v_rid, p_url, v_secret, (select array_agg(distinct e) from unnest(p_events) e))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'secret', v_secret);
end $$;
revoke execute on function public.create_webhook(text, text[]) from public, anon;
grant execute on function public.create_webhook(text, text[]) to authenticated;

create or replace function public.delete_webhook(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from public.webhook_endpoints where id = p_id and restaurant_id = public.my_restaurant_id();
  return found;
end $$;
revoke execute on function public.delete_webhook(uuid) from public, anon;
grant execute on function public.delete_webhook(uuid) to authenticated;

create or replace function public.set_webhook_active(p_id uuid, p_active boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.webhook_endpoints set is_active = coalesce(p_active, false), failures = case when p_active then 0 else failures end
  where id = p_id and restaurant_id = public.my_restaurant_id();
  return found;
end $$;
revoke execute on function public.set_webhook_active(uuid, boolean) from public, anon;
grant execute on function public.set_webhook_active(uuid, boolean) to authenticated;

-- Fila de eventos: um registro por endpoint ativo que assina o evento.
create or replace function public.enqueue_webhook(p_rid uuid, p_event text, p_data jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  insert into public.webhook_deliveries (endpoint_id, restaurant_id, event, payload)
  select e.id, p_rid, p_event,
         jsonb_build_object('id', gen_random_uuid(), 'event', p_event, 'created_at', now(), 'restaurant_id', p_rid, 'data', p_data)
  from public.webhook_endpoints e
  where e.restaurant_id = p_rid and e.is_active and (p_event = 'ping' or p_event = any(e.events));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke execute on function public.enqueue_webhook(uuid, text, jsonb) from public, anon, authenticated;

create or replace function public.test_webhook(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.require_pro_owner();
begin
  insert into public.webhook_deliveries (endpoint_id, restaurant_id, event, payload)
  select e.id, v_rid, 'ping', jsonb_build_object('id', gen_random_uuid(), 'event', 'ping', 'created_at', now(),
                                                 'restaurant_id', v_rid, 'data', jsonb_build_object('message', 'Teste do Stamply'))
  from public.webhook_endpoints e where e.id = p_id and e.restaurant_id = v_rid;
  return found;
end $$;
revoke execute on function public.test_webhook(uuid) from public, anon;
grant execute on function public.test_webhook(uuid) to authenticated;

create or replace function public.wh_stamp_earned()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'earn' then
    perform public.enqueue_webhook(new.restaurant_id, 'stamp.earned', jsonb_build_object(
      'customer_id', new.customer_id, 'stamps', new.delta, 'balance', new.balance_after,
      'sale_qr_id', new.sale_qr_id,
      'amount', (select amount from public.sale_qr_codes where id = new.sale_qr_id)));
  end if;
  return new;
end $$;
drop trigger if exists trg_wh_stamp_earned on public.stamp_movements;
create trigger trg_wh_stamp_earned after insert on public.stamp_movements
  for each row execute function public.wh_stamp_earned();

create or replace function public.wh_reward_redeemed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'confirmed' and old.status is distinct from 'confirmed' then
    perform public.enqueue_webhook(new.restaurant_id, 'reward.redeemed', jsonb_build_object(
      'customer_id', new.customer_id, 'redemption_id', new.id, 'reward', new.reward_name,
      'stamps_cost', new.stamps_cost, 'code', new.code));
  end if;
  return new;
end $$;
drop trigger if exists trg_wh_reward_redeemed on public.redemptions;
create trigger trg_wh_reward_redeemed after update on public.redemptions
  for each row execute function public.wh_reward_redeemed();

create or replace function public.wh_nps_received()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.score is not null then
    perform public.enqueue_webhook(new.restaurant_id, 'nps.received', jsonb_build_object(
      'customer_id', new.customer_id, 'score', new.score, 'comment', new.comment));
  end if;
  return new;
end $$;
drop trigger if exists trg_wh_nps on public.nps_responses;
create trigger trg_wh_nps after insert on public.nps_responses
  for each row execute function public.wh_nps_received();

-- ---- Funções usadas só pelas Edge Functions (service_role) ----
-- Confere a chave, aplica o limite de 120 chamadas por minuto e devolve a loja.
create or replace function public.api_authenticate(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_k public.api_keys%rowtype; v_hits int; v_min timestamptz := date_trunc('minute', now());
begin
  select * into v_k from public.api_keys where key_hash = public.api_hash(coalesce(p_key, '')) and revoked_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'invalid_key'); end if;
  if not public.restaurant_can(v_k.restaurant_id, 'pro') then return jsonb_build_object('ok', false, 'error', 'plan_pro_required'); end if;
  insert into public.api_rate as r (key_id, minute, hits) values (v_k.id, v_min, 1)
  on conflict (key_id, minute) do update set hits = r.hits + 1 returning hits into v_hits;
  if v_hits > 120 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  update public.api_keys set last_used_at = now() where id = v_k.id and (last_used_at is null or last_used_at < now() - interval '1 minute');
  delete from public.api_rate where minute < now() - interval '1 hour';
  return jsonb_build_object('ok', true, 'restaurant_id', v_k.restaurant_id, 'key_id', v_k.id);
end $$;
revoke execute on function public.api_authenticate(text) from public, anon, authenticated;
grant execute on function public.api_authenticate(text) to service_role;

-- QR de venda pedido pelo PDV: mesmas regras do caixa (1 a 50 selos, vale 1 a 30 minutos).
create or replace function public.api_create_sale_qr(p_rid uuid, p_stamps int, p_ttl_minutes int default 10,
                                                     p_amount numeric default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_prog uuid; v_short text; v_row public.sale_qr_codes%rowtype;
begin
  if p_stamps is null or p_stamps < 1 or p_stamps > 50 then return jsonb_build_object('ok', false, 'error', 'invalid_stamps'); end if;
  if p_ttl_minutes is null or p_ttl_minutes < 1 or p_ttl_minutes > 30 then return jsonb_build_object('ok', false, 'error', 'invalid_ttl'); end if;
  if p_amount is not null and (p_amount < 0 or p_amount > 1000000) then return jsonb_build_object('ok', false, 'error', 'invalid_amount'); end if;
  select lp.id into v_prog from public.loyalty_programs lp
  where lp.brand_id = (select brand_id from public.restaurants where id = p_rid) and lp.is_active and lp.is_default limit 1;
  if v_prog is null then return jsonb_build_object('ok', false, 'error', 'no_program'); end if;
  loop
    v_short := public.gen_short_code(8);
    exit when not exists (select 1 from public.sale_qr_codes where short_code = v_short and status = 'active');
  end loop;
  insert into public.sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, amount, note, expires_at)
  values (p_rid, v_prog, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          v_short, p_stamps, p_amount, left(coalesce(p_note, 'Via API'), 140), now() + make_interval(mins => p_ttl_minutes))
  returning * into v_row;
  return jsonb_build_object('ok', true, 'id', v_row.id, 'token', v_row.token, 'short_code', v_row.short_code,
                            'stamps', v_row.stamps, 'expires_at', v_row.expires_at);
end $$;
revoke execute on function public.api_create_sale_qr(uuid, int, int, numeric, text) from public, anon, authenticated;
grant execute on function public.api_create_sale_qr(uuid, int, int, numeric, text) to service_role;

-- Clientes da loja para o sistema do parceiro. Contato só de quem aceitou (LGPD), como nas campanhas.
create or replace function public.api_customers(p_rid uuid, p_updated_since timestamptz default null, p_limit int default 100, p_offset int default 0)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'updated_at'), '[]'::jsonb) from (
    select jsonb_build_object('customer_id', b.customer_id, 'name', coalesce(p.full_name, 'Cliente'),
             'email', case when p.marketing_opt_in then u.email::text end,
             'phone', case when p.marketing_opt_in then p.phone end,
             'balance', b.balance, 'lifetime_earned', b.lifetime_earned, 'visits', b.visits,
             'first_visit_at', b.first_visit_at, 'last_visit_at', b.last_visit_at, 'updated_at', b.updated_at) as x
    from public.stamp_balances b
    left join public.profiles p on p.id = b.customer_id
    left join auth.users u on u.id = b.customer_id
    where b.restaurant_id = p_rid and (p_updated_since is null or b.updated_at > p_updated_since)
    order by b.updated_at
    limit greatest(1, least(coalesce(p_limit, 100), 500)) offset greatest(0, coalesce(p_offset, 0))
  ) t
$$;
revoke execute on function public.api_customers(uuid, timestamptz, int, int) from public, anon, authenticated;
grant execute on function public.api_customers(uuid, timestamptz, int, int) to service_role;

-- Entregas: o despachante pega as vencidas (trava para não enviar duas vezes) e registra o resultado.
create or replace function public.webhooks_take(p_limit int default 50)
returns table (id uuid, url text, secret text, payload jsonb, attempts int)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select d.id from public.webhook_deliveries d
    where d.status = 'pending' and d.next_attempt_at <= now()
    order by d.next_attempt_at limit greatest(1, least(coalesce(p_limit, 50), 200))
    for update skip locked
  ), upd as (
    update public.webhook_deliveries d set attempts = d.attempts + 1, next_attempt_at = now() + interval '5 minutes'
    from due where d.id = due.id
    returning d.id, d.endpoint_id, d.payload, d.attempts
  )
  select u.id, e.url, e.secret, u.payload, u.attempts from upd u join public.webhook_endpoints e on e.id = u.endpoint_id;
end $$;
revoke execute on function public.webhooks_take(int) from public, anon, authenticated;
grant execute on function public.webhooks_take(int) to service_role;

-- Nova tentativa em 1, 5, 30 min, 2 h e 12 h; depois de 6 tentativas desiste.
-- 20 falhas seguidas desligam o endpoint (o dono religa no painel).
create or replace function public.webhook_result(p_id uuid, p_ok boolean, p_code int, p_error text)
returns void language plpgsql security definer set search_path = public as $$
declare v_d public.webhook_deliveries%rowtype;
begin
  select * into v_d from public.webhook_deliveries where id = p_id;
  if not found then return; end if;
  if p_ok then
    update public.webhook_deliveries set status = 'sent', sent_at = now(), response_code = p_code, last_error = null where id = p_id;
    update public.webhook_endpoints set failures = 0 where id = v_d.endpoint_id;
  else
    update public.webhook_deliveries set
      status = case when v_d.attempts >= 6 then 'failed' else 'pending' end,
      response_code = p_code, last_error = left(p_error, 300),
      next_attempt_at = now() + (array[interval '1 minute', interval '5 minutes', interval '30 minutes',
                                       interval '2 hours', interval '12 hours', interval '12 hours'])[least(greatest(v_d.attempts, 1), 6)]
    where id = p_id;
    update public.webhook_endpoints set failures = failures + 1, is_active = (failures + 1) < 20 where id = v_d.endpoint_id;
  end if;
  delete from public.webhook_deliveries where created_at < now() - interval '30 days' and status <> 'pending';
end $$;
revoke execute on function public.webhook_result(uuid, boolean, int, text) from public, anon, authenticated;
grant execute on function public.webhook_result(uuid, boolean, int, text) to service_role;

notify pgrst, 'reload schema';
