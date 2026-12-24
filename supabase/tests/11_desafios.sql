-- Testes: desafios com prazo. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-0000000fd0a1'
\set OO '00000000-0000-0000-0000-0000000fd0a2'
\set CX '00000000-0000-0000-0000-0000000fd0e1'
\set C1 '00000000-0000-0000-0000-0000000fd0c1'
\set C2 '00000000-0000-0000-0000-0000000fd0c2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@des.test', '{"account_type":"restaurant","restaurant_name":"Bar Desafio"}'),
 (:'OO', 'outro@des.test', '{"account_type":"restaurant","restaurant_name":"Outro Bar"}'),
 (:'C1', 'c1@des.test', '{"full_name":"Ivo"}'),
 (:'C2', 'c2@des.test', '{"full_name":"Jade"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@des.test', '{"account_type":"staff"}', now());
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@des.test', :'OR');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite() is not null as aceito \gset
reset role;

create or replace function pg_temp.sell(p_customer uuid) returns jsonb language plpgsql as $$
declare v_code text;
begin
  -- cada venda é uma visita de outro dia: as anteriores voltam 1 dia
  update public.stamp_movements set created_at = created_at - interval '1 day' where customer_id = p_customer;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000fd0e1', false);
  v_code := public.create_sale_qr(1)->>'short_code';
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  return public.claim_sale_qr(v_code);
end $$;

-- visita antes do desafio não conta
select (pg_temp.sell(:'C1')->>'ok')::boolean as s0 \gset
update stamp_movements set created_at = now() - interval '60 days' where customer_id = :'C1';

set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('valida visitas', public.create_challenge('Verão', 1, now(), now() + interval '10 days', 5)->>'error' = 'invalid_visits');
select pg_temp.ok('valida prazo', public.create_challenge('Verão', 2, now(), now() - interval '1 day', 5)->>'error' = 'invalid_period');
select pg_temp.ok('valida prazo máximo', public.create_challenge('Verão', 2, now(), now() + interval '91 days', 5)->>'error' = 'invalid_period');
select pg_temp.ok('prazo menor que as visitas', public.create_challenge('Verão', 5, now(), now() + interval '2 days', 5)->>'error' = 'too_few_days');
select pg_temp.ok('valida bônus', public.create_challenge('Verão', 2, now(), now() + interval '10 days', 0)->>'error' = 'invalid_bonus');
select public.create_challenge('3 visitas no mês', 2, now() - interval '1 minute', now() + interval '10 days', 5)->>'id' as ch \gset
select pg_temp.ok('cria desafio', :'ch' <> '');
select public.create_challenge('Desafio B', 2, now(), now() + interval '5 days', 1) is not null as b \gset
select public.create_challenge('Desafio C', 2, now(), now() + interval '5 days', 1) is not null as c \gset
select pg_temp.ok('no máximo 3 ativos', public.create_challenge('Desafio D', 2, now(), now() + interval '5 days', 1)->>'error' = 'too_many');
select pg_temp.ok('encerra um', (public.archive_challenge((select id from challenges where title = 'Desafio C'))->>'ok')::boolean);
select pg_temp.ok('depois de encerrar cabe outro', (public.create_challenge('Desafio D', 2, now(), now() + interval '5 days', 1)->>'ok')::boolean);
select set_config('request.jwt.claim.sub', :'OO', false);
select pg_temp.ok('outra loja não encerra', public.archive_challenge(:'ch')->>'error' = 'not_found');
select pg_temp.ok('outra loja não vê', (select count(*) from challenges) = 0);
reset role;
update challenges set starts_at = now() - interval '30 days'; -- as visitas do teste caem em dias anteriores

select (pg_temp.sell(:'C1')->>'ok')::boolean as s1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('cliente vê progresso 1 de 2',
  (select progress = 1 and visits_needed = 2 and not completed from public.store_challenges(:'rr') where id = :'ch'));
reset role;
select (pg_temp.sell(:'C1')->>'ok')::boolean as s2 \gset
select pg_temp.ok('completou: +1 do QR e +5 do desafio, mais os outros desafios ativos',
  (select count(*) from challenge_completions where customer_id = :'C1') = 3
  and exists (select 1 from stamp_movements where customer_id = :'C1' and kind = 'challenge' and delta = 5)
  and (select count(*) from notifications where customer_id = :'C1' and title like 'Desafio completo%') = 3);
select balance as b1 from stamp_balances where customer_id = :'C1' and program_id = :'pr' \gset
select (pg_temp.sell(:'C1')->>'ok')::boolean as s3 \gset
select pg_temp.ok('não completa de novo',
  (select count(*) from challenge_completions where customer_id = :'C1') = 3
  and (select balance from stamp_balances where customer_id = :'C1' and program_id = :'pr') = :b1 + 1);

-- desafio encerrado não conta
select (pg_temp.sell(:'C2')->>'ok')::boolean as t1 \gset
select (pg_temp.sell(:'C2')->>'ok')::boolean as t2 \gset
select pg_temp.ok('encerrado não premia', not exists (select 1 from challenge_completions cc join challenges c on c.id = cc.challenge_id
  where cc.customer_id = :'C2' and c.title = 'Desafio C'));

set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('dono vê quantos completaram', (select completed_count from public.restaurant_challenges() where id = :'ch') = 2);
select set_config('request.jwt.claim.sub', :'C1', false);
do $$ begin
  insert into challenge_completions (challenge_id, customer_id) values ((select id from challenges limit 1), auth.uid());
  raise exception 'cliente não devia inserir';
exception when insufficient_privilege then null; end $$;
reset role;

select 'TODOS OS TESTES DE DESAFIOS PASSARAM';
