-- Status de entrega do e-mail pelo webhook do Resend
-- (desenho: docs/superpowers/specs/2026-12-06-stamply-resend-webhook-design.md)

alter table public.campaign_deliveries drop constraint if exists campaign_deliveries_status_check;
alter table public.campaign_deliveries add constraint campaign_deliveries_status_check
  check (status in ('sent', 'failed', 'delivered', 'opened', 'bounced', 'complained'));
alter table public.campaign_deliveries add column if not exists delivered_at timestamptz;
alter table public.campaign_deliveries add column if not exists opened_at timestamptz;
create index if not exists idx_deliveries_provider on public.campaign_deliveries (provider_id) where provider_id is not null;

alter table public.campaigns add column if not exists email_delivered int not null default 0;
alter table public.campaigns add column if not exists email_opened int not null default 0;
alter table public.campaigns add column if not exists email_bounced int not null default 0;

-- Quem devolveu de vez ou marcou como spam não recebe mais e-mail (push e app continuam).
create table if not exists public.email_suppressions (
  email text primary key check (email = lower(email)),
  reason text not null check (reason in ('bounced', 'complained')),
  created_at timestamptz not null default now()
);
alter table public.email_suppressions enable row level security;
revoke all on public.email_suppressions from anon, authenticated;

-- Aplica um evento do Resend. Só avança o status; devolvido e spam são finais.
-- Contadores recalculados a partir das entregas: evento repetido não conta duas vezes.
create or replace function public.apply_email_event(
  p_provider_id text, p_event text, p_at timestamptz default now(),
  p_email text default null, p_permanent boolean default true
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rank_new int := case p_event when 'delivered' then 2 when 'opened' then 3 when 'bounced' then 9 when 'complained' then 9 else 0 end;
  v_d public.campaign_deliveries%rowtype;
  v_rank_old int;
begin
  if v_rank_new = 0 then return jsonb_build_object('ok', true, 'ignored', true); end if;

  if (p_event = 'complained' or (p_event = 'bounced' and p_permanent)) and nullif(trim(p_email), '') is not null then
    insert into public.email_suppressions (email, reason) values (lower(trim(p_email)), p_event)
    on conflict (email) do nothing;
  end if;

  select * into v_d from public.campaign_deliveries where provider_id = p_provider_id for update;
  if not found then return jsonb_build_object('ok', true, 'found', false); end if;

  v_rank_old := case v_d.status when 'sent' then 1 when 'delivered' then 2 when 'opened' then 3 else 9 end;
  update public.campaign_deliveries set
    status = case when v_rank_old < 9 and v_rank_new > v_rank_old then p_event else status end,
    -- depois de devolvido/spam, eventos atrasados não marcam entrega nem abertura
    delivered_at = case when v_rank_old < 9 and p_event in ('delivered', 'opened') then coalesce(delivered_at, p_at) else delivered_at end,
    opened_at = case when v_rank_old < 9 and p_event = 'opened' then coalesce(opened_at, p_at) else opened_at end
  where id = v_d.id;

  update public.campaigns c set
    email_delivered = (select count(*) from public.campaign_deliveries d where d.campaign_id = c.id and d.delivered_at is not null),
    email_opened = (select count(*) from public.campaign_deliveries d where d.campaign_id = c.id and d.opened_at is not null),
    email_bounced = (select count(*) from public.campaign_deliveries d where d.campaign_id = c.id and d.status in ('bounced', 'complained'))
  where c.id = v_d.campaign_id;

  return jsonb_build_object('ok', true, 'found', true);
end $$;

revoke execute on function public.apply_email_event(text, text, timestamptz, text, boolean) from public, anon, authenticated;
grant execute on function public.apply_email_event(text, text, timestamptz, text, boolean) to service_role;
grant all on public.email_suppressions to service_role;

notify pgrst, 'reload schema';
