-- Equipe: PIN no balcão, quem atendeu e atividade por pessoa
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned
create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;
create or replace function pg_temp.sou(p uuid, p_token text default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p::text, false);
  perform set_config('request.headers', case when p_token is null then '' else json_build_object('x-counter-token', p_token)::text end, false);
end $$;

\set OW '00000000-0000-0000-0000-0029ee0000a1'
\set OX '00000000-0000-0000-0000-0029ee0000a2'
\set ST '00000000-0000-0000-0000-0029ee0000b1'
\set GE '00000000-0000-0000-0000-0029ee0000b2'
\set C1 '00000000-0000-0000-0000-0029ee0000c1'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@eq.test', '{"account_type":"restaurant","restaurant_name":"Café Equipe"}'),
 (:'OX', 'outro@eq.test', '{"account_type":"restaurant","restaurant_name":"Outra Loja"}'),
 (:'ST', 'balcao@eq.test', '{"account_type":"staff"}'), (:'GE', 'gerente@eq.test', '{"account_type":"staff"}'),
 (:'C1', 'c1@eq.test', '{"full_name":"Ana"}');
select id as rid, brand_id as brand from restaurants where owner_id = :'OW' \gset
insert into restaurant_staff (restaurant_id, email, role) values (:'rid', 'balcao@eq.test', 'cashier'), (:'rid', 'gerente@eq.test', 'manager');
select pg_temp.sou(:'ST'); select accept_staff_invite();
select pg_temp.sou(:'GE'); select accept_staff_invite();

set role authenticated;
select pg_temp.sou(:'OW');
select save_counter_person(null, 'Bruna', '7391') as j \gset
select pg_temp.ok('dono cadastra pessoa com PIN', (:'j'::jsonb->>'ok')::boolean);
select :'j'::jsonb->>'id' as bru \gset
select save_counter_person(null, 'Caio', '2580')->>'id' as cai \gset
select pg_temp.ok('PIN fraco é recusado', save_counter_person(null, 'X', '1111')->>'error' = 'weak_pin' and save_counter_person(null, 'X', '1234')->>'error' = 'weak_pin');
select pg_temp.ok('PIN precisa de 4 números', save_counter_person(null, 'X', '12a4')->>'error' = 'invalid_pin' and save_counter_person(null, 'X', null)->>'error' = 'invalid_pin');
select pg_temp.ok('nome repetido é recusado', save_counter_person(null, 'bruna', '8264')->>'error' = 'name_taken');
update restaurant_staff set name = 'Tablet do balcão' where email = 'balcao@eq.test';
select pg_temp.ok('dono dá nome a quem tem login', (select name = 'Tablet do balcão' from restaurant_staff where email = 'balcao@eq.test'));
select pg_temp.sou(:'GE');
select pg_temp.ok('gerente não cadastra nem remove', save_counter_person(null, 'Y', '8264')->>'error' = 'not_owner' and remove_counter_person(:'bru')->>'error' = 'not_found');
select pg_temp.sou(:'OX');
select pg_temp.ok('outra loja não vê, não entra e não remove', counter_people_list() = '[]'::jsonb
  and counter_login(:'bru', '7391')->>'error' = 'not_found' and remove_counter_person(:'bru')->>'error' = 'not_found');
select pg_temp.sou(:'C1');
select pg_temp.ok('cliente não vê a lista', counter_people_list() = '[]'::jsonb);
do $$ begin
  perform 1 from public.counter_people;
  raise exception 'FALHOU: PIN lido direto';
exception when insufficient_privilege then null; end $$;
select 'ok  tabela dos PINs fechada para o app';

select pg_temp.sou(:'ST');
select pg_temp.ok('balcão vê só nome, cargo e bloqueio', (select count(*) = 2 and bool_and((select array_agg(k order by k) from jsonb_object_keys(x) k) = array['id', 'locked', 'name', 'role']) from jsonb_array_elements(counter_people_list()) x));
select pg_temp.ok('PIN errado avisa quantas faltam', counter_login(:'bru', '0000')->>'left' = '4');
select counter_login(:'bru', '7391') as j \gset
select pg_temp.ok('PIN certo entra e zera os erros', (:'j'::jsonb->>'ok')::boolean and :'j'::jsonb->>'name' = 'Bruna');
select :'j'::jsonb->>'token' as tb \gset
select counter_login(:'cai', '2580')->>'token' as tc \gset

-- selos: um pela Bruna, outro pelo Caio, no mesmo aparelho
select pg_temp.sou(:'ST', :'tb');
select create_sale_qr(p_stamps => 3) as q1 \gset
select pg_temp.sou(:'ST', :'tc');
select create_sale_qr(p_stamps => 2) as q2 \gset
select pg_temp.sou(:'ST');
select create_sale_qr(p_stamps => 1) as q3 \gset
reset role;
select pg_temp.ok('cada venda no nome de quem atendeu', (select counter_person_id = :'bru' and created_by = :'ST' from sale_qr_codes where id = (:'q1'::jsonb->>'id')::uuid)
  and (select counter_person_id = :'cai' from sale_qr_codes where id = (:'q2'::jsonb->>'id')::uuid)
  and (select counter_person_id is null from sale_qr_codes where id = (:'q3'::jsonb->>'id')::uuid));
update sale_qr_codes set status = 'used', used_at = now(), used_by = :'C1' where restaurant_id = :'rid';

-- resgate confirmado pela Bruna
select id as prog from loyalty_programs where brand_id = :'brand' and is_default \gset
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'rid', :'prog', 'Café', 2) returning id as rw \gset
insert into stamp_balances (customer_id, restaurant_id, program_id, balance, lifetime_earned) values (:'C1', :'rid', :'prog', 6, 6);
insert into redemptions (customer_id, restaurant_id, program_id, reward_id, reward_name, stamps_cost, code, expires_at)
values (:'C1', :'rid', :'prog', :'rw', 'Café', 2, 'EQP234', now() + interval '10 minutes');
set role authenticated;
select pg_temp.sou(:'ST', :'tb');
select pg_temp.ok('resgate confirmado', (confirm_redemption('EQP234')->>'ok')::boolean);
select pg_temp.sou(:'OW');
select pg_temp.ok('resgate no nome da Bruna', (select counter_person_id = :'bru' from redemptions where code = 'EQP234'));

select team_activity(1) as t \gset
select pg_temp.ok('atividade separa as pessoas', (select count(*) = 3 from jsonb_array_elements(:'t'::jsonb))
  and exists (select 1 from jsonb_array_elements(:'t'::jsonb) x where x->>'name' = 'Bruna' and x->>'stamps' = '3' and x->>'rewards' = '1')
  and exists (select 1 from jsonb_array_elements(:'t'::jsonb) x where x->>'name' = 'Tablet do balcão' and x->>'stamps' = '1'));
select pg_temp.sou(:'GE');
select pg_temp.ok('gerente vê a atividade', jsonb_array_length(team_activity(1)) = 3);
select pg_temp.sou(:'ST');
select pg_temp.ok('caixa não vê a atividade', team_activity(1) = '[]'::jsonb);
select pg_temp.sou(:'OX');
select pg_temp.ok('outra loja não vê a atividade', team_activity(90) = '[]'::jsonb);

-- identificação de outro aparelho/conta não serve; removido perde na hora
select pg_temp.sou(:'GE', :'tb');
do $$ begin
  perform create_sale_qr(p_stamps => 1);
  raise exception 'FALHOU: usou a identificação de outra conta';
exception when raise_exception then if sqlerrm <> 'counter_session_ended' then raise; end if; end $$;
select 'ok  identificação não passa de uma conta para outra';
select pg_temp.sou(:'OW');
select pg_temp.ok('trocar o PIN', (save_counter_person(:'cai', 'Caio Lima', '9047')->>'ok')::boolean);
select pg_temp.sou(:'ST', :'tc');
do $$ begin
  perform create_sale_qr(p_stamps => 1);
  raise exception 'FALHOU: PIN trocado continuou valendo';
exception when raise_exception then if sqlerrm <> 'counter_session_ended' then raise; end if; end $$;
select 'ok  PIN trocado encerra quem estava dentro';
select pg_temp.sou(:'OW');
select pg_temp.ok('remover', (remove_counter_person(:'bru')->>'ok')::boolean);
select pg_temp.ok('sai da lista do balcão', jsonb_array_length(counter_people_list()) = 1);
select pg_temp.sou(:'ST', :'tb');
do $$ begin
  perform create_sale_qr(p_stamps => 1);
  raise exception 'FALHOU: removida continuou dando selo';
exception when raise_exception then if sqlerrm <> 'counter_session_ended' then raise; end if; end $$;
select 'ok  removida perde o acesso na hora';
select pg_temp.sou(:'OW');
select pg_temp.ok('histórico guarda o nome de quem saiu', exists (select 1 from jsonb_array_elements(team_activity(1)) x where x->>'name' = 'Bruna'));

-- 5 erros bloqueiam, até com o PIN certo; o dono libera trocando o PIN
select pg_temp.sou(:'ST');
select counter_login(:'cai', '0001'), counter_login(:'cai', '0002'), counter_login(:'cai', '0003'), counter_login(:'cai', '0004') \gset x_
select pg_temp.ok('5º erro bloqueia', counter_login(:'cai', '0005')->>'error' = 'pin_locked');
select pg_temp.ok('bloqueado não entra nem com o PIN certo', counter_login(:'cai', '9047')->>'error' = 'pin_locked');
select pg_temp.sou(:'OW');
select save_counter_person(:'cai', 'Caio Lima', '6183') \gset y_
select pg_temp.sou(:'ST');
select counter_login(:'cai', '6183')->>'token' as tc \gset
select pg_temp.ok('PIN novo libera', :'tc' <> '');
select counter_logout(:'tc') \gset z_
select pg_temp.sou(:'ST', :'tc');
do $$ begin
  perform create_sale_qr(p_stamps => 1);
  raise exception 'FALHOU: saiu e continuou valendo';
exception when raise_exception then if sqlerrm <> 'counter_session_ended' then raise; end if; end $$;
select 'ok  trocar de pessoa encerra a anterior';

-- alerta de volume sai no nome da pessoa, não do tablet
reset role;
select pg_temp.sou(:'OW');
update sale_qr_codes set stamps = 30 where id = (:'q1'::jsonb->>'id')::uuid;
select scan_fraud(:'rid', (now() at time zone 'America/Sao_Paulo')::date) \gset w_
set role authenticated;
select pg_temp.ok('alerta mostra a pessoa', exists (select 1 from jsonb_array_elements(fraud_alerts_list(true)) x where x->>'kind' = 'staff_volume' and x->>'staff' = 'Bruna'));
reset role;
select set_config('request.headers', '', false) \gset v_
select 'TODOS OS TESTES DA EQUIPE PASSARAM';
