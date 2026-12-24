-- Testes: código único do cartão, busca do caixa, limite diário, troca de código e registro. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;
create or replace function pg_temp.login(p uuid) returns void language sql as $$ select set_config('request.jwt.claim.sub', p::text, false) $$;

\set OA '00000000-0000-0000-0000-0027ee0000a1'
\set OB '00000000-0000-0000-0000-0027ee0000a2'
\set CX '00000000-0000-0000-0000-0027ee0000e1'
\set C1 '00000000-0000-0000-0000-0027ee0000c1'
\set C2 '00000000-0000-0000-0000-0027ee0000c2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'dono@unico.test', '{"account_type":"restaurant","restaurant_name":"Loja Única"}'),
 (:'OB', 'outro@unico.test', '{"account_type":"restaurant","restaurant_name":"Loja Outra"}'),
 (:'C1', 'c1@unico.test', '{"full_name":"Ana"}'),
 (:'C2', 'c2@unico.test', '{"full_name":"Bia"}');
insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
 (:'CX', 'caixa@unico.test', '{"account_type":"staff"}', now());
select id as ra, brand_id as brand from restaurants where owner_id = :'OA' \gset
select id as rb from restaurants where owner_id = :'OB' \gset
select id as prog from loyalty_programs where brand_id = :'brand' and is_default \gset
insert into restaurant_staff (restaurant_id, email, created_by) values (:'ra', 'caixa@unico.test', :'OA');
insert into rewards (restaurant_id, program_id, name, stamps_cost, customer_daily_limit) values (:'ra', :'prog', 'Café', 2, 1) returning id as cafe \gset
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'ra', :'prog', 'Jantar', 9) returning id as jantar \gset

set role authenticated;
select pg_temp.login(:'CX');
select public.accept_staff_invite() is not null as aceito \gset

-- 1) código único por cliente + loja
select pg_temp.login(:'C1');
select public.my_store_card(:'ra') as j \gset
select :'j'::jsonb->>'token' as t1, :'j'::jsonb->>'short_code' as s1 \gset
select pg_temp.ok('token aleatório de 32 e código curto de 7 sem 0/O/1/I', length(:'t1') = 32 and :'s1' ~ '^[2-9A-HJ-NP-Z]{7}$');
select pg_temp.ok('abrir de novo mostra o mesmo código', public.my_store_card(:'ra')->>'token' = :'t1');
select public.my_store_card(:'rb')->>'token' as tb \gset
select public.my_store_card(:'rb')->>'short_code' as sb \gset
select pg_temp.login(:'C2');
select public.my_store_card(:'ra')->>'token' as t2 \gset
select pg_temp.ok('outro cliente e outra loja têm outros códigos', :'t1' <> :'t2' and :'t1' <> :'tb');
select pg_temp.ok('cliente não lê a tabela de cartões', not has_table_privilege('authenticated', 'public.customer_cards', 'select'));
select pg_temp.ok('cliente não consulta cartão alheio', public.scan_counter_code(:'t1')->>'error' = 'not_restaurant');
reset role;
insert into wallet_passes (customer_id, restaurant_id, provider, object_id) values (:'C1', :'ra', 'google', 'unico-a');
select pg_temp.ok('passe da carteira usa o mesmo código do app', (select card_code from wallet_passes where object_id = 'unico-a') = :'t1');

-- 2) leitura no caixa: mostra, não desconta
set role authenticated;
select pg_temp.login(:'CX');
select public.scan_counter_code(:'t1') as j \gset
select pg_temp.ok('QR do cartão mostra nome, saldo e tipo', :'j'::jsonb->>'kind' = 'card' and :'j'::jsonb->>'customer_name' = 'Ana' and (:'j'::jsonb->>'balance')::int = 0);
select pg_temp.ok('código curto digitado (minúsculo, com espaço) acha o mesmo cliente',
  public.scan_counter_code(lower(left(:'s1', 3)) || ' ' || lower(right(:'s1', 4)), 'typed')->>'customer_name' = 'Ana');
select pg_temp.ok('QR antigo com link da loja ainda vale', public.scan_counter_code('https://x.app/app/loja/a?cartao=' || :'t1')->>'customer_name' = 'Ana');
select pg_temp.ok('código inválido: 7, 6 e outro tamanho',
  public.scan_counter_code('ZZZZZZZ', 'typed')->>'error' = 'code_not_found'
  and public.scan_counter_code('ZZZZZZ', 'typed')->>'error' = 'not_found'
  and public.scan_counter_code('ZZZZ', 'typed')->>'error' = 'code_not_found'
  and public.scan_counter_code('00000000000000000000000000000000')->>'error' = 'card_not_found');
select pg_temp.ok('cartão de outra loja, sem revelar o cliente', public.scan_counter_code(:'tb') = '{"ok": false, "error": "other_store"}'::jsonb
  and public.scan_counter_code(:'sb', 'typed')->>'error' = 'other_store');

-- 3) limite diário
select pg_temp.ok('selos fora de 1 a 10 recusados', public.give_stamp_from_card(:'t1', 11)->>'error' = 'invalid_card_stamps' and public.give_stamp_from_card(:'t1', 0)->>'error' = 'invalid_card_stamps');
select pg_temp.ok('caixa escolhe 3 selos', (public.give_stamp_from_card(:'s1', 3)->>'balance')::int = 3);
select pg_temp.ok('segunda visita no dia recusada (padrão 1)', public.give_stamp_from_card(:'t1')->>'error' = 'card_daily_limit');
select pg_temp.login(:'OA');
update restaurants set card_daily_visits = 2 where id = :'ra';
select pg_temp.login(:'CX');
select pg_temp.ok('loja muda para 2: segunda visita aceita, terceira não',
  (public.give_stamp_from_card(:'t1')->>'ok')::boolean and public.give_stamp_from_card(:'t1')->>'error' = 'card_daily_limit');

-- 4) resgate pelo cartão
select public.scan_counter_code(:'t1') as j \gset
select pg_temp.ok('só aparecem prêmios que o saldo paga', jsonb_array_length(:'j'::jsonb->'rewards') = 1 and :'j'::jsonb->'rewards'->0->>'name' = 'Café');
select pg_temp.ok('nível vem só com níveis ligados', :'j'::jsonb->>'tier' is null);
select pg_temp.ok('ler não descontou nada', (:'j'::jsonb->>'balance')::int = 4);
select pg_temp.ok('sem saldo não resgata', public.redeem_from_card(:'t1', :'jantar')->>'error' = 'insufficient_stamps');
select public.redeem_from_card(:'t1', :'cafe') as j \gset
select pg_temp.ok('confirmação desconta uma vez', (:'j'::jsonb->>'ok')::boolean and (:'j'::jsonb->>'balance')::int = 2);
select pg_temp.ok('limite do prêmio por cliente continua valendo', public.redeem_from_card(:'t1', :'cafe')->>'error' = 'customer_daily_limit'
  and public.scan_counter_code(:'t1')->'rewards'->0->>'block' = 'customer_daily_limit');
reset role;
select pg_temp.ok('cliente recebe aviso do resgate', exists (select 1 from notifications where customer_id = :'C1' and title = 'Prêmio resgatado'));
select pg_temp.ok('tentativas recusadas não ficam pendentes', not exists (select 1 from redemptions where customer_id = :'C1' and status = 'pending'));
select pg_temp.ok('saldo e movimento batem', (select balance from stamp_balances where customer_id = :'C1' and program_id = :'prog') = 2
  and (select sum(delta) from stamp_movements where customer_id = :'C1' and program_id = :'prog') = 2);
update restaurants set tiers_enabled = true where id = :'ra';

-- resgate aberto no app: ler mostra, só confirmar desconta
update rewards set customer_daily_limit = null where id = :'cafe';
set role authenticated;
select pg_temp.login(:'C1');
select public.create_redemption(:'cafe') as rd \gset
select pg_temp.login(:'CX');
select public.scan_counter_code('https://x.app/r/' || (:'rd'::jsonb->>'token')) as j \gset
select pg_temp.ok('QR de resgate mostra o pedido sem descontar', :'j'::jsonb->>'kind' = 'redemption' and (:'j'::jsonb->>'balance')::int = 2
  and (public.scan_counter_code(:'t1')->>'balance')::int = 2);
select pg_temp.ok('nível aparece quando ligado', public.scan_counter_code(:'t1')->>'tier' = 'bronze');
select pg_temp.login(:'OB');
select pg_temp.ok('resgate de outra loja', public.scan_counter_code(:'rd'::jsonb->>'code', 'typed')->>'error' = 'other_store');
select pg_temp.login(:'CX');
select pg_temp.ok('resgate pelo cartão usa o pedido aberto', (public.redeem_from_card(:'t1', :'cafe')->>'balance')::int = 0);
select pg_temp.ok('pedido já entregue', public.scan_counter_code(:'rd'::jsonb->>'code', 'typed')->>'error' = 'already_used');

-- 5) troca de código
select pg_temp.login(:'C1');
select public.rotate_my_card(:'ra') as j \gset
select :'j'::jsonb->>'token' as t3, :'j'::jsonb->>'short_code' as s3 \gset
select pg_temp.ok('código novo é diferente', :'t3' <> :'t1' and :'s3' <> :'s1');
select pg_temp.login(:'CX');
select pg_temp.ok('código antigo (QR e curto) avisa que foi trocado',
  public.scan_counter_code(:'t1')->>'error' = 'card_replaced' and public.scan_counter_code(:'s1', 'typed')->>'error' = 'card_replaced');
select pg_temp.ok('código antigo não dá selo nem resgata',
  public.give_stamp_from_card(:'t1')->>'error' = 'card_replaced' and public.redeem_from_card(:'t1', :'cafe')->>'error' = 'card_replaced');
select pg_temp.ok('código novo funciona', public.scan_counter_code(:'s3', 'typed')->>'customer_name' = 'Ana');
select pg_temp.ok('trocar o código não zera o limite do dia', public.give_stamp_from_card(:'t3')->>'error' = 'card_daily_limit');
select pg_temp.login(:'C1');
select count(public.rotate_my_card(:'ra')) as n from generate_series(1, 4) \gset
select pg_temp.ok('até 5 trocas por dia', public.rotate_my_card(:'ra')->>'error' = 'rotate_limit');
reset role;
select pg_temp.ok('passe da carteira acompanha a troca', (select w.card_code = c.token from wallet_passes w join customer_cards c using (customer_id, restaurant_id) where w.object_id = 'unico-a'));

-- 6) registro das leituras
set role authenticated;
select pg_temp.login(:'OA');
select public.card_reads_list() as l \gset
select pg_temp.ok('Segurança mostra funcionário, cliente, data e resultado', exists (select 1 from jsonb_array_elements(:'l'::jsonb) x
  where x->>'staff' = 'caixa@unico.test' and x->>'customer' = 'Ana' and x->>'result' = 'ok' and x->>'action' = 'read' and x->>'created_at' is not null));
select pg_temp.ok('inválido, trocado e limite também ficam registrados', (select count(distinct x->>'result') from jsonb_array_elements(:'l'::jsonb) x
  where x->>'result' in ('code_not_found', 'other_store', 'card_replaced', 'card_daily_limit')) = 4);
select pg_temp.login(:'OB');
select pg_temp.ok('outra loja não vê estas leituras', not exists (select 1 from jsonb_array_elements(public.card_reads_list()) x where x->>'customer' = 'Ana'));
select pg_temp.login(:'CX');
select pg_temp.ok('funcionário do caixa não vê a lista', public.card_reads_list() = '[]'::jsonb);
select pg_temp.login(:'C1');
select pg_temp.ok('cliente baixa as próprias leituras, sem o código', jsonb_array_length(public.export_my_data()->'leituras_do_cartao') > 0
  and not (public.export_my_data()->'cartoes'->0 ? 'token'));
reset role;

select 'TODOS OS TESTES DO CARTÃO ÚNICO PASSARAM';
