-- =====================================================================
-- Stamply · localização do restaurante
--
--  * cep (8 dígitos), latitude e longitude em public.restaurants.
--  * O restaurante pode atualizar essas colunas (concessão por coluna,
--    como as demais). A localização do CLIENTE nunca é gravada: a
--    distância é calculada no navegador.
-- =====================================================================

alter table public.restaurants add column if not exists cep text;
alter table public.restaurants add column if not exists latitude double precision;
alter table public.restaurants add column if not exists longitude double precision;

do $$ begin
  alter table public.restaurants add constraint restaurants_cep_format
    check (cep is null or cep ~ '^[0-9]{8}$');
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.restaurants add constraint restaurants_latlng_range
    check (
      (latitude is null and longitude is null)
      or (latitude between -90 and 90 and longitude between -180 and 180)
    );
exception when duplicate_object then null; end $$;

grant update (cep, latitude, longitude) on public.restaurants to authenticated;
