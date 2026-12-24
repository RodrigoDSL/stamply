-- Testes: funções internas fechadas para visitantes. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

select pg_temp.ok('visitante só chama o que é público', (
  select array_agg(p.proname::text order by p.proname) from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
) = array['log_client_error', 'my_restaurant_id', 'platform_status']);
select pg_temp.ok('gatilhos fechados para quem tem login', not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype
    and has_function_privilege('authenticated', p.oid, 'execute')));
select pg_temp.ok('assinatura de outra loja fechada', not has_function_privilege('authenticated', 'public.subscription_state(uuid)', 'execute'));
select pg_temp.ok('todas com caminho de busca fixo', not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proconfig is null));

set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.ok('visitante ainda vê lojas e prêmios',
  (select count(*) from restaurants) > 0 and (select count(*) from rewards) >= 0);
reset role;

-- com as permissões fechadas, os gatilhos seguem rodando para quem tem login
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000d3aa1', 'dono@fec.test', '{"account_type":"restaurant","restaurant_name":"Café Fecha"}');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000d3aa1', false);
update restaurants set description = 'Nova descrição' where owner_id = '00000000-0000-0000-0000-0000000d3aa1';
select pg_temp.ok('dono edita a loja (gatilhos ativos)', (select description = 'Nova descrição' from restaurants where owner_id = auth.uid()));
reset role;

select 'TODOS OS TESTES DE FUNÇÕES FECHADAS PASSARAM';
