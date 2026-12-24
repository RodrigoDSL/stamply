-- Várias lojas, mesmo e-mail como funcionário e cliente, sem selo para si
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OA '00000000-0000-0000-0000-0031ee0000a1'
\set OB '00000000-0000-0000-0000-0031ee0000a2'
\set OC '00000000-0000-0000-0000-0031ee0000a3'
\set P1 '00000000-0000-0000-0000-0031ee0000b1'
\set P2 '00000000-0000-0000-0000-0031ee0000b2'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'a@vl.test', '{"account_type":"restaurant","restaurant_name":"Loja A"}'),
 (:'OB', 'b@vl.test', '{"account_type":"restaurant","restaurant_name":"Loja B"}'),
 (:'OC', 'c@vl.test', '{"account_type":"restaurant","restaurant_name":"Loja C"}'),
 (:'P1', 'p1@vl.test', '{"full_name":"Rosa"}'), (:'P2', 'p2@vl.test', '{"account_type":"staff"}');
select id as ra from restaurants where owner_id = :'OA' \gset
select id as rb from restaurants where owner_id = :'OB' \gset
select id as rc from restaurants where owner_id = :'OC' \gset
insert into restaurant_staff (restaurant_id, email, role) values (:'ra', 'p1@vl.test', 'manager'), (:'rb', 'p1@vl.test', 'cashier'), (:'ra', 'p2@vl.test', 'cashier');

set role authenticated;
select set_config('request.jwt.claim.sub', :'P1', false);
select accept_staff_invite();
select pg_temp.ok('cliente convidado vira equipe e continua cliente', has_role(:'P1', 'staff') and has_role(:'P1', 'customer'));
select pg_temp.ok('vê as duas lojas, uma atual', (select count(*) = 2 and count(*) filter (where is_current) = 1 and not bool_or(is_primary) from my_units()));
select pg_temp.ok('escolhe a loja A', (switch_unit(:'ra')->>'ok')::boolean);
select pg_temp.ok('na A é gerente', my_staff_role() = 'manager' and my_restaurant_id() = :'ra' and my_cashier_restaurant_id() = :'ra');
select pg_temp.ok('escolhe a loja B', (switch_unit(:'rb')->>'ok')::boolean);
select pg_temp.ok('na B é só caixa: não administra nem a A', my_staff_role() = 'cashier' and my_restaurant_id() is null and my_cashier_restaurant_id() = :'rb');
select pg_temp.ok('loja onde não trabalha é recusada', switch_unit(:'rc')->>'error' = 'not_found' and my_cashier_restaurant_id() = :'rb');

-- selo para si
select create_sale_qr(p_stamps => 1) as own \gset
select pg_temp.ok('gerou o QR na loja B', (:'own'::jsonb->>'ok')::boolean);
reset role;
select token as own_tok from sale_qr_codes where created_by = :'P1' order by created_at desc limit 1 \gset
set role authenticated;
select set_config('test.tok', :'own_tok', false);
do $$ begin
  perform public.claim_sale_qr(current_setting('test.tok'));
  raise exception 'FALHOU: deu selo a si mesmo';
exception when insufficient_privilege then
  if sqlerrm <> 'self_stamp' then raise; end if;
end $$;
select 'ok  não ganha selo do QR que gerou';
select pg_temp.ok('o QR recusado continua livre e sem selos', not exists (select 1 from stamp_balances where customer_id = :'P1'));
select set_config('request.jwt.claim.sub', :'OB', false);
select create_sale_qr(p_stamps => 2) \gset x_
reset role;
select token as ob_tok from sale_qr_codes where created_by = :'OB' order by created_at desc limit 1 \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'P1', false);
select pg_temp.ok('ganha selo do QR gerado por outra pessoa', (claim_sale_qr(:'ob_tok')->>'ok')::boolean);

-- funcionário que não era cliente
select set_config('request.jwt.claim.sub', :'P2', false);
select accept_staff_invite();
select pg_temp.ok('só equipe não junta selos', not has_role(:'P2', 'customer'));
select pg_temp.ok('passa a usar como cliente', (use_as_customer()->>'ok')::boolean);
select pg_temp.ok('agora é cliente e continua no caixa', has_role(:'P2', 'customer') and my_staff_role() = 'cashier');
select set_config('request.jwt.claim.sub', :'OA', false);
select pg_temp.ok('dono não usa este caminho', use_as_customer()->>'error' = 'not_staff');
reset role;

-- removido de uma loja: fica com a outra; removido de todas: nenhuma
update restaurant_staff set revoked_at = now() where user_id = :'P1' and restaurant_id = :'rb';
set role authenticated;
select set_config('request.jwt.claim.sub', :'P1', false);
select pg_temp.ok('removido da B, volta para a A como gerente', my_cashier_restaurant_id() = :'ra' and my_restaurant_id() = :'ra' and (select count(*) = 1 from my_units()));
select pg_temp.ok('não volta para a loja de onde saiu', switch_unit(:'rb')->>'error' = 'not_found');
reset role;
update restaurant_staff set revoked_at = now() where user_id = :'P1';
set role authenticated;
select pg_temp.ok('removido de todas: sem loja, continua cliente', my_cashier_restaurant_id() is null and my_staff_role() is null and has_role(:'P1', 'customer'));
reset role;
select pg_temp.ok('visitante sem login não usa a função nova', not has_function_privilege('anon', 'public.use_as_customer()', 'execute'));
select 'TODOS OS TESTES DE VARIAS LOJAS PASSARAM';
