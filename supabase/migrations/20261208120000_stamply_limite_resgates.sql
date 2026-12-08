-- Limite de resgates por dia (o estoque já existe em rewards.stock)
-- daily_limit: máximo de resgates confirmados da recompensa por dia, somando todos os clientes.
-- customer_daily_limit: máximo por cliente por dia. Nulo = sem limite.
-- "Dia" = dia no fuso da loja da recompensa. Conferido ao gerar o código e de novo ao confirmar.

alter table public.rewards add column if not exists daily_limit int;
alter table public.rewards add column if not exists customer_daily_limit int;
alter table public.rewards drop constraint if exists rewards_daily_limits_check;
alter table public.rewards add constraint rewards_daily_limits_check check (
  (daily_limit is null or daily_limit between 1 and 10000)
  and (customer_daily_limit is null or customer_daily_limit between 1 and 100)
);

create index if not exists idx_redemptions_reward_day on public.redemptions (reward_id, created_at);

-- Início do dia de hoje no fuso da loja
create or replace function public.reward_day_start(p_reward uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select date_trunc('day', now() at time zone coalesce(r.timezone, 'America/Sao_Paulo')) at time zone coalesce(r.timezone, 'America/Sao_Paulo')
  from public.rewards rw join public.restaurants r on r.id = rw.restaurant_id
  where rw.id = p_reward
$$;
revoke execute on function public.reward_day_start(uuid) from public, anon, authenticated;

-- Quanto já foi usado hoje. p_pending conta também códigos pendentes ainda válidos (reserva a vaga).
create or replace function public.reward_usage_today(p_reward uuid, p_customer uuid, p_pending boolean, p_exclude uuid default null)
returns table (total int, mine int) language sql stable security definer set search_path = public as $$
  select count(*)::int,
         count(*) filter (where customer_id = p_customer)::int
  from public.redemptions
  where reward_id = p_reward
    and (p_exclude is null or id <> p_exclude)
    and ((status = 'confirmed' and confirmed_at >= public.reward_day_start(p_reward))
         or (p_pending and status = 'pending' and expires_at > now() and created_at >= public.reward_day_start(p_reward)))
$$;
revoke execute on function public.reward_usage_today(uuid, uuid, boolean, uuid) from public, anon, authenticated;

-- Para a página da loja: quantos ainda restam hoje para mim
create or replace function public.reward_limits_today(p_rewards uuid[])
returns table (reward_id uuid, left_today int, my_left_today int)
language sql stable security definer set search_path = public as $$
  select rw.id,
         case when rw.daily_limit is null then null else greatest(rw.daily_limit - u.total, 0) end,
         case when rw.customer_daily_limit is null or auth.uid() is null then null
              else greatest(rw.customer_daily_limit - u.mine, 0) end
  from public.rewards rw
  cross join lateral public.reward_usage_today(rw.id, auth.uid(), true) u
  where rw.id = any(p_rewards) and (rw.daily_limit is not null or rw.customer_daily_limit is not null)
$$;
revoke execute on function public.reward_limits_today(uuid[]) from public;
grant execute on function public.reward_limits_today(uuid[]) to anon, authenticated;

-- ---------- Cliente gera o código: confere estoque e limites ----------
create or replace function public.create_redemption(p_reward_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_rw public.rewards%rowtype;
  v_bal int;
  v_code text;
  v_row public.redemptions%rowtype;
  v_total int;
  v_mine int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if not public.has_role(v_uid, 'customer') then return jsonb_build_object('ok', false, 'error', 'not_customer'); end if;

  -- trava a recompensa: dois pedidos ao mesmo tempo não furam o limite
  select * into v_rw from public.rewards where id = p_reward_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not v_rw.is_active or not exists (select 1 from public.restaurants where id = v_rw.restaurant_id and is_active) then
    return jsonb_build_object('ok', false, 'error', 'inactive');
  end if;
  if v_rw.stock is not null and v_rw.stock <= 0 then
    return jsonb_build_object('ok', false, 'error', 'out_of_stock');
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

  if v_rw.daily_limit is not null or v_rw.customer_daily_limit is not null then
    select total, mine into v_total, v_mine from public.reward_usage_today(v_rw.id, v_uid, true);
    if v_rw.customer_daily_limit is not null and v_mine >= v_rw.customer_daily_limit then
      return jsonb_build_object('ok', false, 'error', 'customer_daily_limit', 'limit', v_rw.customer_daily_limit);
    end if;
    if v_rw.daily_limit is not null and v_total >= v_rw.daily_limit then
      return jsonb_build_object('ok', false, 'error', 'daily_limit', 'limit', v_rw.daily_limit);
    end if;
  end if;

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

-- ---------- Loja confirma: confere de novo (só confirmados contam) ----------
create or replace function public.confirm_redemption(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_code text := trim(coalesce(p_code, ''));
  v_red public.redemptions%rowtype;
  v_bal public.stamp_balances%rowtype;
  v_rw public.rewards%rowtype;
  v_new int;
  v_name text;
  v_brand uuid;
  v_total int;
  v_mine int;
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

  if v_red.reward_id is not null then
    -- trava a recompensa antes do saldo, na mesma ordem de create_redemption
    select * into v_rw from public.rewards where id = v_red.reward_id for update;
    if found then
      if v_rw.stock is not null and v_rw.stock <= 0 then
        return jsonb_build_object('ok', false, 'error', 'out_of_stock');
      end if;
      if v_rw.daily_limit is not null or v_rw.customer_daily_limit is not null then
        select total, mine into v_total, v_mine from public.reward_usage_today(v_rw.id, v_red.customer_id, false, v_red.id);
        if v_rw.customer_daily_limit is not null and v_mine >= v_rw.customer_daily_limit then
          return jsonb_build_object('ok', false, 'error', 'customer_daily_limit', 'limit', v_rw.customer_daily_limit);
        end if;
        if v_rw.daily_limit is not null and v_total >= v_rw.daily_limit then
          return jsonb_build_object('ok', false, 'error', 'daily_limit', 'limit', v_rw.daily_limit);
        end if;
      end if;
    end if;
  end if;

  select * into v_bal from public.stamp_balances
  where customer_id = v_red.customer_id and program_id = v_red.program_id
  for update;

  if not found or v_bal.balance < v_red.stamps_cost then
    return jsonb_build_object('ok', false, 'error', 'insufficient_stamps',
                              'balance', coalesce(v_bal.balance, 0), 'missing', v_red.stamps_cost - coalesce(v_bal.balance, 0));
  end if;

  if v_red.reward_id is not null and v_rw.stock is not null then
    update public.rewards set stock = stock - 1 where id = v_red.reward_id;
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
