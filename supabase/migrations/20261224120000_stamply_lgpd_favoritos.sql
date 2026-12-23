-- LGPD (baixar meus dados, excluir minha conta) e lojas favoritas do cliente.

-- ---------- Favoritos ------------------------------------------------
create table if not exists public.customer_favorites (
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, restaurant_id)
);
alter table public.customer_favorites enable row level security;

drop policy if exists fav_own_select on public.customer_favorites;
create policy fav_own_select on public.customer_favorites for select to authenticated
  using (customer_id = auth.uid());
drop policy if exists fav_own_insert on public.customer_favorites;
create policy fav_own_insert on public.customer_favorites for insert to authenticated
  with check (customer_id = auth.uid() and public.has_role(auth.uid(), 'customer'));
drop policy if exists fav_own_delete on public.customer_favorites;
create policy fav_own_delete on public.customer_favorites for delete to authenticated
  using (customer_id = auth.uid());

grant select, insert, delete on public.customer_favorites to authenticated;

-- ---------- Baixar meus dados ----------------------------------------
-- Tudo o que o Stamply guarda sobre o cliente, num único JSON.
create or replace function public.export_my_data()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object(
    'gerado_em', now(),
    'conta', (select jsonb_build_object('id', u.id, 'email', u.email, 'criada_em', u.created_at) from auth.users u where u.id = v_uid),
    'perfil', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'saldos', coalesce((select jsonb_agg(to_jsonb(b)) from public.stamp_balances b where b.customer_id = v_uid), '[]'),
    'movimentos', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.stamp_movements m where m.customer_id = v_uid), '[]'),
    'resgates', coalesce((select jsonb_agg(to_jsonb(r) - 'token' order by r.created_at) from public.redemptions r where r.customer_id = v_uid), '[]'),
    'avisos', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from public.notifications n where n.customer_id = v_uid), '[]'),
    'avaliacoes', coalesce((select jsonb_agg(to_jsonb(v)) from public.reward_reviews v where v.customer_id = v_uid), '[]'),
    'favoritos', coalesce((select jsonb_agg(f.restaurant_id) from public.customer_favorites f where f.customer_id = v_uid), '[]')
  );
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------- Excluir minha conta --------------------------------------
-- Só conta de cliente (dono e equipe têm loja ligada e cancelam pelo suporte).
-- O histórico de vendas da loja continua, sem apontar para a pessoa.
create or replace function public.delete_my_account()
returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if exists (select 1 from public.user_roles where user_id = v_uid and role::text <> 'customer') then
    return jsonb_build_object('ok', false, 'error', 'not_customer');
  end if;
  -- colunas que apontam para a conta sem "on delete": soltam o vínculo antes de apagar
  update public.sale_qr_codes set used_by = null where used_by = v_uid;
  delete from auth.users where id = v_uid;  -- o resto sai em cascata
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
