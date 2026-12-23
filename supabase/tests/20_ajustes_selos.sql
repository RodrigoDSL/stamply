-- Testes: dia do selo pelo cartão no fuso da loja, cartões de duas unidades e saldo com bônus. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OA '00000000-0000-0000-0000-0000dd0000a1'
\set C1 '00000000-0000-0000-0000-0000dd0000c1'
\set C2 '00000000-0000-0000-0000-0000dd0000c2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'dono@ajustes.test', '{"account_type":"restaurant","restaurant_name":"Loja Fuso"}'),
 (:'C1', 'c1@ajustes.test', '{"full_name":"Ana"}'),
 (:'C2', 'c2@ajustes.test', '{"full_name":"Bia"}');
select id as ra, brand_id as brand from restaurants where owner_id = :'OA' \gset
select id as prog from loyalty_programs where brand_id = :'brand' and is_default \gset
insert into wallet_passes (customer_id, restaurant_id, provider, object_id) values (:'C1', :'ra', 'google', 'fuso-a');
select card_code as ka from wallet_passes where object_id = 'fuso-a' \gset

-- dia no fuso da loja
set role authenticated;
select set_config('request.jwt.claim.sub', :'OA', false);
select pg_temp.ok('primeiro selo do dia', (public.give_stamp_from_card(:'ka')->>'ok')::boolean);
reset role;
update sale_qr_codes set used_at = public.store_day_start(:'ra') where via_card and used_by = :'C1';
set role authenticated;
select pg_temp.ok('selo na primeira hora do dia da loja conta como hoje', public.give_stamp_from_card(:'ka')->>'error' = 'card_daily_limit');
reset role;
update sale_qr_codes set used_at = public.store_day_start(:'ra') - interval '1 minute' where via_card and used_by = :'C1';
set role authenticated;
select pg_temp.ok('consulta: ontem no fuso da loja não conta', not (public.lookup_wallet_card(:'ka')->>'stamped_today')::boolean);
select pg_temp.ok('selo de ontem à noite não bloqueia o de hoje', (public.give_stamp_from_card(:'ka')->>'ok')::boolean);
reset role;

-- saldo com bônus de nível: Prata a partir da 1ª visita, +2 selos; prêmio de 3 selos sai com o bônus
update restaurants set tiers_enabled = true, tier_silver_visits = 1, tier_gold_visits = 50, tier_silver_bonus = 2 where id = :'ra';
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'ra', :'prog', 'Bolo', 3), (:'ra', :'prog', 'Jantar', 9);
insert into sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, expires_at, created_by)
values (:'ra', :'prog', 'token-bonus-ajustes', 'BONUSAJ1', 1, now() + interval '10 minutes', :'OA');
set role authenticated;
select set_config('request.jwt.claim.sub', :'C2', false);
select public.claim_sale_qr('BONUSAJ1') as r \gset
reset role;
select pg_temp.ok('saldo devolvido inclui o bônus', (:'r'::jsonb->>'balance')::int = 3
  and (:'r'::jsonb->>'balance')::int = (select balance from stamp_balances where customer_id = :'C2' and program_id = :'prog'));
select pg_temp.ok('bônus vem separado dos selos da compra', (:'r'::jsonb->>'stamps_added')::int = 1 and (:'r'::jsonb->>'bonus_stamps')::int = 2);
select pg_temp.ok('prêmio liberado pelo bônus é avisado', (:'r'::jsonb->>'reward_unlocked')::boolean and :'r'::jsonb->'unlocked_rewards'->0->>'name' = 'Bolo');
select pg_temp.ok('próximo prêmio conta com o bônus', (:'r'::jsonb->'next_reward'->>'missing')::int = 6);

update sale_qr_codes set used_at = public.store_day_start(:'ra') - interval '1 minute' where via_card and used_by = :'C1';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OA', false);
select public.give_stamp_from_card(:'ka') as g \gset
reset role;
select pg_temp.ok('caixa vê o saldo com o bônus', (:'g'::jsonb->>'balance')::int = (select balance from stamp_balances where customer_id = :'C1' and program_id = :'prog'));

select 'TODOS OS TESTES DOS AJUSTES DE SELOS PASSARAM';
