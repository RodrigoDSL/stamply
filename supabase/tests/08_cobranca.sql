-- Testes: cobrança e planos. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-00000cb000a1'
\set CX '00000000-0000-0000-0000-00000cb000e1'
\set C1 '00000000-0000-0000-0000-00000cb000c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@cb.test', '{"account_type":"restaurant","restaurant_name":"Café Conta"}'),
 (:'C1', 'c1@cb.test', '{"full_name":"Lia"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@cb.test', '{"account_type":"staff"}', now());
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset

select pg_temp.ok('loja nova nasce em teste de 14 dias',
  (select status = 'trialing' and trial_ends_at between now() + interval '13 days' and now() + interval '15 days' from subscriptions where restaurant_id = :'rr'));
select pg_temp.ok('em teste: pode tudo, inclusive Pro', public.restaurant_can(:'rr', 'core') and public.restaurant_can(:'rr', 'pro'));

insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@cb.test', :'OR');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite();
select pg_temp.ok('caixa gera QR durante o teste', (public.create_sale_qr(1)->>'ok')::boolean);
reset role;

-- resgate pendente para conferir que o cliente nunca é bloqueado
insert into stamp_balances (customer_id, restaurant_id, program_id, balance)
values (:'C1', :'rr', :'pr', 20) on conflict do nothing;
insert into redemptions (customer_id, restaurant_id, program_id, reward_name, stamps_cost, code, status, expires_at)
values (:'C1', :'rr', :'pr', 'Café', 1, 'CB01', 'pending', now() + interval '10 minutes');

-- teste vencido → bloqueado
update subscriptions set trial_ends_at = now() - interval '1 minute' where restaurant_id = :'rr';
select pg_temp.ok('teste vencido bloqueia', public.subscription_state(:'rr') = 'blocked');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
do $$ begin
  perform public.create_sale_qr(1);
  raise exception 'devia bloquear QR';
exception when raise_exception then
  if sqlerrm <> 'subscription_blocked' then raise; end if;
end $$;
select pg_temp.ok('bloqueado: caixa ainda confirma resgate', (public.confirm_redemption('CB01')->>'ok')::boolean);

select set_config('request.jwt.claim.sub', :'OR', false);
insert into campaigns (restaurant_id, title, message, channel) values (:'rr', 'Promo', 'Venha', 'push');
do $$ begin
  perform public.dispatch_campaign((select id from campaigns where title = 'Promo'));
  raise exception 'devia bloquear campanha';
exception when raise_exception then
  if sqlerrm <> 'subscription_blocked' then raise; end if;
end $$;
select pg_temp.ok('dono vê a situação bloqueada', public.my_subscription()->>'state' = 'blocked' and (public.my_subscription()->>'is_owner')::boolean);
do $$ begin
  update subscriptions set status = 'active', paid_until = now() + interval '1 year';
  raise exception 'dono não devia alterar a assinatura';
exception when insufficient_privilege then null; end $$;
reset role;

-- pago até ontem → carência; 8 dias → bloqueado
update subscriptions set status = 'active', plan = 'essencial', paid_until = now() - interval '1 day', asaas_subscription_id = 'sub_1'
where restaurant_id = :'rr';
select pg_temp.ok('pago até ontem: em atraso, ainda funciona',
  public.subscription_state(:'rr') = 'past_due' and public.restaurant_can(:'rr', 'core'));
select pg_temp.ok('Essencial não tem recursos Pro', not public.restaurant_can(:'rr', 'pro'));
update subscriptions set paid_until = now() - interval '8 days' where restaurant_id = :'rr';
select pg_temp.ok('8 dias de atraso bloqueia', public.subscription_state(:'rr') = 'blocked');

-- webhook: pagamento libera; evento repetido não estende duas vezes
select pg_temp.ok('pagamento recebido encontra a assinatura',
  (public.apply_billing_event('evt_1', 'PAYMENT_RECEIVED', 'sub_1', current_date)->>'found')::boolean);
select pg_temp.ok('pagamento recebido libera', public.subscription_state(:'rr') = 'active');
select paid_until as pu from subscriptions where restaurant_id = :'rr' \gset
select pg_temp.ok('evento repetido é ignorado',
  (public.apply_billing_event('evt_1', 'PAYMENT_RECEIVED', 'sub_1', current_date + 31)->>'duplicate')::boolean
  and (select paid_until from subscriptions where restaurant_id = :'rr') = :'pu'::timestamptz);

-- Essencial ativo: limite de 2 funcionários
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'segundo@cb.test', :'OR');
do $$ begin
  insert into restaurant_staff (restaurant_id, email, created_by)
  values ((select restaurant_id from subscriptions where asaas_subscription_id = 'sub_1'), 'terceiro@cb.test', null);
  raise exception 'devia limitar funcionários';
exception when raise_exception then
  if sqlerrm <> 'staff_limit' then raise; end if;
end $$;
update subscriptions set plan = 'pro' where restaurant_id = :'rr';
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'terceiro@cb.test', :'OR');
select pg_temp.ok('Pro não tem limite de funcionários', (select count(*) from restaurant_staff where restaurant_id = :'rr' and revoked_at is null) = 3);

-- cancelada: acesso até o fim do período pago
select pg_temp.ok('cancelamento encontra a assinatura',
  (public.apply_billing_event('evt_2', 'SUBSCRIPTION_DELETED', 'sub_1', null)->>'found')::boolean);
select pg_temp.ok('cancelamento mantém acesso até o fim do período',
  public.subscription_state(:'rr') = 'active' and (select status from subscriptions where restaurant_id = :'rr') = 'canceled');

-- lembrete de fim de teste, uma vez só
update subscriptions set status = 'trialing', trial_ends_at = now() + interval '2 days', trial_reminder_sent_at = null where restaurant_id = :'rr';
select pg_temp.ok('lembrete sai', (select count(*) from public.trial_reminders(current_date) where restaurant_id = :'rr') = 1);
select pg_temp.ok('lembrete não repete', (select count(*) from public.trial_reminders(current_date) where restaurant_id = :'rr') = 0);

select 'TODOS OS TESTES DE COBRANÇA PASSARAM';
