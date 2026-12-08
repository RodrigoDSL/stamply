-- Monitoramento de erros e status da plataforma
-- app_errors: erros do navegador (via log_client_error) e das funções do servidor (chave de serviço).
-- job_runs: cada rodada das tarefas agendadas (daily-jobs).
-- platform_status(): estado público, só números (sem mensagens nem dados de clientes).

create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  source text not null check (source in ('web', 'function', 'job')),
  where_ text check (char_length(where_) <= 200),
  message text not null check (char_length(message) <= 500),
  detail text check (char_length(detail) <= 4000),
  user_id uuid,
  release text check (char_length(release) <= 40)
);
create index if not exists idx_app_errors_time on public.app_errors (created_at desc);
create index if not exists idx_app_errors_user on public.app_errors (user_id, created_at desc);
alter table public.app_errors enable row level security;
revoke all on public.app_errors from anon, authenticated;

create table if not exists public.job_runs (
  id bigint generated always as identity primary key,
  job text not null check (char_length(job) <= 60),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  detail jsonb
);
create index if not exists idx_job_runs_job on public.job_runs (job, started_at desc);
alter table public.job_runs enable row level security;
revoke all on public.job_runs from anon, authenticated;

-- Erro vindo do navegador. Limites para ninguém lotar a tabela:
-- 10 por minuto por usuário logado; 120 por minuto somando todos os visitantes sem login.
create or replace function public.log_client_error(p_message text, p_detail text default null, p_where text default null, p_release text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if coalesce(trim(p_message), '') = '' then return false; end if;
  if v_uid is not null then
    select count(*) into v_n from public.app_errors where user_id = v_uid and created_at > now() - interval '1 minute';
    if v_n >= 10 then return false; end if;
  else
    select count(*) into v_n from public.app_errors where user_id is null and source = 'web' and created_at > now() - interval '1 minute';
    if v_n >= 120 then return false; end if;
  end if;
  insert into public.app_errors (source, where_, message, detail, user_id, release)
  values ('web', left(p_where, 200), left(p_message, 500), left(p_detail, 4000), v_uid, left(p_release, 40));
  return true;
end $$;
revoke execute on function public.log_client_error(text, text, text, text) from public;
grant execute on function public.log_client_error(text, text, text, text) to anon, authenticated;

-- Estado da plataforma. operational | degraded | down (down só quando a rodada diária falhou e há erro de servidor recente)
create or replace function public.platform_status()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_job public.job_runs%rowtype;
  v_web_1h int; v_srv_1h int; v_24h int;
  v_job_state text;
  v_errors_state text;
  v_status text;
begin
  select * into v_job from public.job_runs where job = 'daily-jobs' order by started_at desc limit 1;
  select count(*) filter (where source = 'web' and created_at > now() - interval '1 hour'),
         count(*) filter (where source <> 'web' and created_at > now() - interval '1 hour'),
         count(*)
    into v_web_1h, v_srv_1h, v_24h
  from public.app_errors where created_at > now() - interval '24 hours';

  v_job_state := case
    when v_job.id is null then 'unknown'
    when v_job.ok is false then 'failed'
    when v_job.finished_at is null and v_job.started_at < now() - interval '30 minutes' then 'failed'
    when v_job.started_at < now() - interval '26 hours' then 'late'
    else 'ok' end;
  v_errors_state := case when v_srv_1h >= 10 or v_web_1h >= 50 then 'high' else 'ok' end;
  v_status := case
    when v_job_state = 'failed' and v_srv_1h > 0 then 'down'
    when v_job_state in ('failed', 'late') or v_errors_state = 'high' then 'degraded'
    else 'operational' end;

  return jsonb_build_object(
    'status', v_status,
    'checked_at', now(),
    'database', 'ok',
    'daily_jobs', jsonb_build_object('state', v_job_state, 'last_run_at', v_job.started_at, 'finished_at', v_job.finished_at),
    'errors', jsonb_build_object('state', v_errors_state, 'web_last_hour', v_web_1h, 'server_last_hour', v_srv_1h, 'last_24h', v_24h)
  );
end $$;
revoke execute on function public.platform_status() from public;
grant execute on function public.platform_status() to anon, authenticated;

-- Resumo para o alerta diário (só a chave de serviço): erros mais repetidos nas últimas 24 h
create or replace function public.error_digest(p_hours int default 24)
returns table (source text, where_ text, message text, total int, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select e.source, e.where_, e.message, count(*)::int, max(e.created_at)
  from public.app_errors e
  where e.created_at > now() - make_interval(hours => least(greatest(p_hours, 1), 168))
  group by 1, 2, 3
  order by 4 desc, 5 desc
  limit 20
$$;
revoke execute on function public.error_digest(int) from public, anon, authenticated;

-- Limpeza: erros e rodadas com mais de 30 dias
create or replace function public.prune_monitoring()
returns void language sql security definer set search_path = public as $$
  delete from public.app_errors where created_at < now() - interval '30 days';
  delete from public.job_runs where started_at < now() - interval '30 days';
$$;
revoke execute on function public.prune_monitoring() from public, anon, authenticated;

notify pgrst, 'reload schema';
