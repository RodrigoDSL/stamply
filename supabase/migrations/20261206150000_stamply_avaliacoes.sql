-- Avaliação pós-visita (desenho: docs/superpowers/specs/2026-12-06-stamply-avaliacao-design.md)
-- Uma avaliação por visita (movimento 'earn'), até 7 dias depois. A loja lê por função (esconde o nome se anônima).

alter table public.restaurants add column if not exists google_review_url text;
do $$ begin
  alter table public.restaurants add constraint restaurants_google_review_url
    check (google_review_url is null or (google_review_url ~ '^https://[^\s]+$' and char_length(google_review_url) <= 500));
exception when duplicate_object then null; end $$;
grant update (google_review_url) on public.restaurants to authenticated;

create table if not exists public.visit_reviews (
  id uuid primary key default gen_random_uuid(),
  movement_id uuid not null unique references public.stamp_movements (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 280),
  anonymous boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_reviews_restaurant on public.visit_reviews (restaurant_id, created_at desc);

alter table public.visit_reviews enable row level security;
revoke all on public.visit_reviews from anon, authenticated;
grant select on public.visit_reviews to authenticated;
drop policy if exists reviews_own on public.visit_reviews;
create policy reviews_own on public.visit_reviews for select to authenticated using (customer_id = auth.uid());

-- Cliente avalia a própria visita.
create or replace function public.submit_review(p_movement_id uuid, p_rating int, p_comment text default null, p_anonymous boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_m public.stamp_movements%rowtype;
  v_comment text := nullif(trim(coalesce(p_comment, '')), '');
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return jsonb_build_object('ok', false, 'error', 'invalid_rating'); end if;
  if char_length(v_comment) > 280 then return jsonb_build_object('ok', false, 'error', 'comment_too_long'); end if;

  select * into v_m from public.stamp_movements where id = p_movement_id;
  if not found or v_m.customer_id <> auth.uid() or v_m.kind <> 'earn' then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_m.created_at < now() - interval '7 days' then return jsonb_build_object('ok', false, 'error', 'expired'); end if;

  insert into public.visit_reviews (movement_id, customer_id, restaurant_id, rating, comment, anonymous)
  values (v_m.id, v_m.customer_id, v_m.restaurant_id, p_rating, v_comment, coalesce(p_anonymous, false))
  on conflict (movement_id) do nothing;
  if not found then return jsonb_build_object('ok', false, 'error', 'already_reviewed'); end if;

  return jsonb_build_object('ok', true,
    'google_review_url', (select google_review_url from public.restaurants where id = v_m.restaurant_id));
end $$;

-- Visitas que o cliente ainda pode avaliar (últimos 7 dias, sem avaliação).
create or replace function public.my_reviewable_visits()
returns table (movement_id uuid, restaurant_id uuid, restaurant_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.restaurant_id, r.name, m.created_at
  from public.stamp_movements m
  join public.restaurants r on r.id = m.restaurant_id
  where m.customer_id = auth.uid() and m.kind = 'earn' and m.created_at >= now() - interval '7 days'
    and not exists (select 1 from public.visit_reviews v where v.movement_id = m.id)
  order by m.created_at desc
$$;

-- Avaliações da loja (dono ou gerente). Anônima: sem nome.
create or replace function public.restaurant_reviews(p_from timestamptz, p_to timestamptz)
returns table (id uuid, rating int, comment text, created_at timestamptz, customer_name text)
language sql stable security definer set search_path = public as $$
  select v.id, v.rating, v.comment, v.created_at,
         case when v.anonymous then null else coalesce(p.full_name, 'Cliente') end
  from public.visit_reviews v
  left join public.profiles p on p.id = v.customer_id
  where v.restaurant_id = public.my_restaurant_id() and v.created_at >= p_from and v.created_at < p_to
  order by v.created_at desc
  limit 5000
$$;

revoke execute on function public.submit_review(uuid, int, text, boolean), public.my_reviewable_visits(),
  public.restaurant_reviews(timestamptz, timestamptz) from public, anon;
grant execute on function public.submit_review(uuid, int, text, boolean), public.my_reviewable_visits(),
  public.restaurant_reviews(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
