-- Testes: funcionários do caixa. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set O1 '00000000-0000-0000-0000-00000000f0a1'
\set O2 '00000000-0000-0000-0000-00000000f0a2'
\set S1 '00000000-0000-0000-0000-00000000f051'
\set SX '00000000-0000-0000-0000-00000000f05f'
\set C1 '00000000-0000-0000-0000-00000000f0c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'O1', 'dono1@staff.test', '{"account_type":"restaurant","restaurant_name":"Loja Um"}'),
 (:'O2', 'dono2@staff.test', '{"account_type":"restaurant","restaurant_name":"Loja Dois"}'),
 (:'C1', 'cli@staff.test', '{"full_name":"Cliente"}');
-- convidado (criado pelo convite, ainda sem e-mail confirmado) e um impostor que se cadastra como 'staff'
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'S1', 'func@staff.test', '{"account_type":"staff"}', null),
 (:'SX', 'impostor@staff.test', '{"account_type":"staff"}', now());

select pg_temp.ok('conta de convite não vira cliente nem restaurante',
  not exists (select 1 from user_roles where user_id = :'S1'));

select id as r1 from restaurants where owner_id = :'O1' \gset
insert into rewards (restaurant_id, program_id, name, stamps_cost)
select :'r1', p.id, 'Café', 5 from loyalty_programs p where p.restaurant_id = :'r1';
insert into restaurant_staff (restaurant_id, email, created_by) values (:'r1', 'func@staff.test', :'O1');

set role authenticated;

-- impostor: metadado 'staff' sem convite não dá acesso
select set_config('request.jwt.claim.sub', :'SX', false);
select public.accept_staff_invite();
select pg_temp.ok('impostor sem convite não vira funcionário', public.my_cashier_restaurant_id() is null);
select pg_temp.ok('impostor não gera QR', (public.create_sale_qr(1)) ->> 'error' = 'not_restaurant');

-- convidado com e-mail não confirmado ainda não é ligado
select set_config('request.jwt.claim.sub', :'S1', false);
select public.accept_staff_invite();
select pg_temp.ok('e-mail não confirmado não liga o convite', public.my_staff_restaurant_id() is null);

reset role;
update auth.users set email_confirmed_at = now() where id = :'S1';
set role authenticated;
select set_config('request.jwt.claim.sub', :'S1', false);
select pg_temp.ok('convite aceito no login', (public.accept_staff_invite()) ->> 'linked' = '1');
select pg_temp.ok('aceitar de novo é idempotente', (public.accept_staff_invite()) ->> 'linked' = '0');
select pg_temp.ok('funcionário opera o caixa da loja', public.my_cashier_restaurant_id() = :'r1'::uuid);
select pg_temp.ok('funcionário NÃO é dono', public.my_restaurant_id() is null);
select pg_temp.ok('papel atual = staff', public.current_role_name() = 'staff');

select public.create_sale_qr(2, 5) as qr \gset
select pg_temp.ok('funcionário gera QR', (:'qr'::jsonb) ->> 'ok' = 'true');
select pg_temp.ok('QR registra quem gerou', (select created_by from sale_qr_codes where id = ((:'qr'::jsonb) ->> 'id')::uuid) = :'S1'::uuid);
select pg_temp.ok('funcionário vê os QRs da loja', (select count(*) from sale_qr_codes) = 1);
select pg_temp.ok('funcionário cancela QR da loja', (public.cancel_sale_qr(((:'qr'::jsonb) ->> 'id')::uuid)) ->> 'ok' = 'true');

-- o que o funcionário NÃO vê nem faz
select pg_temp.ok('não lê clientes', not exists (select 1 from public.restaurant_customers()));
select pg_temp.ok('não lê campanhas', (select count(*) from campaigns) = 0);
select pg_temp.ok('não lê a equipe dos outros', (select count(*) from restaurant_staff where user_id is distinct from :'S1'::uuid) = 0);
do $$ begin
  update restaurants set name = 'Hack' where id = public.my_cashier_restaurant_id();
  if exists (select 1 from restaurants where name = 'Hack') then raise exception 'FALHOU: funcionário editou a loja'; end if;
exception when insufficient_privilege then null;
end $$;
select 'ok  funcionário não edita a loja';
do $$ begin
  insert into rewards (restaurant_id, program_id, name, stamps_cost)
  select r.id, p.id, 'Grátis', 1 from restaurants r join loyalty_programs p on p.restaurant_id = r.id where r.id = public.my_cashier_restaurant_id();
  raise exception 'FALHOU: funcionário criou recompensa';
exception when insufficient_privilege then null;
end $$;
select 'ok  funcionário não cria recompensa';
do $$ begin
  insert into restaurant_staff (restaurant_id, email) values (public.my_cashier_restaurant_id(), 'amigo@x.com');
  raise exception 'FALHOU: funcionário convidou alguém';
exception when insufficient_privilege then null;
end $$;
select 'ok  funcionário não convida ninguém';

-- outro dono não mexe na equipe da loja 1
select set_config('request.jwt.claim.sub', :'O2', false);
update restaurant_staff set revoked_at = now() where restaurant_id = :'r1';
reset role;
select pg_temp.ok('outro dono não revoga funcionário alheio', (select count(*) from restaurant_staff where restaurant_id = :'r1' and revoked_at is null) = 1);
set role authenticated;

-- dono vê o nome do funcionário e revoga
select set_config('request.jwt.claim.sub', :'O1', false);
select pg_temp.ok('dono vê perfil do funcionário', exists (select 1 from profiles where id = :'S1'));
update restaurant_staff set revoked_at = now() where restaurant_id = :'r1';
select set_config('request.jwt.claim.sub', :'S1', false);
select pg_temp.ok('revogado perde o caixa na hora', public.my_cashier_restaurant_id() is null);
select pg_temp.ok('revogado não gera QR', (public.create_sale_qr(1)) ->> 'error' = 'not_restaurant');

-- dono de loja convidado por outra loja não vira funcionário
reset role;
insert into restaurant_staff (restaurant_id, email) values (:'r1', 'dono2@staff.test');
set role authenticated;
select set_config('request.jwt.claim.sub', :'O2', false);
select pg_temp.ok('dono não vira funcionário de outra loja', (public.accept_staff_invite()) ->> 'linked' = '0');

reset role;
select 'TODOS os testes de funcionários passaram';
