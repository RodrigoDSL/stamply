-- Fase C1: papel de gerente na equipe (desenho: docs/superpowers/specs/2026-12-06-stamply-gerente-design.md)
-- O gerente faz tudo do painel, menos gerenciar a equipe e desativar a loja.

alter table public.restaurant_staff add column if not exists role text not null default 'cashier';
do $$ begin
  alter table public.restaurant_staff add constraint restaurant_staff_role check (role in ('cashier', 'manager'));
exception when duplicate_object then null; end $$;

-- Loja de que o usuário é DONO (o corpo antigo de my_restaurant_id).
create or replace function public.my_owned_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select r.id from public.restaurants r
  where r.owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant')
  limit 1
$$;

-- Loja onde o usuário é gerente ativo.
create or replace function public.my_manager_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select s.restaurant_id from public.restaurant_staff s
  where s.user_id = auth.uid() and s.revoked_at is null and s.role = 'manager'
    and public.has_role(auth.uid(), 'staff')
  order by s.accepted_at desc nulls last
  limit 1
$$;

-- Loja que o usuário administra: dono ou gerente. Todas as regras do painel usam esta.
create or replace function public.my_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(public.my_owned_restaurant_id(), public.my_manager_restaurant_id())
$$;

-- Papel do funcionário na loja atual (para o app montar o menu).
create or replace function public.my_staff_role()
returns text language sql stable security definer set search_path = public as $$
  select s.role from public.restaurant_staff s
  where s.user_id = auth.uid() and s.revoked_at is null and public.has_role(auth.uid(), 'staff')
  order by s.accepted_at desc nulls last
  limit 1
$$;

revoke execute on function public.my_owned_restaurant_id(), public.my_manager_restaurant_id(), public.my_staff_role() from public, anon;
grant execute on function public.my_owned_restaurant_id(), public.my_manager_restaurant_id(), public.my_staff_role() to authenticated;

-- Equipe: só o dono vê a lista, revoga e troca o papel (cada um ainda vê a própria linha).
drop policy if exists staff_owner_select on public.restaurant_staff;
create policy staff_owner_select on public.restaurant_staff for select to authenticated
  using (restaurant_id = public.my_owned_restaurant_id() or user_id = auth.uid());
drop policy if exists staff_owner_update on public.restaurant_staff;
create policy staff_owner_update on public.restaurant_staff for update to authenticated
  using (restaurant_id = public.my_owned_restaurant_id()) with check (restaurant_id = public.my_owned_restaurant_id());
grant update (revoked_at, role) on public.restaurant_staff to authenticated;

-- Loja: o gerente lê (mesmo inativa) e edita; o gatilho abaixo protege is_active e owner_id.
drop policy if exists rest_select_manager on public.restaurants;
create policy rest_select_manager on public.restaurants for select to authenticated
  using (id = public.my_restaurant_id());
drop policy if exists rest_update on public.restaurants;
create policy rest_update on public.restaurants for update to authenticated
  using (id = public.my_restaurant_id()) with check (id = public.my_restaurant_id());

create or replace function public.guard_restaurant_owner_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() nulo = serviço/cron; esses podem.
  if auth.uid() is not null and auth.uid() is distinct from old.owner_id
     and (new.is_active is distinct from old.is_active or new.owner_id is distinct from old.owner_id) then
    raise exception 'Só o dono pode ativar/desativar a loja.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_restaurant_owner_fields on public.restaurants;
create trigger trg_guard_restaurant_owner_fields before update on public.restaurants
  for each row execute function public.guard_restaurant_owner_fields();

-- Marca: o gerente também lê a marca da loja.
drop policy if exists brands_select on public.brands;
create policy brands_select on public.brands for select to authenticated
  using (exists (select 1 from public.restaurants r where r.brand_id = brands.id
                 and (r.owner_id = auth.uid() or r.id = public.my_restaurant_id()))
         or exists (select 1 from public.stamp_balances b join public.restaurants r on r.brand_id = brands.id
                    where b.restaurant_id = r.id and b.customer_id = auth.uid()));

notify pgrst, 'reload schema';
