-- Testes: caixa lê o QR do cartão da carteira. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OA '00000000-0000-0000-0000-0000cc0000a1'
\set OB '00000000-0000-0000-0000-0000cc0000a2'
\set CX '00000000-0000-0000-0000-0000cc0000e1'
\set C1 '00000000-0000-0000-0000-0000cc0000c1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'dono@cartao.test', '{"account_type":"restaurant","restaurant_name":"Loja A"}'),
 (:'OB', 'outro@cartao.test', '{"account_type":"restaurant","restaurant_name":"Loja B"}'),
 (:'C1', 'c1@cartao.test', '{"full_name":"Ana"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@cartao.test', '{"account_type":"staff"}', now());
select id as ra from restaurants where owner_id = :'OA' \gset
select id as rb from restaurants where owner_id = :'OB' \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'ra', 'caixa@cartao.test', :'OA');
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.accept_staff_invite() is not null as aceito \gset
reset role;

insert into wallet_passes (customer_id, restaurant_id, provider, object_id) values (:'C1', :'ra', 'google', 'obj-a');
insert into wallet_passes (customer_id, restaurant_id, provider, object_id) values (:'C1', :'rb', 'google', 'obj-b');
select card_code as ka from wallet_passes where restaurant_id = :'ra' \gset
select card_code as kb from wallet_passes where restaurant_id = :'rb' \gset
select pg_temp.ok('cartão ganha código aleatório de 32 letras', length(:'ka') = 32 and :'ka' <> :'kb');

set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select public.lookup_wallet_card('https://x.app/app/loja/loja-a?cartao=' || :'ka') as r1 \gset
select pg_temp.ok('caixa encontra o cliente pela URL do cartão', (:'r1'::jsonb->>'ok')::boolean and :'r1'::jsonb->>'customer_name' = 'Ana' and (:'r1'::jsonb->>'balance')::int = 0);
select pg_temp.ok('cartão de outra loja', public.lookup_wallet_card('?cartao=' || :'kb')->>'error' = 'other_store');
select pg_temp.ok('código desconhecido', public.lookup_wallet_card('?cartao=naoexiste')->>'error' = 'card_not_found');

select public.give_stamp_from_card('?cartao=' || :'ka') as g1 \gset
select pg_temp.ok('selo pelo cartão soma 1', (:'g1'::jsonb->>'ok')::boolean and (:'g1'::jsonb->>'balance')::int = 1);
select pg_temp.ok('segundo selo no mesmo dia é recusado', public.give_stamp_from_card(:'ka')->>'error' = 'card_daily_limit');
select pg_temp.ok('consulta mostra que já ganhou hoje', (public.lookup_wallet_card(:'ka')->>'stamped_today')::boolean);
select pg_temp.ok('selo de outra loja recusado', public.give_stamp_from_card(:'kb')->>'error' = 'other_store');
reset role;

select pg_temp.ok('movimento registrado como selo, ligado ao QR do cartão',
  exists (select 1 from stamp_movements m join sale_qr_codes q on q.id = m.sale_qr_id
          where m.customer_id = :'C1' and m.kind = 'earn' and m.delta = 1 and q.via_card and q.used_by = :'C1'));

-- resgate pendente aparece na consulta do caixa
insert into rewards (restaurant_id, program_id, name, stamps_cost)
select :'ra', id, 'Café', 1 from loyalty_programs where restaurant_id = :'ra' and is_default returning id as rw \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
select public.create_redemption(:'rw')->>'code' as rcode \gset
select set_config('request.jwt.claim.sub', :'CX', false);
select pg_temp.ok('resgate pendente aparece para o caixa', public.lookup_wallet_card(:'ka')->'pending'->0->>'code' = :'rcode');

-- cliente não pode usar as funções do caixa
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('cliente não dá selo a si mesmo', public.give_stamp_from_card(:'ka')->>'error' = 'not_restaurant');
reset role;

select 'TODOS OS TESTES DO CARTÃO PASSARAM';
