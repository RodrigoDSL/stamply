-- Testes: monitoramento de erros e status. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set U1 '00000000-0000-0000-0000-0000000ee0c1'
insert into auth.users (id, email, raw_user_meta_data) values (:'U1', 'u1@mon.test', '{"full_name":"Mon"}');
delete from app_errors; delete from job_runs;

set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.ok('sem registros: operacional, rodada desconhecida',
  public.platform_status() ->> 'status' = 'operational' and public.platform_status() -> 'daily_jobs' ->> 'state' = 'unknown');
select pg_temp.ok('visitante registra erro', public.log_client_error('Falha X', 'pilha', '/app'));
select pg_temp.ok('mensagem vazia é ignorada', not public.log_client_error('  '));

do $$ begin
  perform * from public.app_errors;
  raise exception 'FALHOU: visitante leu app_errors';
exception when insufficient_privilege then null;
end $$;
select 'ok  visitante não lê os erros';
do $$ begin
  perform public.error_digest(24);
  raise exception 'FALHOU: visitante leu o resumo';
exception when insufficient_privilege then null;
end $$;
select 'ok  visitante não lê o resumo de erros';

set role authenticated;
select set_config('request.jwt.claim.sub', :'U1', false);
select count(*) filter (where public.log_client_error('Erro ' || g)) as n from generate_series(1, 15) g \gset
select pg_temp.ok('usuário logado limitado a 10 por minuto', :n = 10);
reset role;
select pg_temp.ok('erro ficou com o usuário e corta mensagem longa',
  (select count(*) = 10 from app_errors where user_id = :'U1'));
select set_config('request.jwt.claim.sub', '', false);
select public.log_client_error(repeat('m', 900)) as _ignored \gset
select pg_temp.ok('mensagem cortada em 500', (select max(char_length(message)) = 500 from app_errors));

-- tarefa diária
insert into job_runs (job, started_at, finished_at, ok) values ('daily-jobs', now() - interval '1 hour', now(), true);
select pg_temp.ok('rodada recente ok', public.platform_status() -> 'daily_jobs' ->> 'state' = 'ok');
select pg_temp.ok('muitos erros de web (12 < 50) ainda operacional', public.platform_status() ->> 'status' = 'operational');

insert into job_runs (job, started_at, finished_at, ok) values ('daily-jobs', now(), now(), false);
select pg_temp.ok('rodada falhou: instável', public.platform_status() ->> 'status' = 'degraded');
insert into app_errors (source, where_, message) values ('function', 'send-push', 'boom');
select pg_temp.ok('rodada falhou + erro de servidor: fora', public.platform_status() ->> 'status' = 'down');

delete from job_runs; delete from app_errors;
insert into job_runs (job, started_at, finished_at, ok) values ('daily-jobs', now() - interval '30 hours', now() - interval '30 hours', true);
select pg_temp.ok('rodada atrasada: instável', public.platform_status() -> 'daily_jobs' ->> 'state' = 'late'
  and public.platform_status() ->> 'status' = 'degraded');

delete from job_runs;
insert into job_runs (job, started_at, ok) values ('daily-jobs', now(), null);
insert into app_errors (source, where_, message) select 'function', 'f', 'e' from generate_series(1, 10);
select pg_temp.ok('10 erros de servidor na hora: instável', public.platform_status() -> 'errors' ->> 'state' = 'high'
  and public.platform_status() ->> 'status' = 'degraded');
select pg_temp.ok('resumo agrupa por mensagem', (select total = 10 from public.error_digest(24) limit 1));

insert into app_errors (created_at, source, message) values (now() - interval '40 days', 'web', 'velho');
select public.prune_monitoring();
select pg_temp.ok('limpeza apaga o que tem mais de 30 dias', not exists (select 1 from app_errors where message = 'velho'));

select 'TODOS OS TESTES DE MONITORAMENTO PASSARAM';
