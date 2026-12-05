-- Fase A (cliente): marca, programa por marca, horário estruturado e push.
-- Cada loja pertence a uma marca. Unidades da mesma marca compartilham o programa.

-- ---------- Marca ----------------------------------------------------
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
revoke all on public.brands from anon;
grant select on public.brands to authenticated;

alter table public.restaurants add column if not exists brand_id uuid references public.brands (id);
alter table public.loyalty_programs add column if not exists brand_id uuid references public.brands (id);

alter table public.brands enable row level security;
drop policy if exists brands_select on public.brands;
create policy brands_select on public.brands for select to authenticated
  using (exists (select 1 from public.restaurants r where r.brand_id = brands.id and r.owner_id = auth.uid())
         or exists (select 1 from public.stamp_balances b join public.restaurants r on r.brand_id = brands.id
                    where b.restaurant_id = r.id and b.customer_id = auth.uid()));

-- Backfill: uma marca por loja existente (cada loja hoje é uma unidade).
do $$
declare r record; b uuid;
begin
  for r in select id, name from public.restaurants where brand_id is null loop
    insert into public.brands (name) values (r.name) returning id into b;
    update public.restaurants set brand_id = b where id = r.id;
  end loop;
end $$;

update public.loyalty_programs p set brand_id = r.brand_id
  from public.restaurants r where r.id = p.restaurant_id and p.brand_id is null;

alter table public.restaurants alter column brand_id set not null;
alter table public.loyalty_programs alter column brand_id set not null;

-- Loja ou programa novo sempre nasce com marca.
create or replace function public.ensure_brand()
returns trigger language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  if tg_table_name = 'restaurants' then
    if new.brand_id is null then
      insert into public.brands (name) values (new.name) returning id into b;
      new.brand_id := b;
    end if;
  else
    if new.brand_id is null then
      select brand_id into new.brand_id from public.restaurants where id = new.restaurant_id;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists restaurants_ensure_brand on public.restaurants;
create trigger restaurants_ensure_brand before insert on public.restaurants
  for each row execute function public.ensure_brand();
drop trigger if exists programs_ensure_brand on public.loyalty_programs;
create trigger programs_ensure_brand before insert on public.loyalty_programs
  for each row execute function public.ensure_brand();

-- ---------- Horário estruturado ---------------------------------------
alter table public.restaurants add column if not exists opening_schedule jsonb;
grant update (opening_schedule) on public.restaurants to authenticated;

-- ---------- Push (Web Push) -------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (customer_id = auth.uid()) with check (customer_id = auth.uid());
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

notify pgrst, 'reload schema';
