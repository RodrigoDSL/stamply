-- Segurança: fecha funções internas que qualquer visitante podia chamar pela API.
-- Não muda dados. Gatilhos continuam funcionando: o banco não exige essa permissão para dispará-los.
do $$
declare f regprocedure;
begin
  -- funções de gatilho: nunca são chamadas pela API
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prorettype in ('trigger'::regtype, 'event_trigger'::regtype)
      and p.proowner = (select oid from pg_roles where rolname = current_user)
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- só com login (my_restaurant_id fica aberta: as regras das lojas públicas usam)
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.current_role_name() from public, anon;
grant execute on function public.current_role_name() to authenticated, service_role;
revoke execute on function public.my_staff_restaurant_id() from public, anon;
grant execute on function public.my_staff_restaurant_id() to authenticated, service_role;
revoke execute on function public.my_cashier_restaurant_id() from public, anon;
grant execute on function public.my_cashier_restaurant_id() to authenticated, service_role;
revoke execute on function public.reward_limits_today(uuid[]) from public, anon;
grant execute on function public.reward_limits_today(uuid[]) to authenticated, service_role;
revoke execute on function public.restaurant_can(uuid, text) from public, anon;
grant execute on function public.restaurant_can(uuid, text) to authenticated, service_role;
-- situação da assinatura de qualquer loja: só uso interno
revoke execute on function public.subscription_state(uuid) from public, anon, authenticated;
grant execute on function public.subscription_state(uuid) to service_role;

-- caminho de busca fixo nas funções que não tinham
alter function public.touch_updated_at() set search_path = public;
alter function public.gen_short_code(int) set search_path = public;
alter function public.is_birthday(date, date) set search_path = public;
alter function public.guard_self_redemption() set search_path = public;
alter function public.wallet_card_code(text) set search_path = public;
alter function public.tier_for(int, int, int, int) set search_path = public;
alter function public.tier_label(text) set search_path = public;

notify pgrst, 'reload schema';
