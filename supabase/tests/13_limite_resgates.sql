-- Testes: estoque e limite de resgates por dia. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0000000dd0a1'
\set C1 '00000000-0000-0000-0000-0000000dd0c1'
\set C2 '00000000-0000-0000-0000-0000000dd0c2'
\set C3 '00000000-0000-0000-0000-0000000dd0c3'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@lim.test', '{"account_type":"restaurant","restaurant_name":"Doce Limite"}'),
 (:'C1', 'c1@lim.test', '{"full_name":"Ana"}'),
 (:'C2', 'c2@lim.test', '{"full_name":"Beto"}'),
 (:'C3', 'c3@lim.test', '{"full_name":"Cris"}');
select r.id as rid, p.id as pid from restaurants r join loyalty_programs p on p.restaurant_id = r.id where r.owner_id = :'OW' \gset

-- saldo generoso para todos
insert into stamp_balances (customer_id, restaurant_id, program_id, balance)
select u, :'rid', :'pid', 100 from unnest(array[:'C1', :'C2', :'C3']::uuid[]) u;

set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
insert into rewards (restaurant_id, program_id, name, stamps_cost, daily_limit, customer_daily_limit)
values (:'rid', :'pid', 'Sobremesa', 2, 2, 1) returning id as rw \gset
insert into rewards (restaurant_id, program_id, name, stamps_cost, stock)
values (:'rid', :'pid', 'Caneca', 2, 1) returning id as mug \gset

do $$ begin
  update rewards set daily_limit = 0 where name = 'Sobremesa';
  raise exception 'FALHOU: aceitou limite zero';
exception when check_violation then null;
end $$;
select 'ok  limite por dia zero é recusado';

-- cliente 1: primeiro código passa, segundo esbarra no limite por cliente (pendente reserva a vaga)
select set_config('request.jwt.claim.sub', :'C1', false);
select public.create_redemption(:'rw') ->> 'code' as code1 \gset
select pg_temp.ok('mostra 1 restante hoje para a loja e 0 para mim',
  (select left_today = 1 and my_left_today = 0 from public.reward_limits_today(array[:'rw'::uuid])));

select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('loja confirma o primeiro', public.confirm_redemption(:'code1') ->> 'ok' = 'true');

select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('mesmo cliente no mesmo dia: bloqueado',
  public.create_redemption(:'rw') ->> 'error' = 'customer_daily_limit');

-- cliente 2 usa a última vaga do dia; cliente 3 fica de fora
select set_config('request.jwt.claim.sub', :'C2', false);
select public.create_redemption(:'rw') ->> 'code' as code2 \gset
select set_config('request.jwt.claim.sub', :'C3', false);
select pg_temp.ok('código pendente ocupa a vaga: terceiro cliente bloqueado',
  public.create_redemption(:'rw') ->> 'error' = 'daily_limit');
select pg_temp.ok('lista mostra 0 restantes hoje',
  (select left_today = 0 from public.reward_limits_today(array[:'rw'::uuid])));

-- o código do cliente 2 expira: a vaga volta
reset role;
update redemptions set expires_at = now() - interval '1 minute' where code = :'code2';
set role authenticated;
select set_config('request.jwt.claim.sub', :'C3', false);
select public.create_redemption(:'rw') ->> 'code' as code3 \gset
select pg_temp.ok('vaga liberada quando o código expira', :'code3' <> '');

-- confirmar além do limite é barrado no caixa (códigos gerados antes de o dono baixar o limite)
reset role;
update rewards set daily_limit = 1 where id = :'rw';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('caixa barra confirmação acima do limite do dia',
  public.confirm_redemption(:'code3') ->> 'error' = 'daily_limit');
select pg_temp.ok('nada foi descontado do cliente barrado',
  (select balance = 100 from stamp_balances where customer_id = :'C3'));

-- resgate de ontem não conta para hoje
reset role;
update redemptions set confirmed_at = now() - interval '2 days', created_at = now() - interval '2 days' where code = :'code1';
set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('resgate de outro dia não conta', public.confirm_redemption(:'code3') ->> 'ok' = 'true');

-- estoque
select set_config('request.jwt.claim.sub', :'C1', false);
select public.create_redemption(:'mug') ->> 'code' as m1 \gset
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('caneca confirmada', public.confirm_redemption(:'m1') ->> 'ok' = 'true');
select pg_temp.ok('estoque baixou para zero', (select stock = 0 from rewards where id = :'mug'));
select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('sem estoque: cliente vê esgotada', public.create_redemption(:'mug') ->> 'error' = 'out_of_stock');

select pg_temp.ok('sem limites: função não devolve a recompensa',
  (select count(*) = 0 from public.reward_limits_today(array[:'mug'::uuid])));
reset role;

select 'TODOS OS TESTES DE LIMITE DE RESGATES PASSARAM';
