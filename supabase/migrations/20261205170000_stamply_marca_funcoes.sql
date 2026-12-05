-- Fase A, tarefa 2: programa e resgate valem para todas as unidades da marca.
-- create_sale_qr resolve o programa pela marca; confirm_redemption aceita
-- resgates feitos em qualquer unidade da mesma marca. claim_sale_qr e
-- create_redemption não mudam: seguem o programa gravado no QR/recompensa.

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

  -- programa da MARCA: unidades da mesma marca usam o mesmo programa
  select lp.id into v_prog from public.loyalty_programs lp
  where lp.brand_id = (select r.brand_id from public.restaurants r where r.id = v_rid) and lp.is_active
    and (case when p_program_id is null then lp.is_default else lp.id = p_program_id end)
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
  v_brand uuid;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select brand_id into v_brand from public.restaurants where id = v_rid;

  -- aceita a URL do QR (…/r/<token>) ou o código digitado
  if v_code ~ '/r/' then v_code := substring(v_code from '/r/([^/?#]+)'); end if;
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select * into v_red from public.redemptions
  where restaurant_id in (select r.id from public.restaurants r where r.brand_id = v_brand)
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

notify pgrst, 'reload schema';
