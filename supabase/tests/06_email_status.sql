-- Testes: status de entrega do e-mail (webhook do Resend). Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OE '00000000-0000-0000-0000-0000000e00a1'
\set C1 '00000000-0000-0000-0000-0000000e00c1'
\set C2 '00000000-0000-0000-0000-0000000e00c2'
\set C3 '00000000-0000-0000-0000-0000000e00c3'
\set CP '00000000-0000-0000-0000-0000000e0ca1'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OE', 'dono@em.test', '{"account_type":"restaurant","restaurant_name":"Loja E"}'),
 (:'C1', 'um@em.test', '{"full_name":"Um"}'),
 (:'C2', 'dois@em.test', '{"full_name":"Dois"}'),
 (:'C3', 'tres@em.test', '{"full_name":"Tres"}');
select id as re from restaurants where owner_id = :'OE' \gset

insert into campaigns (id, restaurant_id, title, message, channel, email_sent) values (:'CP', :'re', 'Promo', 'Venha', 'email', 3);
insert into campaign_deliveries (campaign_id, customer_id, channel, status, provider_id) values
 (:'CP', :'C1', 'email', 'sent', 'emw_1'),
 (:'CP', :'C2', 'email', 'sent', 'emw_2'),
 (:'CP', :'C3', 'email', 'sent', 'emw_3');

-- só o serviço aplica eventos
set role authenticated;
select set_config('request.jwt.claim.sub', :'OE', false);
do $$ begin
  perform public.apply_email_event('emw_1', 'opened');
  raise exception 'dono não deveria aplicar evento';
exception when insufficient_privilege then null; end $$;
select pg_temp.ok('dono não lê a lista de supressão',
  (select count(*) from information_schema.table_privileges where table_name = 'email_suppressions' and grantee = 'authenticated') = 0);
reset role;

select public.apply_email_event('emw_1', 'delivered', now(), 'um@em.test', true);
select public.apply_email_event('emw_1', 'opened', now(), 'um@em.test', true);
select public.apply_email_event('emw_1', 'opened', now(), 'um@em.test', true);
select public.apply_email_event('emw_1', 'delivered', now(), 'um@em.test', true);
select pg_temp.ok('entregue e depois aberto; evento atrasado não volta o status',
  (select status from campaign_deliveries where provider_id = 'emw_1') = 'opened');

select public.apply_email_event('emw_2', 'bounced', now(), 'DOIS@em.test', true);
select public.apply_email_event('emw_2', 'opened', now(), 'dois@em.test', true);
select pg_temp.ok('devolvido é final', (select status from campaign_deliveries where provider_id = 'emw_2') = 'bounced');
select pg_temp.ok('devolução permanente entra na supressão (minúsculas)', exists (select 1 from email_suppressions where email = 'dois@em.test' and reason = 'bounced'));

select public.apply_email_event('emw_3', 'bounced', now(), 'tres@em.test', false);
select pg_temp.ok('devolução temporária não bloqueia o e-mail', not exists (select 1 from email_suppressions where email = 'tres@em.test'));
select public.apply_email_event('emw_3', 'complained', now(), 'tres@em.test', true);
select pg_temp.ok('spam bloqueia o e-mail', exists (select 1 from email_suppressions where email = 'tres@em.test' and reason = 'complained'));

select pg_temp.ok('contadores: 1 entregue, 1 aberto, 2 devolvidos (repetição não conta)',
  (select email_delivered = 1 and email_opened = 1 and email_bounced = 2 from campaigns where id = :'CP'));
select pg_temp.ok('evento de e-mail desconhecido é ignorado',
  (public.apply_email_event('emw_x', 'opened'))->>'found' = 'false'
  and (public.apply_email_event('emw_1', 'clicked'))->>'ignored' = 'true');

select 'TODOS OS TESTES DO STATUS DE E-MAIL PASSARAM';
