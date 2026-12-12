-- Caixa lê o QR do cartão da carteira (Google Wallet) na tela "Validar resgate".
-- O QR do cartão passa a levar um código aleatório do cartão (?cartao=…), nunca o id da conta.
-- Selo pelo cartão: 1 por cliente por dia em cada marca, com confirmação na tela do caixa.

alter table public.wallet_passes
  add column if not exists card_code text not null default replace(gen_random_uuid()::text, '-', '');
create unique index if not exists wallet_passes_card_code_key on public.wallet_passes (card_code);

-- selo dado pelo caixa a partir do cartão (para o limite do dia e os relatórios)
alter table public.sale_qr_codes add column if not exists via_card boolean not null default false;

-- aceita a URL do cartão (…?cartao=<código>) ou só o código
create or replace function public.wallet_card_code(p_text text)
returns text language sql immutable as $$
  select case when coalesce(p_text, '') ~ '[?&]cartao=' then substring(p_text from '[?&]cartao=([A-Za-z0-9]+)')
              else nullif(trim(coalesce(p_text, '')), '') end
$$;

-- Caixa: quem é o dono do cartão, saldo na marca e resgates pendentes.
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
  where q.via_card and q.used_by = v_pass.customer_id and r.brand_id = v_brand and q.used_at >= date_trunc('day', now());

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

-- Caixa: 1 selo pelo cartão. Registra como um QR de venda já usado pelo cliente,
-- para valerem as mesmas regras (assinatura, níveis, indicação, desafios, relatórios).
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
  if exists (select 1 from public.sale_qr_codes q join public.restaurants r on r.id = q.restaurant_id
             where q.via_card and q.used_by = v_pass.customer_id and r.brand_id = v_brand
               and q.used_at >= date_trunc('day', now())) then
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

  return jsonb_build_object('ok', true, 'balance', v_new,
    'customer_name', coalesce((select full_name from public.profiles where id = v_pass.customer_id), 'Cliente'));
end $$;

revoke execute on function public.lookup_wallet_card(text) from public, anon;
revoke execute on function public.give_stamp_from_card(text) from public, anon;
grant execute on function public.lookup_wallet_card(text) to authenticated;
grant execute on function public.give_stamp_from_card(text) to authenticated;

notify pgrst, 'reload schema';
