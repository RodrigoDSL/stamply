-- =====================================================================
-- Stamply · foto da recompensa
--
-- Arquivos ficam no bucket "restaurant-media" em
--   <id do restaurante>/rewards/<arquivo>
-- e já são cobertos pelas políticas de 20261205120000_restaurant_media.sql
-- (a primeira pasta precisa ser o id do restaurante do usuário).
-- =====================================================================

alter table public.rewards add column if not exists image_url text;

do $$ begin
  alter table public.rewards add constraint rewards_image_url_http
    check (image_url is null or (image_url ~ '^https?://' and char_length(image_url) <= 1000));
exception when duplicate_object then null; end $$;
