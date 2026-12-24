-- Mesma pessoa em várias lojas e mesmo e-mail como funcionário e cliente.
-- Só troca funções e acrescenta uma trava; não altera dados.

-- A loja em que o funcionário está agora: a escolhida ou, sem escolha, o convite aceito por último.
-- As três funções abaixo usam a mesma ordem, para o papel ser sempre o da loja atual.
create or replace function public.my_staff_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select s.restaurant_id from public.restaurant_staff s
  where s.user_id = auth.uid() and s.revoked_at is null and public.has_role(auth.uid(), 'staff')
  order by (s.restaurant_id = (select p.current_restaurant_id from public.profiles p where p.id = auth.uid())) desc nulls last,
           s.accepted_at desc nulls last, s.id
  limit 1
$$;

create or replace function public.my_staff_role()
returns text language sql stable security definer set search_path = public as $$
  select s.role from public.restaurant_staff s
  where s.user_id = auth.uid() and s.revoked_at is null and s.restaurant_id = public.my_staff_restaurant_id()
  limit 1
$$;

create or replace function public.my_manager_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select case when public.my_staff_role() = 'manager' then public.my_staff_restaurant_id() end
$$;

create or replace function public.switch_unit(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not (public.has_role(auth.uid(), 'restaurant') and exists (select 1 from public.restaurants where id = p_id and owner_id = auth.uid()))
     and not (public.has_role(auth.uid(), 'staff') and exists (
       select 1 from public.restaurant_staff where restaurant_id = p_id and user_id = auth.uid() and revoked_at is null)) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  update public.profiles set current_restaurant_id = p_id where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

-- dono: as próprias unidades; funcionário: as lojas em que trabalha
create or replace function public.my_units()
returns table (id uuid, name text, slug text, city text, is_active boolean, is_primary boolean, is_current boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.name, r.slug, r.city, r.is_active,
         r.owner_id = auth.uid() and r.id = public.primary_restaurant_id(r.id),
         r.id = coalesce(public.my_owned_restaurant_id(), public.my_staff_restaurant_id())
  from public.restaurants r
  where (r.owner_id = auth.uid() and public.has_role(auth.uid(), 'restaurant'))
     or (not public.has_role(auth.uid(), 'restaurant') and public.has_role(auth.uid(), 'staff') and exists (
       select 1 from public.restaurant_staff s where s.restaurant_id = r.id and s.user_id = auth.uid() and s.revoked_at is null))
  order by r.created_at, r.id
$$;

-- Funcionário ativo passa a juntar selos com o mesmo e-mail.
create or replace function public.use_as_customer()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if public.my_staff_restaurant_id() is null then return jsonb_build_object('ok', false, 'error', 'not_staff'); end if;
  insert into public.user_roles (user_id, role) values (auth.uid(), 'customer') on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.use_as_customer() from public, anon;
grant execute on function public.use_as_customer() to authenticated;

-- Ninguém dá selos a si mesmo: vale para o QR de venda e para o cartão da carteira.
create or replace function public.guard_self_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'used' and new.used_by = new.created_by and (tg_op = 'INSERT' or old.status is distinct from 'used') then
    raise exception 'self_stamp' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.guard_self_stamp() from public, anon, authenticated;
drop trigger if exists trg_guard_self_stamp on public.sale_qr_codes;
create trigger trg_guard_self_stamp before insert or update of status on public.sale_qr_codes
  for each row execute function public.guard_self_stamp();

notify pgrst, 'reload schema';
