-- Testes: 1 visita por cliente por dia (fuso da loja) nos números do painel. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-0000000d1aa1'
\set C1 '00000000-0000-0000-0000-0000000d1ac1'
\set C2 '00000000-0000-0000-0000-0000000d1ac2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@dia.test', '{"account_type":"restaurant","restaurant_name":"Café Dia"}'),
 (:'C1', 'c1@dia.test', '{"full_name":"Lia"}'),
 (:'C2', 'c2@dia.test', '{"full_name":"Noel"}');
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
delete from rewards where program_id = :'pr';

create or replace function pg_temp.sell(p_customer uuid, p_stamps int) returns boolean language plpgsql as $$
declare v_code text;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d1aa1', false);
  v_code := public.create_sale_qr(p_stamps)->>'short_code';
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  return (public.claim_sale_qr(v_code)->>'ok')::boolean;
end $$;
-- hora local da loja, n dias atrás
create or replace function pg_temp.at_local(p_days int, p_time time) returns timestamptz language sql as $$
  select ((now() at time zone 'America/Sao_Paulo')::date - p_days + p_time) at time zone 'America/Sao_Paulo'
$$;

-- Lia compra 3 vezes no mesmo dia; Noel, 1 vez
select pg_temp.ok('vendas', pg_temp.sell(:'C1', 1) and pg_temp.sell(:'C1', 2) and pg_temp.sell(:'C1', 1) and pg_temp.sell(:'C2', 1));
-- um bônus não é visita, mas é selo emitido
select public.credit_bonus(:'C2', :'rr', :'pr', 2, 'Teste', 'tier');

set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select public.get_restaurant_stats(30) as st \gset
select pg_temp.ok('3 compras no dia = 1 visita', (:'st')::jsonb->>'visits' = '2');
select pg_temp.ok('mesmo dia não é retorno', ((:'st')::jsonb->>'return_rate')::numeric = 0 and (:'st')::jsonb->>'returning_customers' = '0');
select pg_temp.ok('todos os selos contam, com bônus', (:'st')::jsonb->>'stamps_issued' = '7');
select pg_temp.ok('média de selos por visita', ((:'st')::jsonb->>'avg_stamps_per_visit')::numeric = 2.5);
select pg_temp.ok('por hora e por dia da semana somam as visitas',
  (select sum(x::int) from jsonb_array_elements_text((:'st')::jsonb->'by_hour') x) = 2
  and (select sum(x::int) from jsonb_array_elements_text((:'st')::jsonb->'by_weekday') x) = 2);
select pg_temp.ok('por dia', (select (d->>'visits')::int = 2 and (d->>'stamps')::int = 7
  from jsonb_array_elements((:'st')::jsonb->'daily') d order by d->>'date' desc limit 1));
select pg_temp.ok('gráfico de 90 dias tem 90 dias', jsonb_array_length(public.get_restaurant_stats(90)->'daily') = 90);
select pg_temp.ok('lista de clientes: 1 visita', (select visits = 1 from public.restaurant_customers() where customer_id = :'C1'));
select pg_temp.ok('unidades: 1 visita por cliente', (select visits = 2 from public.units_summary(now() - interval '1 day', now() + interval '1 minute') where id = :'rr'));
reset role;
select pg_temp.ok('risco: 1 visita', (select visits = 1 and avg_gap_days is null from public.customer_rfm(:'rr') where customer_id = :'C1'));
select pg_temp.ok('API: 1 visita', (select (x->>'visits')::int = 1 from jsonb_array_elements(public.api_customers(:'rr')) x where x->>'customer_id' = :'C1'));

-- 23:30 e 00:30 são dias diferentes na loja, mesmo sendo o mesmo dia em UTC
update stamp_movements set created_at = pg_temp.at_local(3, '23:30') where id = (select id from stamp_movements where customer_id = :'C1' and kind = 'earn' limit 1);
update stamp_movements set created_at = pg_temp.at_local(2, '00:30') where id = (select id from stamp_movements where customer_id = :'C1' and kind = 'earn' and created_at > pg_temp.at_local(1, '00:00') limit 1);
update stamp_movements set created_at = pg_temp.at_local(2, '09:00') where id = (select id from stamp_movements where customer_id = :'C1' and kind = 'earn' and created_at > pg_temp.at_local(1, '00:00') limit 1);
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('dias diferentes contam como retorno (fuso da loja)',
  (public.get_restaurant_stats(30)->>'return_rate')::numeric = 50 and public.get_restaurant_stats(30)->>'visits' = '3');
select pg_temp.ok('lista de clientes: 2 visitas', (select visits = 2 from public.restaurant_customers() where customer_id = :'C1'));
select pg_temp.ok('frequente exige 4 dias, não 4 compras', (select count(*) from public.campaign_audience('frequent')) = 0);
reset role;
select pg_temp.ok('ritmo em dias', (select visits = 2 and avg_gap_days = 1 from public.customer_rfm(:'rr') where customer_id = :'C1'));

-- período alinhado ao começo do dia: 7 dias = hoje e os 6 anteriores
update stamp_movements set created_at = pg_temp.at_local(7, '23:59') where customer_id = :'C2' and kind = 'earn';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('7 dias não pega o 8º dia', (public.get_restaurant_stats(7)->>'active_customers')::int = 1);

-- perto do prêmio: vale a próxima recompensa, não só a mais barata
reset role;
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'rr', :'pr', 'Café', 2), (:'rr', :'pr', 'Bolo', 6);
update stamp_balances set balance = 5 where customer_id = :'C1' and program_id = :'pr';
update stamp_balances set balance = 3 where customer_id = :'C2' and program_id = :'pr';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('perto do prêmio de 6 com 5 selos', (public.get_restaurant_stats(30)->>'near_reward_customers')::int = 1);
select pg_temp.ok('público perto do prêmio igual ao painel',
  (select array_agg(customer_id) from public.campaign_audience('near_reward')) = array[:'C1'::uuid]);
reset role;

select 'TODOS OS TESTES DE VISITA POR DIA PASSARAM';
