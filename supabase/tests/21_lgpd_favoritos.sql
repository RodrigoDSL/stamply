-- Testes: favoritos só do próprio cliente, baixar meus dados e excluir conta. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OA '00000000-0000-0000-0000-0000ee0000a1'
\set C1 '00000000-0000-0000-0000-0000ee0000c1'
\set C2 '00000000-0000-0000-0000-0000ee0000c2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'dono@lgpd.test', '{"account_type":"restaurant","restaurant_name":"Loja LGPD"}'),
 (:'C1', 'c1@lgpd.test', '{"full_name":"Ana"}'),
 (:'C2', 'c2@lgpd.test', '{"full_name":"Bia"}');
select id as ra from restaurants where owner_id = :'OA' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
insert into customer_favorites (customer_id, restaurant_id) values (:'C1', :'ra');
select pg_temp.ok('cliente favorita uma loja', (select count(*) from customer_favorites) = 1);
select pg_temp.ok('exportação traz o favorito e o e-mail',
  (public.export_my_data()->'favoritos') @> to_jsonb(array[:'ra'::uuid]) and public.export_my_data()->'conta'->>'email' = 'c1@lgpd.test');

select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('outro cliente não vê o favorito alheio', (select count(*) from customer_favorites) = 0);
do $$ begin
  insert into customer_favorites (customer_id, restaurant_id) values ('00000000-0000-0000-0000-0000ee0000c1', (select id from restaurants limit 1));
  raise exception 'FALHOU: favoritou em nome de outro';
exception when insufficient_privilege then null; end $$;
select 'ok  não favorita em nome de outro cliente';

select set_config('request.jwt.claim.sub', :'OA', false);
select pg_temp.ok('dono não exclui a conta pelo app', public.delete_my_account()->>'error' = 'not_customer');

select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('cliente exclui a própria conta', (public.delete_my_account()->>'ok')::boolean);
reset role;
select pg_temp.ok('conta e favoritos apagados', not exists (select 1 from auth.users where id = :'C1') and not exists (select 1 from customer_favorites where customer_id = :'C1'));
select pg_temp.ok('a loja continua', exists (select 1 from restaurants where id = :'ra'));
select 'TODOS OS TESTES DE LGPD E FAVORITOS PASSARAM';
