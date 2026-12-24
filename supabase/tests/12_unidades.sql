-- Testes: várias unidades na mesma conta. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-0000000aa0a1'
\set OO '00000000-0000-0000-0000-0000000aa0a2'
\set MG '00000000-0000-0000-0000-0000000aa0b1'
\set C1 '00000000-0000-0000-0000-0000000aa0c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@uni.test', '{"account_type":"restaurant","restaurant_name":"Rede Sabor","category":"Café"}'),
 (:'OO', 'outro@uni.test', '{"account_type":"restaurant","restaurant_name":"Outra Rede"}'),
 (:'C1', 'c1@uni.test', '{"full_name":"Lu"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'MG', 'gerente@uni.test', '{"account_type":"staff"}', now());
select id as r1, brand_id as b1 from restaurants where owner_id = :'OR' \gset
insert into restaurant_staff (restaurant_id, email, created_by, role) values (:'r1', 'gerente@uni.test', :'OR', 'manager');

set role authenticated;
select set_config('request.jwt.claim.sub', :'MG', false);
select public.accept_staff_invite() is not null as aceito \gset
select pg_temp.ok('gerente não cria unidade', public.create_unit('Filial', null, null)->>'error' = 'not_owner');

select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('nome curto recusado', public.create_unit('X', null, null)->>'error' = 'invalid_name');
select public.create_unit('Rede Sabor Centro', 'Recife', 'Rua A, 1')->>'id' as r2 \gset
select pg_temp.ok('cria unidade na mesma marca, com a categoria da principal',
  (select brand_id = :'b1' and category = 'Café' and city = 'Recife' and owner_id = :'OR' from restaurants where id = :'r2'));
select pg_temp.ok('continua na principal até trocar', public.my_restaurant_id() = :'r1');
select pg_temp.ok('lista as duas, principal primeiro',
  (select array_agg(id order by is_primary desc) from public.my_units()) = array[:'r1'::uuid, :'r2'::uuid]
  and (select is_current from public.my_units() where id = :'r1'));

select pg_temp.ok('troca de unidade', (public.switch_unit(:'r2')->>'ok')::boolean);
select pg_temp.ok('passa a valer a filial', public.my_restaurant_id() = :'r2');
select public.create_sale_qr(2)->>'id' as q2 \gset
select pg_temp.ok('QR sai pela unidade atual com o programa da marca',
  (select restaurant_id = :'r2' and program_id = (select id from loyalty_programs where brand_id = :'b1' and is_default) from sale_qr_codes where id = :'q2'));
reset role; -- subscription_state é interna
select pg_temp.ok('assinatura da principal vale para a filial', public.subscription_state(:'r2') = public.subscription_state(:'r1'));
set role authenticated;

select set_config('request.jwt.claim.sub', :'OO', false);
select pg_temp.ok('não troca para unidade de outro dono', public.switch_unit(:'r2')->>'error' = 'not_found');
select pg_temp.ok('outro dono não vê as unidades', (select count(*) from public.my_units()) = 1);
reset role;

-- cliente compra na filial
select short_code as qc from sale_qr_codes where restaurant_id = :'r2' and status = 'active' limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('cliente ganha selo na filial', (public.claim_sale_qr(:'qc')->>'ok')::boolean);

select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('resumo por unidade',
  (select visits = 1 and stamps = 2 and new_customers = 1 from public.units_summary(now() - interval '1 day', now() + interval '1 minute') where id = :'r2')
  and (select visits = 0 from public.units_summary(now() - interval '1 day', now() + interval '1 minute') where id = :'r1'));
reset role;

-- plano Essencial ativo não cria unidade; Pro sim; limite de 20
update subscriptions set status = 'active', plan = 'essencial', paid_until = now() + interval '20 days' where restaurant_id = :'r1';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('Essencial não cria unidade', public.create_unit('Rede Sabor Norte', null, null)->>'error' = 'needs_pro');
reset role;
update subscriptions set plan = 'pro' where restaurant_id = :'r1';
set role authenticated;
select pg_temp.ok('Pro cria', (public.create_unit('Rede Sabor Norte', null, null)->>'ok')::boolean);
select pg_temp.ok('contagem para a cobrança', public.unit_count(:'r1') = 3);
reset role;

-- bloqueio da principal vale para todas
update subscriptions set status = 'active', paid_until = now() - interval '30 days' where restaurant_id = :'r1';
select pg_temp.ok('bloqueio da principal bloqueia a filial', not public.restaurant_can(:'r2', 'core'));

select 'TODOS OS TESTES DE UNIDADES PASSARAM';
