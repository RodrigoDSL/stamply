-- Equipe: nome dos funcionários, PIN no balcão e atividade por pessoa.
-- Só acrescenta: nenhum selo, resgate, cliente ou funcionário existente muda.

-- ---------- Nome na equipe com login próprio --------------------------
alter table public.restaurant_staff add column if not exists name text;
alter table public.restaurant_staff drop constraint if exists restaurant_staff_name_check;
alter table public.restaurant_staff add constraint restaurant_staff_name_check check (name is null or char_length(trim(name)) between 1 and 60);
grant update (name) on public.restaurant_staff to authenticated; -- a RLS já limita ao dono

-- ---------- Pessoas do balcão (nome + PIN, sem e-mail) ----------------
create table if not exists public.counter_people (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  pin_salt uuid not null default gen_random_uuid(),
  pin_hash text not null,
  fails int not null default 0,
  locked_until timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz -- removido continua existindo para o histórico manter o nome
);
create unique index if not exists counter_people_name on public.counter_people (restaurant_id, lower(name)) where removed_at is null;

create table if not exists public.counter_sessions (
  token_hash text primary key,
  person_id uuid not null references public.counter_people (id) on delete cascade,
  opened_by uuid not null references auth.users (id) on delete cascade, -- a conta aberta no aparelho
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);
create index if not exists counter_sessions_person on public.counter_sessions (person_id);

-- sem acesso direto: só pelas funções abaixo
alter table public.counter_people enable row level security;
alter table public.counter_sessions enable row level security;
revoke all on public.counter_people, public.counter_sessions from anon, authenticated;

-- ---------- Quem atendeu ----------------------------------------------
alter table public.sale_qr_codes add column if not exists counter_person_id uuid references public.counter_people (id) on delete set null;
alter table public.redemptions add column if not exists counter_person_id uuid references public.counter_people (id) on delete set null;
alter table public.campaign_vouchers add column if not exists counter_person_id uuid references public.counter_people (id) on delete set null;
alter table public.card_reads add column if not exists counter_person_id uuid references public.counter_people (id) on delete set null;
alter table public.fraud_alerts add column if not exists counter_person_id uuid references public.counter_people (id) on delete set null;

-- Pessoa identificada neste aparelho (cabeçalho x-counter-token). Sem cabeçalho: nulo.
-- Cabeçalho vencido ou de quem foi removido: erro, para nada sair no nome errado.
create or replace function public.current_counter_person()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_token text; v_id uuid;
begin
  v_token := nullif(nullif(current_setting('request.headers', true), '')::json ->> 'x-counter-token', '');
  if v_token is null then return null; end if;
  select p.id into v_id from public.counter_sessions s join public.counter_people p on p.id = s.person_id
  where s.token_hash = encode(sha256(convert_to(v_token, 'UTF8')), 'hex') and s.opened_by = auth.uid()
    and s.expires_at > now() and p.removed_at is null and p.restaurant_id = public.my_cashier_restaurant_id();
  if v_id is null then raise exception 'counter_session_ended' using errcode = 'P0001'; end if;
  return v_id;
end $$;

create or replace function public.set_counter_person()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.counter_person_id := public.current_counter_person();
  return new;
end $$;

drop trigger if exists trg_counter_person on public.sale_qr_codes;
create trigger trg_counter_person before insert on public.sale_qr_codes
  for each row execute function public.set_counter_person();
drop trigger if exists trg_counter_person on public.card_reads;
create trigger trg_counter_person before insert on public.card_reads
  for each row execute function public.set_counter_person();
drop trigger if exists trg_counter_person on public.redemptions;
create trigger trg_counter_person before update of status on public.redemptions
  for each row when (new.status = 'confirmed' and old.status is distinct from new.status) execute function public.set_counter_person();
drop trigger if exists trg_counter_person on public.campaign_vouchers;
create trigger trg_counter_person before update of status on public.campaign_vouchers
  for each row when (new.status = 'used' and old.status is distinct from new.status) execute function public.set_counter_person();

-- ---------- Dono: cadastrar, trocar o PIN, remover --------------------
-- p_id nulo = pessoa nova. p_pin nulo na edição = mantém o PIN.
create or replace function public.save_counter_person(p_id uuid, p_name text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_owned_restaurant_id();
  v_name text := trim(coalesce(p_name, ''));
  v_salt uuid := gen_random_uuid();
  v_id uuid;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_owner'); end if;
  if char_length(v_name) not between 1 and 40 then return jsonb_build_object('ok', false, 'error', 'invalid_name'); end if;
  if p_pin is null and p_id is null or p_pin is not null and p_pin !~ '^[0-9]{4}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;
  if p_pin is not null and (p_pin ~ '^(.)\1{3}$' or p_pin in ('1234', '4321', '0123')) then
    return jsonb_build_object('ok', false, 'error', 'weak_pin');
  end if;
  if exists (select 1 from public.counter_people where restaurant_id = v_rid and removed_at is null
             and lower(name) = lower(v_name) and id is distinct from p_id) then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end if;

  if p_id is null then
    perform pg_advisory_xact_lock(hashtextextended('counter_people' || v_rid::text, 0));
    if (select count(*) from public.counter_people where restaurant_id = v_rid and removed_at is null) >= 30 then
      return jsonb_build_object('ok', false, 'error', 'people_limit');
    end if;
    insert into public.counter_people (restaurant_id, name, pin_salt, pin_hash, created_by)
    values (v_rid, v_name, v_salt, encode(sha256(convert_to(v_salt::text || p_pin, 'UTF8')), 'hex'), auth.uid())
    returning id into v_id;
  else
    update public.counter_people set name = v_name,
      pin_salt = case when p_pin is null then pin_salt else v_salt end,
      pin_hash = case when p_pin is null then pin_hash else encode(sha256(convert_to(v_salt::text || p_pin, 'UTF8')), 'hex') end,
      fails = case when p_pin is null then fails else 0 end,
      locked_until = case when p_pin is null then locked_until end
    where id = p_id and restaurant_id = v_rid and removed_at is null returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    -- PIN novo: quem estava com o antigo precisa entrar de novo
    if p_pin is not null then delete from public.counter_sessions where person_id = v_id; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.remove_counter_person(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.counter_people set removed_at = now()
  where id = p_id and restaurant_id = public.my_owned_restaurant_id() and removed_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  delete from public.counter_sessions where person_id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- Balcão: escolher o nome e digitar o PIN -------------------
create or replace function public.counter_people_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'locked', coalesce(locked_until > now(), false)) order by lower(name)), '[]'::jsonb)
  from public.counter_people where restaurant_id = public.my_cashier_restaurant_id() and removed_at is null
$$;

create or replace function public.counter_login(p_person uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_p public.counter_people%rowtype;
  v_token text;
begin
  select * into v_p from public.counter_people
  where id = p_person and restaurant_id = public.my_cashier_restaurant_id() and removed_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_p.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'pin_locked', 'locked_until', v_p.locked_until);
  end if;
  if v_p.pin_hash is distinct from encode(sha256(convert_to(v_p.pin_salt::text || coalesce(p_pin, ''), 'UTF8')), 'hex') then
    if v_p.fails + 1 >= 5 then
      update public.counter_people set fails = 0, locked_until = now() + interval '15 minutes' where id = v_p.id;
      return jsonb_build_object('ok', false, 'error', 'pin_locked', 'locked_until', now() + interval '15 minutes');
    end if;
    update public.counter_people set fails = fails + 1 where id = v_p.id;
    return jsonb_build_object('ok', false, 'error', 'wrong_pin', 'left', 4 - v_p.fails);
  end if;

  update public.counter_people set fails = 0, locked_until = null where id = v_p.id;
  delete from public.counter_sessions where expires_at < now();
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.counter_sessions (token_hash, person_id, opened_by)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_p.id, auth.uid());
  return jsonb_build_object('ok', true, 'token', v_token, 'id', v_p.id, 'name', v_p.name, 'expires_at', now() + interval '12 hours');
end $$;

create or replace function public.counter_logout(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.counter_sessions
  where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') and opened_by = auth.uid()
$$;

-- ---------- Atividade por pessoa e por dia (dono e gerente) -----------
create or replace function public.team_activity(p_days int default 7)
returns jsonb language sql stable security definer set search_path = public as $$
  with loja as (
    select r.id, r.owner_id, coalesce(r.timezone, 'America/Sao_Paulo') as tz,
      (((now() at time zone coalesce(r.timezone, 'America/Sao_Paulo'))::date - greatest(1, least(coalesce(p_days, 7), 90)) + 1)::timestamp
        at time zone coalesce(r.timezone, 'America/Sao_Paulo')) as since
    from public.restaurants r where r.id = public.my_restaurant_id()
  ), ev as (
    select q.counter_person_id as pid, q.created_by as uid, q.used_at as at, q.stamps, 1 as sales, 0 as rewards
    from public.sale_qr_codes q join loja l on l.id = q.restaurant_id where q.status = 'used' and q.used_at >= l.since
    union all
    select d.counter_person_id, d.confirmed_by, d.confirmed_at, 0, 0, 1
    from public.redemptions d join loja l on l.id = d.restaurant_id where d.status = 'confirmed' and d.confirmed_at >= l.since
    union all
    select v.counter_person_id, v.confirmed_by, v.used_at, 0, 0, 1
    from public.campaign_vouchers v join loja l on l.id = v.restaurant_id where v.status = 'used' and v.used_at >= l.since
  ), dia as (
    select ev.pid, case when ev.pid is null then ev.uid end as uid, (ev.at at time zone l.tz)::date as day,
      sum(ev.stamps) as stamps, sum(ev.sales) as sales, sum(ev.rewards) as rewards
    from ev cross join loja l group by 1, 2, 3
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'key', coalesce(d.pid::text, d.uid::text, 'sistema'), 'day', d.day, 'stamps', d.stamps, 'sales', d.sales, 'rewards', d.rewards,
      'name', case when d.pid is not null then (select cp.name from public.counter_people cp where cp.id = d.pid)
                   when d.uid is null then 'Integração'
                   when d.uid = l.owner_id then 'Dono'
                   else coalesce((select coalesce(s.name, s.email) from public.restaurant_staff s
                                  where s.user_id = d.uid and s.restaurant_id = l.id order by s.created_at desc limit 1), 'Outra conta') end,
      'alerts', (select count(*) from public.fraud_alerts a where a.restaurant_id = l.id and a.day = d.day and a.resolved_at is null
                 and case when d.pid is not null then a.counter_person_id = d.pid else a.counter_person_id is null and a.staff_id = d.uid end)
    ) order by d.day desc, d.stamps desc), '[]'::jsonb)
  from dia d cross join loja l
$$;

-- ---------- Alertas e leituras passam a mostrar a pessoa do PIN -------
-- (iguais às versões atuais, trocando só quem é identificado)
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
  insert into public.fraud_alerts (restaurant_id, kind, day, staff_id, counter_person_id, subject_key, severity, detail)
  select p_rid, 'staff_volume', p_day, t.created_by, t.counter_person_id, coalesce(t.counter_person_id, t.created_by)::text,
         case when t.stamps >= 6 * greatest(t.avg14, 1) then 'high' else 'medium' end,
         jsonb_build_object('stamps', t.stamps, 'avg_14d', round(t.avg14, 1))
  from (
    select q.created_by, q.counter_person_id, sum(q.stamps) filter (where q.used_at >= v_from) as stamps,
           coalesce(sum(q.stamps) filter (where q.used_at < v_from), 0) / 14.0 as avg14
    from public.sale_qr_codes q
    where q.restaurant_id = p_rid and q.status = 'used' and q.created_by is not null
      and q.used_at >= v_from - interval '14 days' and q.used_at < v_to
    group by q.created_by, q.counter_person_id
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
  insert into public.fraud_alerts (restaurant_id, kind, day, staff_id, counter_person_id, customer_id, subject_key, severity, detail)
  select p_rid, 'staff_favorite', p_day, q.created_by, q.counter_person_id, q.used_by, coalesce(q.counter_person_id, q.created_by)::text || ':' || q.used_by::text, 'medium',
         jsonb_build_object('times_7d', count(*))
  from public.sale_qr_codes q
  where q.restaurant_id = p_rid and q.status = 'used' and q.created_by is not null and q.created_by <> q.used_by
    and q.used_at >= v_to - interval '7 days' and q.used_at < v_to
  group by q.created_by, q.counter_person_id, q.used_by having count(*) >= 6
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

create or replace function public.fraud_alerts_list(p_open_only boolean default true)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'day', a.day, 'severity', a.severity, 'detail', a.detail,
      'created_at', a.created_at, 'resolved_at', a.resolved_at, 'resolution', a.resolution,
      'staff', coalesce((select cp.name from public.counter_people cp where cp.id = a.counter_person_id),
                        (select coalesce(s.name, s.email) from public.restaurant_staff s where s.user_id = a.staff_id and s.restaurant_id = a.restaurant_id limit 1),
                        case when a.staff_id = r.owner_id then 'Dono' end),
      'customer', (select p.full_name from public.profiles p where p.id = a.customer_id)
    ) order by a.resolved_at nulls first, a.created_at desc), '[]'::jsonb)
  from public.fraud_alerts a join public.restaurants r on r.id = a.restaurant_id
  where a.restaurant_id = public.my_restaurant_id()
    and (not p_open_only or a.resolved_at is null)
    and a.created_at >= now() - interval '90 days'
$$;

create or replace function public.card_reads_list(p_limit int default 200)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select c.id, c.created_at, c.action, c.source, c.result, c.stamps,
      (select p.full_name from public.profiles p where p.id = c.customer_id) as customer,
      coalesce((select cp.name from public.counter_people cp where cp.id = c.counter_person_id),
               (select coalesce(s.name, s.email) from public.restaurant_staff s where s.user_id = c.staff_id and s.restaurant_id = c.restaurant_id limit 1),
               case when c.staff_id = r.owner_id then 'Dono' end) as staff
    from public.card_reads c join public.restaurants r on r.id = c.restaurant_id
    where c.restaurant_id = public.my_restaurant_id() and c.created_at >= now() - interval '90 days'
    order by c.created_at desc limit greatest(1, least(coalesce(p_limit, 200), 500))) x
$$;

revoke execute on function public.current_counter_person(), public.set_counter_person() from public, anon, authenticated;
revoke execute on function public.save_counter_person(uuid, text, text), public.remove_counter_person(uuid), public.counter_people_list(),
  public.counter_login(uuid, text), public.counter_logout(text), public.team_activity(int) from public, anon;
grant execute on function public.save_counter_person(uuid, text, text), public.remove_counter_person(uuid), public.counter_people_list(),
  public.counter_login(uuid, text), public.counter_logout(text), public.team_activity(int) to authenticated;
revoke execute on function public.scan_fraud(uuid, date) from public, anon, authenticated;
revoke execute on function public.fraud_alerts_list(boolean), public.card_reads_list(int) from public, anon;

notify pgrst, 'reload schema';
