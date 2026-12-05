-- =====================================================================
-- Stamply · logo e capa do restaurante (Supabase Storage)
--
--  * Colunas logo_url / cover_url em public.restaurants, que o próprio
--    restaurante pode atualizar (concessão por coluna, como as demais).
--  * Bucket público "restaurant-media": qualquer um lê; só o restaurante
--    dono escreve, e apenas dentro da pasta <id do restaurante>/.
-- =====================================================================

alter table public.restaurants add column if not exists logo_url text;
alter table public.restaurants add column if not exists cover_url text;

do $$ begin
  alter table public.restaurants add constraint restaurants_logo_url_http
    check (logo_url is null or (logo_url ~ '^https?://' and char_length(logo_url) <= 1000));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.restaurants add constraint restaurants_cover_url_http
    check (cover_url is null or (cover_url ~ '^https?://' and char_length(cover_url) <= 1000));
exception when duplicate_object then null; end $$;

grant update (logo_url, cover_url) on public.restaurants to authenticated;

-- ---------- Bucket ----------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('restaurant-media', 'restaurant-media', true, 2097152, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------- Políticas (storage.objects) --------------------------------
-- Leitura pública vem do bucket ser público (URL /object/public/...).
-- Escrita: a primeira pasta do caminho tem de ser o id do restaurante do usuário.
drop policy if exists "restaurant_media_insert_own" on storage.objects;
create policy "restaurant_media_insert_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'restaurant-media'
    and (storage.foldername(name))[1] = public.my_restaurant_id()::text
  );

drop policy if exists "restaurant_media_update_own" on storage.objects;
create policy "restaurant_media_update_own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'restaurant-media'
    and (storage.foldername(name))[1] = public.my_restaurant_id()::text
  )
  with check (
    bucket_id = 'restaurant-media'
    and (storage.foldername(name))[1] = public.my_restaurant_id()::text
  );

drop policy if exists "restaurant_media_delete_own" on storage.objects;
create policy "restaurant_media_delete_own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'restaurant-media'
    and (storage.foldername(name))[1] = public.my_restaurant_id()::text
  );

-- Necessária para listar/remover os próprios arquivos pela API.
drop policy if exists "restaurant_media_select_own" on storage.objects;
create policy "restaurant_media_select_own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'restaurant-media'
    and (storage.foldername(name))[1] = public.my_restaurant_id()::text
  );
