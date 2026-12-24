-- Testes: lembretes "falta 1 selo" e "desafio acabando". Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0028ee0000a1'
\set C1 '00000000-0000-0000-0000-0028ee0000c1'
\set C2 '00000000-0000-0000-0000-0028ee0000c2'
\set C3 '00000000-0000-0000-0000-0028ee0000c3'
\set C4 '00000000-0000-0000-0000-0028ee0000c4'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@lem.test', '{"account_type":"restaurant","restaurant_name":"Café Lembra"}'),
 (:'C1', 'c1@lem.test', '{"full_name":"Ana"}'), (:'C2', 'c2@lem.test', '{"full_name":"Bia"}'),
 (:'C3', 'c3@lem.test', '{"full_name":"Caio"}'), (:'C4', 'c4@lem.test', '{"full_name":"Davi"}');
select id as rid, brand_id as brand from restaurants where owner_id = :'OW' \gset
select id as prog from loyalty_programs where brand_id = :'brand' and is_default \gset
delete from rewards where program_id = :'prog';
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'rid', :'prog', 'Café grátis', 5) returning id as cafe \gset
insert into rewards (restaurant_id, program_id, name, stamps_cost) values (:'rid', :'prog', 'Bolo', 9);
update profiles set marketing_opt_in = (id = :'C1') where id in (:'C1', :'C2', :'C3', :'C4');
select (now() at time zone 'America/Sao_Paulo')::date as d0 \gset
-- C1 e C2: falta 1 e sumidos há 5 dias; C3: faltam 2; C4: falta 1, mas veio hoje
insert into stamp_balances (customer_id, restaurant_id, program_id, balance, lifetime_earned, last_visit_at) values
 (:'C1', :'rid', :'prog', 4, 4, now() - interval '5 days'), (:'C2', :'rid', :'prog', 4, 4, now() - interval '5 days'),
 (:'C3', :'rid', :'prog', 3, 3, now() - interval '5 days'), (:'C4', :'rid', :'prog', 4, 4, now());

select pg_temp.ok('vem desligado: ninguém recebe', jsonb_array_length(public.run_smart_reminders()) = 0);
set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);
update restaurants set reminders_enabled = true where id = :'rid';
reset role;
select pg_temp.ok('dono liga no painel', (select reminders_enabled from restaurants where id = :'rid'));

select public.run_smart_reminders() as j \gset
select pg_temp.ok('só quem está a 1 selo e sumiu há 3 dias ou mais',
  (select array_agg(x->>'customer_id' order by x->>'customer_id') from jsonb_array_elements(:'j'::jsonb) x) = array[:'C1', :'C2']);
select pg_temp.ok('texto e link', (select x->>'title' = 'Café Lembra: falta 1 selo' and x->>'body' = 'Com mais 1 selo você ganha: Café grátis.'
  and x->>'url' like '/app/loja/%' from jsonb_array_elements(:'j'::jsonb) x limit 1));
select pg_temp.ok('opt-in vai junto, para o push respeitar', (select bool_and((x->>'opt_in')::boolean = (x->>'customer_id' = :'C1')) from jsonb_array_elements(:'j'::jsonb) x));
select pg_temp.ok('aviso gravado no app para os dois', (select count(*) from notifications where restaurant_id = :'rid' and title like '%falta 1 selo') = 2);
select pg_temp.ok('rodar de novo no mesmo dia não repete', jsonb_array_length(public.run_smart_reminders()) = 0);
update notifications set created_at = created_at - interval '40 days' where restaurant_id = :'rid';
update stamp_balances set last_visit_at = now() + interval '3 days' where customer_id = :'C4';
select pg_temp.ok('10 dias depois não repete o mesmo prêmio', not exists (select 1 from jsonb_array_elements(public.run_smart_reminders(:'d0'::date + 10)) x where x->>'customer_id' in (:'C1', :'C2')));
select pg_temp.ok('depois de 30 dias pode lembrar de novo', exists (select 1 from jsonb_array_elements(public.run_smart_reminders(:'d0'::date + 31)) x where x->>'customer_id' = :'C1'));

-- desafio: C3 fez 1 de 2 visitas e acaba amanhã; ganha prioridade e sai uma vez só
delete from reminder_sends where restaurant_id = :'rid';
delete from notifications where restaurant_id = :'rid';
update stamp_balances set last_visit_at = now() where program_id = :'prog';
insert into challenges (restaurant_id, brand_id, title, visits_needed, starts_at, ends_at, bonus_stamps)
values (:'rid', :'brand', 'Semana do café', 2, now() - interval '10 days',
        ((:'d0'::date + 1) + time '20:00') at time zone 'America/Sao_Paulo', 5) returning id as ch \gset
insert into sale_qr_codes (restaurant_id, program_id, token, short_code, stamps, expires_at)
values (:'rid', :'prog', 'lembrete-teste-token', 'LEMB2345', 1, now() + interval '1 hour') returning id as qr \gset
insert into stamp_movements (customer_id, restaurant_id, program_id, kind, delta, balance_after, sale_qr_id, created_at)
values (:'C3', :'rid', :'prog', 'earn', 1, 4, :'qr', now() - interval '3 days');
delete from notifications where restaurant_id = :'rid';
delete from challenge_completions where challenge_id = :'ch';
select public.run_smart_reminders() as j \gset
select pg_temp.ok('desafio acabando: só quem já começou', jsonb_array_length(:'j'::jsonb) = 1 and :'j'::jsonb->0->>'customer_id' = :'C3');
select pg_temp.ok('texto do desafio', :'j'::jsonb->0->>'title' = 'Café Lembra: o desafio acaba amanhã'
  and :'j'::jsonb->0->>'body' = 'Falta 1 visita para ganhar +5 selos em "Semana do café".');
delete from reminder_sends where restaurant_id = :'rid';
select pg_temp.ok('loja que já falou com a pessoa hoje não manda outro', jsonb_array_length(public.run_smart_reminders()) = 0);
delete from notifications where restaurant_id = :'rid';
update challenges set visits_needed = 9 where id = :'ch';
select pg_temp.ok('sem tempo de completar, não cria falsa esperança', jsonb_array_length(public.run_smart_reminders()) = 0);

set role authenticated;
select set_config('request.jwt.claim.sub', :'C1', false);
do $$ begin
  perform public.run_smart_reminders();
  raise exception 'FALHOU: cliente rodou os lembretes';
exception when insufficient_privilege then null; end $$;
reset role;
select 'ok  cliente e loja não disparam a rodada';

select 'TODOS OS TESTES DOS LEMBRETES PASSARAM';
