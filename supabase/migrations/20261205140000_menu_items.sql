-- =====================================================================
-- Stamply · cardápio
--
--  * public.menu_items: itens do cardápio de cada restaurante.
--  * RLS: o restaurante gerencia (lê, cria, edita, apaga) só os próprios
--    itens; os demais (clientes e visitantes) só leem itens ativos de
--    lojas ativas.
--  * Fotos no bucket "restaurant-media" em <id do restaurante>/menu/,
--    já cobertas pelas políticas de 20261205120000_restaurant_media.sql.
-- =====================================================================

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  description text check (description is null or char_length(description) <= 300),
  price numeric(10, 2) not null check (price >= 0 and price <= 100000),
  image_url text check (image_url is null or (image_url ~ '^https?://' and char_length(image_url) <= 1000)),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists menu_items_restaurant_idx on public.menu_items (restaurant_id, active);

drop trigger if exists trg_touch on public.menu_items;
create trigger trg_touch before update on public.menu_items
  for each row execute function public.touch_updated_at();

alter table public.menu_items enable row level security;

-- Leitura: itens ativos de lojas ativas para todos; todos os itens para o dono.
drop policy if exists mi_select on public.menu_items;
create policy mi_select on public.menu_items for select to anon, authenticated
  using ((active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_active))
         or restaurant_id = public.my_restaurant_id());

-- Escrita: só o restaurante dono, e só com o próprio restaurant_id.
drop policy if exists mi_write on public.menu_items;
create policy mi_write on public.menu_items for all to authenticated
  using (restaurant_id = public.my_restaurant_id())
  with check (restaurant_id = public.my_restaurant_id());

grant select on public.menu_items to anon, authenticated;
grant insert, update, delete on public.menu_items to authenticated;
revoke insert, update, delete on public.menu_items from anon;
