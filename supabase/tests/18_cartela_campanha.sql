-- Testes: cartela de campanha. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OR '00000000-0000-0000-0000-0000ca0000a1'
\set CX '00000000-0000-0000-0000-0000ca0000e1'
\set C1 '00000000-0000-0000-0000-0000ca0000c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OR', 'dono@camp.test', '{"account_type":"restaurant","restaurant_name":"BK Campanha"}'),
 (:'C1', 'c1@camp.test', '{"full_name":"Gil"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@camp.test', '{"account_type":"staff"}', now());
select id as rr from restaurants where owner_id = :'OR' \gset
select id as pr from loyalty_programs where restaurant_id = :'rr' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'rr', 'caixa@camp.test', :'OR');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite() is not null as aceito \gset
reset role;

create or replace function pg_temp.sell(p_customer uuid, p_stamps int) returns jsonb language plpgsql as $$
declare v_code text;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000ca0000e1', false);
  v_code := public.create_sale_qr(p_stamps)->>'short_code';
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  return public.claim_sale_qr(v_code);
end $$;

\set C2 '00000000-0000-0000-0000-0000ca0000c2'
insert into auth.users (id, email, raw_user_meta_data) values (:'C2', 'c2@camp.test', '{"full_name":"Bia"}');

-- QR com valor e campanha opcionais
create or replace function pg_temp.sell2(p_customer uuid, p_amount numeric, p_campaign uuid) returns jsonb language plpgsql as $$
declare v jsonb;
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000ca0000e1', false);
  v := public.create_sale_qr(1, 5, null, p_amount, null, p_campaign);
  if not (v->>'ok')::boolean then return v; end if;
  perform set_config('request.jwt.claim.sub', p_customer::text, false);
  return public.claim_sale_qr(v->>'short_code');
end $$;

-- dono cria a campanha (meta 3, acima de R$50, prêmio uma vez só por cliente)
set role authenticated;
select set_config('request.jwt.claim.sub', :'OR', false);
insert into stamp_campaigns (restaurant_id, name, rule_text, min_amount, goal, reward_name, voucher_days, max_per_customer)
values (:'rr', 'Acima de R$50', 'Selo extra em compras acima de R$50', 50, 3, 'Whopper grátis', 30, 1) returning id as camp \gset
select case when (select brand_id is not null from stamp_campaigns where id = :'camp') then 'ok  marca preenchida pelo banco' else 'FALHOU: sem marca' end;

-- valor abaixo do mínimo: caixa nem consegue gerar o QR
select set_config('request.jwt.claim.sub', :'CX', false);
select case when public.create_sale_qr(1, 5, null, 30, null, :'camp') ->> 'error' = 'campaign_min_amount'
  then 'ok  compra de R$30 não vale a campanha' else 'FALHOU: aceitou R$30' end;
select case when public.create_sale_qr(1, 5, null, null, null, :'camp') ->> 'error' = 'campaign_min_amount'
  then 'ok  sem valor informado não vale' else 'FALHOU: aceitou sem valor' end;
reset role;

-- 1ª e 2ª compras: selo normal + selo de campanha
select (pg_temp.sell2(:'C1', 60, :'camp') ->> 'ok')::boolean as a1 \gset
select (pg_temp.sell2(:'C1', 80, :'camp') ->> 'ok')::boolean as a2 \gset
-- compra comum (sem campanha) não conta na cartela
select (pg_temp.sell2(:'C1', 200, null) ->> 'ok')::boolean as a3 \gset
reset role;
select case when (select balance = 2 and cycles = 0 from campaign_balances where campaign_id = :'camp' and customer_id = :'C1')
  and (select balance = 3 from stamp_balances where customer_id = :'C1' and program_id = :'pr')
  then 'ok  selo normal continua; campanha só nas compras marcadas' else 'FALHOU: saldos errados' end;

-- 3ª compra marcada: completa a meta e ganha o vale na hora
select (pg_temp.sell2(:'C1', 55, :'camp') ->> 'ok')::boolean as a4 \gset
reset role;
select case when (select balance = 0 and cycles = 1 from campaign_balances where campaign_id = :'camp' and customer_id = :'C1')
  and (select count(*) = 1 from campaign_vouchers where customer_id = :'C1' and status = 'available')
  and exists (select 1 from notifications where customer_id = :'C1' and title = 'Você ganhou: Whopper grátis!')
  then 'ok  meta completa: vale criado e aviso enviado' else 'FALHOU: vale não criado' end;

-- limite 1 por cliente: mais 3 compras não geram segundo vale
select (pg_temp.sell2(:'C1', 60, :'camp') ->> 'ok')::boolean as b1 \gset
select (pg_temp.sell2(:'C1', 60, :'camp') ->> 'ok')::boolean as b2 \gset
select (pg_temp.sell2(:'C1', 60, :'camp') ->> 'ok')::boolean as b3 \gset
reset role;
select case when (select count(*) = 1 from campaign_vouchers where customer_id = :'C1')
  then 'ok  prêmio não se repete além do limite por cliente' else 'FALHOU: ganhou duas vezes' end;

-- mesmo QR processado de novo pelo gatilho não soma outro selo de campanha
select (pg_temp.sell2(:'C2', 60, :'camp') ->> 'ok')::boolean as d1 \gset
reset role;
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, sale_qr_id)
select customer_id, restaurant_id, program_id, 'earn', 1, balance_after, sale_qr_id from stamp_movements
where customer_id = :'C2' and sale_qr_id is not null limit 1;
select case when (select balance = 1 from campaign_balances where campaign_id = :'camp' and customer_id = :'C2')
  then 'ok  o mesmo QR não dá dois selos de campanha' else 'FALHOU: QR repetido somou' end;

-- uso do vale: cliente gera código, caixa confirma uma vez só
set role authenticated;
select set_config('request.jwt.claim.sub', :'C2', false);
select case when public.use_campaign_voucher((select id from campaign_vouchers where customer_id = :'C1')) ->> 'error' = 'not_found'
  then 'ok  cliente não usa vale de outro' else 'FALHOU: usou vale alheio' end;
select set_config('request.jwt.claim.sub', :'C1', false);
select public.use_campaign_voucher((select id from campaign_vouchers where customer_id = :'C1')) ->> 'code' as vcode \gset
select case when length(:'vcode') = 7 then 'ok  código do vale com 7 letras' else 'FALHOU: código' end;
select set_config('request.jwt.claim.sub', :'CX', false);
select case when public.confirm_campaign_voucher(:'vcode') ->> 'reward_name' = 'Whopper grátis'
  then 'ok  caixa confirma o vale' else 'FALHOU: confirmação' end;
select case when public.confirm_campaign_voucher(:'vcode') ->> 'error' = 'already_used'
  then 'ok  segunda confirmação é recusada' else 'FALHOU: confirmou duas vezes' end;

-- campanha fora do período não vale
reset role;
update stamp_campaigns set starts_at = now() + interval '1 day' where id = :'camp';
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select case when public.create_sale_qr(1, 5, null, 60, null, :'camp') ->> 'error' = 'campaign_not_today'
  then 'ok  fora do período não vale' else 'FALHOU: aceitou fora do período' end;

-- cliente não cria campanha
select set_config('request.jwt.claim.sub', :'C1', false);
do $$ begin
  insert into stamp_campaigns (restaurant_id, name, rule_text, goal, reward_name)
  select id, 'Falsa', 'Falsa', 2, 'Grátis' from restaurants limit 1;
  raise exception 'FALHOU: cliente criou campanha';
exception when insufficient_privilege then null; end $$;
select 'ok  cliente não cria campanha';
reset role;

select 'TODOS OS TESTES DA CARTELA DE CAMPANHA PASSARAM';
