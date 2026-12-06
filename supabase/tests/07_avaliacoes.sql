-- Testes: avaliação depois do resgate. Rodar depois das migrations (run.sh).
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
\set R1 '00000000-0000-0000-0000-0000000f0d01'
\set R2 '00000000-0000-0000-0000-0000000f0d02'
\set R3 '00000000-0000-0000-0000-0000000f0d03'
\set RV '00000000-0000-0000-0000-0000000f0d04'
\set RP '00000000-0000-0000-0000-0000000f0d05'
\set RC '00000000-0000-0000-0000-0000000f0d06'
\set RX '00000000-0000-0000-0000-0000000f0d07'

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
update restaurant_staff set user_id = :'CX', accepted_at = now() where email = 'caixa@av.test';

insert into redemptions (id, customer_id, restaurant_id, program_id, reward_name, stamps_cost, code, status, expires_at, confirmed_at, created_at) values
 (:'R1', :'C1', :'rr', :'pr', 'Café grátis', 5, 'AV01', 'confirmed', now(), now() - interval '1 hour', now() - interval '1 hour'),
 (:'R2', :'C1', :'rr', :'pr', 'Bolo', 8, 'AV02', 'confirmed', now(), now() - interval '30 minutes', now() - interval '30 minutes'),
 (:'R3', :'C2', :'rr', :'pr', 'Café grátis', 5, 'AV03', 'confirmed', now(), now() - interval '2 days', now() - interval '2 days'),
 (:'RV', :'C1', :'rr', :'pr', 'Café grátis', 5, 'AV04', 'confirmed', now(), now() - interval '8 days', now() - interval '8 days'),
 (:'RP', :'C1', :'rr', :'pr', 'Café grátis', 5, 'AV05', 'pending', now() + interval '5 minutes', null, now()),
 (:'RC', :'CX', :'rr', :'pr', 'Café grátis', 5, 'AV06', 'confirmed', now(), now() - interval '1 hour', now()),
 (:'RX', :'C2', :'rr', :'pr', 'Bolo', 8, 'AV07', 'pending', now() + interval '5 minutes', null, now());

-- ninguém confirma o próprio resgate
do $$ begin
  update redemptions set status = 'confirmed', confirmed_at = now(), confirmed_by = customer_id
  where id = '00000000-0000-0000-0000-0000000f0d07';
  raise exception 'devia recusar confirmar o próprio resgate';
exception when insufficient_privilege then null; end $$;
update redemptions set status = 'confirmed', confirmed_at = now(), confirmed_by = :'CX' where id = :'RX';
select pg_temp.ok('outra pessoa confirma normalmente', (select status = 'confirmed' from redemptions where id = :'RX'));

set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
update restaurants set google_review_url = 'https://g.page/r/sabor-real/review' where id = :'rr';
do $$ begin
  update restaurants set google_review_url = 'javascript:alert(1)' where id = public.my_restaurant_id();
  raise exception 'link inseguro devia ser recusado';
exception when check_violation then null; end $$;

-- cliente 1
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('lista só resgates confirmados recentes e sem nota',
  (select array_agg(redemption_id order by confirmed_at) from public.my_reviewable_redemptions()) = array[:'R1'::uuid, :'R2'::uuid]);
select pg_temp.ok('nota fora de 1 a 5 é recusada', public.submit_review(:'R1', 0)->>'error' = 'invalid_rating');
select pg_temp.ok('resgate pendente não', public.submit_review(:'RP', 5)->>'error' = 'not_found');
select pg_temp.ok('resgate de outro cliente não', public.submit_review(:'R3', 5)->>'error' = 'not_found');
select pg_temp.ok('resgate com mais de 7 dias não', public.submit_review(:'RV', 5)->>'error' = 'expired');
select pg_temp.ok('avaliação aceita devolve o link do Google',
  public.submit_review(:'R1', 5, '  Café ótimo!  ', false)->>'google_review_url' = 'https://g.page/r/sabor-real/review');
select pg_temp.ok('segunda nota para o mesmo resgate é recusada', public.submit_review(:'R1', 1)->>'error' = 'already_reviewed');
select pg_temp.ok('segunda avaliação na mesma loja no mesmo dia é recusada', public.submit_review(:'R2', 4)->>'error' = 'daily_limit');
do $$ begin
  insert into reward_reviews (redemption_id, customer_id, restaurant_id, reward_name, rating)
  values ('00000000-0000-0000-0000-0000000f0d02', '00000000-0000-0000-0000-0000000f00c1', (select restaurant_id from redemptions limit 1), 'X', 5);
  raise exception 'cliente não deveria inserir direto';
exception when insufficient_privilege then null; end $$;

-- cliente 2, anônimo
select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('cliente 2 avalia anônimo', (public.submit_review(:'R3', 2, 'Veio frio', true)->>'ok')::boolean);
select pg_temp.ok('cliente só vê a própria avaliação', (select count(*) from reward_reviews) = 1);

-- funcionário não avalia a própria loja
select set_config('request.jwt.claim.sub', :'CX', false);
select pg_temp.ok('funcionário não avalia a própria loja', public.submit_review(:'RC', 5)->>'error' = 'own_store');

-- loja: lê e responde
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('dono vê as duas avaliações com a recompensa',
  (select count(*) from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute') where reward_name = 'Café grátis') = 2);
select pg_temp.ok('anônima esconde o nome',
  (select customer_name from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute') where rating = 2) is null);
select pg_temp.ok('dono não lê a tabela direto', (select count(*) from reward_reviews) = 0);
select id as v2 from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute') where rating = 2 \gset
select pg_temp.ok('resposta vazia é recusada', public.reply_review(:'v2', '   ')->>'error' = 'invalid_reply');
select pg_temp.ok('dono responde', (public.reply_review(:'v2', 'Desculpe! Volte que o próximo é por nossa conta.')->>'ok')::boolean);
select pg_temp.ok('dono edita dentro de 24 h', (public.reply_review(:'v2', 'Desculpe! O próximo café é por nossa conta.')->>'ok')::boolean);

select set_config('request.jwt.claim.sub', :'OO', false);
select pg_temp.ok('outra loja não vê', (select count(*) from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute')) = 0);
select pg_temp.ok('outra loja não responde', public.reply_review(:'v2', 'Invasão')->>'error' = 'not_found');

select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite();
select pg_temp.ok('caixa não vê', (select count(*) from public.restaurant_reviews(now() - interval '30 days', now() + interval '1 minute')) = 0);
select pg_temp.ok('caixa não responde', public.reply_review(:'v2', 'Oi')->>'error' = 'not_restaurant');

select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('cliente vê a resposta editada',
  (select reply from reward_reviews where id = :'v2') = 'Desculpe! O próximo café é por nossa conta.');
select pg_temp.ok('cliente recebe um único aviso da resposta',
  (select count(*) from notifications where title = 'Sabor Real respondeu sua avaliação') = 1);
reset role;

-- depois de 24 h a resposta fica fixa
update reward_reviews set reply_at = now() - interval '25 hours' where id = :'v2';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('resposta fixa depois de 24 h', public.reply_review(:'v2', 'Mudei')->>'error' = 'locked');
reset role;

select 'TODOS OS TESTES DE AVALIAÇÃO PASSARAM';
