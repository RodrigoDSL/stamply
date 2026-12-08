-- Cartela de campanha: selo extra só para uma compra específica (valor mínimo, dias, período),
-- marcada pelo caixa no QR de venda. Ao completar a meta, o cliente ganha um vale na hora.
-- (desenho: docs/superpowers/specs/2026-12-08-stamply-selo-compra-especifica-design.md, opção A)
-- O selo normal continua igual: a campanha é adicional, com saldo separado.

create table if not exists public.stamp_campaigns (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  brand_id uuid references public.brands (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  rule_text text not null check (char_length(rule_text) between 2 and 200),
  min_amount numeric(10, 2) check (min_amount is null or min_amount > 0),
  weekdays int[] check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[0,1,2,3,4,5,6])),
  starts_at timestamptz,
  ends_at timestamptz,
  goal int not null default 10 check (goal between 2 and 50),
  reward_name text not null check (char_length(reward_name) between 2 and 80),
  reward_description text check (char_length(reward_description) <= 300),
  voucher_days int not null default 30 check (voucher_days between 1 and 180),
  max_per_customer int check (max_per_customer is null or max_per_customer between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists idx_stamp_campaigns_brand on public.stamp_campaigns (brand_id) where is_active;

-- marca vem da loja (não confia no que o navegador manda)
create or replace function public.stamp_campaign_brand()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.brand_id := (select brand_id from public.restaurants where id = new.restaurant_id);
  return new;
end $$;
drop trigger if exists trg_stamp_campaign_brand on public.stamp_campaigns;
create trigger trg_stamp_campaign_brand before insert or update of restaurant_id on public.stamp_campaigns
  for each row execute function public.stamp_campaign_brand();

alter table public.stamp_campaigns enable row level security;
revoke all on public.stamp_campaigns from anon, authenticated;
grant select on public.stamp_campaigns to authenticated;
grant insert (restaurant_id, name, rule_text, min_amount, weekdays, starts_at, ends_at, goal, reward_name,
              reward_description, voucher_days, max_per_customer, is_active) on public.stamp_campaigns to authenticated;
grant update (name, rule_text, min_amount, weekdays, starts_at, ends_at, goal, reward_name,
              reward_description, voucher_days, max_per_customer, is_active) on public.stamp_campaigns to authenticated;
drop policy if exists sc_select on public.stamp_campaigns;
create policy sc_select on public.stamp_campaigns for select to authenticated
  using ((is_active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_active))
         or restaurant_id = public.my_restaurant_id()
         or brand_id = (select r.brand_id from public.restaurants r where r.id = public.my_cashier_restaurant_id()));
drop policy if exists sc_insert on public.stamp_campaigns;
create policy sc_insert on public.stamp_campaigns for insert to authenticated
  with check (restaurant_id = public.my_restaurant_id());
drop policy if exists sc_update on public.stamp_campaigns;
create policy sc_update on public.stamp_campaigns for update to authenticated
  using (restaurant_id = public.my_restaurant_id()) with check (restaurant_id = public.my_restaurant_id());

-- saldo da cartela de campanha por cliente
create table if not exists public.campaign_balances (
  campaign_id uuid not null references public.stamp_campaigns (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  balance int not null default 0 check (balance >= 0),
  cycles int not null default 0 check (cycles >= 0),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, customer_id)
);
alter table public.campaign_balances enable row level security;
revoke all on public.campaign_balances from anon, authenticated;
grant select on public.campaign_balances to authenticated;
drop policy if exists cb_select on public.campaign_balances;
create policy cb_select on public.campaign_balances for select to authenticated
  using (customer_id = auth.uid()
         or exists (select 1 from public.stamp_campaigns c where c.id = campaign_id and c.restaurant_id = public.my_restaurant_id()));

-- um selo de campanha por QR (o QR já é de uso único; isto garante também contra repetição do gatilho)
create table if not exists public.campaign_stamps (
  campaign_id uuid not null references public.stamp_campaigns (id) on delete cascade,
  sale_qr_id uuid not null references public.sale_qr_codes (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (campaign_id, sale_qr_id)
);
alter table public.campaign_stamps enable row level security;
revoke all on public.campaign_stamps from anon, authenticated;

-- vale ganho ao completar a meta. unique(campanha, cliente, ciclo) = nunca dois prêmios pelo mesmo ciclo
create table if not exists public.campaign_vouchers (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.stamp_campaigns (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  cycle int not null check (cycle >= 1),
  reward_name text not null,
  status text not null default 'available' check (status in ('available', 'used')),
  code text,
  code_expires_at timestamptz,
  expires_at timestamptz not null,
  used_at timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (campaign_id, customer_id, cycle)
);
create index if not exists idx_vouchers_customer on public.campaign_vouchers (customer_id, status);
create index if not exists idx_vouchers_code on public.campaign_vouchers (code) where status = 'available' and code is not null;
alter table public.campaign_vouchers enable row level security;
revoke all on public.campaign_vouchers from anon, authenticated;
grant select on public.campaign_vouchers to authenticated;
drop policy if exists cv_select on public.campaign_vouchers;
create policy cv_select on public.campaign_vouchers for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());

-- QR de venda passa a poder carregar uma campanha
alter table public.sale_qr_codes add column if not exists campaign_id uuid references public.stamp_campaigns (id) on delete set null;

-- a campanha vale agora para esta compra? (dia da semana e período no fuso da loja, valor mínimo)
create or replace function public.campaign_check(p_campaign uuid, p_rid uuid, p_amount numeric)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_c public.stamp_campaigns%rowtype; v_tz text;
begin
  select * into v_c from public.stamp_campaigns
  where id = p_campaign and is_active
    and brand_id = (select brand_id from public.restaurants where id = p_rid);
  if not found then return 'campaign_invalid'; end if;
  select coalesce(timezone, 'America/Sao_Paulo') into v_tz from public.restaurants where id = p_rid;
  if (v_c.starts_at is not null and now() < v_c.starts_at) or (v_c.ends_at is not null and now() >= v_c.ends_at)
     or (v_c.weekdays is not null and not (extract(dow from now() at time zone v_tz)::int = any (v_c.weekdays))) then
    return 'campaign_not_today';
  end if;
  if v_c.min_amount is not null and (p_amount is null or p_amount < v_c.min_amount) then
    return 'campaign_min_amount';
  end if;
  return null;
end $$;
revoke execute on function public.campaign_check(uuid, uuid, numeric) from public, anon, authenticated;

-- create_sale_qr ganha p_campaign_id (opcional). Assinatura nova: a antiga sai.
drop function if exists public.create_sale_qr(int, int, text, numeric, uuid);
create or replace function public.create_sale_qr(
  p_stamps int,
  p_ttl_minutes int default 5,
  p_note text default null,
  p_amount numeric default null,
  p_program_id uuid default null,
  p_campaign_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_prog uuid;
  v_short text;
  v_err text;
  v_row public.sale_qr_codes%rowtype;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if p_stamps is null or p_stamps < 1 or p_stamps > 50 then
    return jsonb_build_object('ok', false, 'error', 'invalid_stamps');
  end if;
  if p_ttl_minutes is null or p_ttl_minutes < 1 or p_ttl_minutes > 30 then
    return jsonb_build_object('ok', false, 'error', 'invalid_ttl');
  end if;
  if p_campaign_id is not null then
    v_err := public.campaign_check(p_campaign_id, v_rid, p_amount);
    if v_err is not null then return jsonb_build_object('ok', false, 'error', v_err); end if;
  end if;

  select lp.id into v_prog from public.loyalty_programs lp
  where lp.brand_id = (select r.brand_id from public.restaurants r where r.id = v_rid) and lp.is_active
    and (case when p_program_id is null then lp.is_default else lp.id = p_program_id end)
  limit 1;
  if v_prog is null then return jsonb_build_object('ok', false, 'error', 'no_program'); end if;

  loop
    v_short := public.gen_short_code(8);
    exit when not exists (select 1 from public.sale_qr_codes where short_code = v_short and status = 'active');
  end loop;

  insert into public.sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, amount, note, expires_at, created_by, campaign_id)
  values (v_rid, v_prog, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          v_short, p_stamps, p_amount, left(p_note, 140), now() + make_interval(mins => p_ttl_minutes), auth.uid(), p_campaign_id)
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'token', v_row.token, 'short_code', v_row.short_code,
                            'stamps', v_row.stamps, 'expires_at', v_row.expires_at, 'created_at', v_row.created_at,
                            'campaign_id', v_row.campaign_id);
end $$;
revoke execute on function public.create_sale_qr(int, int, text, numeric, uuid, uuid) from public, anon;
grant execute on function public.create_sale_qr(int, int, text, numeric, uuid, uuid) to authenticated;

-- Depois do selo normal do QR: 1 selo de campanha por compra; ao bater a meta, vale na hora.
create or replace function public.grant_campaign_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_cid uuid;
  v_c public.stamp_campaigns%rowtype;
  v_b public.campaign_balances%rowtype;
begin
  if new.kind <> 'earn' or new.sale_qr_id is null then return new; end if;
  select campaign_id into v_cid from public.sale_qr_codes where id = new.sale_qr_id;
  if v_cid is null then return new; end if;
  select * into v_c from public.stamp_campaigns where id = v_cid;
  if not found or not v_c.is_active then return new; end if;

  insert into public.campaign_stamps (campaign_id, sale_qr_id, customer_id) values (v_cid, new.sale_qr_id, new.customer_id)
  on conflict do nothing;
  if not found then return new; end if;

  insert into public.campaign_balances (campaign_id, customer_id) values (v_cid, new.customer_id) on conflict do nothing;
  select * into v_b from public.campaign_balances where campaign_id = v_cid and customer_id = new.customer_id for update;
  if v_c.max_per_customer is not null and v_b.cycles >= v_c.max_per_customer then return new; end if;

  v_b.balance := v_b.balance + 1;
  if v_b.balance >= v_c.goal then
    v_b.balance := v_b.balance - v_c.goal;
    v_b.cycles := v_b.cycles + 1;
    insert into public.campaign_vouchers (campaign_id, customer_id, restaurant_id, cycle, reward_name, expires_at)
    values (v_cid, new.customer_id, new.restaurant_id, v_b.cycles, v_c.reward_name, now() + make_interval(days => v_c.voucher_days))
    on conflict (campaign_id, customer_id, cycle) do nothing;
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (new.customer_id, new.restaurant_id, 'Você ganhou: ' || v_c.reward_name || '!',
            'Completou a cartela "' || v_c.name || '". Use o vale no app em até ' || v_c.voucher_days || ' dias.');
  end if;
  update public.campaign_balances set balance = v_b.balance, cycles = v_b.cycles, updated_at = now()
  where campaign_id = v_cid and customer_id = new.customer_id;
  return new;
end $$;
drop trigger if exists trg_campaign_stamp on public.stamp_movements;
create trigger trg_campaign_stamp after insert on public.stamp_movements
  for each row execute function public.grant_campaign_stamp();

-- Cliente: gera (ou reaproveita) o código de 15 min do vale. Código de 7 letras: não colide com resgates (6).
create or replace function public.use_campaign_voucher(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_v public.campaign_vouchers%rowtype; v_code text;
begin
  select * into v_v from public.campaign_vouchers where id = p_id and customer_id = auth.uid() for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_v.status = 'used' then return jsonb_build_object('ok', false, 'error', 'already_used'); end if;
  if v_v.expires_at <= now() then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  if v_v.code is not null and v_v.code_expires_at > now() then
    return jsonb_build_object('ok', true, 'code', v_v.code, 'code_expires_at', v_v.code_expires_at, 'reward_name', v_v.reward_name);
  end if;
  loop
    v_code := public.gen_short_code(7);
    exit when not exists (select 1 from public.campaign_vouchers where code = v_code and status = 'available');
  end loop;
  update public.campaign_vouchers set code = v_code, code_expires_at = now() + interval '15 minutes' where id = p_id
  returning * into v_v;
  return jsonb_build_object('ok', true, 'code', v_v.code, 'code_expires_at', v_v.code_expires_at, 'reward_name', v_v.reward_name);
end $$;
revoke execute on function public.use_campaign_voucher(uuid) from public, anon;
grant execute on function public.use_campaign_voucher(uuid) to authenticated;

-- Caixa: confirma o vale (qualquer unidade da marca). Uma vez só: trava a linha e muda para 'used'.
create or replace function public.confirm_campaign_voucher(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_v public.campaign_vouchers%rowtype;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select v.* into v_v from public.campaign_vouchers v
  join public.restaurants r on r.id = v.restaurant_id
  where v.code = v_code and r.brand_id = (select brand_id from public.restaurants where id = v_rid)
  order by (v.status = 'available') desc, v.created_at desc
  limit 1 for update of v;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_v.status = 'used' then return jsonb_build_object('ok', false, 'error', 'already_used'); end if;
  if v_v.expires_at <= now() or v_v.code_expires_at <= now() then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  update public.campaign_vouchers set status = 'used', used_at = now(), confirmed_by = auth.uid() where id = v_v.id;
  return jsonb_build_object('ok', true, 'voucher', true, 'reward_name', v_v.reward_name, 'stamps_cost', 0, 'balance', 0,
    'customer_name', coalesce((select full_name from public.profiles where id = v_v.customer_id), 'Cliente'));
end $$;
revoke execute on function public.confirm_campaign_voucher(text) from public, anon;
grant execute on function public.confirm_campaign_voucher(text) to authenticated;

notify pgrst, 'reload schema';
