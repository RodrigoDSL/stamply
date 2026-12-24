-- Avisos da loja: avaliação baixa, nota baixa e estoque
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0030ee0000a1'
\set OX '00000000-0000-0000-0000-0030ee0000a2'
\set GE '00000000-0000-0000-0000-0030ee0000b1'
\set CX '00000000-0000-0000-0000-0030ee0000b2'
\set C1 '00000000-0000-0000-0000-0030ee0000c1'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@av.test', '{"account_type":"restaurant","restaurant_name":"Café Avisa"}'),
 (:'OX', 'outro@av.test', '{"account_type":"restaurant","restaurant_name":"Outra"}'),
 (:'GE', 'gerente@av.test', '{"account_type":"staff"}'), (:'CX', 'caixa@av.test', '{"account_type":"staff"}'),
 (:'C1', 'c1@av.test', '{"full_name":"Zuleica"}');
select id as rid, brand_id as brand from restaurants where owner_id = :'OW' \gset
insert into restaurant_staff (restaurant_id, email, role) values (:'rid', 'gerente@av.test', 'manager'), (:'rid', 'caixa@av.test', 'cashier');
select set_config('request.jwt.claim.sub', :'GE', false); select accept_staff_invite();
select set_config('request.jwt.claim.sub', :'CX', false); select accept_staff_invite();
select id as prog from loyalty_programs where brand_id = :'brand' and is_default \gset
insert into rewards (restaurant_id, program_id, name, stamps_cost, stock) values (:'rid', :'prog', 'Bolo', 1, 7) returning id as rw \gset
insert into stamp_balances (customer_id, restaurant_id, program_id, balance, lifetime_earned) values (:'C1', :'rid', :'prog', 50, 50);
insert into redemptions (customer_id, restaurant_id, program_id, reward_id, reward_name, stamps_cost, code, expires_at, status) values
 (:'C1', :'rid', :'prog', :'rw', 'Bolo', 1, 'AVA234', now(), 'confirmed'), (:'C1', :'rid', :'prog', :'rw', 'Bolo', 1, 'AVB234', now(), 'confirmed');

insert into reward_reviews (redemption_id, customer_id, restaurant_id, reward_name, rating, anonymous)
select id, customer_id, restaurant_id, reward_name, case code when 'AVA234' then 2 else 3 end, true from redemptions where code in ('AVA234', 'AVB234');
select pg_temp.ok('só avaliação de 1 ou 2 estrelas avisa', (select count(*) = 1 and bool_and(body like 'Bolo recebeu 2 estrelas%') from store_notices where restaurant_id = :'rid'));
insert into nps_responses (customer_id, restaurant_id, score) values (:'C1', :'rid', 6), (:'C1', :'rid', 7), (:'C1', :'rid', null);
select pg_temp.ok('nota até 6 avisa; 7 e pergunta pulada não', (select count(*) = 1 from store_notices where restaurant_id = :'rid' and kind = 'low_nps'));
select pg_temp.ok('nenhum aviso mostra o nome do cliente', not exists (select 1 from store_notices where title || body like '%Zuleica%'));

update rewards set stock = stock - 1 where id = :'rw';
select pg_temp.ok('estoque 6 ainda não avisa', not exists (select 1 from store_notices where restaurant_id = :'rid' and kind like '%stock'));
update rewards set stock = stock - 1 where id = :'rw';
select pg_temp.ok('chegou a 5: avisa uma vez', (select count(*) = 1 from store_notices where restaurant_id = :'rid' and kind = 'low_stock'));
update rewards set stock = 1 where id = :'rw';
select pg_temp.ok('editar o estoque no painel não avisa', (select count(*) = 1 from store_notices where restaurant_id = :'rid' and kind like '%stock'));

-- pelo caminho de verdade: o último resgate esgota o prêmio
insert into redemptions (customer_id, restaurant_id, program_id, reward_id, reward_name, stamps_cost, code, expires_at)
values (:'C1', :'rid', :'prog', :'rw', 'Bolo', 1, 'AVC234', now() + interval '10 minutes');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select pg_temp.ok('caixa confirma o resgate', (confirm_redemption('AVC234')->>'ok')::boolean);
select pg_temp.ok('caixa vê o resgate esperando, não os avisos da gestão', store_notices_list() = '[]'::jsonb and not exists (select 1 from store_notices));
select set_config('request.jwt.claim.sub', :'OX', false);
select pg_temp.ok('outra loja não vê', store_notices_list() = '[]'::jsonb and not exists (select 1 from store_notices));
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('cliente não vê', store_notices_list() = '[]'::jsonb and not exists (select 1 from store_notices));
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('dono vê os 4, com esgotado', (select count(*) = 4 and bool_and((x->>'unread')::boolean) and bool_or(x->>'kind' = 'out_of_stock') from jsonb_array_elements(store_notices_list()) x));
select mark_store_notices_seen() \gset v_
select pg_temp.ok('dono marcou como visto', (select bool_and(not (x->>'unread')::boolean) from jsonb_array_elements(store_notices_list()) x));
select set_config('request.jwt.claim.sub', :'GE', false);
select pg_temp.ok('para o gerente continua novo', (select count(*) = 4 and bool_and((x->>'unread')::boolean) from jsonb_array_elements(store_notices_list()) x));
do $$ begin
  insert into public.store_notices (restaurant_id, kind, title, body, url) select id, 'low_nps', 'x', 'x', 'x' from public.restaurants limit 1;
  raise exception 'FALHOU: criou aviso direto';
exception when insufficient_privilege then null; end $$;
select 'ok  ninguém cria aviso pelo app';
reset role;
select 'TODOS OS TESTES DOS AVISOS DA LOJA PASSARAM';
