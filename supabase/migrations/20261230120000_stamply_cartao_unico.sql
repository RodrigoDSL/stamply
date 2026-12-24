-- Cartão de fidelidade com código único por cliente + loja.
-- 1) customer_cards: token aleatório (vai no QR) e código curto de 7 caracteres (o caixa digita).
-- 2) O cliente pode gerar um código novo; o antigo deixa de valer na hora.
-- 3) O caixa lê ou digita qualquer código numa busca só, que NUNCA desconta nada.
-- 4) Limite de visitas por dia pelo cartão, escolhido pela loja (padrão 1).
-- 5) Toda leitura fica registrada para a tela Segurança.
-- Nenhuma linha existente é apagada: os códigos dos cartões já emitidos são copiados e continuam valendo.

-- ---------- Tabelas ---------------------------------------------------
create table if not exists public.customer_cards (
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  short_code text not null unique,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  primary key (customer_id, restaurant_id)
);
-- códigos trocados: servem para dizer ao caixa "este cartão foi trocado" e nunca são reaproveitados
create table if not exists public.retired_card_codes (
  token text primary key,
  short_code text not null unique,
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  retired_at timestamptz not null default now()
);
create index if not exists idx_retired_cards_owner on public.retired_card_codes (customer_id, restaurant_id, retired_at desc);

create table if not exists public.card_reads (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  customer_id uuid references auth.users (id) on delete cascade, -- nulo = código que não existe
  staff_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('read', 'stamp', 'redeem')),
  source text not null default 'camera' check (source in ('camera', 'typed')),
  result text not null, -- 'ok' ou o código do erro
  stamps int,
  created_at timestamptz not null default now()
);
create index if not exists idx_card_reads_store on public.card_reads (restaurant_id, created_at desc);

-- sem acesso direto: só pelas funções abaixo
alter table public.customer_cards enable row level security;
alter table public.retired_card_codes enable row level security;
alter table public.card_reads enable row level security;
revoke all on public.customer_cards, public.retired_card_codes, public.card_reads from anon, authenticated;

alter table public.restaurants add column if not exists card_daily_visits int not null default 1;
alter table public.restaurants drop constraint if exists restaurants_card_daily_visits_check;
alter table public.restaurants add constraint restaurants_card_daily_visits_check check (card_daily_visits between 1 and 10);
grant update (card_daily_visits) on public.restaurants to authenticated;

-- ---------- Criar e achar o cartão -----------------------------------
create or replace function public.new_card_short_code()
returns text language plpgsql volatile security definer set search_path = public as $$
declare v text;
begin
  loop
    v := public.gen_short_code(7); -- sem 0, 1, I e O
    exit when not exists (select 1 from public.customer_cards where short_code = v)
      and not exists (select 1 from public.retired_card_codes where short_code = v)
      and not exists (select 1 from public.campaign_vouchers where code = v); -- vale de campanha também tem 7
  end loop;
  return v;
end $$;
revoke execute on function public.new_card_short_code() from public, anon, authenticated;

-- cartões já emitidos: mesmo código de antes
insert into public.customer_cards (customer_id, restaurant_id, token, short_code, created_at)
select distinct on (w.customer_id, w.restaurant_id) w.customer_id, w.restaurant_id, w.card_code, public.new_card_short_code(), w.created_at
from public.wallet_passes w
order by w.customer_id, w.restaurant_id, (w.provider = 'google') desc
on conflict do nothing;

create or replace function public.ensure_customer_card(p_customer uuid, p_restaurant uuid)
returns public.customer_cards language plpgsql security definer set search_path = public as $$
declare v public.customer_cards%rowtype;
begin
  insert into public.customer_cards (customer_id, restaurant_id, short_code)
  values (p_customer, p_restaurant, public.new_card_short_code())
  on conflict (customer_id, restaurant_id) do nothing;
  select * into v from public.customer_cards where customer_id = p_customer and restaurant_id = p_restaurant;
  return v;
end $$;
revoke execute on function public.ensure_customer_card(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ensure_customer_card(uuid, uuid) to service_role;

-- wallet_passes.card_code vira cópia do token do cartão (Google e Apple podem ter o mesmo)
drop index if exists public.wallet_passes_card_code_key;
create index if not exists idx_wallet_passes_card_code on public.wallet_passes (card_code);
create or replace function public.wallet_pass_card()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.card_code := (public.ensure_customer_card(new.customer_id, new.restaurant_id)).token;
  return new;
end $$;
revoke execute on function public.wallet_pass_card() from public, anon, authenticated;
drop trigger if exists trg_wallet_pass_card on public.wallet_passes;
create trigger trg_wallet_pass_card before insert on public.wallet_passes
  for each row execute function public.wallet_pass_card();

-- texto lido (token, link antigo com ?cartao= ou código curto) → cartão que vale hoje
create or replace function public.find_customer_card(p_text text)
returns setof public.customer_cards language sql stable security definer set search_path = public as $$
  select c.* from public.customer_cards c
  where c.token = public.wallet_card_code(p_text)
     or c.short_code = upper(regexp_replace(public.wallet_card_code(p_text), '[\s-]', '', 'g'))
  limit 1
$$;
revoke execute on function public.find_customer_card(text) from public, anon, authenticated;
grant execute on function public.find_customer_card(text) to service_role;

-- ---------- Cliente: ver e trocar o código ---------------------------
create or replace function public.my_store_card(p_restaurant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v public.customer_cards%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if not public.has_role(v_uid, 'customer') then return jsonb_build_object('ok', false, 'error', 'not_customer'); end if;
  if not exists (select 1 from public.restaurants where id = p_restaurant and is_active) then
    return jsonb_build_object('ok', false, 'error', 'inactive');
  end if;
  v := public.ensure_customer_card(v_uid, p_restaurant);
  return jsonb_build_object('ok', true, 'token', v.token, 'short_code', v.short_code, 'rotated_at', v.rotated_at);
end $$;

create or replace function public.rotate_my_card(p_restaurant uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v public.customer_cards%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  select * into v from public.customer_cards where customer_id = v_uid and restaurant_id = p_restaurant for update;
  if not found then return public.my_store_card(p_restaurant); end if;
  if (select count(*) from public.retired_card_codes where customer_id = v_uid and restaurant_id = p_restaurant
        and retired_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'rotate_limit');
  end if;
  insert into public.retired_card_codes (token, short_code, customer_id, restaurant_id)
  values (v.token, v.short_code, v_uid, p_restaurant);
  update public.customer_cards
    set token = replace(gen_random_uuid()::text, '-', ''), short_code = public.new_card_short_code(), rotated_at = now()
  where customer_id = v_uid and restaurant_id = p_restaurant returning * into v;
  update public.wallet_passes set card_code = v.token where customer_id = v_uid and restaurant_id = p_restaurant;
  return jsonb_build_object('ok', true, 'token', v.token, 'short_code', v.short_code, 'rotated_at', v.rotated_at);
end $$;
revoke execute on function public.my_store_card(uuid) from public, anon;
revoke execute on function public.rotate_my_card(uuid) from public, anon;
grant execute on function public.my_store_card(uuid) to authenticated;
grant execute on function public.rotate_my_card(uuid) to authenticated;

-- ---------- Caixa: de quem é o cartão ---------------------------------
-- por que o código não abriu um cartão desta marca
create or replace function public.card_miss_reason(p_text text, p_brand uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when r.brand_id = p_brand then 'card_replaced' else 'other_store' end
    from public.retired_card_codes x join public.restaurants r on r.id = x.restaurant_id
    where x.token = public.wallet_card_code(p_text)
       or x.short_code = upper(regexp_replace(public.wallet_card_code(p_text), '[\s-]', '', 'g'))
    limit 1), 'card_not_found')
$$;
revoke execute on function public.card_miss_reason(text, uuid) from public, anon, authenticated;

create or replace function public.card_visits_today(p_customer uuid, p_rid uuid)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.sale_qr_codes q
  join public.restaurants r on r.id = q.restaurant_id
  where q.via_card and q.used_by = p_customer and q.used_at >= public.store_day_start(p_rid)
    and r.brand_id = (select brand_id from public.restaurants where id = p_rid)
$$;
revoke execute on function public.card_visits_today(uuid, uuid) from public, anon, authenticated;

-- só consulta: não registra e não muda nada
create or replace function public.lookup_wallet_card(p_text text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_store public.restaurants%rowtype;
  v_card public.customer_cards%rowtype;
  v_prog public.loyalty_programs%rowtype;
  v_bal int;
  v_today int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select * into v_store from public.restaurants where id = v_rid;
  select * into v_card from public.find_customer_card(p_text);
  if not found then return jsonb_build_object('ok', false, 'error', public.card_miss_reason(p_text, v_store.brand_id)); end if;
  if (select brand_id from public.restaurants where id = v_card.restaurant_id) is distinct from v_store.brand_id then
    return jsonb_build_object('ok', false, 'error', 'other_store');
  end if;

  select * into v_prog from public.loyalty_programs where brand_id = v_store.brand_id and is_default and is_active limit 1;
  select balance into v_bal from public.stamp_balances where customer_id = v_card.customer_id and program_id = v_prog.id;
  v_bal := coalesce(v_bal, 0);
  v_today := public.card_visits_today(v_card.customer_id, v_rid);

  return jsonb_build_object(
    'ok', true, 'kind', 'card',
    'customer_name', coalesce((select full_name from public.profiles where id = v_card.customer_id), 'Cliente'),
    'balance', v_bal,
    'tier', case when v_store.tiers_enabled then public.tier_for(public.brand_visits(v_card.customer_id, v_store.brand_id),
              v_store.tier_silver_visits, v_store.tier_gold_visits, v_store.tier_diamond_visits) end,
    'stamped_today', v_today >= v_store.card_daily_visits,
    'visits_today', v_today,
    'visits_limit', v_store.card_daily_visits,
    -- prêmios que o saldo paga; block diz por que não sai hoje
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'stamps_cost', w.stamps_cost, 'block',
        case when w.customer_daily_limit is not null and u.mine >= w.customer_daily_limit then 'customer_daily_limit'
             when w.daily_limit is not null and u.total >= w.daily_limit then 'daily_limit' end) order by w.stamps_cost, w.name)
      from public.rewards w cross join lateral public.reward_usage_today(w.id, v_card.customer_id, false) u
      where w.program_id = v_prog.id and w.is_active and (w.stock is null or w.stock > 0) and w.stamps_cost <= v_bal
    ), '[]'::jsonb),
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('code', d.code, 'reward_id', d.reward_id, 'reward_name', d.reward_name,
                                          'stamps_cost', d.stamps_cost, 'expires_at', d.expires_at) order by d.created_at desc)
      from public.redemptions d join public.restaurants r on r.id = d.restaurant_id
      where d.customer_id = v_card.customer_id and r.brand_id = v_store.brand_id and d.status = 'pending' and d.expires_at > now()
    ), '[]'::jsonb)
  );
end $$;

-- A tela do caixa usa esta: cartão, resgate ou vale. Mostra o que é e registra a leitura; nada é descontado.
create or replace function public.scan_counter_code(p_text text, p_source text default 'camera')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_brand uuid;
  v_text text := trim(coalesce(p_text, ''));
  v_code text;
  v_res jsonb;
  v_customer uuid;
  v_red public.redemptions%rowtype;
  v_v public.campaign_vouchers%rowtype;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select brand_id into v_brand from public.restaurants where id = v_rid;
  v_code := case when v_text ~ '/r/' then substring(v_text from '/r/([^/?#]+)')
                 when v_text ~ '[?&]cartao=' then v_text
                 else regexp_replace(v_text, '[\s-]', '', 'g') end;

  -- resgate aberto no app (6 caracteres ou o link do QR)
  if v_text ~ '/r/' or length(v_code) = 6 then
    if v_text ~ '/r/' then v_code := lower(v_code); end if;
    select d.* into v_red from public.redemptions d join public.restaurants r on r.id = d.restaurant_id
    where (d.code = upper(v_code) or d.token::text = v_code) and (r.brand_id = v_brand or d.status = 'pending')
    order by (r.brand_id = v_brand) desc, (d.status = 'pending') desc, d.created_at desc limit 1;
    if not found then v_res := jsonb_build_object('ok', false, 'error', 'not_found');
    elsif (select brand_id from public.restaurants where id = v_red.restaurant_id) is distinct from v_brand then
      v_res := jsonb_build_object('ok', false, 'error', 'other_store');
    else
      v_customer := v_red.customer_id;
      v_res := case
        when v_red.status = 'confirmed' then jsonb_build_object('ok', false, 'error', 'already_used')
        when v_red.status = 'cancelled' then jsonb_build_object('ok', false, 'error', 'inactive')
        when v_red.status = 'expired' or v_red.expires_at <= now() then jsonb_build_object('ok', false, 'error', 'expired')
        else jsonb_build_object('ok', true, 'kind', 'redemption', 'code', v_red.code, 'reward_name', v_red.reward_name,
          'stamps_cost', v_red.stamps_cost,
          'balance', coalesce((select balance from public.stamp_balances where customer_id = v_red.customer_id and program_id = v_red.program_id), 0),
          'customer_name', coalesce((select full_name from public.profiles where id = v_red.customer_id), 'Cliente')) end;
    end if;
  else
    v_res := public.lookup_wallet_card(v_text);
    if (v_res ->> 'ok')::boolean then
      select customer_id into v_customer from public.find_customer_card(v_text);
    elsif v_res ->> 'error' = 'card_not_found' and length(v_code) = 7 then
      -- 7 caracteres e não é cartão: pode ser vale de cartela de campanha
      select v.* into v_v from public.campaign_vouchers v join public.restaurants r on r.id = v.restaurant_id
      where v.code = upper(v_code) and r.brand_id = v_brand
      order by (v.status = 'available') desc, v.created_at desc limit 1;
      if not found then v_res := jsonb_build_object('ok', false, 'error', 'code_not_found');
      else
        v_customer := v_v.customer_id;
        v_res := case
          when v_v.status = 'used' then jsonb_build_object('ok', false, 'error', 'already_used')
          when v_v.expires_at <= now() or v_v.code_expires_at <= now() then jsonb_build_object('ok', false, 'error', 'expired')
          else jsonb_build_object('ok', true, 'kind', 'voucher', 'code', v_v.code, 'reward_name', v_v.reward_name, 'stamps_cost', 0, 'balance', 0,
            'customer_name', coalesce((select full_name from public.profiles where id = v_v.customer_id), 'Cliente')) end;
      end if;
    elsif v_res ->> 'error' = 'card_not_found' and p_source = 'typed' then
      v_res := jsonb_build_object('ok', false, 'error', 'code_not_found');
    end if;
  end if;

  insert into public.card_reads (restaurant_id, customer_id, staff_id, action, source, result)
  values (v_rid, v_customer, auth.uid(), 'read', case when p_source = 'typed' then 'typed' else 'camera' end, coalesce(v_res ->> 'error', 'ok'));
  return v_res;
end $$;

-- ---------- Caixa: dar selos pelo cartão ------------------------------
-- p_stamps tem padrão 1: a versão anterior do app continua funcionando.
drop function if exists public.give_stamp_from_card(text);
create or replace function public.give_stamp_from_card(p_text text, p_stamps int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_brand uuid;
  v_limit int;
  v_card public.customer_cards%rowtype;
  v_prog uuid;
  v_qr uuid;
  v_new int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if p_stamps is null or p_stamps not between 1 and 10 then return jsonb_build_object('ok', false, 'error', 'invalid_card_stamps'); end if;
  select brand_id, card_daily_visits into v_brand, v_limit from public.restaurants where id = v_rid;
  select * into v_card from public.find_customer_card(p_text);
  if not found then return jsonb_build_object('ok', false, 'error', public.card_miss_reason(p_text, v_brand)); end if;
  if (select brand_id from public.restaurants where id = v_card.restaurant_id) is distinct from v_brand then
    return jsonb_build_object('ok', false, 'error', 'other_store');
  end if;
  -- um por vez para o mesmo cliente na marca (ele pode ter um cartão por unidade)
  perform pg_advisory_xact_lock(hashtextextended(v_card.customer_id::text || v_brand::text, 0));
  -- trava o cartão: se o cliente trocou o código neste instante, o antigo já não vale
  perform 1 from public.customer_cards where token = v_card.token for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'card_replaced'); end if;
  if public.card_visits_today(v_card.customer_id, v_rid) >= v_limit then
    insert into public.card_reads (restaurant_id, customer_id, staff_id, action, result, stamps)
    values (v_rid, v_card.customer_id, auth.uid(), 'stamp', 'card_daily_limit', p_stamps);
    return jsonb_build_object('ok', false, 'error', 'card_daily_limit', 'limit', v_limit);
  end if;

  select id into v_prog from public.loyalty_programs where brand_id = v_brand and is_default and is_active limit 1;
  if v_prog is null then return jsonb_build_object('ok', false, 'error', 'no_program'); end if;

  insert into public.sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, note, expires_at, created_by,
                                    status, used_at, used_by, via_card)
  values (v_rid, v_prog, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          public.gen_short_code(8), p_stamps, 'Selo pelo cartão', now(), auth.uid(), 'used', now(), v_card.customer_id, true)
  returning id into v_qr;

  insert into public.stamp_balances as b
    (customer_id, restaurant_id, program_id, balance, lifetime_earned, visits, first_visit_at, last_visit_at)
  values (v_card.customer_id, v_rid, v_prog, p_stamps, p_stamps, 1, now(), now())
  on conflict (customer_id, program_id) do update
    set balance = b.balance + p_stamps, lifetime_earned = b.lifetime_earned + p_stamps, visits = b.visits + 1,
        last_visit_at = now(), updated_at = now()
  returning balance into v_new;

  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, sale_qr_id)
  values (v_card.customer_id, v_rid, v_prog, 'earn', p_stamps, v_new, v_qr);
  -- os gatilhos do movimento podem ter somado bônus
  select balance into v_new from public.stamp_balances where customer_id = v_card.customer_id and program_id = v_prog;

  insert into public.card_reads (restaurant_id, customer_id, staff_id, action, result, stamps)
  values (v_rid, v_card.customer_id, auth.uid(), 'stamp', 'ok', p_stamps);
  return jsonb_build_object('ok', true, 'balance', v_new, 'stamps_added', p_stamps,
    'customer_name', coalesce((select full_name from public.profiles where id = v_card.customer_id), 'Cliente'));
end $$;

-- ---------- Caixa: resgatar um prêmio pelo cartão ---------------------
-- Só depois do clique de confirmação. As regras são as de confirm_redemption (saldo, estoque, limites, débito único).
create or replace function public.redeem_from_card(p_text text, p_reward uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_store public.restaurants%rowtype;
  v_card public.customer_cards%rowtype;
  v_rw public.rewards%rowtype;
  v_code text;
  v_id uuid;
  v_res jsonb;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select * into v_store from public.restaurants where id = v_rid;
  select * into v_card from public.find_customer_card(p_text);
  if not found then return jsonb_build_object('ok', false, 'error', public.card_miss_reason(p_text, v_store.brand_id)); end if;
  if (select brand_id from public.restaurants where id = v_card.restaurant_id) is distinct from v_store.brand_id then
    return jsonb_build_object('ok', false, 'error', 'other_store');
  end if;
  if v_card.customer_id = auth.uid() then return jsonb_build_object('ok', false, 'error', 'self_card'); end if;
  perform pg_advisory_xact_lock(hashtextextended(v_card.customer_id::text || v_store.brand_id::text, 0));
  perform 1 from public.customer_cards where token = v_card.token for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'card_replaced'); end if;

  select w.* into v_rw from public.rewards w join public.loyalty_programs p on p.id = w.program_id
  where w.id = p_reward and p.brand_id = v_store.brand_id and p.is_default for update of w;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not v_rw.is_active then return jsonb_build_object('ok', false, 'error', 'reward_paused'); end if;

  -- se o cliente já abriu este resgate no app, confirma o mesmo pedido
  select id, code into v_id, v_code from public.redemptions
  where customer_id = v_card.customer_id and reward_id = v_rw.id and status = 'pending' and expires_at > now()
  order by created_at desc limit 1;
  if v_id is null then
    loop
      v_code := public.gen_short_code(6);
      exit when not exists (select 1 from public.redemptions where code = v_code and status = 'pending');
    end loop;
    insert into public.redemptions (customer_id, restaurant_id, program_id, reward_id, reward_name, stamps_cost, code, expires_at)
    values (v_card.customer_id, v_rw.restaurant_id, v_rw.program_id, v_rw.id, v_rw.name, v_rw.stamps_cost, v_code, now() + interval '1 minute')
    returning id into v_id;
    v_res := public.confirm_redemption(v_code);
    if not (v_res ->> 'ok')::boolean then update public.redemptions set status = 'cancelled' where id = v_id; end if;
  else
    v_res := public.confirm_redemption(v_code);
  end if;

  if (v_res ->> 'ok')::boolean then
    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (v_card.customer_id, v_rid, 'Prêmio resgatado',
            v_rw.name || ' foi entregue em ' || v_store.name || ' com o seu cartão. Não foi você? Abra a loja no app e gere um novo código.');
  end if;
  insert into public.card_reads (restaurant_id, customer_id, staff_id, action, result, stamps)
  values (v_rid, v_card.customer_id, auth.uid(), 'redeem', coalesce(v_res ->> 'error', 'ok'), v_rw.stamps_cost);
  return v_res;
end $$;

revoke execute on function public.lookup_wallet_card(text) from public, anon;
revoke execute on function public.scan_counter_code(text, text) from public, anon;
revoke execute on function public.give_stamp_from_card(text, int) from public, anon;
revoke execute on function public.redeem_from_card(text, uuid) from public, anon;
grant execute on function public.lookup_wallet_card(text) to authenticated;
grant execute on function public.scan_counter_code(text, text) to authenticated;
grant execute on function public.give_stamp_from_card(text, int) to authenticated;
grant execute on function public.redeem_from_card(text, uuid) to authenticated;

-- ---------- Segurança: leituras (dono e gerente) ----------------------
create or replace function public.card_reads_list(p_limit int default 200)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select c.id, c.created_at, c.action, c.source, c.result, c.stamps,
      (select p.full_name from public.profiles p where p.id = c.customer_id) as customer,
      coalesce((select s.email from public.restaurant_staff s where s.user_id = c.staff_id and s.restaurant_id = c.restaurant_id limit 1),
               case when c.staff_id = r.owner_id then 'Dono' end) as staff
    from public.card_reads c join public.restaurants r on r.id = c.restaurant_id
    where c.restaurant_id = public.my_restaurant_id() and c.created_at >= now() - interval '90 days'
    order by c.created_at desc limit greatest(1, least(coalesce(p_limit, 200), 500))) x
$$;
revoke execute on function public.card_reads_list(int) from public, anon;
grant execute on function public.card_reads_list(int) to authenticated;

-- ---------- LGPD: o cliente também baixa cartões e leituras -----------
create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'gerado_em', now(),
    'conta', (select jsonb_build_object('id', u.id, 'email', u.email, 'criada_em', u.created_at) from auth.users u where u.id = v_uid),
    'perfil', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'saldos', coalesce((select jsonb_agg(to_jsonb(b)) from public.stamp_balances b where b.customer_id = v_uid), '[]'),
    'movimentos', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.stamp_movements m where m.customer_id = v_uid), '[]'),
    'resgates', coalesce((select jsonb_agg(to_jsonb(r) - 'token' order by r.created_at) from public.redemptions r where r.customer_id = v_uid), '[]'),
    'avisos', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from public.notifications n where n.customer_id = v_uid), '[]'),
    'avaliacoes', coalesce((select jsonb_agg(to_jsonb(v)) from public.reward_reviews v where v.customer_id = v_uid), '[]'),
    'favoritos', coalesce((select jsonb_agg(f.restaurant_id) from public.customer_favorites f where f.customer_id = v_uid), '[]'),
    'cartoes', coalesce((select jsonb_agg(to_jsonb(c) - 'token' - 'short_code') from public.customer_cards c where c.customer_id = v_uid), '[]'),
    'leituras_do_cartao', coalesce((select jsonb_agg(to_jsonb(l) - 'staff_id' order by l.created_at) from public.card_reads l where l.customer_id = v_uid), '[]')
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

notify pgrst, 'reload schema';
