-- Avaliação depois do resgate (desenho aprovado: docs/superpowers/specs/2026-12-06-stamply-avaliacao-resgate-design.md)
-- O cliente avalia a recompensa de um resgate CONFIRMADO, uma vez, até 7 dias depois. A loja responde uma vez
-- (editável por 24 h). A loja lê por função, que esconde o nome nas avaliações anônimas.

-- ---------- Link de avaliação no Google (convite a quem dá 4 ou 5) ----------
alter table public.restaurants add column if not exists google_review_url text;
do $$ begin
  alter table public.restaurants add constraint restaurants_google_review_url
    check (google_review_url is null or (google_review_url ~ '^https://[^\s]+$' and char_length(google_review_url) <= 500));
exception when duplicate_object then null; end $$;
grant update (google_review_url) on public.restaurants to authenticated;

-- ---------- Ninguém confirma o próprio resgate (caixa, gerente ou dono) ----------
create or replace function public.guard_self_redemption()
returns trigger language plpgsql as $$
begin
  if new.status = 'confirmed' and old.status is distinct from 'confirmed' and new.confirmed_by = new.customer_id then
    raise exception 'Não é possível confirmar o próprio resgate.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_self_redemption on public.redemptions;
create trigger trg_guard_self_redemption before update on public.redemptions
  for each row execute function public.guard_self_redemption();

-- ---------- Avaliações ----------
create table if not exists public.reward_reviews (
  id uuid primary key default gen_random_uuid(),
  redemption_id uuid not null unique references public.redemptions (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  reward_id uuid references public.rewards (id) on delete set null,
  reward_name text not null,
  rating int not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 280),
  anonymous boolean not null default false,
  created_at timestamptz not null default now(),
  reply text check (reply is null or char_length(reply) between 1 and 280),
  reply_at timestamptz,
  reply_by uuid references auth.users (id) on delete set null
);
create index if not exists idx_reward_reviews_restaurant on public.reward_reviews (restaurant_id, created_at desc);
create index if not exists idx_reward_reviews_customer_day on public.reward_reviews (customer_id, restaurant_id, created_at desc);

alter table public.reward_reviews enable row level security;
revoke all on public.reward_reviews from anon, authenticated;
grant select on public.reward_reviews to authenticated;
-- o cliente lê as próprias (inclusive a resposta da loja); a loja lê pela função restaurant_reviews
drop policy if exists reward_reviews_own on public.reward_reviews;
create policy reward_reviews_own on public.reward_reviews for select to authenticated using (customer_id = auth.uid());

-- Cliente avalia um resgate seu, confirmado há no máximo 7 dias.
create or replace function public.submit_review(p_redemption_id uuid, p_rating int, p_comment text default null, p_anonymous boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_r public.redemptions%rowtype;
  v_comment text := nullif(trim(coalesce(p_comment, '')), '');
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return jsonb_build_object('ok', false, 'error', 'invalid_rating'); end if;
  if char_length(v_comment) > 280 then return jsonb_build_object('ok', false, 'error', 'comment_too_long'); end if;

  select * into v_r from public.redemptions where id = p_redemption_id;
  if not found or v_r.customer_id <> v_uid or v_r.status <> 'confirmed' then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  if v_r.confirmed_at < now() - interval '7 days' then return jsonb_build_object('ok', false, 'error', 'expired'); end if;

  -- quem é da loja (dono, gerente ou caixa) não avalia a própria loja
  if exists (select 1 from public.restaurants where id = v_r.restaurant_id and owner_id = v_uid)
     or exists (select 1 from public.restaurant_staff s where s.restaurant_id = v_r.restaurant_id
                and s.user_id = v_uid and s.revoked_at is null) then
    return jsonb_build_object('ok', false, 'error', 'own_store');
  end if;

  if exists (select 1 from public.reward_reviews where redemption_id = v_r.id) then
    return jsonb_build_object('ok', false, 'error', 'already_reviewed');
  end if;
  -- no máximo 1 avaliação por cliente, loja e dia (contra vários resgates seguidos para inflar a nota)
  if exists (select 1 from public.reward_reviews where customer_id = v_uid and restaurant_id = v_r.restaurant_id
             and (created_at at time zone 'America/Sao_Paulo')::date = v_today) then
    return jsonb_build_object('ok', false, 'error', 'daily_limit');
  end if;

  insert into public.reward_reviews (redemption_id, customer_id, restaurant_id, reward_id, reward_name, rating, comment, anonymous)
  values (v_r.id, v_uid, v_r.restaurant_id, v_r.reward_id, v_r.reward_name, p_rating, v_comment, coalesce(p_anonymous, false))
  on conflict (redemption_id) do nothing;
  if not found then return jsonb_build_object('ok', false, 'error', 'already_reviewed'); end if;

  return jsonb_build_object('ok', true,
    'google_review_url', (select google_review_url from public.restaurants where id = v_r.restaurant_id));
end $$;

-- Resgates que o cliente ainda pode avaliar (confirmados nos últimos 7 dias, sem avaliação).
create or replace function public.my_reviewable_redemptions()
returns table (redemption_id uuid, restaurant_id uuid, restaurant_name text, reward_name text, confirmed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select d.id, d.restaurant_id, r.name, d.reward_name, d.confirmed_at
  from public.redemptions d
  join public.restaurants r on r.id = d.restaurant_id
  where d.customer_id = auth.uid() and d.status = 'confirmed' and d.confirmed_at >= now() - interval '7 days'
    and not exists (select 1 from public.reward_reviews v where v.redemption_id = d.id)
  order by d.confirmed_at desc
$$;

-- Avaliações da loja (dono ou gerente). Anônima: sem nome.
create or replace function public.restaurant_reviews(p_from timestamptz, p_to timestamptz)
returns table (id uuid, rating int, comment text, created_at timestamptz, customer_name text,
               reward_id uuid, reward_name text, reply text, reply_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.id, v.rating, v.comment, v.created_at,
         case when v.anonymous then null else coalesce(p.full_name, 'Cliente') end,
         v.reward_id, v.reward_name, v.reply, v.reply_at
  from public.reward_reviews v
  left join public.profiles p on p.id = v.customer_id
  where v.restaurant_id = public.my_restaurant_id() and v.created_at >= p_from and v.created_at < p_to
  order by v.created_at desc
  limit 5000
$$;

-- Loja responde uma vez; pode editar por 24 h a partir da primeira resposta. O cliente recebe um aviso no app.
create or replace function public.reply_review(p_review_id uuid, p_reply text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_restaurant_id();
  v_reply text := nullif(trim(coalesce(p_reply, '')), '');
  v public.reward_reviews%rowtype;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if v_reply is null or char_length(v_reply) > 280 then return jsonb_build_object('ok', false, 'error', 'invalid_reply'); end if;

  select * into v from public.reward_reviews where id = p_review_id and restaurant_id = v_rid for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v.reply_at is not null and v.reply_at < now() - interval '24 hours' then
    return jsonb_build_object('ok', false, 'error', 'locked');
  end if;

  update public.reward_reviews set reply = v_reply, reply_at = coalesce(reply_at, now()), reply_by = auth.uid()
  where id = v.id;

  if v.reply_at is null then
    insert into public.notifications (customer_id, restaurant_id, title, body)
    select v.customer_id, v.restaurant_id, r.name || ' respondeu sua avaliação', left(v_reply, 240)
    from public.restaurants r where r.id = v.restaurant_id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.submit_review(uuid, int, text, boolean), public.my_reviewable_redemptions(),
  public.restaurant_reviews(timestamptz, timestamptz), public.reply_review(uuid, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text, boolean), public.my_reviewable_redemptions(),
  public.restaurant_reviews(timestamptz, timestamptz), public.reply_review(uuid, text) to authenticated;

notify pgrst, 'reload schema';
