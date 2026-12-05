-- =====================================================================
-- Stamply · esquema inicial
-- Fidelidade digital para restaurantes e cafés
--
-- Princípios:
--  * Papéis (cliente / restaurante) ficam em public.user_roles, que
--    nenhum usuário pode escrever. Toda checagem usa has_role().
--  * Saldo de selos só muda dentro de funções SECURITY DEFINER com
--    bloqueio de linha (FOR UPDATE), nunca por escrita direta.
--  * Cada selo ganho ou gasto vira uma linha em stamp_movements com
--    data e hora (relatórios de horários de movimento).
--  * RLS: cada restaurante vê só os próprios dados; cada cliente, só
--    os seus.
-- =====================================================================

-- ---------- Tipos ----------------------------------------------------
do $$ begin
  create type public.app_role as enum ('customer', 'restaurant', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.sale_qr_status as enum ('active', 'used', 'expired', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.redemption_status as enum ('pending', 'confirmed', 'expired', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.movement_kind as enum ('earn', 'redeem', 'adjust');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_channel as enum ('push', 'whatsapp', 'email');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_status as enum ('draft', 'scheduled', 'sent', 'archived');
exception when duplicate_object then null; end $$;

-- ---------- Utilitários ----------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Código curto legível (sem 0/O/1/I), gerado a partir de bytes aleatórios
create or replace function public.gen_short_code(p_len int)
returns text language plpgsql volatile as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  bytes bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  out text := '';
begin
  for i in 0 .. least(p_len, 32) - 1 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return out;
end $$;

-- ---------- Perfis e papéis ------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_url text,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role::text from public.user_roles
  where user_id = auth.uid() and role in ('restaurant', 'customer')
  order by case role when 'restaurant' then 0 else 1 end
  limit 1
$$;

-- ---------- Restaurantes e programa ----------------------------------
create table if not exists public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique,
  category text not null default 'Restaurante',
  description text,
  address text,
  city text,
  phone text,
  instagram text,
  brand_color text not null default '#FF7A00',
  opening_hours text,
  timezone text not null default 'America/Sao_Paulo',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.loyalty_programs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null default 'Programa Principal',
  description text,
  stamps_required int not null default 10 check (stamps_required between 1 and 100),
  stamp_label text not null default 'selo',
  is_default boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists loyalty_programs_one_default
  on public.loyalty_programs (restaurant_id) where is_default;

create table if not exists public.rewards (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  program_id uuid not null references public.loyalty_programs (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text,
  stamps_cost int not null check (stamps_cost between 1 and 500),
  stock int check (stock is null or stock >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- QR de venda ----------------------------------------------
create table if not exists public.sale_qr_codes (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  program_id uuid not null references public.loyalty_programs (id) on delete cascade,
  token text not null unique,
  short_code text not null,
  stamps int not null check (stamps between 1 and 50),
  amount numeric(10, 2),
  note text,
  status public.sale_qr_status not null default 'active',
  expires_at timestamptz not null,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  used_by uuid references auth.users (id)
);
create unique index if not exists sale_qr_short_active
  on public.sale_qr_codes (short_code) where status = 'active';

-- ---------- Selos (saldo) e movimentações -----------------------------
create table if not exists public.stamp_balances (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  program_id uuid not null references public.loyalty_programs (id) on delete cascade,
  balance int not null default 0 check (balance >= 0),
  lifetime_earned int not null default 0,
  lifetime_spent int not null default 0,
  visits int not null default 0,
  first_visit_at timestamptz,
  last_visit_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (customer_id, program_id)
);

create table if not exists public.redemptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  program_id uuid not null references public.loyalty_programs (id) on delete cascade,
  reward_id uuid references public.rewards (id) on delete set null,
  reward_name text not null,
  stamps_cost int not null check (stamps_cost > 0),
  code text not null,
  token uuid not null default gen_random_uuid() unique,
  status public.redemption_status not null default 'pending',
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create unique index if not exists redemptions_code_pending
  on public.redemptions (code) where status = 'pending';

create table if not exists public.stamp_movements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  program_id uuid not null references public.loyalty_programs (id) on delete cascade,
  kind public.movement_kind not null,
  delta int not null check (delta <> 0),
  balance_after int not null,
  sale_qr_id uuid references public.sale_qr_codes (id) on delete set null,
  redemption_id uuid references public.redemptions (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

-- ---------- Campanhas, objetivos, IA, notificações -------------------
create table if not exists public.loyalty_goals (
  restaurant_id uuid primary key references public.restaurants (id) on delete cascade,
  main_objective text not null default '',
  target_audience text,
  monthly_active_goal int check (monthly_active_goal is null or monthly_active_goal >= 0),
  return_rate_goal numeric(5, 2) check (return_rate_goal is null or return_rate_goal between 0 and 100),
  avg_ticket numeric(10, 2) check (avg_ticket is null or avg_ticket >= 0),
  notes text,
  updated_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 100),
  channel public.campaign_channel not null default 'push',
  audience text not null default 'all'
    check (audience in ('all', 'inactive_30', 'near_reward', 'new_30', 'frequent')),
  message text not null check (char_length(message) between 2 and 1000),
  mechanics text,
  duration_days int check (duration_days is null or duration_days between 1 and 365),
  expected_impact text,
  kpis text[],
  status public.campaign_status not null default 'draft',
  scheduled_at timestamptz,
  sent_at timestamptz,
  recipients_count int not null default 0,
  source text not null default 'manual' check (source in ('manual', 'ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campaign_recommendations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  goals jsonb not null,
  metrics jsonb not null,
  suggestions jsonb not null,
  model text,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- Índices ---------------------------------------------------
create index if not exists idx_mov_restaurant_time on public.stamp_movements (restaurant_id, created_at desc);
create index if not exists idx_mov_customer_time on public.stamp_movements (customer_id, created_at desc);
create index if not exists idx_mov_redemption on public.stamp_movements (redemption_id);
create index if not exists idx_bal_restaurant on public.stamp_balances (restaurant_id);
create index if not exists idx_red_restaurant_time on public.redemptions (restaurant_id, created_at desc);
create index if not exists idx_red_customer on public.redemptions (customer_id, created_at desc);
create index if not exists idx_qr_restaurant_time on public.sale_qr_codes (restaurant_id, created_at desc);
create index if not exists idx_rewards_program on public.rewards (program_id);
create index if not exists idx_notif_customer on public.notifications (customer_id, created_at desc);

-- ---------- Triggers updated_at --------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','restaurants','loyalty_programs','rewards','campaigns','loyalty_goals'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- Restaurante do usuário atual ------------------------------
create or replace function public.my_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select r.id from public.restaurants r
  where r.owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant')
  limit 1
$$;

-- ---------- Cadastro: cria perfil, papel e (se for o caso) restaurante -
-- O tipo de conta vem dos metadados do cadastro e é lido UMA única vez,
-- no momento em que a conta nasce. Depois disso o papel só existe em
-- user_roles, que o usuário não pode alterar; editar os próprios
-- metadados mais tarde não muda o papel.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type text := coalesce(v_meta ->> 'account_type', 'customer');
  v_name text := left(coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 80);
  v_rest_name text;
  v_rest_id uuid;
  v_prog_id uuid;
  v_slug text;
begin
  insert into public.profiles (id, full_name, phone, marketing_opt_in)
  values (new.id, v_name, nullif(trim(v_meta ->> 'phone'), ''),
          coalesce((v_meta ->> 'marketing_opt_in')::boolean, false))
  on conflict (id) do nothing;

  if v_type = 'restaurant' then
    insert into public.user_roles (user_id, role) values (new.id, 'restaurant') on conflict do nothing;

    v_rest_name := left(coalesce(nullif(trim(v_meta ->> 'restaurant_name'), ''), 'Meu restaurante'), 80);
    v_slug := trim(both '-' from regexp_replace(lower(translate(v_rest_name,
                'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g'));
    v_slug := left(coalesce(nullif(v_slug, ''), 'loja'), 50) || '-' || lower(public.gen_short_code(4));

    insert into public.restaurants (owner_id, name, slug, category, city, phone)
    values (new.id, v_rest_name, v_slug,
            coalesce(nullif(trim(v_meta ->> 'category'), ''), 'Restaurante'),
            nullif(trim(v_meta ->> 'city'), ''),
            nullif(trim(v_meta ->> 'phone'), ''))
    returning id into v_rest_id;

    insert into public.loyalty_programs (restaurant_id, name, stamps_required)
    values (v_rest_id, 'Programa Principal', 10)
    returning id into v_prog_id;

    insert into public.loyalty_goals (restaurant_id) values (v_rest_id);
  else
    insert into public.user_roles (user_id, role) values (new.id, 'customer') on conflict do nothing;
  end if;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================================
-- Funções de negócio (RPC)
-- Erros de regra voltam como {"ok": false, "error": "<codigo>"} para o
-- app mostrar mensagens diferentes; nada fica pela metade.
-- =====================================================================

-- ---------- Restaurante cria QR de venda ------------------------------
create or replace function public.create_sale_qr(
  p_stamps int,
  p_ttl_minutes int default 5,
  p_note text default null,
  p_amount numeric default null,
  p_program_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_restaurant_id();
  v_prog uuid;
  v_short text;
  v_row public.sale_qr_codes%rowtype;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if p_stamps is null or p_stamps < 1 or p_stamps > 50 then
    return jsonb_build_object('ok', false, 'error', 'invalid_stamps');
  end if;
  if p_ttl_minutes is null or p_ttl_minutes < 1 or p_ttl_minutes > 30 then
    return jsonb_build_object('ok', false, 'error', 'invalid_ttl');
  end if;

  select id into v_prog from public.loyalty_programs
  where restaurant_id = v_rid and is_active
    and (case when p_program_id is null then is_default else id = p_program_id end)
  limit 1;
  if v_prog is null then return jsonb_build_object('ok', false, 'error', 'no_program'); end if;

  -- código curto único entre os QR ativos
  loop
    v_short := public.gen_short_code(8);
    exit when not exists (select 1 from public.sale_qr_codes where short_code = v_short and status = 'active');
  end loop;

  insert into public.sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, amount, note, expires_at, created_by)
  values (v_rid, v_prog, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          v_short, p_stamps, p_amount, left(p_note, 140), now() + make_interval(mins => p_ttl_minutes), auth.uid())
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'token', v_row.token, 'short_code', v_row.short_code,
                            'stamps', v_row.stamps, 'expires_at', v_row.expires_at, 'created_at', v_row.created_at);
end $$;

create or replace function public.cancel_sale_qr(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_n int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  update public.sale_qr_codes set status = 'cancelled'
  where id = p_id and restaurant_id = v_rid and status = 'active';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', v_n = 1);
end $$;

-- ---------- Cliente lê o QR de venda (atômico) -------------------------
create or replace function public.claim_sale_qr(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text := trim(coalesce(p_code, ''));
  v_qr public.sale_qr_codes%rowtype;
  v_rest public.restaurants%rowtype;
  v_prog public.loyalty_programs%rowtype;
  v_new int;
  v_old int;
  v_unlocked jsonb;
  v_available jsonb;
  v_next jsonb;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if not public.has_role(v_uid, 'customer') then
    return jsonb_build_object('ok', false, 'error', 'not_customer');
  end if;

  -- aceita a URL completa do QR ou só o código
  if v_code ~ '[?&]c=' then
    v_code := substring(v_code from '[?&]c=([^&#]+)');
  end if;
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select * into v_qr from public.sale_qr_codes
  where token = v_code or short_code = upper(v_code)
  -- prioriza o QR ativo; sem isso, um código já usado vira 'não encontrado' em vez de 'já utilizado'
  order by (status = 'active') desc, created_at desc
  limit 1
  for update;

  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_qr.status = 'used' then
    return jsonb_build_object('ok', false, 'error', 'already_used', 'used_at', v_qr.used_at,
                              'used_by_you', v_qr.used_by = v_uid);
  end if;
  if v_qr.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'inactive'); end if;
  if v_qr.status = 'expired' or v_qr.expires_at <= now() then
    update public.sale_qr_codes set status = 'expired' where id = v_qr.id and status = 'active';
    return jsonb_build_object('ok', false, 'error', 'expired', 'expired_at', v_qr.expires_at);
  end if;

  select * into v_rest from public.restaurants where id = v_qr.restaurant_id;
  select * into v_prog from public.loyalty_programs where id = v_qr.program_id;
  if not v_rest.is_active or not v_prog.is_active then
    return jsonb_build_object('ok', false, 'error', 'inactive');
  end if;

  update public.sale_qr_codes set status = 'used', used_at = now(), used_by = v_uid where id = v_qr.id;

  insert into public.stamp_balances as b
    (customer_id, restaurant_id, program_id, balance, lifetime_earned, visits, first_visit_at, last_visit_at)
  values (v_uid, v_qr.restaurant_id, v_qr.program_id, v_qr.stamps, v_qr.stamps, 1, now(), now())
  on conflict (customer_id, program_id) do update
    set balance = b.balance + excluded.balance,
        lifetime_earned = b.lifetime_earned + excluded.lifetime_earned,
        visits = b.visits + 1,
        last_visit_at = now(),
        updated_at = now()
  returning balance into v_new;

  v_old := v_new - v_qr.stamps;

  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, sale_qr_id)
  values (v_uid, v_qr.restaurant_id, v_qr.program_id, 'earn', v_qr.stamps, v_new, v_qr.id);

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'stamps_cost', stamps_cost) order by stamps_cost), '[]')
    into v_unlocked
  from public.rewards
  where program_id = v_qr.program_id and is_active and (stock is null or stock > 0)
    and stamps_cost > v_old and stamps_cost <= v_new;

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'stamps_cost', stamps_cost) order by stamps_cost), '[]')
    into v_available
  from public.rewards
  where program_id = v_qr.program_id and is_active and (stock is null or stock > 0) and stamps_cost <= v_new;

  select jsonb_build_object('id', id, 'name', name, 'stamps_cost', stamps_cost, 'missing', stamps_cost - v_new)
    into v_next
  from public.rewards
  where program_id = v_qr.program_id and is_active and (stock is null or stock > 0) and stamps_cost > v_new
  order by stamps_cost limit 1;

  return jsonb_build_object(
    'ok', true,
    'stamps_added', v_qr.stamps,
    'balance', v_new,
    'stamps_required', v_prog.stamps_required,
    'restaurant', jsonb_build_object('id', v_rest.id, 'name', v_rest.name, 'brand_color', v_rest.brand_color),
    'program', jsonb_build_object('id', v_prog.id, 'name', v_prog.name),
    'reward_unlocked', jsonb_array_length(v_unlocked) > 0,
    'unlocked_rewards', v_unlocked,
    'available_rewards', v_available,
    'next_reward', v_next
  );
end $$;

-- ---------- Cliente pede um resgate (QR 15 min, uso único) ------------
create or replace function public.create_redemption(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rw public.rewards%rowtype;
  v_bal int;
  v_code text;
  v_row public.redemptions%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if not public.has_role(v_uid, 'customer') then return jsonb_build_object('ok', false, 'error', 'not_customer'); end if;

  select * into v_rw from public.rewards where id = p_reward_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not v_rw.is_active or (v_rw.stock is not null and v_rw.stock <= 0)
     or not exists (select 1 from public.restaurants where id = v_rw.restaurant_id and is_active) then
    return jsonb_build_object('ok', false, 'error', 'inactive');
  end if;

  select balance into v_bal from public.stamp_balances where customer_id = v_uid and program_id = v_rw.program_id;
  if coalesce(v_bal, 0) < v_rw.stamps_cost then
    return jsonb_build_object('ok', false, 'error', 'insufficient_stamps',
                              'balance', coalesce(v_bal, 0), 'missing', v_rw.stamps_cost - coalesce(v_bal, 0));
  end if;

  -- um resgate pendente por vez para a mesma recompensa
  update public.redemptions set status = 'cancelled'
  where customer_id = v_uid and reward_id = v_rw.id and status = 'pending';
  update public.redemptions set status = 'expired'
  where customer_id = v_uid and status = 'pending' and expires_at <= now();

  loop
    v_code := public.gen_short_code(6);
    exit when not exists (select 1 from public.redemptions where code = v_code and status = 'pending');
  end loop;

  insert into public.redemptions (customer_id, restaurant_id, program_id, reward_id, reward_name, stamps_cost, code, expires_at)
  values (v_uid, v_rw.restaurant_id, v_rw.program_id, v_rw.id, v_rw.name, v_rw.stamps_cost, v_code, now() + interval '15 minutes')
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'code', v_row.code, 'token', v_row.token,
                            'expires_at', v_row.expires_at, 'reward_name', v_row.reward_name,
                            'stamps_cost', v_row.stamps_cost, 'balance', v_bal);
end $$;

create or replace function public.cancel_redemption(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update public.redemptions set status = 'cancelled'
  where id = p_id and customer_id = auth.uid() and status = 'pending';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', v_n = 1);
end $$;

-- ---------- Restaurante confirma o resgate (desconta uma vez só) -------
create or replace function public.confirm_redemption(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_restaurant_id();
  v_code text := trim(coalesce(p_code, ''));
  v_red public.redemptions%rowtype;
  v_bal public.stamp_balances%rowtype;
  v_stock int;
  v_new int;
  v_name text;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;

  -- aceita a URL do QR (…/r/<token>) ou o código digitado
  if v_code ~ '/r/' then v_code := substring(v_code from '/r/([^/?#]+)'); end if;
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select * into v_red from public.redemptions
  where restaurant_id = v_rid
    and (code = upper(v_code) or token::text = lower(v_code))
  order by (status = 'pending') desc, created_at desc
  limit 1
  for update;

  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_red.status = 'confirmed' then
    return jsonb_build_object('ok', false, 'error', 'already_used', 'confirmed_at', v_red.confirmed_at);
  end if;
  if v_red.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'inactive'); end if;
  if v_red.status = 'expired' or v_red.expires_at <= now() then
    update public.redemptions set status = 'expired' where id = v_red.id and status = 'pending';
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  select * into v_bal from public.stamp_balances
  where customer_id = v_red.customer_id and program_id = v_red.program_id
  for update;

  if not found or v_bal.balance < v_red.stamps_cost then
    return jsonb_build_object('ok', false, 'error', 'insufficient_stamps',
                              'balance', coalesce(v_bal.balance, 0), 'missing', v_red.stamps_cost - coalesce(v_bal.balance, 0));
  end if;

  if v_red.reward_id is not null then
    select stock into v_stock from public.rewards where id = v_red.reward_id for update;
    if v_stock is not null and v_stock <= 0 then
      return jsonb_build_object('ok', false, 'error', 'out_of_stock');
    end if;
    if v_stock is not null then
      update public.rewards set stock = stock - 1 where id = v_red.reward_id;
    end if;
  end if;

  update public.stamp_balances
    set balance = balance - v_red.stamps_cost,
        lifetime_spent = lifetime_spent + v_red.stamps_cost,
        updated_at = now()
  where id = v_bal.id
  returning balance into v_new;

  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, redemption_id)
  values (v_red.customer_id, v_red.restaurant_id, v_red.program_id, 'redeem', -v_red.stamps_cost, v_new, v_red.id);

  update public.redemptions set status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid()
  where id = v_red.id;

  select full_name into v_name from public.profiles where id = v_red.customer_id;

  return jsonb_build_object('ok', true, 'redemption_id', v_red.id, 'reward_name', v_red.reward_name,
                            'stamps_cost', v_red.stamps_cost, 'balance', v_new,
                            'customer_name', coalesce(v_name, 'Cliente'));
end $$;

-- ---------- Estatísticas do restaurante (painel e IA) ------------------
create or replace function public.get_restaurant_stats(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_rid uuid := public.my_restaurant_id();
  v_tz text;
  v_days int := greatest(1, least(coalesce(p_days, 30), 365));
  v_from timestamptz := now() - make_interval(days => v_days);
  v_prev timestamptz := now() - make_interval(days => v_days * 2);
  v_res jsonb;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select timezone into v_tz from public.restaurants where id = v_rid;

  with m as (
    select * from public.stamp_movements where restaurant_id = v_rid and created_at >= v_from
  ), mp as (
    select * from public.stamp_movements where restaurant_id = v_rid and created_at >= v_prev and created_at < v_from
  ), earn as (select * from m where kind = 'earn'),
  per_c as (select customer_id, count(*) visits from earn group by customer_id),
  per_cp as (select customer_id, count(*) visits from mp where kind = 'earn' group by customer_id),
  min_cost as (
    select min(r.stamps_cost) c from public.rewards r
    join public.loyalty_programs p on p.id = r.program_id
    where r.restaurant_id = v_rid and r.is_active and p.is_default
  )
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
    'visits', (select count(*) from earn),
    'visits_prev', (select count(*) from mp where kind = 'earn'),
    'stamps_issued', (select coalesce(sum(delta), 0) from earn),
    'stamps_issued_prev', (select coalesce(sum(delta), 0) from mp where kind = 'earn'),
    'stamps_redeemed', (select coalesce(-sum(delta), 0) from m where kind = 'redeem'),
    'avg_stamps_per_visit', (select round(avg(delta)::numeric, 2) from earn),
    'redemptions_confirmed', (select count(*) from public.redemptions where restaurant_id = v_rid and status = 'confirmed' and confirmed_at >= v_from),
    'redemptions_pending', (select count(*) from public.redemptions where restaurant_id = v_rid and status = 'pending' and expires_at > now()),
    'sale_qr_created', (select count(*) from public.sale_qr_codes where restaurant_id = v_rid and created_at >= v_from),
    'sale_qr_used', (select count(*) from public.sale_qr_codes where restaurant_id = v_rid and created_at >= v_from and status = 'used'),
    'inactive_customers', (select count(*) from public.stamp_balances where restaurant_id = v_rid and last_visit_at < v_from),
    'near_reward_customers', (select count(*) from public.stamp_balances b, min_cost
                              where b.restaurant_id = v_rid and min_cost.c is not null
                                and b.balance < min_cost.c and b.balance >= min_cost.c - 2),
    'by_hour', (select jsonb_agg(coalesce(x.n, 0) order by h.h) from generate_series(0, 23) h(h)
                left join (select extract(hour from created_at at time zone v_tz)::int hh, count(*) n from earn group by 1) x on x.hh = h.h),
    'by_weekday', (select jsonb_agg(coalesce(x.n, 0) order by d.d) from generate_series(0, 6) d(d)
                left join (select extract(dow from created_at at time zone v_tz)::int dd, count(*) n from earn group by 1) x on x.dd = d.d),
    'daily', (select jsonb_agg(jsonb_build_object('date', g.day::date, 'stamps', coalesce(x.s, 0), 'visits', coalesce(x.v, 0)) order by g.day)
              from generate_series((now() at time zone v_tz)::date - (least(v_days, 60) - 1), (now() at time zone v_tz)::date, interval '1 day') g(day)
              left join (select (created_at at time zone v_tz)::date dday, sum(delta) s, count(*) v from earn group by 1) x on x.dday = g.day::date),
    'top_rewards', (select coalesce(jsonb_agg(jsonb_build_object('name', reward_name, 'count', n) order by n desc), '[]')
                    from (select reward_name, count(*) n from public.redemptions
                          where restaurant_id = v_rid and status = 'confirmed' and confirmed_at >= v_from
                          group by reward_name order by n desc limit 5) t)
  ) into v_res;

  return v_res;
end $$;

-- ---------- Clientes do restaurante ------------------------------------
create or replace function public.restaurant_customers()
returns table (
  customer_id uuid, full_name text, phone text, email text, marketing_opt_in boolean,
  balance int, lifetime_earned int, lifetime_spent int, visits int,
  first_visit_at timestamptz, last_visit_at timestamptz, redemptions bigint
) language sql stable security definer set search_path = public as $$
  select b.customer_id, coalesce(p.full_name, 'Cliente'),
         case when p.marketing_opt_in then p.phone end,
         case when p.marketing_opt_in then u.email::text end,
         coalesce(p.marketing_opt_in, false),
         b.balance, b.lifetime_earned, b.lifetime_spent, b.visits,
         b.first_visit_at, b.last_visit_at,
         (select count(*) from public.redemptions r where r.customer_id = b.customer_id
            and r.restaurant_id = b.restaurant_id and r.status = 'confirmed')
  from public.stamp_balances b
  join public.loyalty_programs lp on lp.id = b.program_id and lp.is_default
  left join public.profiles p on p.id = b.customer_id
  left join auth.users u on u.id = b.customer_id
  where b.restaurant_id = public.my_restaurant_id()
  order by b.last_visit_at desc nulls last
$$;

-- ---------- Público de campanhas ---------------------------------------
create or replace function public.campaign_audience(p_audience text)
returns table (customer_id uuid, full_name text, phone text, email text, marketing_opt_in boolean)
language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_min int;
begin
  if v_rid is null then return; end if;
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
          else false
        end;
end $$;

-- Dispara uma campanha: avisos no app para todo o público e marca como enviada.
create or replace function public.dispatch_campaign(p_campaign_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_restaurant_id();
  v_c public.campaigns%rowtype;
  v_rest text;
  v_n int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select * into v_c from public.campaigns where id = p_campaign_id and restaurant_id = v_rid for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_c.status = 'sent' then return jsonb_build_object('ok', false, 'error', 'already_used'); end if;
  select name into v_rest from public.restaurants where id = v_rid;

  insert into public.notifications (customer_id, restaurant_id, campaign_id, title, body)
  select a.customer_id, v_rid, v_c.id, v_rest || ': ' || v_c.title, v_c.message
  from public.campaign_audience(v_c.audience) a;
  get diagnostics v_n = row_count;

  update public.campaigns set status = 'sent', sent_at = now(), recipients_count = v_n where id = v_c.id;
  return jsonb_build_object('ok', true, 'recipients', v_n);
end $$;

-- =====================================================================
-- Segurança: RLS
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.restaurants enable row level security;
alter table public.loyalty_programs enable row level security;
alter table public.rewards enable row level security;
alter table public.sale_qr_codes enable row level security;
alter table public.stamp_balances enable row level security;
alter table public.redemptions enable row level security;
alter table public.stamp_movements enable row level security;
alter table public.loyalty_goals enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_recommendations enable row level security;
alter table public.notifications enable row level security;

-- perfis
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from public.stamp_balances b
    where b.customer_id = profiles.id and b.restaurant_id = public.my_restaurant_id()));
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- papéis: só leitura do próprio; nenhuma escrita pelo app
drop policy if exists roles_select_own on public.user_roles;
create policy roles_select_own on public.user_roles for select to authenticated
  using (user_id = auth.uid());

-- restaurantes
drop policy if exists rest_select on public.restaurants;
create policy rest_select on public.restaurants for select to anon, authenticated
  using (is_active or owner_id = auth.uid());
drop policy if exists rest_update on public.restaurants;
create policy rest_update on public.restaurants for update to authenticated
  using (owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant'))
  with check (owner_id = auth.uid());

-- programas e recompensas
drop policy if exists prog_select on public.loyalty_programs;
create policy prog_select on public.loyalty_programs for select to anon, authenticated
  using ((is_active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_active))
         or restaurant_id = public.my_restaurant_id());
drop policy if exists prog_write on public.loyalty_programs;
create policy prog_write on public.loyalty_programs for all to authenticated
  using (restaurant_id = public.my_restaurant_id())
  with check (restaurant_id = public.my_restaurant_id());

drop policy if exists rw_select on public.rewards;
create policy rw_select on public.rewards for select to anon, authenticated
  using ((is_active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_active))
         or restaurant_id = public.my_restaurant_id());
drop policy if exists rw_write on public.rewards;
create policy rw_write on public.rewards for all to authenticated
  using (restaurant_id = public.my_restaurant_id())
  with check (restaurant_id = public.my_restaurant_id()
              and exists (select 1 from public.loyalty_programs p where p.id = program_id and p.restaurant_id = public.my_restaurant_id()));

-- QR de venda: só o dono lê; criação e uso apenas via funções
drop policy if exists qr_select on public.sale_qr_codes;
create policy qr_select on public.sale_qr_codes for select to authenticated
  using (restaurant_id = public.my_restaurant_id());

-- saldos, movimentações e resgates: leitura do próprio cliente ou do restaurante
drop policy if exists bal_select on public.stamp_balances;
create policy bal_select on public.stamp_balances for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());
drop policy if exists mov_select on public.stamp_movements;
create policy mov_select on public.stamp_movements for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());
drop policy if exists red_select on public.redemptions;
create policy red_select on public.redemptions for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());

-- objetivos, campanhas e recomendações: só o restaurante
drop policy if exists goals_all on public.loyalty_goals;
create policy goals_all on public.loyalty_goals for all to authenticated
  using (restaurant_id = public.my_restaurant_id()) with check (restaurant_id = public.my_restaurant_id());
drop policy if exists camp_all on public.campaigns;
create policy camp_all on public.campaigns for all to authenticated
  using (restaurant_id = public.my_restaurant_id()) with check (restaurant_id = public.my_restaurant_id());
drop policy if exists rec_all on public.campaign_recommendations;
create policy rec_all on public.campaign_recommendations for all to authenticated
  using (restaurant_id = public.my_restaurant_id()) with check (restaurant_id = public.my_restaurant_id());

-- notificações: o cliente lê e marca como lidas as próprias
drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications for select to authenticated
  using (customer_id = auth.uid());
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid());

-- Escritas diretas que nunca devem acontecer pelo app
revoke insert, update, delete on public.user_roles from anon, authenticated;
revoke insert, update, delete on public.stamp_balances from anon, authenticated;
revoke insert, update, delete on public.stamp_movements from anon, authenticated;
revoke insert, update, delete on public.redemptions from anon, authenticated;
revoke insert, update, delete on public.sale_qr_codes from anon, authenticated;
revoke insert, delete on public.profiles from anon, authenticated;
revoke insert, delete on public.restaurants from anon, authenticated;
revoke insert, delete on public.notifications from anon, authenticated;
-- o perfil só pode mudar nome, telefone, foto e consentimento
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_url, marketing_opt_in) on public.profiles to authenticated;
-- o restaurante não pode trocar de dono nem de endereço público (slug)
revoke update on public.restaurants from anon, authenticated;
grant update (name, category, description, address, city, phone, instagram, brand_color, opening_hours, timezone, is_active)
  on public.restaurants to authenticated;

-- Funções: só usuários autenticados
revoke execute on function public.create_sale_qr(int, int, text, numeric, uuid) from public, anon;
revoke execute on function public.cancel_sale_qr(uuid) from public, anon;
revoke execute on function public.claim_sale_qr(text) from public, anon;
revoke execute on function public.create_redemption(uuid) from public, anon;
revoke execute on function public.cancel_redemption(uuid) from public, anon;
revoke execute on function public.confirm_redemption(text) from public, anon;
revoke execute on function public.get_restaurant_stats(int) from public, anon;
revoke execute on function public.restaurant_customers() from public, anon;
revoke execute on function public.campaign_audience(text) from public, anon;
revoke execute on function public.dispatch_campaign(uuid) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.create_sale_qr(int, int, text, numeric, uuid) to authenticated;
grant execute on function public.cancel_sale_qr(uuid) to authenticated;
grant execute on function public.claim_sale_qr(text) to authenticated;
grant execute on function public.create_redemption(uuid) to authenticated;
grant execute on function public.cancel_redemption(uuid) to authenticated;
grant execute on function public.confirm_redemption(text) to authenticated;
grant execute on function public.get_restaurant_stats(int) to authenticated;
grant execute on function public.restaurant_customers() to authenticated;
grant execute on function public.campaign_audience(text) to authenticated;
grant execute on function public.dispatch_campaign(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.my_restaurant_id() to authenticated;
grant execute on function public.current_role_name() to authenticated;

-- Tempo real: confirmação do resgate aparece na tela do cliente na hora
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.redemptions;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.stamp_movements;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.sale_qr_codes;
    exception when duplicate_object then null; end;
  end if;
end $$;
