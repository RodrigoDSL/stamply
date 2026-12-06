-- Testes: avaliação pós-visita. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-0000000f00a1'
\set OO '00000000-0000-0000-0000-0000000f00a2'
\set C1 '00000000-0000-0000-0000-0000000f00c1'
\set C2 '00000000-0000-0000-0000-0000000f00c2'
\set CX '00000000-0000-0000-0000-0000000f00e1'
\set M1 '00000000-0000-0000-0000-0000000f0e01'
\set M2 '00000000-0000-0000-0000-0000000f0e02'
\set MV '00000000-0000-0000-0000-0000000f0e03'
\set MR '00000000-0000-0000-0000-0000000f0e04'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@av.test', '{"account_type":"restaurant","restaurant_name":"Sabor Real"}'),
 (:'OO', 'outro@av.test', '{"account_type":"restaurant","restaurant_name":"Outro Sabor"}'),
 (:'C1', 'c1@av.test', '{"full_name":"Marina"}'),
 (:'C2', 'c2@av.test', '{"full_name":"Paulo"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@av.test', '{"account_type":"staff"}', now());
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@av.test', :'OR');

insert into stamp_movements (id, customer_id, restaurant_id, program_id, kind, delta, balance_after, created_at) values
 (:'M1', :'C1', :'rr', :'pr', 'earn', 1, 1, now() - interval '1 hour'),
 (:'M2', :'C2', :'rr', :'pr', 'earn', 1, 1, now() - interval '2 days'),
 (:'MV', :'C1', :'rr', :'pr', 'earn', 1, 2, now() - interval '8 days'),
 (:'MR', :'C1', :'rr', :'pr', 'redeem', -1, 1, now());

-- dono, gerente e loja definem o link do Google
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
update restaurants set google_review_url = 'https://g.page/r/sabor-real/review' where id = :'rr';
do $$ begin
  update restaurants set google_review_url = 'javascript:alert(1)' where id = public.my_restaurant_id();
  raise exception 'link inseguro devia ser recusado';
exception when check_violation then null; end $$;

-- cliente 1
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('lista só as visitas recentes ainda sem nota',
  (select array_agg(movement_id) from public.my_reviewable_visits()) = array[:'M1'::uuid]);
select pg_temp.ok('nota fora de 1 a 5 é recusada', public.submit_review(:'M1', 6)->>'error' = 'invalid_rating');
select pg_temp.ok('resgate não é visita avaliável', public.submit_review(:'MR', 5)->>'error' = 'not_found');
select pg_temp.ok('visita de outro cliente não', public.submit_review(:'M2', 5)->>'error' = 'not_found');
select pg_temp.ok('visita com mais de 7 dias não', public.submit_review(:'MV', 5)->>'error' = 'expired');
select pg_temp.ok('avaliação aceita devolve o link do Google',
  public.submit_review(:'M1', 5, '  Ótimo café!  ', false)->>'google_review_url' = 'https://g.page/r/sabor-real/review');
select pg_temp.ok('segunda nota para a mesma visita é recusada', public.submit_review(:'M1', 1)->>'error' = 'already_reviewed');
select pg_temp.ok('visita avaliada sai da lista', not exists (select 1 from public.my_reviewable_visits()));
do $$ begin
  insert into visit_reviews (movement_id, customer_id, restaurant_id, rating)
  select id, customer_id, restaurant_id, 5 from stamp_movements where id = '00000000-0000-0000-0000-0000000f0e02';
  raise exception 'cliente não deveria inserir direto';
exception when insufficient_privilege then null; end $$;

-- cliente 2, anônimo
select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('cliente 2 avalia anônimo', (public.submit_review(:'M2', 2, 'Demorou', true)->>'ok')::boolean);
select pg_temp.ok('cliente só vê a própria avaliação', (select count(*) from visit_reviews) = 1);

-- loja
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('dono vê as duas avaliações', (select count(*) from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute')) = 2);
select pg_temp.ok('comentário sem espaços nas pontas e com nome',
  exists (select 1 from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute') where comment = 'Ótimo café!' and customer_name = 'Marina'));
select pg_temp.ok('anônima esconde o nome',
  (select customer_name from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute') where rating = 2) is null);
select pg_temp.ok('dono não lê a tabela direto', (select count(*) from visit_reviews) = 0);

select set_config('request.jwt.claim.sub', :'OO', false);
select pg_temp.ok('outra loja não vê', (select count(*) from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute')) = 0);

select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite();
select pg_temp.ok('caixa não vê', (select count(*) from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute')) = 0);
reset role;

select 'TODOS OS TESTES DE AVALIAÇÃO PASSARAM';
