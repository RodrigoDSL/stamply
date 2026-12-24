-- Lembretes na hora certa: "falta 1 selo" e "seu desafio está acabando".
-- Cada loja liga no painel (vem DESLIGADO). Chamado pela rodada diária (daily-jobs, service_role).
-- Limites: 1 lembrete por cliente por dia (somando todas as lojas), 1 por loja a cada 7 dias,
-- 1 por desafio e 1 por prêmio a cada 30 dias. O aviso no app vai a todos; push só com opt-in.

alter table public.restaurants add column if not exists reminders_enabled boolean not null default false;
grant update (reminders_enabled) on public.restaurants to authenticated;

create table if not exists public.reminder_sends (
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  kind text not null check (kind in ('almost', 'challenge')),
  ref_id uuid not null, -- prêmio ou desafio
  sent_on date not null,
  primary key (customer_id, sent_on)
);
create index if not exists idx_reminder_store on public.reminder_sends (restaurant_id, customer_id, sent_on desc);
alter table public.reminder_sends enable row level security;
revoke all on public.reminder_sends from anon, authenticated;
grant select on public.reminder_sends to authenticated;
grant all on public.reminder_sends to service_role;
drop policy if exists reminder_select on public.reminder_sends;
create policy reminder_select on public.reminder_sends for select to authenticated
  using (customer_id = auth.uid() or restaurant_id = public.my_restaurant_id());

create or replace function public.run_smart_reminders(p_today date default (now() at time zone 'America/Sao_Paulo')::date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_out jsonb := '[]'::jsonb;
  r record;
begin
  for r in
    with cand as (
      -- desafio nos 3 últimos dias, já começado e que ainda dá tempo (conta 1 visita por dia)
      select 1 as prio, 'challenge' as kind, x.id as ref_id, x.customer_id, x.restaurant_id, x.name, x.slug,
             x.name || ': ' || case x.days_left when 0 then 'último dia do desafio' when 1 then 'o desafio acaba amanhã'
                                               else 'faltam ' || x.days_left || ' dias do desafio' end as title,
             case when x.todo = 1 then 'Falta 1 visita' else 'Faltam ' || x.todo || ' visitas' end
               || ' para ganhar +' || x.bonus_stamps || case when x.bonus_stamps = 1 then ' selo' else ' selos' end
               || ' em "' || x.title || '".' as body
      from (
        select c.id, c.title, c.bonus_stamps, b.customer_id, rs.id as restaurant_id, rs.name, rs.slug,
               (c.ends_at at time zone coalesce(nullif(rs.timezone, ''), 'America/Sao_Paulo'))::date - p_today as days_left,
               c.visits_needed - pr.done as todo, pr.done
        from public.challenges c
        join public.restaurants rs on rs.id = c.restaurant_id and rs.reminders_enabled and rs.is_active
        join public.loyalty_programs lp on lp.brand_id = c.brand_id and lp.is_default and lp.is_active
        join public.stamp_balances b on b.program_id = lp.id
        cross join lateral (select public.challenge_progress(b.customer_id, c) as done) pr
        where c.archived_at is null and now() between c.starts_at and c.ends_at
          and c.ends_at < now() + interval '4 days'
          and not exists (select 1 from public.challenge_completions cc where cc.challenge_id = c.id and cc.customer_id = b.customer_id)
          and not exists (select 1 from public.reminder_sends s where s.customer_id = b.customer_id and s.kind = 'challenge' and s.ref_id = c.id)
      ) x
      where x.done >= 1 and x.days_left between 0 and 2 and x.todo between 1 and x.days_left + 1

      union all

      -- falta exatamente 1 selo para o próximo prêmio disponível e a pessoa não vem há 3 a 60 dias
      select 2, 'almost', rw.id, b.customer_id, rs.id, rs.name, rs.slug,
             rs.name || ': falta 1 selo', 'Com mais 1 selo você ganha: ' || rw.name || '.'
      from public.restaurants rs
      join public.stamp_balances b on b.restaurant_id = rs.id
      join public.loyalty_programs lp on lp.id = b.program_id and lp.is_active
      cross join lateral (
        select w.id, w.name, w.stamps_cost from public.rewards w
        where w.program_id = b.program_id and w.is_active and w.stamps_cost > b.balance and (w.stock is null or w.stock > 0)
        order by w.stamps_cost, w.created_at limit 1
      ) rw
      where rs.reminders_enabled and rs.is_active and b.balance > 0 and rw.stamps_cost = b.balance + 1
        and b.last_visit_at < p_today - 2 and b.last_visit_at >= p_today - 60
        and not exists (select 1 from public.reminder_sends s where s.customer_id = b.customer_id and s.kind = 'almost'
                        and s.ref_id = rw.id and s.sent_on > p_today - 30)
    )
    select distinct on (cand.customer_id) cand.*, coalesce(p.marketing_opt_in, false) as opt_in
    from cand
    left join public.profiles p on p.id = cand.customer_id
    where not exists (select 1 from public.reminder_sends s where s.customer_id = cand.customer_id
                      and s.restaurant_id = cand.restaurant_id and s.sent_on > p_today - 7)
      -- a loja já falou com a pessoa hoje (campanha, aniversário, reativação...): fica para outro dia
      and not exists (select 1 from public.notifications n where n.customer_id = cand.customer_id
                      and n.restaurant_id = cand.restaurant_id and n.created_at > now() - interval '20 hours')
    order by cand.customer_id, cand.prio, cand.restaurant_id, cand.ref_id
  loop
    insert into public.reminder_sends (customer_id, restaurant_id, kind, ref_id, sent_on)
    values (r.customer_id, r.restaurant_id, r.kind, r.ref_id, p_today)
    on conflict do nothing;
    if not found then continue; end if;

    insert into public.notifications (customer_id, restaurant_id, title, body)
    values (r.customer_id, r.restaurant_id, r.title, r.body);

    v_out := v_out || jsonb_build_object('kind', 'reminder', 'customer_id', r.customer_id, 'restaurant_id', r.restaurant_id,
      'title', r.title, 'body', r.body, 'url', '/app/loja/' || r.slug, 'opt_in', r.opt_in, 'email', false);
  end loop;
  return v_out;
end $$;

revoke execute on function public.run_smart_reminders(date) from public, anon, authenticated;
grant execute on function public.run_smart_reminders(date) to service_role;

notify pgrst, 'reload schema';
