-- Ajustes do cartão da carteira e do saldo mostrado ao receber selos.
-- 1) "1 selo por dia pelo cartão" passa a virar à meia-noite da loja (antes virava à meia-noite UTC, 21h em Brasília).
-- 2) O limite vale mesmo com cartões de duas unidades da marca lidos ao mesmo tempo.
-- 3) O saldo devolvido ao cliente e ao caixa já inclui os bônus (nível, indicação, desafio),
--    e o prêmio liberado pelo bônus aparece na hora.

create or replace function public.store_day_start(p_rid uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select date_trunc('day', now() at time zone coalesce(r.timezone, 'America/Sao_Paulo')) at time zone coalesce(r.timezone, 'America/Sao_Paulo')
  from public.restaurants r where r.id = p_rid
$$;
revoke execute on function public.store_day_start(uuid) from public, anon, authenticated;

create or replace function public.lookup_wallet_card(p_text text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_brand uuid;
  v_pass public.wallet_passes%rowtype;
  v_prog uuid;
  v_bal int;
  v_today int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select brand_id into v_brand from public.restaurants where id = v_rid;
  select * into v_pass from public.wallet_passes where card_code = public.wallet_card_code(p_text);
  if not found then return jsonb_build_object('ok', false, 'error', 'card_not_found'); end if;
  if (select brand_id from public.restaurants where id = v_pass.restaurant_id) is distinct from v_brand then
    return jsonb_build_object('ok', false, 'error', 'other_store');
  end if;

  select id into v_prog from public.loyalty_programs where brand_id = v_brand and is_default and is_active limit 1;
  select balance into v_bal from public.stamp_balances where customer_id = v_pass.customer_id and program_id = v_prog;
  select count(*) into v_today from public.sale_qr_codes q
  join public.restaurants r on r.id = q.restaurant_id
  where q.via_card and q.used_by = v_pass.customer_id and r.brand_id = v_brand and q.used_at >= public.store_day_start(v_rid);

  return jsonb_build_object(
    'ok', true,
    'customer_name', coalesce((select full_name from public.profiles where id = v_pass.customer_id), 'Cliente'),
    'balance', coalesce(v_bal, 0),
    'stamped_today', v_today > 0,
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('code', d.code, 'reward_name', d.reward_name, 'expires_at', d.expires_at) order by d.created_at desc)
      from public.redemptions d join public.restaurants r on r.id = d.restaurant_id
      where d.customer_id = v_pass.customer_id and r.brand_id = v_brand and d.status = 'pending' and d.expires_at > now()
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.give_stamp_from_card(p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_brand uuid;
  v_pass public.wallet_passes%rowtype;
  v_prog uuid;
  v_qr uuid;
  v_new int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select brand_id into v_brand from public.restaurants where id = v_rid;
  select * into v_pass from public.wallet_passes where card_code = public.wallet_card_code(p_text) for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'card_not_found'); end if;
  if (select brand_id from public.restaurants where id = v_pass.restaurant_id) is distinct from v_brand then
    return jsonb_build_object('ok', false, 'error', 'other_store');
  end if;
  -- um por vez para o mesmo cliente na marca (ele pode ter um cartão por unidade)
  perform pg_advisory_xact_lock(hashtextextended(v_pass.customer_id::text || v_brand::text, 0));
  if exists (select 1 from public.sale_qr_codes q join public.restaurants r on r.id = q.restaurant_id
             where q.via_card and q.used_by = v_pass.customer_id and r.brand_id = v_brand
               and q.used_at >= public.store_day_start(v_rid)) then
    return jsonb_build_object('ok', false, 'error', 'card_daily_limit');
  end if;

  select id into v_prog from public.loyalty_programs where brand_id = v_brand and is_default and is_active limit 1;
  if v_prog is null then return jsonb_build_object('ok', false, 'error', 'no_program'); end if;

  insert into public.sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, note, expires_at, created_by,
                                    status, used_at, used_by, via_card)
  values (v_rid, v_prog, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          public.gen_short_code(8), 1, 'Selo pelo cartão da carteira', now(), auth.uid(), 'used', now(), v_pass.customer_id, true)
  returning id into v_qr;

  insert into public.stamp_balances as b
    (customer_id, restaurant_id, program_id, balance, lifetime_earned, visits, first_visit_at, last_visit_at)
  values (v_pass.customer_id, v_rid, v_prog, 1, 1, 1, now(), now())
  on conflict (customer_id, program_id) do update
    set balance = b.balance + 1, lifetime_earned = b.lifetime_earned + 1, visits = b.visits + 1,
        last_visit_at = now(), updated_at = now()
  returning balance into v_new;

  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, sale_qr_id)
  values (v_pass.customer_id, v_rid, v_prog, 'earn', 1, v_new, v_qr);
  -- os gatilhos do movimento podem ter somado bônus
  select balance into v_new from public.stamp_balances where customer_id = v_pass.customer_id and program_id = v_prog;

  return jsonb_build_object('ok', true, 'balance', v_new,
    'customer_name', coalesce((select full_name from public.profiles where id = v_pass.customer_id), 'Cliente'));
end $$;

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
  -- os gatilhos do movimento podem ter somado bônus (nível, indicação, desafio)
  select balance into v_new from public.stamp_balances where customer_id = v_uid and program_id = v_qr.program_id;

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
    'bonus_stamps', greatest(0, v_new - v_old - v_qr.stamps),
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

notify pgrst, 'reload schema';
