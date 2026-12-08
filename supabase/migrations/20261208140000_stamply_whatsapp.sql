-- WhatsApp automático (API oficial do WhatsApp Business / Meta) com controle de custo
-- A Meta cobra por mensagem entregue. Aqui cada envio reserva o preço no teto do mês da loja;
-- se o WhatsApp avisar que falhou, o valor volta (cost_cents = 0). Nunca passa do teto.
-- Só recebe quem aceitou ofertas (campaign_audience já devolve o celular apenas com consentimento).

-- preço por mensagem, definido pela plataforma (centavos de real)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
insert into public.app_settings (key, value) values ('whatsapp_price_cents', '35') on conflict (key) do nothing;

create or replace function public.whatsapp_price_cents()
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from public.app_settings where key = 'whatsapp_price_cents'), 35)
$$;
revoke execute on function public.whatsapp_price_cents() from public, anon;
grant execute on function public.whatsapp_price_cents() to authenticated;

-- teto mensal da loja. 0 = envio automático desligado.
alter table public.restaurants add column if not exists whatsapp_monthly_cap_cents int not null default 0;
alter table public.restaurants drop constraint if exists restaurants_whatsapp_cap_check;
alter table public.restaurants add constraint restaurants_whatsapp_cap_check check (whatsapp_monthly_cap_cents between 0 and 10000000);
grant update (whatsapp_monthly_cap_cents) on public.restaurants to authenticated;

create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  customer_id uuid not null references auth.users (id) on delete cascade,
  phone text not null,
  status text not null default 'reserved' check (status in ('reserved', 'sent', 'delivered', 'read', 'failed')),
  cost_cents int not null check (cost_cents >= 0),
  provider_id text unique,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, customer_id)
);
create index if not exists idx_wa_rest_time on public.whatsapp_messages (restaurant_id, created_at desc);
alter table public.whatsapp_messages enable row level security;
revoke all on public.whatsapp_messages from anon, authenticated;

-- início do mês corrente no fuso da loja
create or replace function public.wa_month_start(p_rid uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select date_trunc('month', now() at time zone coalesce(r.timezone, 'America/Sao_Paulo')) at time zone coalesce(r.timezone, 'America/Sao_Paulo')
  from public.restaurants r where r.id = p_rid
$$;
revoke execute on function public.wa_month_start(uuid) from public, anon, authenticated;

create or replace function public.wa_spent_cents(p_rid uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(cost_cents), 0)::int from public.whatsapp_messages
  where restaurant_id = p_rid and status <> 'failed' and created_at >= public.wa_month_start(p_rid)
$$;
revoke execute on function public.wa_spent_cents(uuid) from public, anon, authenticated;

-- Painel do dono: teto, gasto e contagens do mês
create or replace function public.my_whatsapp_usage()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_cap int; v_spent int; v_price int := public.whatsapp_price_cents();
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select whatsapp_monthly_cap_cents into v_cap from public.restaurants where id = v_rid;
  v_spent := public.wa_spent_cents(v_rid);
  return jsonb_build_object(
    'ok', true, 'cap_cents', v_cap, 'spent_cents', v_spent, 'price_cents', v_price,
    'remaining_messages', case when v_price > 0 then greatest(v_cap - v_spent, 0) / v_price else 0 end,
    'sent', (select count(*) from public.whatsapp_messages where restaurant_id = v_rid and created_at >= public.wa_month_start(v_rid) and status in ('sent', 'delivered', 'read')),
    'delivered', (select count(*) from public.whatsapp_messages where restaurant_id = v_rid and created_at >= public.wa_month_start(v_rid) and status in ('delivered', 'read')),
    'failed', (select count(*) from public.whatsapp_messages where restaurant_id = v_rid and created_at >= public.wa_month_start(v_rid) and status = 'failed')
  );
end $$;
revoke execute on function public.my_whatsapp_usage() from public, anon;
grant execute on function public.my_whatsapp_usage() to authenticated;

-- Reserva (só a chave de serviço): trava a loja, cabe quantos o teto permitir, um por cliente por campanha.
-- Devolve as linhas reservadas; quem não coube fica de fora (skipped no retorno da função de envio).
create or replace function public.whatsapp_reserve(p_campaign uuid, p_customers uuid[], p_phones text[])
returns table (id uuid, customer_id uuid, phone text)
language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid;
  v_cap int;
  v_price int := public.whatsapp_price_cents();
  v_left int;
begin
  select c.restaurant_id into v_rid from public.campaigns c where c.id = p_campaign;
  if v_rid is null or v_price <= 0 then return; end if;
  select whatsapp_monthly_cap_cents into v_cap from public.restaurants where restaurants.id = v_rid for update;
  v_left := greatest(v_cap - public.wa_spent_cents(v_rid), 0) / v_price;
  if v_left <= 0 then return; end if;

  return query
  insert into public.whatsapp_messages as w (restaurant_id, campaign_id, customer_id, phone, cost_cents)
  select v_rid, p_campaign, x.cid, x.ph, v_price
  from (
    select distinct on (t.cid) t.cid, t.ph, t.ord
    from unnest(p_customers, p_phones) with ordinality as t(cid, ph, ord)
    where t.ph is not null and t.ph ~ '^[0-9]{12,15}$'
      and not exists (select 1 from public.whatsapp_messages m where m.campaign_id = p_campaign and m.customer_id = t.cid)
    order by t.cid, t.ord
  ) x
  order by x.ord
  limit v_left
  on conflict on constraint whatsapp_messages_campaign_id_customer_id_key do nothing
  returning w.id, w.customer_id, w.phone;
end $$;
revoke execute on function public.whatsapp_reserve(uuid, uuid[], text[]) from public, anon, authenticated;

-- Resultado do envio / aviso do WhatsApp (só a chave de serviço). Falha devolve o valor ao teto.
-- Não volta status para trás (ex.: "sent" depois de "read").
create or replace function public.whatsapp_set_status(p_id uuid, p_provider_id text, p_status text, p_error text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if p_status not in ('sent', 'delivered', 'read', 'failed') then return false; end if;
  update public.whatsapp_messages w set
    status = p_status,
    provider_id = coalesce(w.provider_id, p_provider_id),
    error = case when p_status = 'failed' then left(p_error, 300) else w.error end,
    cost_cents = case when p_status = 'failed' then 0 else w.cost_cents end,
    updated_at = now()
  where (w.id = p_id or (p_id is null and w.provider_id = p_provider_id))
    and array_position(array['reserved', 'sent', 'delivered', 'read'], w.status)
        < coalesce(array_position(array['reserved', 'sent', 'delivered', 'read'], p_status), 99)
    and w.status <> 'failed';
  get diagnostics v_n = row_count;
  return v_n = 1;
end $$;
revoke execute on function public.whatsapp_set_status(uuid, text, text, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
