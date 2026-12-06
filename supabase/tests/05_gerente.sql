-- Testes: papel de gerente (Fase C1). Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0000000c10a1'
\set OX '00000000-0000-0000-0000-0000000c10a2'
\set MG '00000000-0000-0000-0000-0000000c10e1'
\set CX '00000000-0000-0000-0000-0000000c10e2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@ger.test', '{"account_type":"restaurant","restaurant_name":"Cantina Gama"}'),
 (:'OX', 'outro@ger.test', '{"account_type":"restaurant","restaurant_name":"Outra Loja"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'MG', 'gerente@ger.test', '{"account_type":"staff"}', now()),
 (:'CX', 'caixa@ger.test', '{"account_type":"staff"}', now());

select id as rw from restaurants where owner_id = :'OW' \gset
select id as rx from restaurants where owner_id = :'OX' \gset
select id as pw from loyalty_programs where restaurant_id = :'rw' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by, role) values
 (:'rw', 'gerente@ger.test', :'OW', 'manager'),
 (:'rw', 'caixa@ger.test', :'OW', 'cashier');

do $$ begin
  insert into restaurant_staff (restaurant_id, email, role)
  select id, 'x@ger.test', 'admin' from restaurants limit 1;
  raise exception 'papel inválido devia ser recusado';
exception when check_violation then null; end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', :'MG', false);
select public.accept_staff_invite();
select pg_temp.ok('gerente: my_restaurant_id é a loja', public.my_restaurant_id() = :'rw');
select pg_temp.ok('gerente: papel manager', public.my_staff_role() = 'manager');
select pg_temp.ok('gerente: também opera o caixa', public.my_cashier_restaurant_id() = :'rw');

-- faz o trabalho do dia a dia
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'rw', :'pw', 'Sobremesa', 6);
insert into campaigns (restaurant_id, title, message, channel) values (:'rw', 'Promo', 'Venha', 'push');
update restaurants set name = 'Cantina Gama Centro', birthday_enabled = true where id = :'rw';
select pg_temp.ok('gerente lê a marca da loja', (select count(*) from brands) = 1);

-- não desativa a loja
do $$ begin
  update restaurants set is_active = false where id = public.my_restaurant_id();
  raise exception 'gerente não deveria desativar a loja';
exception when insufficient_privilege then null; end $$;
-- não mexe em outra loja
update restaurants set name = 'Invadida' where id = :'rx';
-- não vê nem gerencia a equipe
select pg_temp.ok('gerente vê só a própria linha da equipe', (select count(*) from restaurant_staff) = 1);
update restaurant_staff set role = 'manager' where email = 'caixa@ger.test';
update restaurant_staff set revoked_at = now() where email = 'caixa@ger.test';
reset role;

select pg_temp.ok('gerente criou recompensa', exists (select 1 from rewards where name = 'Sobremesa' and restaurant_id = :'rw'));
select pg_temp.ok('gerente criou campanha', exists (select 1 from campaigns where title = 'Promo' and restaurant_id = :'rw'));
select pg_temp.ok('gerente editou a loja', (select name from restaurants where id = :'rw') = 'Cantina Gama Centro');
select pg_temp.ok('loja continua ativa', (select is_active from restaurants where id = :'rw'));
select pg_temp.ok('outra loja intacta', (select name from restaurants where id = :'rx') = 'Outra Loja');
select pg_temp.ok('gerente não trocou papel nem revogou o caixa',
  (select role = 'cashier' and revoked_at is null from restaurant_staff where email = 'caixa@ger.test'));

-- caixa continua sem painel
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite();
select pg_temp.ok('caixa: sem painel', public.my_restaurant_id() is null);
select pg_temp.ok('caixa: opera o caixa', public.my_cashier_restaurant_id() = :'rw');
select pg_temp.ok('caixa: papel cashier', public.my_staff_role() = 'cashier');

-- dono troca papel, desativa/reativa e revoga
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('dono vê a equipe inteira', (select count(*) from restaurant_staff) = 2);
update restaurant_staff set role = 'manager' where email = 'caixa@ger.test';
update restaurants set is_active = false where id = :'rw';
update restaurants set is_active = true where id = :'rw';
update restaurant_staff set revoked_at = now() where email = 'gerente@ger.test';
reset role;
select pg_temp.ok('dono promoveu o caixa', (select role from restaurant_staff where email = 'caixa@ger.test') = 'manager');

-- gerente revogado perde tudo na hora
set role authenticated;
select set_config('request.jwt.claim.sub', :'MG', false);
select pg_temp.ok('revogado: sem painel', public.my_restaurant_id() is null);
select pg_temp.ok('revogado: sem caixa', public.my_cashier_restaurant_id() is null);
update restaurants set name = 'Depois' where id = :'rw';
select set_config('request.jwt.claim.sub', :'CX', false);
select pg_temp.ok('caixa promovido abre o painel', public.my_restaurant_id() = :'rw');
reset role;
select pg_temp.ok('revogado não edita mais', (select name from restaurants where id = :'rw') = 'Cantina Gama Centro');

select 'TODOS OS TESTES DO GERENTE PASSARAM';
