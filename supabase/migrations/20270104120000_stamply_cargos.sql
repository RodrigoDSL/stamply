-- Cargo de quem entra com PIN: atendente (cashier) ou gerente (manager), os mesmos da equipe com login.
-- Acrescenta uma coluna e atualiza as funções do balcão. Quem já está cadastrado fica como atendente.

alter table public.counter_people add column if not exists role text not null default 'cashier';
do $$ begin
  alter table public.counter_people add constraint counter_people_role check (role in ('cashier', 'manager'));
exception when duplicate_object then null; end $$;

-- p_role nulo = atendente na pessoa nova, sem mudança na edição (o app antigo não manda este campo)
drop function if exists public.save_counter_person(uuid, text, text);
create or replace function public.save_counter_person(p_id uuid, p_name text, p_pin text, p_role text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rid uuid := public.my_owned_restaurant_id();
  v_name text := trim(coalesce(p_name, ''));
  v_salt uuid := gen_random_uuid();
  v_id uuid;
  v_old text;
begin
  if v_rid is null then return jsonb_build_object('ok', false, 'error', 'not_owner'); end if;
  if char_length(v_name) not between 1 and 40 then return jsonb_build_object('ok', false, 'error', 'invalid_name'); end if;
  if p_pin is null and p_id is null or p_pin is not null and p_pin !~ '^[0-9]{4}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_pin');
  end if;
  if p_role is not null and p_role not in ('cashier', 'manager') then return jsonb_build_object('ok', false, 'error', 'invalid_role'); end if;
  if p_pin is not null and (p_pin ~ '^(.)\1{3}$' or p_pin in ('1234', '4321', '0123')) then
    return jsonb_build_object('ok', false, 'error', 'weak_pin');
  end if;
  if exists (select 1 from public.counter_people where restaurant_id = v_rid and removed_at is null
             and lower(name) = lower(v_name) and id is distinct from p_id) then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end if;

  if p_id is null then
    perform pg_advisory_xact_lock(hashtextextended('counter_people' || v_rid::text, 0));
    if (select count(*) from public.counter_people where restaurant_id = v_rid and removed_at is null) >= 30 then
      return jsonb_build_object('ok', false, 'error', 'people_limit');
    end if;
    insert into public.counter_people (restaurant_id, name, role, pin_salt, pin_hash, created_by)
    values (v_rid, v_name, coalesce(p_role, 'cashier'), v_salt, encode(sha256(convert_to(v_salt::text || p_pin, 'UTF8')), 'hex'), auth.uid())
    returning id into v_id;
  else
    select role into v_old from public.counter_people where id = p_id and restaurant_id = v_rid and removed_at is null for update;
    update public.counter_people set name = v_name, role = coalesce(p_role, role),
      pin_salt = case when p_pin is null then pin_salt else v_salt end,
      pin_hash = case when p_pin is null then pin_hash else encode(sha256(convert_to(v_salt::text || p_pin, 'UTF8')), 'hex') end,
      fails = case when p_pin is null then fails else 0 end,
      locked_until = case when p_pin is null then locked_until end
    where id = p_id and restaurant_id = v_rid and removed_at is null returning id into v_id;
    if v_id is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
    -- PIN ou cargo novo: a pessoa precisa entrar de novo
    if p_pin is not null or p_role is distinct from v_old and p_role is not null then delete from public.counter_sessions where person_id = v_id; end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.counter_people_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'locked', coalesce(locked_until > now(), false)) order by lower(name)), '[]'::jsonb)
  from public.counter_people where restaurant_id = public.my_cashier_restaurant_id() and removed_at is null
$$;

create or replace function public.counter_login(p_person uuid, p_pin text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_p public.counter_people%rowtype;
  v_token text;
begin
  select * into v_p from public.counter_people
  where id = p_person and restaurant_id = public.my_cashier_restaurant_id() and removed_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_p.locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'pin_locked', 'locked_until', v_p.locked_until);
  end if;
  if v_p.pin_hash is distinct from encode(sha256(convert_to(v_p.pin_salt::text || coalesce(p_pin, ''), 'UTF8')), 'hex') then
    if v_p.fails + 1 >= 5 then
      update public.counter_people set fails = 0, locked_until = now() + interval '15 minutes' where id = v_p.id;
      return jsonb_build_object('ok', false, 'error', 'pin_locked', 'locked_until', now() + interval '15 minutes');
    end if;
    update public.counter_people set fails = fails + 1 where id = v_p.id;
    return jsonb_build_object('ok', false, 'error', 'wrong_pin', 'left', 4 - v_p.fails);
  end if;

  update public.counter_people set fails = 0, locked_until = null where id = v_p.id;
  delete from public.counter_sessions where expires_at < now();
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.counter_sessions (token_hash, person_id, opened_by)
  values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_p.id, auth.uid());
  return jsonb_build_object('ok', true, 'token', v_token, 'id', v_p.id, 'name', v_p.name, 'role', v_p.role, 'expires_at', now() + interval '12 hours');
end $$;

-- O aparelho confere de tempos em tempos se a pessoa ainda vale (dá erro se o PIN ou o cargo mudou).
create or replace function public.counter_check()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_counter_person() is not null
$$;

revoke execute on function public.save_counter_person(uuid, text, text, text), public.counter_check() from public, anon;
grant execute on function public.save_counter_person(uuid, text, text, text), public.counter_check() to authenticated;

notify pgrst, 'reload schema';
