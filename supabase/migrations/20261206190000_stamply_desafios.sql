-- Desafios com prazo: "N visitas entre X e Y valem K selos"
-- (desenho: docs/superpowers/specs/2026-12-06-stamply-desafios-design.md)

alter type public.movement_kind add value if not exists 'challenge';

create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  visits_needed int not null check (visits_needed between 2 and 30),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  bonus_stamps int not null check (bonus_stamps between 1 and 20),
  archived_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '90 days')
);
create index if not exists idx_challenges_restaurant on public.challenges (restaurant_id, ends_at);

create table if not exists public.challenge_completions (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (challenge_id, customer_id)
);

create or replace function public.create_challenge(
  p_title text, p_visits int, p_starts_at timestamptz, p_ends_at timestamptz, p_bonus int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.my_restaurant_id(); v_id uuid;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if char_length(trim(coalesce(p_title, ''))) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'invalid_title'); end if;
  if p_visits is null or p_visits not between 2 and 30 then return jsonb_build_object('ok', false, 'error', 'invalid_visits'); end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at or p_ends_at <= now()
     or p_ends_at > p_starts_at + interval '90 days' then
    return jsonb_build_object('ok', false, 'error', 'invalid_period');
  end if;
  if p_bonus is null or p_bonus not between 1 and 20 then return jsonb_build_object('ok', false, 'error', 'invalid_bonus'); end if;
  perform 1 from public.restaurants where id = v_rid for update;
  if (select count(*) from public.challenges where restaurant_id = v_rid and archived_at is null and ends_at > now()) >= 3 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  insert into public.challenges (restaurant_id, brand_id, title, visits_needed, starts_at, ends_at, bonus_stamps, created_by)
  values (v_rid, (select brand_id from public.restaurants where id = v_rid), trim(p_title), p_visits, p_starts_at, p_ends_at, p_bonus, auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.archive_challenge(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update public.challenges set archived_at = now()
  where id = p_id and restaurant_id = public.my_restaurant_id() and archived_at is null;
  get diagnostics v_n = row_count;
  return case when v_n = 1 then jsonb_build_object('ok', true) else jsonb_build_object('ok', false, 'error', 'not_found') end;
end $$;

-- visitas do cliente na marca dentro do prazo do desafio
create or replace function public.challenge_progress(p_customer uuid, p_challenge public.challenges)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.stamp_movements m
  join public.restaurants r on r.id = m.restaurant_id
  where m.customer_id = p_customer and r.brand_id = p_challenge.brand_id and m.kind = 'earn'
    and m.sale_qr_id is not null and m.created_at between p_challenge.starts_at and p_challenge.ends_at
$$;

create or replace function public.grant_challenge_bonus()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.challenges%rowtype; v_n int;
begin
  if new.kind <> 'earn' or new.sale_qr_id is null then return new; end if;
  for c in
    select ch.* from public.challenges ch join public.restaurants r on r.id = new.restaurant_id
    where ch.brand_id = r.brand_id and ch.archived_at is null and new.created_at between ch.starts_at and ch.ends_at
      and not exists (select 1 from public.challenge_completions cc where cc.challenge_id = ch.id and cc.customer_id = new.customer_id)
  loop
    if public.challenge_progress(new.customer_id, c) >= c.visits_needed then
      insert into public.challenge_completions (challenge_id, customer_id) values (c.id, new.customer_id)
      on conflict do nothing;
      get diagnostics v_n = row_count;
      if v_n = 1 then
        perform public.credit_bonus(new.customer_id, new.restaurant_id, new.program_id, c.bonus_stamps, 'Desafio: ' || c.title, 'challenge');
        insert into public.notifications (customer_id, restaurant_id, title, body)
        values (new.customer_id, new.restaurant_id, 'Desafio completo: ' || c.title,
                'Parabéns! Você ganhou ' || c.bonus_stamps || ' selo(s) de bônus.');
      end if;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_challenge_bonus on public.stamp_movements;
create trigger trg_challenge_bonus after insert on public.stamp_movements
  for each row execute function public.grant_challenge_bonus();

-- cliente: desafios ativos de uma loja com o seu progresso
create or replace function public.store_challenges(p_restaurant_id uuid)
returns table (id uuid, title text, visits_needed int, ends_at timestamptz, bonus_stamps int, progress int, completed boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.visits_needed, c.ends_at, c.bonus_stamps,
         least(public.challenge_progress(auth.uid(), c), c.visits_needed),
         exists (select 1 from public.challenge_completions cc where cc.challenge_id = c.id and cc.customer_id = auth.uid())
  from public.challenges c
  join public.restaurants r on r.id = p_restaurant_id
  where c.brand_id = r.brand_id and c.archived_at is null and now() between c.starts_at and c.ends_at
  order by c.ends_at
$$;

-- dono: desafios da loja com quantos completaram
create or replace function public.restaurant_challenges()
returns table (id uuid, title text, visits_needed int, starts_at timestamptz, ends_at timestamptz, bonus_stamps int,
               archived_at timestamptz, completed_count int)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.visits_needed, c.starts_at, c.ends_at, c.bonus_stamps, c.archived_at,
         (select count(*)::int from public.challenge_completions cc where cc.challenge_id = c.id)
  from public.challenges c
  where c.restaurant_id = public.my_restaurant_id()
  order by c.created_at desc
$$;

alter table public.challenges enable row level security;
alter table public.challenge_completions enable row level security;
drop policy if exists challenges_own on public.challenges;
create policy challenges_own on public.challenges for select to authenticated using (restaurant_id = public.my_restaurant_id());
drop policy if exists completions_own on public.challenge_completions;
create policy completions_own on public.challenge_completions for select to authenticated using (customer_id = auth.uid());
revoke all on public.challenges, public.challenge_completions from anon, authenticated;
grant select on public.challenges, public.challenge_completions to authenticated;
grant all on public.challenges, public.challenge_completions to service_role;

revoke execute on function public.challenge_progress(uuid, public.challenges) from public, anon, authenticated;
revoke execute on function public.create_challenge(text, int, timestamptz, timestamptz, int) from public, anon;
revoke execute on function public.archive_challenge(uuid) from public, anon;
revoke execute on function public.store_challenges(uuid) from public, anon;
revoke execute on function public.restaurant_challenges() from public, anon;
grant execute on function public.create_challenge(text, int, timestamptz, timestamptz, int), public.archive_challenge(uuid),
  public.store_challenges(uuid), public.restaurant_challenges() to authenticated;

notify pgrst, 'reload schema';
