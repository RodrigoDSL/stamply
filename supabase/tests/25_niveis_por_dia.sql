-- Testes: níveis e desafios contam 1 visita por dia. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-0000000d2aa1'
\set C1 '00000000-0000-0000-0000-0000000d2ac1'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@npd.test', '{"account_type":"restaurant","restaurant_name":"Café NPD"}'),
 (:'C1', 'c1@npd.test', '{"full_name":"Rui"}');
select id as rr, brand_id as br from restaurants where owner_id = :'OR' \gset
update restaurants set tiers_enabled = true, tier_silver_visits = 2, tier_gold_visits = 3, tier_silver_bonus = 1, tier_gold_bonus = 2 where id = :'rr';

create or replace function pg_temp.sell() returns boolean language plpgsql as $$
declare v_code text;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d2aa1', false);
  v_code := public.create_sale_qr(1)->>'short_code';
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d2ac1', false);
  return (public.claim_sale_qr(v_code)->>'ok')::boolean;
end $$;

select set_config('request.jwt.claim.sub', :'OR', false);
select public.create_challenge('Duas visitas', 2, now(), now() + interval '10 days', 5)->>'id' as ch \gset
update challenges set starts_at = now() - interval '10 days' where id = :'ch';

select pg_temp.ok('3 compras no dia', pg_temp.sell() and pg_temp.sell() and pg_temp.sell());
select pg_temp.ok('valem 1 visita de nível, sem bônus nem aviso', public.brand_visits(:'C1', :'br') = 1
  and not exists (select 1 from stamp_movements where customer_id = :'C1' and kind = 'tier')
  and not exists (select 1 from notifications where customer_id = :'C1' and title like 'Você agora é%'));
select pg_temp.ok('valem 1 visita no desafio', (select progress = 1 and not completed from public.store_challenges(:'rr') where id = :'ch'));

update stamp_movements set created_at = created_at - interval '1 day' where customer_id = :'C1';
select pg_temp.ok('volta no dia seguinte, 2 compras', pg_temp.sell() and pg_temp.sell());
select pg_temp.ok('vira Prata, com 1 aviso só', public.brand_visits(:'C1', :'br') = 2
  and (select count(*) from notifications where customer_id = :'C1' and title like 'Você agora é Prata%') = 1);
select pg_temp.ok('selo extra continua em cada compra', (select count(*) = 2 and sum(delta) = 2 from stamp_movements where customer_id = :'C1' and kind = 'tier'));
select pg_temp.ok('completa o desafio uma vez', (select count(*) from challenge_completions where customer_id = :'C1') = 1);

select 'TODOS OS TESTES DE NÍVEIS POR DIA PASSARAM';
