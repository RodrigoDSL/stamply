-- Testes: nível Diamante. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-00000f0000a1'
\set CX '00000000-0000-0000-0000-00000f0000e1'
\set C1 '00000000-0000-0000-0000-00000f0000c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@dia.test', '{"account_type":"restaurant","restaurant_name":"Café Diamante"}'),
 (:'C1', 'c1@dia.test', '{"full_name":"Gil"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@dia.test', '{"account_type":"staff"}', now());
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@dia.test', :'OR');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite() is not null as aceito \gset
reset role;

create or replace function pg_temp.sell(p_customer uuid, p_stamps int) returns jsonb language plpgsql as $$
declare v_code text;
begin
  -- cada venda é uma visita de outro dia: as anteriores voltam 1 dia
  update public.stamp_movements set created_at = created_at - interval '1 day' where customer_id = p_customer;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000f0000e1', false);
  v_code := public.create_sale_qr(p_stamps)->>'short_code';
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  return public.claim_sale_qr(v_code);
end $$;

select pg_temp.ok('tier_for com 3 argumentos continua igual', public.tier_for(99, 5, 15) = 'gold');
select pg_temp.ok('tier_for com Diamante', public.tier_for(29, 5, 15, 30) = 'gold' and public.tier_for(30, 5, 15, 30) = 'diamond');

do $$ begin
  update restaurants set tier_diamond_visits = tier_gold_visits;
  raise exception 'Diamante <= Ouro devia ser recusado';
exception when check_violation then null; end $$;
select 'ok  Diamante igual ao Ouro é recusado';

-- Prata 1, Ouro 2, sem Diamante: 3ª visita continua Ouro
update restaurants set tiers_enabled = true, tier_silver_visits = 1, tier_gold_visits = 2,
  tier_silver_bonus = 0, tier_gold_bonus = 1, tier_diamond_bonus = 3 where id = :'rr';
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s1 \gset
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s2 \gset
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s3 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('Diamante desligado: Ouro é o máximo',
  (select tier = 'gold' and next_tier is null from public.my_tiers() where restaurant_id = :'rr'));
reset role;

-- dono liga Diamante com 4 visitas (pela permissão de coluna)
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
update restaurants set tier_diamond_visits = 4 where id = :'rr';
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('Ouro mostra quanto falta para Diamante',
  (select tier = 'gold' and next_tier = 'diamond' and missing = 1 from public.my_tiers() where restaurant_id = :'rr'));
reset role;

select (select balance from stamp_balances where customer_id = :'C1' and program_id = :'pr') as antes \gset
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s4 \gset
select pg_temp.ok('4ª visita: Diamante, +3 e aviso',
  (select balance from stamp_balances where customer_id = :'C1' and program_id = :'pr') = :antes + 1 + 3
  and (select count(*) from notifications where customer_id = :'C1' and title like 'Você agora é Diamante%') = 1
  and exists (select 1 from stamp_movements where customer_id = :'C1' and kind = 'tier' and note = 'Bônus de nível Diamante'));

set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('lista de clientes mostra Diamante',
  (select tier = 'diamond' from public.restaurant_customers() where customer_id = :'C1'));
select pg_temp.ok('público Diamante', (select count(*) from public.campaign_audience('tier_diamond')) = 1);
select pg_temp.ok('público Ouro inclui Diamante', (select count(*) from public.campaign_audience('tier_gold')) = 1);
insert into campaigns (restaurant_id, title, message, audience) values (:'rr', 'Só Diamante', 'Oi', 'tier_diamond');
reset role;

select 'TODOS OS TESTES DO NÍVEL DIAMANTE PASSARAM';
