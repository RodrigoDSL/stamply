-- Testes: clientes em risco, anti-fraude, NPS e API/webhooks. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0000ab0000a1'
\set OX '00000000-0000-0000-0000-0000ab0000a2'
\set ST '00000000-0000-0000-0000-0000ab0000b1'
\set C1 '00000000-0000-0000-0000-0000ab0000c1'
\set C2 '00000000-0000-0000-0000-0000ab0000c2'
\set C3 '00000000-0000-0000-0000-0000ab0000c3'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@ia.test', '{"account_type":"restaurant","restaurant_name":"Loja IA"}'),
 (:'OX', 'outro@ia.test', '{"account_type":"restaurant","restaurant_name":"Outra Loja"}'),
 (:'ST', 'caixa@ia.test', '{"full_name":"Caixa"}'),
 (:'C1', 'c1@ia.test', '{"full_name":"Ana"}'),
 (:'C2', 'c2@ia.test', '{"full_name":"Bia"}'),
 (:'C3', 'c3@ia.test', '{"full_name":"Caio"}');
select id as ra from restaurants where owner_id = :'OW' \gset
select id as rx from restaurants where owner_id = :'OX' \gset
select id as prog from loyalty_programs where brand_id = (select brand_id from restaurants where id = :'ra') and is_default \gset
update restaurants set timezone = 'America/Sao_Paulo' where id = :'ra';

-- histórico: C1 vinha a cada 7 dias e sumiu há 40; C2 veio ontem e é frequente; C3 veio 1 vez há 10 dias
insert into stamp_balances (customer_id, restaurant_id, program_id, balance, visits, first_visit_at, last_visit_at) values
 (:'C1', :'ra', :'prog', 3, 4, now() - interval '61 days', now() - interval '40 days'),
 (:'C2', :'ra', :'prog', 2, 5, now() - interval '30 days', now() - interval '1 day'),
 (:'C3', :'ra', :'prog', 1, 1, now() - interval '10 days', now() - interval '10 days');
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, created_at)
select :'C1', :'ra', :'prog', 'adjust', 1, 1, now() - make_interval(days => d) from unnest(array[61, 54, 47, 40]) d;
update stamp_movements set kind = 'earn' where customer_id = :'C1';
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, created_at)
select :'C2', :'ra', :'prog', 'adjust', 1, 1, now() - make_interval(days => d) from unnest(array[29, 22, 15, 8, 1]) d;
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, created_at)
values (:'C3', :'ra', :'prog', 'adjust', 1, 1, now() - interval '10 days');
update stamp_movements set kind = 'earn' where customer_id in (:'C2', :'C3');

-- ---------- RFM ----------
select pg_temp.ok('C1 em risco pelo próprio ritmo', (select segment from customer_rfm(:'ra') where customer_id = :'C1') = 'em_risco');
select pg_temp.ok('C2 é campeão', (select segment from customer_rfm(:'ra') where customer_id = :'C2') = 'campeao');
select pg_temp.ok('C3 é novo', (select segment from customer_rfm(:'ra') where customer_id = :'C3') = 'novo');
select pg_temp.ok('nota de risco alta para C1', (select risk_score from customer_rfm(:'ra') where customer_id = :'C1') = 100);

set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('painel lista só quem está em risco', jsonb_array_length(public.customers_at_risk()->'customers') = 1
  and public.customers_at_risk()->'customers'->0->>'full_name' = 'Ana');
select pg_temp.ok('público at_risk da campanha', (select array_agg(customer_id) from public.campaign_audience('at_risk')) = array[:'C1'::uuid]);
select set_config('request.jwt.claim.sub', :'C1', false);
do $$ begin perform public.customers_at_risk(); raise exception 'FALHOU: cliente viu clientes em risco';
exception when insufficient_privilege then null; end $$;
select 'ok  cliente não abre o painel de risco';
reset role;

-- ---------- Anti-fraude ----------
-- ontem: o caixa (ST) deu 25 selos, 5 deles para C3; o dono gerou e usou o próprio QR; 3 selos às 2h
\set Y '(now() at time zone ''America/Sao_Paulo'')::date - 1'
insert into sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, status, expires_at, created_by, used_by, used_at)
select :'ra', :'prog', 'tk' || g, 'S' || lpad(g::text, 7, '0'), 5, 'used', now(), :'ST',
       case when g <= 5 then :'C3'::uuid else :'C2'::uuid end,
       ((:Y)::timestamp + interval '12 hours') at time zone 'America/Sao_Paulo'
from generate_series(1, 5) g;
-- registro anterior à trava que hoje impede dar selo a si mesmo
alter table sale_qr_codes disable trigger trg_guard_self_stamp;
insert into sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, status, expires_at, created_by, used_by, used_at)
values (:'ra', :'prog', 'tkself', 'SELF0001', 1, 'used', now(), :'OW', :'OW', ((:Y)::timestamp + interval '13 hours') at time zone 'America/Sao_Paulo');
alter table sale_qr_codes enable trigger trg_guard_self_stamp;
insert into sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, status, expires_at, created_by, used_by, used_at)
select :'ra', :'prog', 'tkn' || g, 'N' || lpad(g::text, 7, '0'), 1, 'used', now(), :'OW', :'C2',
       ((:Y)::timestamp + interval '2 hours') at time zone 'America/Sao_Paulo'
from generate_series(1, 3) g;
insert into sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, status, expires_at, created_by, used_by, used_at)
select :'ra', :'prog', 'tkf' || g, 'F' || lpad(g::text, 7, '0'), 1, 'used', now(), :'ST', :'C3',
       ((:Y)::timestamp + interval '10 hours') at time zone 'America/Sao_Paulo' - make_interval(days => g)
from generate_series(1, 2) g;

select pg_temp.ok('rodada diária gera alertas', (public.run_fraud_scan()->>'total')::int >= 4);
select pg_temp.ok('volume do caixa', exists (select 1 from fraud_alerts where restaurant_id = :'ra' and kind = 'staff_volume' and staff_id = :'ST'));
select pg_temp.ok('cliente com muitos selos no dia', exists (select 1 from fraud_alerts where kind = 'customer_burst' and customer_id = :'C3'));
select pg_temp.ok('selo para si mesmo', exists (select 1 from fraud_alerts where kind = 'self_stamp' and staff_id = :'OW' and severity = 'high'));
select pg_temp.ok('madrugada', exists (select 1 from fraud_alerts where kind = 'off_hours' and restaurant_id = :'ra'));
select pg_temp.ok('caixa favorecendo o mesmo cliente', exists (select 1 from fraud_alerts where kind = 'staff_favorite' and customer_id = :'C3'));
select pg_temp.ok('outra loja sem alerta', not exists (select 1 from fraud_alerts where restaurant_id = :'rx'));
select pg_temp.ok('rodada repetida não duplica', (public.run_fraud_scan()->>'total')::int = 0);

set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('dono vê os alertas', jsonb_array_length(public.fraud_alerts_list()) >= 5);
select id as al from fraud_alerts where kind = 'self_stamp' \gset
select pg_temp.ok('dono resolve o alerta', public.resolve_fraud_alert(:'al', 'ok'));
select pg_temp.ok('alerta resolvido sai da lista aberta', not jsonb_path_exists(public.fraud_alerts_list(), ('$[*] ? (@.id == "' || :'al' || '")')::jsonpath));
select set_config('request.jwt.claim.sub', :'OX', false);
select pg_temp.ok('outra loja não vê nem resolve', jsonb_array_length(public.fraud_alerts_list()) = 0
  and not public.resolve_fraud_alert((select id from fraud_alerts where kind = 'off_hours' limit 1), 'fraud'));
select pg_temp.ok('outra loja não lê a tabela', (select count(*) from fraud_alerts) = 0);
reset role;

-- ---------- NPS ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
update restaurants set nps_enabled = false where id = :'ra';
update restaurants set nps_enabled = true where id = :'ra';
reset role;
select 'ok  dono liga e desliga a pergunta';
set role authenticated;
select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('C2 tem pergunta pendente', public.my_pending_nps()->0->>'name' = 'Loja IA');
select pg_temp.ok('nota fora da faixa recusada', public.submit_nps(:'ra', 11)->>'error' = 'invalid_score');
select pg_temp.ok('C2 responde 10', (public.submit_nps(:'ra', 10, 'Ótimo!')->>'ok')::boolean);
select pg_temp.ok('não responde duas vezes', public.submit_nps(:'ra', 3)->>'error' = 'already_answered');
select pg_temp.ok('pergunta some depois de responder', jsonb_array_length(public.my_pending_nps()) = 0);
select set_config('request.jwt.claim.sub', :'C1', false);
select pg_temp.ok('sem visita recente não avalia', public.submit_nps(:'ra', 0)->>'error' = 'no_recent_visit');
reset role;
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after) values (:'C3', :'ra', :'prog', 'adjust', 1, 1);
update stamp_movements set kind = 'earn' where customer_id = :'C3' and created_at > now() - interval '1 minute';
set role authenticated;
select set_config('request.jwt.claim.sub', :'C3', false);
select pg_temp.ok('C3 responde 4', (public.submit_nps(:'ra', 4, 'Demorou')->>'ok')::boolean);
select set_config('request.jwt.claim.sub', :'OW', false);
select pg_temp.ok('NPS = 50% - 50% = 0', (public.nps_summary()->>'nps')::int = 0 and (public.nps_summary()->>'answers')::int = 2);
select pg_temp.ok('detrator sem retorno aparece primeiro', (public.nps_summary()->'recent'->0->>'score')::int = 4);
select id as nid from nps_responses where customer_id = :'C3' \gset
select pg_temp.ok('dono marca que retornou', public.nps_follow_up(:'nid'));
select set_config('request.jwt.claim.sub', :'C2', false);
select pg_temp.ok('cliente só lê a própria resposta', (select count(*) from nps_responses) = 1);
reset role;

-- ---------- API e webhooks ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
select public.create_api_key('PDV') as k \gset
select (:'k'::jsonb)->>'key' as apikey \gset
select pg_temp.ok('chave criada no formato', :'apikey' like 'stp_live_%' and length(:'apikey') = 73);
select pg_temp.ok('painel não lê o hash', (select count(*) from api_keys) = 1);
do $$ begin perform key_hash from public.api_keys; raise exception 'FALHOU: painel leu o hash';
exception when insufficient_privilege then null; end $$;
select 'ok  hash da chave não é legível pelo painel';
select pg_temp.ok('endereço interno recusado', public.create_webhook('https://localhost/x', array['stamp.earned'])->>'error' = 'invalid_url');
select pg_temp.ok('http recusado', public.create_webhook('http://pdv.example.com/x', array['stamp.earned'])->>'error' = 'invalid_url');
select pg_temp.ok('evento inválido recusado', public.create_webhook('https://pdv.example.com/x', array['tudo'])->>'error' = 'invalid_events');
select public.create_webhook('https://pdv.example.com/hook', array['stamp.earned', 'reward.redeemed']) as wh \gset
select pg_temp.ok('webhook criado com segredo', (:'wh'::jsonb)->>'secret' like 'whsec_%');
do $$ begin perform secret from public.webhook_endpoints; raise exception 'FALHOU: painel leu o segredo';
exception when insufficient_privilege then null; end $$;
select 'ok  segredo do webhook não é legível pelo painel';
select set_config('request.jwt.claim.sub', :'C1', false);
do $$ begin perform public.create_api_key('x'); raise exception 'FALHOU: cliente criou chave';
exception when insufficient_privilege then null; end $$;
select 'ok  cliente não cria chave';
reset role;

select pg_temp.ok('chave autentica e devolve a loja', (public.api_authenticate(:'apikey')->>'restaurant_id')::uuid = :'ra');
select pg_temp.ok('chave errada recusada', public.api_authenticate('stp_live_errada')->>'error' = 'invalid_key');
select pg_temp.ok('API cria QR de venda', (public.api_create_sale_qr(:'ra', 2, 10, 35.9, 'Pedido 123')->>'ok')::boolean);
select pg_temp.ok('API valida selos', public.api_create_sale_qr(:'ra', 99)->>'error' = 'invalid_stamps');
select pg_temp.ok('API lista clientes sem contato de quem não aceitou',
  jsonb_array_length(public.api_customers(:'ra')) = 3 and public.api_customers(:'ra')->0->>'email' is null);

-- evento de selo entra na fila; nps não (endpoint não assina)
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after) values (:'C2', :'ra', :'prog', 'earn', 1, 3);
select pg_temp.ok('selo vira evento na fila', (select count(*) from webhook_deliveries where event = 'stamp.earned' and status = 'pending') = 1);
select pg_temp.ok('outra loja sem evento', (select count(*) from webhook_deliveries where restaurant_id = :'rx') = 0);
select id as dl from public.webhooks_take(10) \gset
select pg_temp.ok('entrega travada não sai de novo', (select count(*) from public.webhooks_take(10)) = 0);
select public.webhook_result(:'dl', false, 500, 'erro');
select pg_temp.ok('falha agenda nova tentativa', (select status = 'pending' and next_attempt_at > now() from webhook_deliveries where id = :'dl'));
update webhook_deliveries set next_attempt_at = now() - interval '1 second' where id = :'dl';
select pg_temp.ok('sai de novo na hora certa', (select count(*) from public.webhooks_take(10)) = 1);
select public.webhook_result(:'dl', true, 200, null);
select pg_temp.ok('entregue', (select status from webhook_deliveries where id = :'dl') = 'sent');

-- plano essencial perde a API
update subscriptions set status = 'active', plan = 'essencial', paid_until = now() + interval '30 days' where restaurant_id = :'ra';
select pg_temp.ok('plano essencial não usa a API', public.api_authenticate(:'apikey')->>'error' = 'plan_pro_required');
set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
do $$ begin perform public.create_api_key('y'); raise exception 'FALHOU: essencial criou chave';
exception when raise_exception then if sqlerrm <> 'plan_pro_required' then raise; end if; end $$;
select 'ok  plano essencial não cria chave';
reset role;
select 'TODOS OS TESTES DE RISCO, FRAUDE, NPS E API PASSARAM';
