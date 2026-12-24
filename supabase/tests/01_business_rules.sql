-- Testes das regras de negócio e da segurança (RLS).
-- Rodar depois de 00_supabase_mock.sql e da migration. Para no primeiro erro.
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

-- ---------- contas ----------
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'cafe@x.com', '{"account_type":"restaurant","restaurant_name":"Café Grão Fino","full_name":"Dona Ana"}'),
 ('00000000-0000-0000-0000-0000000000a2', 'pizza@x.com', '{"account_type":"restaurant","restaurant_name":"Forno da Vila"}'),
 ('00000000-0000-0000-0000-0000000000c1', 'bia@x.com', '{"full_name":"Bia Costa","marketing_opt_in":true,"phone":"11999990000"}'),
 ('00000000-0000-0000-0000-0000000000c2', 'caio@x.com', '{"full_name":"Caio Lima"}');

\set R1 '00000000-0000-0000-0000-0000000000a1'
\set R2 '00000000-0000-0000-0000-0000000000a2'
\set C1 '00000000-0000-0000-0000-0000000000c1'
\set C2 '00000000-0000-0000-0000-0000000000c2'

select pg_temp.ok('papel restaurante criado', public.has_role(:'R1', 'restaurant') and not public.has_role(:'R1', 'customer'));
select pg_temp.ok('papel cliente criado', public.has_role(:'C1', 'customer') and not public.has_role(:'C1', 'restaurant'));
select pg_temp.ok('restaurante e programa padrão criados',
  (select count(*) from restaurants r join loyalty_programs p on p.restaurant_id = r.id and p.is_default where r.owner_id = :'R1') = 1);
select pg_temp.ok('slug gerado sem acento', (select slug from restaurants where owner_id = :'R1') ~ '^cafe-grao-fino-[a-z0-9]{4}$');

-- metadados editados depois não mudam o papel
update auth.users set raw_user_meta_data = '{"account_type":"restaurant"}' where id = :'C1';
select pg_temp.ok('editar metadados não vira restaurante', not public.has_role(:'C1', 'restaurant'));

-- ---------- restaurante 1 configura recompensas ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'R1', false);
insert into rewards (restaurant_id, program_id, name, stamps_cost)
select r.id, p.id, x.n, x.c from restaurants r join loyalty_programs p on p.restaurant_id = r.id,
  (values ('Café espresso', 5), ('Fatia de bolo', 6), ('Combo café da manhã', 10)) x(n, c)
where r.owner_id = :'R1';
select pg_temp.ok('restaurante cria recompensas', (select count(*) from rewards) = 3);

-- não consegue criar recompensa em outro restaurante
do $$ begin
  insert into rewards (restaurant_id, program_id, name, stamps_cost)
  select r.id, p.id, 'Invasão', 1 from restaurants r join loyalty_programs p on p.restaurant_id = r.id
  where r.owner_id = '00000000-0000-0000-0000-0000000000a2';
  raise exception 'FALHOU: inseriu recompensa em outro restaurante';
exception when insufficient_privilege then null;
end $$;
select 'ok  bloqueia recompensa em outro restaurante';

select pg_temp.ok('QR com 0 selos é recusado', (public.create_sale_qr(0)) ->> 'error' = 'invalid_stamps');
select pg_temp.ok('QR com 51 selos é recusado', (public.create_sale_qr(51)) ->> 'error' = 'invalid_stamps');

select public.create_sale_qr(3, 5) ->> 'token' as qr1 \gset
select public.create_sale_qr(4, 5) ->> 'short_code' as qr2short \gset
select public.create_sale_qr(2, 5) ->> 'token' as qr_exp \gset
select public.create_sale_qr(2, 5) as qr_cancel_json \gset
select pg_temp.ok('restaurante não pode resgatar QR como cliente', public.claim_sale_qr(:'qr1') ->> 'error' = 'not_customer');
select pg_temp.ok('cancela QR ativo', (public.cancel_sale_qr(((:'qr_cancel_json')::jsonb ->> 'id')::uuid)) ->> 'ok' = 'true');

-- restaurante 2 cria um QR
select set_config('request.jwt.claim.sub', :'R2', false);
select public.create_sale_qr(5, 5) ->> 'token' as qr_r2 \gset
select pg_temp.ok('restaurante 2 não vê QRs do restaurante 1', (select count(*) from sale_qr_codes) = 1);
reset role;

-- força expiração de um QR e desativa o restaurante 2
update sale_qr_codes set expires_at = now() - interval '1 minute' where token = :'qr_exp';
update restaurants set is_active = false where owner_id = :'R2';

-- ---------- cliente lê QRs ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select public.claim_sale_qr('https://stamply.app/scan?c=' || :'qr1') as r1 \gset
select pg_temp.ok('leitura pela URL completa dá 3 selos', (:'r1')::jsonb ->> 'balance' = '3' and (:'r1')::jsonb ->> 'stamps_added' = '3');
select pg_temp.ok('ainda sem recompensa liberada', (:'r1')::jsonb ->> 'reward_unlocked' = 'false');
select pg_temp.ok('próxima recompensa: faltam 2', (:'r1')::jsonb -> 'next_reward' ->> 'missing' = '2');
select pg_temp.ok('mesmo QR de novo: já usado', public.claim_sale_qr(:'qr1') ->> 'error' = 'already_used');
select pg_temp.ok('QR inexistente', public.claim_sale_qr('naoexiste123') ->> 'error' = 'not_found');
select pg_temp.ok('QR expirado', public.claim_sale_qr(:'qr_exp') ->> 'error' = 'expired');
select pg_temp.ok('QR expirado continua expirado', public.claim_sale_qr(:'qr_exp') ->> 'error' = 'expired');
select pg_temp.ok('código curto aleatório: inexistente', public.claim_sale_qr('x') ->> 'error' = 'not_found');
reset role;
select token as qr_c_token from sale_qr_codes where status = 'cancelled' \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('QR cancelado: inativo', public.claim_sale_qr(:'qr_c_token') ->> 'error' = 'inactive');
select pg_temp.ok('restaurante desativado: inativo', public.claim_sale_qr(:'qr_r2') ->> 'error' = 'inactive');

select public.claim_sale_qr(lower(:'qr2short')) as r2 \gset
select pg_temp.ok('código curto digitado dá +4 (saldo 7)', (:'r2')::jsonb ->> 'balance' = '7');
select pg_temp.ok('liberou recompensa de 5 e de 6', (:'r2')::jsonb ->> 'reward_unlocked' = 'true'
  and jsonb_array_length((:'r2')::jsonb -> 'unlocked_rewards') = 2);
select pg_temp.ok('cada selo ganho registrado com data e hora',
  (select count(*) from stamp_movements where kind = 'earn' and created_at is not null) = 2);

-- ---------- resgates ----------
select id as rw5 from rewards where stamps_cost = 5 \gset
select id as rw6 from rewards where stamps_cost = 6 \gset
select id as rw10 from rewards where stamps_cost = 10 \gset
select pg_temp.ok('resgate sem selos suficientes é bloqueado',
  public.create_redemption(:'rw10') ->> 'error' = 'insufficient_stamps');
select public.create_redemption(:'rw5') as red5 \gset
select public.create_redemption(:'rw6') as red6 \gset
select pg_temp.ok('resgate gera código de 6 letras e vale 15 min',
  length((:'red5')::jsonb ->> 'code') = 6
  and ((:'red5')::jsonb ->> 'expires_at')::timestamptz between now() + interval '14 minutes' and now() + interval '16 minutes');
select pg_temp.ok('gerar resgate não desconta selos', (select balance from stamp_balances) = 7);

select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('outro cliente não vê resgates nem saldos alheios',
  (select count(*) from redemptions) = 0 and (select count(*) from stamp_balances) = 0 and (select count(*) from stamp_movements) = 0);
select pg_temp.ok('outro cliente não vê perfil alheio', (select count(*) from profiles) = 1);

select set_config('request.jwt.claim.sub', :'R2', false);
select pg_temp.ok('restaurante errado não encontra o resgate',
  public.confirm_redemption((:'red5')::jsonb ->> 'code') ->> 'error' = 'not_found');
select pg_temp.ok('restaurante 2 não vê clientes do 1', (select count(*) from profiles where id = :'C1') = 0);

select set_config('request.jwt.claim.sub', :'R1', false);
select public.confirm_redemption(lower((:'red5')::jsonb ->> 'code')) as conf \gset
select pg_temp.ok('confirmação desconta 5 (saldo 2)', (:'conf')::jsonb ->> 'balance' = '2'
  and (:'conf')::jsonb ->> 'customer_name' = 'Bia Costa');
select pg_temp.ok('confirmar de novo: já usado', public.confirm_redemption((:'red5')::jsonb ->> 'code') ->> 'error' = 'already_used');
select pg_temp.ok('segundo resgate sem saldo é bloqueado na confirmação',
  public.confirm_redemption('https://stamply.app/r/' || ((:'red6')::jsonb ->> 'token')) ->> 'error' = 'insufficient_stamps');
select pg_temp.ok('saldo nunca negativo e um único débito',
  (select balance from stamp_balances) = 2 and (select count(*) from stamp_movements where kind = 'redeem') = 1);
select pg_temp.ok('restaurante vê o perfil do seu cliente', (select full_name from profiles where id = :'C1') = 'Bia Costa');
select pg_temp.ok('lista de clientes com e-mail (consentiu)',
  (select email from public.restaurant_customers() limit 1) = 'bia@x.com');

-- estatísticas
select public.get_restaurant_stats(30) as st \gset
select pg_temp.ok('stats: 1 visita (2 compras no mesmo dia), 7 selos emitidos, 5 resgatados',
  (:'st')::jsonb ->> 'visits' = '1' and (:'st')::jsonb ->> 'stamps_issued' = '7' and (:'st')::jsonb ->> 'stamps_redeemed' = '5');
select pg_temp.ok('stats: comprar 2 vezes no mesmo dia não é retorno', ((:'st')::jsonb ->> 'return_rate')::numeric = 0);
select pg_temp.ok('stats: 24 horas e 7 dias da semana',
  jsonb_array_length((:'st')::jsonb -> 'by_hour') = 24 and jsonb_array_length((:'st')::jsonb -> 'by_weekday') = 7);

-- campanha
insert into campaigns (restaurant_id, title, message, channel, audience)
values (public.my_restaurant_id(), 'Volte esta semana', 'Ganhe selo em dobro até sexta.', 'push', 'all')
returning id as camp \gset
select pg_temp.ok('dispara campanha para 1 cliente', public.dispatch_campaign(:'camp') ->> 'recipients' = '1');
select pg_temp.ok('não dispara duas vezes', public.dispatch_campaign(:'camp') ->> 'error' = 'already_used');

-- ---------- escritas proibidas ----------
select set_config('request.jwt.claim.sub', :'C1', false);
do $$ begin
  insert into user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000c1', 'restaurant');
  raise exception 'FALHOU: cliente se deu papel de restaurante';
exception when insufficient_privilege then null; end $$;
select 'ok  cliente não consegue mudar o próprio papel';
do $$ begin
  update stamp_balances set balance = 999;
  raise exception 'FALHOU: cliente alterou saldo';
exception when insufficient_privilege then null; end $$;
select 'ok  cliente não consegue alterar saldo';
update profiles set full_name = 'Bia C.' where id = :'C1';
select pg_temp.ok('cliente edita o próprio nome', (select full_name from profiles where id = :'C1') = 'Bia C.');
update restaurants set name = 'Hackeado';
reset role;
select pg_temp.ok('cliente não altera restaurante', not exists (select 1 from restaurants where name = 'Hackeado'));
select pg_temp.ok('cliente recebeu aviso da campanha', (select count(*) from notifications where customer_id = :'C1') = 1);

-- prepara teste de concorrência: saldo 12 e um resgate de 10 pendente
update sale_qr_codes set status = 'active', expires_at = now() + interval '5 minutes', used_at = null, used_by = null where token = :'qr1';
set role authenticated;
select set_config('request.jwt.claim.sub', :'R1', false);
select public.create_sale_qr(10, 5) ->> 'token' as qr10 \gset
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('saldo 12', public.claim_sale_qr(:'qr10') ->> 'balance' = '12');
select public.create_redemption(:'rw10') ->> 'code' as code10 \gset
reset role;
\o /tmp/stamply_code10.txt
select :'code10';
\o
select 'TODOS OS TESTES SEQUENCIAIS PASSARAM';

-- ---------- Fase A: marca, horário e push (estrutura) ----------
select pg_temp.ok('restaurante sem marca', (select count(*) from restaurants where brand_id is null) = 0);
select pg_temp.ok('cada marca tem no máximo um programa', not exists (select 1 from loyalty_programs group by brand_id having count(*) > 1));
select pg_temp.ok('endpoint de push é único', exists (select 1 from pg_indexes where tablename = 'push_subscriptions' and indexdef ilike '%unique%endpoint%'));
select 'TODOS OS TESTES DE ESTRUTURA DA FASE A PASSARAM';

-- ---------- Fase A, tarefa 2: unidades da mesma marca ----------
\set F1 '00000000-0000-0000-0000-0000000000f1'
\set D1 '00000000-0000-0000-0000-0000000000d1'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'F1', 'filial@x.com', '{"account_type":"restaurant","restaurant_name":"Café Filial"}'),
 (:'D1', 'dan@x.com', '{"full_name":"Dan Reis"}');
select id as filial_id from restaurants where owner_id = :'F1' \gset
select id as cafe_id from restaurants where owner_id = :'R1' \gset
select id as cafe_prog from loyalty_programs where restaurant_id = :'cafe_id' and is_default \gset
-- a filial entra na marca do café e deixa de ter programa próprio
delete from loyalty_programs where restaurant_id = :'filial_id';
update restaurants set brand_id = (select brand_id from restaurants where id = :'cafe_id') where id = :'filial_id';

set role authenticated;
select set_config('request.jwt.claim.sub', :'F1', false);
select coalesce(public.create_sale_qr(3, 5) ->> 'token', 'sem-token') as qf \gset
reset role;
select pg_temp.ok('venda na filial usa o programa da marca', (select program_id from sale_qr_codes where token = :'qf') = :'cafe_prog');

set role authenticated;
select set_config('request.jwt.claim.sub', :'D1', false);
select pg_temp.ok('selo da filial credita saldo do cliente', public.claim_sale_qr(:'qf') ->> 'balance' = '3');
reset role;

insert into redemptions (customer_id, restaurant_id, program_id, reward_name, stamps_cost, code, expires_at, status)
values (:'D1', :'cafe_id', :'cafe_prog', 'Teste filial', 2, 'XFIL0001', now() + interval '1 hour', 'pending');
set role authenticated;
select set_config('request.jwt.claim.sub', :'F1', false);
select pg_temp.ok('caixa da filial confirma resgate da outra unidade', public.confirm_redemption('XFIL0001') ->> 'ok' = 'true');
reset role;
select pg_temp.ok('saldo único da marca: 3 - 2 = 1', (select balance from stamp_balances where customer_id = :'D1' and program_id = :'cafe_prog') = 1);
select 'TODOS OS TESTES DA TAREFA 2 PASSARAM';
