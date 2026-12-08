-- Testes: WhatsApp com controle de custo. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0000000ff0a1'
\set OX '00000000-0000-0000-0000-0000000ff0a2'
\set C1 '00000000-0000-0000-0000-0000000ff0c1'
\set C2 '00000000-0000-0000-0000-0000000ff0c2'
\set C3 '00000000-0000-0000-0000-0000000ff0c3'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@wa.test', '{"account_type":"restaurant","restaurant_name":"Zap Café"}'),
 (:'OX', 'outro@wa.test', '{"account_type":"restaurant","restaurant_name":"Outro Zap"}'),
 (:'C1', 'c1@wa.test', '{"full_name":"Um"}'),
 (:'C2', 'c2@wa.test', '{"full_name":"Dois"}'),
 (:'C3', 'c3@wa.test', '{"full_name":"Três"}');
select id as rid from restaurants where owner_id = :'OW' \gset
insert into campaigns (restaurant_id, title, channel, message) values (:'rid', 'Volte', 'whatsapp', 'Oi, volte!') returning id as camp \gset
insert into campaigns (restaurant_id, title, channel, message) values (:'rid', 'De novo', 'whatsapp', 'Oi de novo') returning id as camp2 \gset

select pg_temp.ok('preço padrão 35 centavos', public.whatsapp_price_cents() = 35);
select pg_temp.ok('teto zero: nada reservado',
  (select count(*) = 0 from public.whatsapp_reserve(:'camp', array[:'C1']::uuid[], array['5511999990001'])));

set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
update restaurants set whatsapp_monthly_cap_cents = 100 where id = :'rid';
select pg_temp.ok('dono define o teto', (select whatsapp_monthly_cap_cents = 100 from restaurants where id = :'rid'));
select pg_temp.ok('painel: cabem 2 mensagens', (public.my_whatsapp_usage() ->> 'remaining_messages')::int = 2);
do $$ begin
  perform * from public.whatsapp_messages;
  raise exception 'FALHOU: dono leu a tabela crua';
exception when insufficient_privilege then null;
end $$;
select 'ok  tabela de mensagens fechada para o app';
do $$ begin
  perform * from public.whatsapp_reserve(null, null, null);
  raise exception 'FALHOU: dono chamou a reserva';
exception when insufficient_privilege then null;
end $$;
select 'ok  só o servidor reserva';
select set_config('request.jwt.claim.sub', :'OX', false);
update restaurants set whatsapp_monthly_cap_cents = 99999 where id = :'rid';
reset role;
select pg_temp.ok('outra loja não muda o teto', (select whatsapp_monthly_cap_cents = 100 from restaurants where id = :'rid'));

-- reserva: 3 pessoas, teto para 2; celular inválido fica de fora
select count(*) as n from public.whatsapp_reserve(:'camp', array[:'C1', :'C2', :'C3']::uuid[], array['5511999990001', 'abc', '5511999990003']) \gset
select pg_temp.ok('reserva só os válidos dentro do teto', :n = 2);
select pg_temp.ok('mesma campanha não reserva de novo',
  (select count(*) = 0 from public.whatsapp_reserve(:'camp', array[:'C1']::uuid[], array['5511999990001'])));
select pg_temp.ok('teto cheio: segunda campanha não reserva',
  (select count(*) = 0 from public.whatsapp_reserve(:'camp2', array[:'C2']::uuid[], array['5511999990002'])));

-- envio e avisos
select id as m1 from whatsapp_messages where customer_id = :'C1' \gset
select id as m3 from whatsapp_messages where customer_id = :'C3' \gset
select pg_temp.ok('marca enviado com id da Meta', public.whatsapp_set_status(:'m1', 'wamid.1', 'sent'));
select pg_temp.ok('falha na API devolve o valor', public.whatsapp_set_status(:'m3', null, 'failed', 'HTTP 400'));
select pg_temp.ok('custo da falha zerado', (select cost_cents = 0 and status = 'failed' from whatsapp_messages where id = :'m3'));
select pg_temp.ok('webhook: entregue pelo id da Meta', public.whatsapp_set_status(null, 'wamid.1', 'delivered'));
select pg_temp.ok('não volta de entregue para enviado', not public.whatsapp_set_status(null, 'wamid.1', 'sent'));
select pg_temp.ok('lida depois de entregue', public.whatsapp_set_status(null, 'wamid.1', 'read'));
select pg_temp.ok('status inválido recusado', not public.whatsapp_set_status(null, 'wamid.1', 'xyz'));

-- vaga devolvida pela falha pode ser usada
select pg_temp.ok('falha libera vaga para outra campanha',
  (select count(*) = 1 from public.whatsapp_reserve(:'camp2', array[:'C2']::uuid[], array['5511999990002'])));

set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
select public.my_whatsapp_usage() as u \gset
select pg_temp.ok('painel do mês: gasto 70, 1 entregue, 1 falha',
  (:'u')::jsonb ->> 'spent_cents' = '70' and (:'u')::jsonb ->> 'delivered' = '1' and (:'u')::jsonb ->> 'failed' = '1'
  and (:'u')::jsonb ->> 'remaining_messages' = '0');
reset role;

-- mês passado não conta
update whatsapp_messages set created_at = now() - interval '40 days';
select pg_temp.ok('gasto de outro mês não conta', public.wa_spent_cents(:'rid') = 0);

select 'TODOS OS TESTES DE WHATSAPP PASSARAM';
