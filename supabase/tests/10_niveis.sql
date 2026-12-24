-- Testes: níveis de cliente. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-00000e0000a1'
\set CX '00000000-0000-0000-0000-00000e0000e1'
\set C1 '00000000-0000-0000-0000-00000e0000c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@niv.test', '{"account_type":"restaurant","restaurant_name":"Café Nível"}'),
 (:'C1', 'c1@niv.test', '{"full_name":"Gil"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@niv.test', '{"account_type":"staff"}', now());
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@niv.test', :'OR');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite() is not null as aceito \gset
reset role;

create or replace function pg_temp.sell(p_customer uuid, p_stamps int) returns jsonb language plpgsql as $$
declare v_code text;
begin
  -- cada venda é uma visita de outro dia: as anteriores voltam 1 dia
  update public.stamp_movements set created_at = created_at - interval '1 day' where customer_id = p_customer;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000e0000e1', false);
  v_code := public.create_sale_qr(p_stamps)->>'short_code';
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  return public.claim_sale_qr(v_code);
end $$;

select pg_temp.ok('tier_for', public.tier_for(0, 5, 15) = 'bronze' and public.tier_for(5, 5, 15) = 'silver'
  and public.tier_for(14, 5, 15) = 'silver' and public.tier_for(15, 5, 15) = 'gold');

do $$ begin
  update restaurants set tier_silver_visits = 15, tier_gold_visits = 15;
  raise exception 'Prata >= Ouro devia ser recusado';
exception when check_violation then null; end $$;

-- desligado: nada
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s1 \gset
select pg_temp.ok('desligado: sem bônus de nível', not exists (select 1 from stamp_movements where kind = 'tier'));

-- liga com números pequenos: Prata 2, Ouro 3, bônus 1 e 2
update restaurants set tiers_enabled = true, tier_silver_visits = 2, tier_gold_visits = 3, tier_silver_bonus = 1, tier_gold_bonus = 2 where id = :'rr';
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s2 \gset
select pg_temp.ok('2ª visita: Prata, +1 e aviso de subida',
  (select balance from stamp_balances where customer_id = :'C1' and program_id = :'pr') = 3
  and (select count(*) from notifications where customer_id = :'C1' and title like '%Prata%') = 1);
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s3 \gset
select pg_temp.ok('3ª visita: Ouro, +2',
  (select balance from stamp_balances where customer_id = :'C1' and program_id = :'pr') = 6
  and (select count(*) from notifications where customer_id = :'C1' and title like '%Ouro%') = 1);
select (pg_temp.sell(:'C1', 1)->>'ok')::boolean as s4 \gset
select pg_temp.ok('4ª visita: continua Ouro, +2, sem novo aviso',
  (select balance from stamp_balances where customer_id = :'C1' and program_id = :'pr') = 9
  and (select count(*) from notifications where customer_id = :'C1' and title like '%Ouro%') = 1
  and (select count(*) from stamp_movements where kind = 'tier') = 3);

-- visitas antigas não contam
update stamp_movements set created_at = now() - interval '400 days' where customer_id = :'C1' and kind = 'earn';
select pg_temp.ok('visitas com mais de 1 ano não contam',
  public.brand_visits(:'C1', (select brand_id from restaurants where id = :'rr')) = 0);
update stamp_movements m set created_at = now() - x.n * interval '1 day'
  from (select id, row_number() over (order by id) - 1 as n from stamp_movements where customer_id = :'C1' and kind = 'earn') x where x.id = m.id;

-- cliente vê o próprio nível
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('my_tiers do cliente',
  (select tier = 'gold' and visits = 4 and enabled and next_tier is null and missing = 0 from public.my_tiers() where restaurant_id = :'rr'));

-- dono: lista e público
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('lista de clientes mostra o nível',
  (select tier = 'gold' and visits_12m = 4 from public.restaurant_customers() where customer_id = :'C1'));
select pg_temp.ok('público Ouro', (select count(*) from public.campaign_audience('tier_gold')) = 1);
insert into campaigns (restaurant_id, title, message, audience) values (:'rr', 'Só Ouro', 'Oi', 'tier_gold');
reset role;

select 'TODOS OS TESTES DE NÍVEIS PASSARAM';
