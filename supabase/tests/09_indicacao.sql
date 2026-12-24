-- Testes: indique um amigo. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-00000d0000a1'
\set CX '00000000-0000-0000-0000-00000d0000e1'
\set IN '00000000-0000-0000-0000-00000d0000c1'
\set F1 '00000000-0000-0000-0000-00000d0000f1'
\set F2 '00000000-0000-0000-0000-00000d0000f2'
\set F3 '00000000-0000-0000-0000-00000d0000f3'
\set F4 '00000000-0000-0000-0000-00000d0000f4'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@ind.test', '{"account_type":"restaurant","restaurant_name":"Pão Amigo"}'),
 (:'IN', 'indica@ind.test', '{"full_name":"Bia"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@ind.test', '{"account_type":"staff"}', now());
select id as rr, slug as rs from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@ind.test', :'OR');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite() is not null as aceito \gset
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'IN', false);
select public.my_referral_code() as code \gset
select pg_temp.ok('código é estável', public.my_referral_code() = :'code' and length(:'code') = 8);
reset role;

-- cadastros pelo link
insert into auth.users (id, email, raw_user_meta_data) values
 (:'F1', 'f1@ind.test', jsonb_build_object('full_name', 'Caio', 'ref_code', :'code', 'ref_store', :'rs')),
 (:'F2', 'f2@ind.test', jsonb_build_object('full_name', 'Duda', 'ref_code', 'NAOEXISTE', 'ref_store', :'rs')),
 (:'F3', 'f3@ind.test', jsonb_build_object('full_name', 'Eva', 'ref_code', :'code', 'ref_store', 'loja-que-nao-existe'));
select pg_temp.ok('link válido registra indicação pendente',
  (select status = 'pending' and referrer_id = :'IN' and restaurant_id = :'rr' from referrals where friend_id = :'F1'));
select pg_temp.ok('código ou loja inválidos não registram nada',
  not exists (select 1 from referrals where friend_id in (:'F2', :'F3')));

-- caixa dá selo: helper
create or replace function pg_temp.sell(p_customer uuid, p_stamps int) returns jsonb language plpgsql as $$
declare v_code text; v_r jsonb;
begin
  perform set_config('request.jwt.claim.sub',
    -- o caixa vende; quando o caixa é quem compra, vende o dono (ninguém dá selo a si mesmo)
    case when p_customer = '00000000-0000-0000-0000-00000d0000e1' then '00000000-0000-0000-0000-00000d0000a1' else '00000000-0000-0000-0000-00000d0000e1' end, false);
  v_code := public.create_sale_qr(p_stamps)->>'short_code';
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  v_r := public.claim_sale_qr(v_code);
  return v_r;
end $$;
grant execute on function pg_temp.sell(uuid, int) to authenticated;

-- loja ainda com indicação desligada: primeiro selo não dá bônus
update restaurants set referral_enabled = false where id = :'rr';
set role authenticated;
select pg_temp.ok('selo com indicação desligada', (pg_temp.sell(:'F1', 1)->>'ok')::boolean);
reset role;
select pg_temp.ok('desligada: indicação rejeitada, sem bônus',
  (select status = 'rejected' and reason = 'disabled' from referrals where friend_id = :'F1')
  and not exists (select 1 from stamp_movements where kind = 'referral'));

-- novo amigo com a loja ligada
update restaurants set referral_enabled = true, referral_referrer_stamps = 3, referral_friend_stamps = 2 where id = :'rr';
insert into auth.users (id, email, raw_user_meta_data) values
 (:'F4', 'f4@ind.test', jsonb_build_object('full_name', 'Fábio', 'ref_code', :'code', 'ref_store', :'rs'));
set role authenticated;
select pg_temp.ok('primeiro selo do amigo', (pg_temp.sell(:'F4', 1)->>'ok')::boolean);
reset role;
select pg_temp.ok('amigo ganha 1 + 2 de bônus',
  (select balance from stamp_balances where customer_id = :'F4' and program_id = :'pr') = 3);
select pg_temp.ok('quem indicou ganha 3',
  (select balance from stamp_balances where customer_id = :'IN' and program_id = :'pr') = 3);
select pg_temp.ok('indicação recompensada e avisos para os dois',
  (select status = 'rewarded' from referrals where friend_id = :'F4')
  and (select count(*) from notifications where customer_id in (:'IN', :'F4') and title like '%indica%') = 2);
set role authenticated;
select pg_temp.ok('segunda compra não repete o bônus', (pg_temp.sell(:'F4', 1)->>'ok')::boolean);
reset role;
select pg_temp.ok('saldos depois da segunda compra',
  (select balance from stamp_balances where customer_id = :'F4' and program_id = :'pr') = 4
  and (select balance from stamp_balances where customer_id = :'IN' and program_id = :'pr') = 3);

-- funcionário como amigo é rejeitado
insert into referrals (referrer_id, friend_id, restaurant_id, brand_id)
values (:'IN', :'CX', :'rr', (select brand_id from restaurants where id = :'rr'));
insert into user_roles (user_id, role) values (:'CX', 'customer') on conflict do nothing;
set role authenticated;
select pg_temp.ok('caixa compra como cliente', (pg_temp.sell(:'CX', 1)->>'ok')::boolean);
reset role;
select pg_temp.ok('funcionário: rejeitado', (select status = 'rejected' and reason = 'staff' from referrals where friend_id = :'CX'));

-- limite de 10 por mês
do $$
declare i int; v_f uuid;
begin
  for i in 1..11 loop
    v_f := gen_random_uuid();
    insert into auth.users (id, email, raw_user_meta_data) values
      (v_f, 'lote' || i || '@ind.test', jsonb_build_object('full_name', 'Lote', 'ref_code',
        (select referral_code from profiles where id = '00000000-0000-0000-0000-00000d0000c1'),
        'ref_store', (select slug from restaurants where owner_id = '00000000-0000-0000-0000-00000d0000a1')));
  end loop;
end $$;
create temp table lote as select friend_id from referrals where status = 'pending';
create temp table vendas (ok boolean);
do $$ declare f uuid; begin
  for f in select friend_id from lote loop
    insert into vendas values ((pg_temp.sell(f, 1)->>'ok')::boolean);
  end loop;
end $$;
select count(*) filter (where ok) as sold from vendas \gset
select pg_temp.ok('11 amigos compraram', :sold = 11);
select pg_temp.ok('só 10 bônus no mês', (select count(*) from referrals where referrer_id = :'IN' and status = 'rewarded') = 10
  and (select count(*) from referrals where reason = 'monthly_limit') = 2);

-- loja vê a contagem; cliente vê só as próprias
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
select pg_temp.ok('contagem da loja', public.referral_stats(now() - interval '1 day', now() + interval '1 minute') = 10);
select set_config('request.jwt.claim.sub', :'F4', false);
select pg_temp.ok('amigo não vê indicações dos outros', (select count(*) from referrals) = 0);
select set_config('request.jwt.claim.sub', :'IN', false);
select pg_temp.ok('quem indicou vê as suas', (select count(*) from referrals) >= 11);
do $$ begin
  insert into referrals (referrer_id, friend_id, restaurant_id, brand_id)
  values (auth.uid(), auth.uid(), (select id from restaurants limit 1), (select brand_id from restaurants limit 1));
  raise exception 'cliente não devia inserir';
exception when insufficient_privilege then null; end $$;
reset role;

select 'TODOS OS TESTES DE INDICAÇÃO PASSARAM';
