-- Indique um amigo
-- (desenho: docs/superpowers/specs/2026-12-06-stamply-indicacao-design.md)
-- O bônus sai no PRIMEIRO selo real do amigo na marca (QR de venda), não no cadastro.

alter type public.movement_kind add value if not exists 'referral';

alter table public.profiles add column if not exists referral_code text unique;

alter table public.restaurants add column if not exists referral_enabled boolean not null default false;
alter table public.restaurants add column if not exists referral_referrer_stamps int not null default 2;
alter table public.restaurants add column if not exists referral_friend_stamps int not null default 1;
alter table public.restaurants drop constraint if exists restaurants_referral_stamps_check;
alter table public.restaurants add constraint restaurants_referral_stamps_check
  check (referral_referrer_stamps between 1 and 10 and referral_friend_stamps between 1 and 10);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null unique references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'rewarded', 'rejected')),
  reason text,
  rewarded_at timestamptz,
  created_at timestamptz not null default now(),
  check (referrer_id <> friend_id)
);
create index if not exists idx_referrals_referrer on public.referrals (referrer_id, restaurant_id, rewarded_at);
create index if not exists idx_referrals_restaurant on public.referrals (restaurant_id, rewarded_at) where status = 'rewarded';

-- código de indicação do cliente (criado na primeira vez)
create or replace function public.my_referral_code()
returns text language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if auth.uid() is null then return null; end if;
  select referral_code into v_code from public.profiles where id = auth.uid();
  if v_code is not null then return v_code; end if;
  loop
    v_code := public.gen_short_code(8);
    exit when not exists (select 1 from public.profiles where referral_code = v_code);
  end loop;
  update public.profiles set referral_code = v_code where id = auth.uid();
  return v_code;
end $$;

-- cadastro pelo link: grava a indicação pendente (código e loja precisam existir)
create or replace function public.capture_referral()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ref uuid;
  v_rest public.restaurants%rowtype;
begin
  if coalesce(new.raw_user_meta_data->>'ref_code', '') = '' or coalesce(new.raw_user_meta_data->>'ref_store', '') = '' then
    return new;
  end if;
  select id into v_ref from public.profiles where referral_code = upper(trim(new.raw_user_meta_data->>'ref_code'));
  select * into v_rest from public.restaurants where slug = lower(trim(new.raw_user_meta_data->>'ref_store')) and is_active;
  if v_ref is null or v_rest.id is null or v_ref = new.id then return new; end if;
  insert into public.referrals (referrer_id, friend_id, restaurant_id, brand_id)
  values (v_ref, new.id, v_rest.id, v_rest.brand_id)
  on conflict (friend_id) do nothing;
  return new;
exception when others then
  -- nunca impedir o cadastro por causa da indicação
  return new;
end $$;

drop trigger if exists on_auth_user_referral on auth.users;
create trigger on_auth_user_referral after insert on auth.users
  for each row execute function public.capture_referral();

-- dono ou funcionário ativo de qualquer loja
create or replace function public.is_store_person(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.restaurants where owner_id = p_uid)
      or exists (select 1 from public.restaurant_staff where user_id = p_uid and revoked_at is null)
$$;

-- credita selos num programa e registra o movimento
create or replace function public.credit_bonus(p_customer uuid, p_restaurant uuid, p_program uuid, p_stamps int, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare v_new int;
begin
  insert into public.stamp_balances as b (customer_id, restaurant_id, program_id, balance, lifetime_earned)
  values (p_customer, p_restaurant, p_program, p_stamps, p_stamps)
  on conflict (customer_id, program_id) do update
    set balance = b.balance + excluded.balance,
        lifetime_earned = b.lifetime_earned + excluded.lifetime_earned,
        updated_at = now()
  returning balance into v_new;
  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, note)
  values (p_customer, p_restaurant, p_program, 'referral', p_stamps, v_new, p_note);
end $$;

-- primeiro selo real do amigo na marca → bônus para os dois (ou rejeita com o motivo)
create or replace function public.grant_referral_bonus()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ref public.referrals%rowtype;
  v_rest public.restaurants%rowtype;
  v_reason text;
begin
  if new.kind <> 'earn' or new.sale_qr_id is null then return new; end if;
  select r.* into v_ref from public.referrals r
  join public.restaurants x on x.id = new.restaurant_id
  where r.friend_id = new.customer_id and r.status = 'pending' and r.brand_id = x.brand_id
  for update of r;
  if not found then return new; end if;

  select * into v_rest from public.restaurants where id = new.restaurant_id;
  v_reason := case
    when not v_rest.referral_enabled then 'disabled'
    when public.is_store_person(v_ref.friend_id) or public.is_store_person(v_ref.referrer_id) then 'staff'
    when exists (select 1 from public.stamp_movements m join public.restaurants x on x.id = m.restaurant_id
                 where m.customer_id = new.customer_id and m.kind = 'earn' and m.id <> new.id
                   and x.brand_id = v_rest.brand_id) then 'not_first'
    when (select count(*) from public.referrals r where r.referrer_id = v_ref.referrer_id
            and r.restaurant_id = new.restaurant_id and r.status = 'rewarded'
            and r.rewarded_at >= date_trunc('month', now())) >= 10 then 'monthly_limit'
  end;

  if v_reason is not null then
    update public.referrals set status = 'rejected', reason = v_reason where id = v_ref.id;
    return new;
  end if;

  perform public.credit_bonus(v_ref.referrer_id, new.restaurant_id, new.program_id, v_rest.referral_referrer_stamps, 'Indicação de amigo');
  perform public.credit_bonus(v_ref.friend_id, new.restaurant_id, new.program_id, v_rest.referral_friend_stamps, 'Indicação de amigo');
  update public.referrals set status = 'rewarded', rewarded_at = now() where id = v_ref.id;

  insert into public.notifications (customer_id, restaurant_id, title, body) values
    (v_ref.referrer_id, new.restaurant_id, 'Bônus de indicação em ' || v_rest.name,
     'Seu amigo fez a primeira compra. Você ganhou ' || v_rest.referral_referrer_stamps || ' selo(s)!'),
    (v_ref.friend_id, new.restaurant_id, 'Bônus de indicação em ' || v_rest.name,
     'Boas-vindas! Você ganhou ' || v_rest.referral_friend_stamps || ' selo(s) extra por ter vindo por indicação.');
  return new;
end $$;

drop trigger if exists trg_referral_bonus on public.stamp_movements;
create trigger trg_referral_bonus after insert on public.stamp_movements
  for each row execute function public.grant_referral_bonus();

-- clientes trazidos por indicação (loja atual), no período
create or replace function public.referral_stats(p_from timestamptz, p_to timestamptz)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.referrals
  where restaurant_id = public.my_restaurant_id() and status = 'rewarded'
    and rewarded_at >= p_from and rewarded_at < p_to
$$;

alter table public.referrals enable row level security;
drop policy if exists referrals_own on public.referrals;
create policy referrals_own on public.referrals for select to authenticated using (referrer_id = auth.uid());
revoke all on public.referrals from anon, authenticated;
grant select on public.referrals to authenticated;
grant all on public.referrals to service_role;

revoke execute on function public.credit_bonus(uuid, uuid, uuid, int, text) from public, anon, authenticated;
revoke execute on function public.is_store_person(uuid) from public, anon, authenticated;
revoke execute on function public.my_referral_code() from public, anon;
grant execute on function public.my_referral_code() to authenticated;
revoke execute on function public.referral_stats(timestamptz, timestamptz) from public, anon;
grant execute on function public.referral_stats(timestamptz, timestamptz) to authenticated;

notify pgrst, 'reload schema';
