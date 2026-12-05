-- Funcionários do caixa (desenho: docs/superpowers/specs/2026-12-05-stamply-funcionarios-design.md)
-- O funcionário só gera/cancela QR de venda, vê os QRs da loja e valida resgates.
-- my_restaurant_id() continua sendo só do dono: nenhuma outra regra muda.

create table if not exists public.restaurant_staff (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and position('@' in email) > 1),
  user_id uuid references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  revoked_at timestamptz
);
create unique index if not exists restaurant_staff_active_email
  on public.restaurant_staff (restaurant_id, email) where revoked_at is null;
create index if not exists restaurant_staff_user on public.restaurant_staff (user_id) where revoked_at is null;

-- Loja onde o usuário atual é funcionário ativo.
create or replace function public.my_staff_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select s.restaurant_id from public.restaurant_staff s
  join public.restaurants r on r.id = s.restaurant_id
  where s.user_id = auth.uid() and s.revoked_at is null and public.has_role(auth.uid(), 'staff')
  order by s.accepted_at desc nulls last
  limit 1
$$;

-- Loja em que o usuário pode operar o caixa: dono ou funcionário.
create or replace function public.my_cashier_restaurant_id()
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(public.my_restaurant_id(), public.my_staff_restaurant_id())
$$;

-- Liga convites pendentes ao usuário atual, pelo e-mail CONFIRMADO em auth.users
-- (nunca por metadados enviados pelo app). Idempotente; chamado a cada login.
create or replace function public.accept_staff_invite()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_n int;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  select lower(email) into v_email from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_email is null then return jsonb_build_object('ok', true, 'linked', 0); end if;
  -- dono de restaurante não vira funcionário de outra loja
  if public.has_role(v_uid, 'restaurant') then return jsonb_build_object('ok', true, 'linked', 0); end if;

  update public.restaurant_staff set user_id = v_uid, accepted_at = now()
  where email = v_email and user_id is null and revoked_at is null;
  get diagnostics v_n = row_count;

  if v_n > 0 or exists (select 1 from public.restaurant_staff where user_id = v_uid and revoked_at is null) then
    insert into public.user_roles (user_id, role) values (v_uid, 'staff') on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'linked', v_n);
end $$;

-- Cadastro: conta criada por convite (metadado account_type = 'staff') não ganha
-- restaurante nem papel de cliente. O papel 'staff' só vem de accept_staff_invite().
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_type text := coalesce(v_meta ->> 'account_type', 'customer');
  v_name text := left(coalesce(nullif(trim(v_meta ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 80);
  v_rest_name text;
  v_rest_id uuid;
  v_prog_id uuid;
  v_slug text;
begin
  insert into public.profiles (id, full_name, phone, marketing_opt_in)
  values (new.id, v_name, nullif(trim(v_meta ->> 'phone'), ''),
          coalesce((v_meta ->> 'marketing_opt_in')::boolean, false))
  on conflict (id) do nothing;

  if v_type = 'staff' then
    return new;
  elsif v_type = 'restaurant' then
    insert into public.user_roles (user_id, role) values (new.id, 'restaurant') on conflict do nothing;

    v_rest_name := left(coalesce(nullif(trim(v_meta ->> 'restaurant_name'), ''), 'Meu restaurante'), 80);
    v_slug := trim(both '-' from regexp_replace(lower(translate(v_rest_name,
                'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g'));
    v_slug := left(coalesce(nullif(v_slug, ''), 'loja'), 50) || '-' || lower(public.gen_short_code(4));

    insert into public.restaurants (owner_id, name, slug, category, city, phone)
    values (new.id, v_rest_name, v_slug,
            coalesce(nullif(trim(v_meta ->> 'category'), ''), 'Restaurante'),
            nullif(trim(v_meta ->> 'city'), ''),
            nullif(trim(v_meta ->> 'phone'), ''))
    returning id into v_rest_id;

    insert into public.loyalty_programs (restaurant_id, name, stamps_required)
    values (v_rest_id, 'Programa Principal', 10)
    returning id into v_prog_id;

    insert into public.loyalty_goals (restaurant_id) values (v_rest_id);
  else
    insert into public.user_roles (user_id, role) values (new.id, 'customer') on conflict do nothing;
  end if;

  return new;
end $$;

-- Papel atual: dono > funcionário > cliente.
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select role::text from public.user_roles
  where user_id = auth.uid() and role in ('restaurant', 'staff', 'customer')
  order by case role when 'restaurant' then 0 when 'staff' then 1 else 2 end
  limit 1
$$;

-- RLS da equipe
alter table public.restaurant_staff enable row level security;
drop policy if exists staff_owner_select on public.restaurant_staff;
create policy staff_owner_select on public.restaurant_staff for select to authenticated
  using (restaurant_id = public.my_restaurant_id() or user_id = auth.uid());
drop policy if exists staff_owner_update on public.restaurant_staff;
create policy staff_owner_update on public.restaurant_staff for update to authenticated
  using (restaurant_id = public.my_restaurant_id()) with check (restaurant_id = public.my_restaurant_id());
revoke insert, update, delete on public.restaurant_staff from anon, authenticated;
grant select on public.restaurant_staff to authenticated;
-- o dono só pode revogar; o convite é criado pela Edge Function invite-staff
grant update (revoked_at) on public.restaurant_staff to authenticated;

-- Funcionário: lê os QRs e os resgates da loja onde trabalha
drop policy if exists qr_select_staff on public.sale_qr_codes;
create policy qr_select_staff on public.sale_qr_codes for select to authenticated
  using (restaurant_id = public.my_staff_restaurant_id());
drop policy if exists red_select_staff on public.redemptions;
create policy red_select_staff on public.redemptions for select to authenticated
  using (restaurant_id = public.my_staff_restaurant_id());

-- Dono: vê o nome dos próprios funcionários (para "quem gerou o QR")
drop policy if exists profiles_select_staff on public.profiles;
create policy profiles_select_staff on public.profiles for select to authenticated
  using (exists (select 1 from public.restaurant_staff s
                 where s.user_id = profiles.id and s.restaurant_id = public.my_restaurant_id()));

revoke execute on function public.accept_staff_invite() from public, anon;
grant execute on function public.accept_staff_invite() to authenticated;
grant execute on function public.my_staff_restaurant_id() to authenticated;
grant execute on function public.my_cashier_restaurant_id() to authenticated;

-- Funções do caixa: aceitam dono ou funcionário (copiadas das versões atuais,
-- trocando apenas my_restaurant_id() por my_cashier_restaurant_id()).
create or replace function public.cancel_sale_qr(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rid uuid := public.my_cashier_restaurant_id(); v_n int;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  update public.sale_qr_codes set status = 'cancelled'
  where id = p_id and restaurant_id = v_rid and status = 'active';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', v_n = 1);
end $$;

create or replace function public.create_sale_qr(
  p_stamps int,
  p_ttl_minutes int default 5,
  p_note text default null,
  p_amount numeric default null,
  p_program_id uuid default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_prog uuid;
  v_short text;
  v_row public.sale_qr_codes%rowtype;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  if p_stamps is null or p_stamps < 1 or p_stamps > 50 then
    return jsonb_build_object('ok', false, 'error', 'invalid_stamps');
  end if;
  if p_ttl_minutes is null or p_ttl_minutes < 1 or p_ttl_minutes > 30 then
    return jsonb_build_object('ok', false, 'error', 'invalid_ttl');
  end if;

  -- programa da MARCA: unidades da mesma marca usam o mesmo programa
  select lp.id into v_prog from public.loyalty_programs lp
  where lp.brand_id = (select r.brand_id from public.restaurants r where r.id = v_rid) and lp.is_active
    and (case when p_program_id is null then lp.is_default else lp.id = p_program_id end)
  limit 1;
  if v_prog is null then return jsonb_build_object('ok', false, 'error', 'no_program'); end if;

  -- código curto único entre os QR ativos
  loop
    v_short := public.gen_short_code(8);
    exit when not exists (select 1 from public.sale_qr_codes where short_code = v_short and status = 'active');
  end loop;

  insert into public.sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, amount, note, expires_at, created_by)
  values (v_rid, v_prog, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
          v_short, p_stamps, p_amount, left(p_note, 140), now() + make_interval(mins => p_ttl_minutes), auth.uid())
  returning * into v_row;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'token', v_row.token, 'short_code', v_row.short_code,
                            'stamps', v_row.stamps, 'expires_at', v_row.expires_at, 'created_at', v_row.created_at);
end $$;
create or replace function public.confirm_redemption(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_cashier_restaurant_id();
  v_code text := trim(coalesce(p_code, ''));
  v_red public.redemptions%rowtype;
  v_bal public.stamp_balances%rowtype;
  v_stock int;
  v_new int;
  v_name text;
  v_brand uuid;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_restaurant'); end if;
  select brand_id into v_brand from public.restaurants where id = v_rid;

  -- aceita a URL do QR (…/r/<token>) ou o código digitado
  if v_code ~ '/r/' then v_code := substring(v_code from '/r/([^/?#]+)'); end if;
  if v_code = '' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  select * into v_red from public.redemptions
  where restaurant_id in (select r.id from public.restaurants r where r.brand_id = v_brand)
    and (code = upper(v_code) or token::text = lower(v_code))
  order by (status = 'pending') desc, created_at desc
  limit 1
  for update;

  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_red.status = 'confirmed' then
    return jsonb_build_object('ok', false, 'error', 'already_used', 'confirmed_at', v_red.confirmed_at);
  end if;
  if v_red.status = 'cancelled' then return jsonb_build_object('ok', false, 'error', 'inactive'); end if;
  if v_red.status = 'expired' or v_red.expires_at <= now() then
    update public.redemptions set status = 'expired' where id = v_red.id and status = 'pending';
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  select * into v_bal from public.stamp_balances
  where customer_id = v_red.customer_id and program_id = v_red.program_id
  for update;

  if not found or v_bal.balance < v_red.stamps_cost then
    return jsonb_build_object('ok', false, 'error', 'insufficient_stamps',
                              'balance', coalesce(v_bal.balance, 0), 'missing', v_red.stamps_cost - coalesce(v_bal.balance, 0));
  end if;

  if v_red.reward_id is not null then
    select stock into v_stock from public.rewards where id = v_red.reward_id for update;
    if v_stock is not null and v_stock <= 0 then
      return jsonb_build_object('ok', false, 'error', 'out_of_stock');
    end if;
    if v_stock is not null then
      update public.rewards set stock = stock - 1 where id = v_red.reward_id;
    end if;
  end if;

  update public.stamp_balances
    set balance = balance - v_red.stamps_cost,
        lifetime_spent = lifetime_spent + v_red.stamps_cost,
        updated_at = now()
  where id = v_bal.id
  returning balance into v_new;

  insert into public.stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, redemption_id)
  values (v_red.customer_id, v_red.restaurant_id, v_red.program_id, 'redeem', -v_red.stamps_cost, v_new, v_red.id);

  update public.redemptions set status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid()
  where id = v_red.id;

  select full_name into v_name from public.profiles where id = v_red.customer_id;

  return jsonb_build_object('ok', true, 'redemption_id', v_red.id, 'reward_name', v_red.reward_name,
                            'stamps_cost', v_red.stamps_cost, 'balance', v_new,
                            'customer_name', coalesce(v_name, 'Cliente'));
end $$;

notify pgrst, 'reload schema';
