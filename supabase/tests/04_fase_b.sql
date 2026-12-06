-- Testes: Fase B (aniversário, reativação, status de e-mail). Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OA '00000000-0000-0000-0000-0000000b00a1'
\set OB '00000000-0000-0000-0000-0000000b00a2'
\set CA '00000000-0000-0000-0000-0000000b00c1'
\set CB '00000000-0000-0000-0000-0000000b00c2'
\set CC '00000000-0000-0000-0000-0000000b00c3'
\set CL '00000000-0000-0000-0000-0000000b00c4'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'a@fb.test', '{"account_type":"restaurant","restaurant_name":"Padaria Aurora"}'),
 (:'OB', 'b@fb.test', '{"account_type":"restaurant","restaurant_name":"Bistrô Beta"}'),
 (:'CA', 'ana@fb.test', '{"full_name":"Ana","marketing_opt_in":true}'),
 (:'CB', 'bruno@fb.test', '{"full_name":"Bruno"}'),
 (:'CC', 'carla@fb.test', '{"full_name":"Carla","marketing_opt_in":true}'),
 (:'CL', 'leo@fb.test', '{"full_name":"Leo"}');

select id as ra, brand_id as ba from restaurants where owner_id = :'OA' \gset
select id as rb from restaurants where owner_id = :'OB' \gset
select id as pa from loyalty_programs where restaurant_id = :'ra' and is_default \gset
select id as pb from loyalty_programs where restaurant_id = :'rb' and is_default \gset

-- saldos: Ana e Bruno na Aurora (Ana visitou ontem, Bruno há 40 dias), Carla nas duas lojas há 60 dias
insert into stamp_balances (customer_id, restaurant_id, program_id, balance, lifetime_earned, visits, first_visit_at, last_visit_at) values
 (:'CA', :'ra', :'pa', 3, 3, 3, date '2026-01-10', date '2026-06-14'),
 (:'CB', :'ra', :'pa', 2, 2, 2, date '2026-01-10', date '2026-05-06'),
 (:'CC', :'ra', :'pa', 1, 1, 1, date '2026-01-10', date '2026-04-16'),
 (:'CC', :'rb', :'pb', 4, 4, 4, date '2026-01-10', date '2026-04-16'),
 (:'CL', :'ra', :'pa', 0, 0, 1, date '2026-01-10', date '2026-06-14');

-- ---------- data de nascimento: consentimento obrigatório ----------
select pg_temp.ok('função de aniversário: dia e mês iguais', public.is_birthday(date '1990-06-15', date '2026-06-15'));
select pg_temp.ok('função de aniversário: outro dia não', not public.is_birthday(date '1990-06-15', date '2026-06-16'));
select pg_temp.ok('29/02 comemora em 28/02 em ano comum', public.is_birthday(date '2000-02-29', date '2026-02-28'));
select pg_temp.ok('29/02 não comemora em 28/02 em ano bissexto', not public.is_birthday(date '2000-02-29', date '2028-02-28'));
select pg_temp.ok('29/02 comemora no próprio dia em ano bissexto', public.is_birthday(date '2000-02-29', date '2028-02-29'));
select pg_temp.ok('sem data, sem aniversário', not public.is_birthday(null, date '2026-06-15'));

set role authenticated;
select set_config('request.jwt.claim.sub', :'CA', false);
do $$ begin
  update profiles set birth_date = date '1990-06-15' where id = auth.uid();
  raise exception 'devia exigir consentimento';
exception when check_violation then null; end $$;
update profiles set birth_date = date '1990-06-15', birth_date_consent_at = now() where id = auth.uid();
select set_config('request.jwt.claim.sub', :'CB', false);
update profiles set birth_date = date '1985-06-15', birth_date_consent_at = now() where id = auth.uid();
select set_config('request.jwt.claim.sub', :'CC', false);
update profiles set birth_date = date '1992-06-15', birth_date_consent_at = now() where id = auth.uid();
-- cliente não mexe no perfil de outra pessoa
update profiles set birth_date = null, birth_date_consent_at = null where id = :'CA';
reset role;
select pg_temp.ok('data de nascimento salva com consentimento', (select birth_date from profiles where id = :'CA') = date '1990-06-15');
select pg_temp.ok('cliente não altera o perfil de outro', (select birth_date from profiles where id = :'CA') is not null);

-- ---------- só o dono configura as automações da própria loja ----------
set role authenticated;
select set_config('request.jwt.claim.sub', :'OA', false);
update restaurants set birthday_enabled = true, birthday_stamps = 2,
  reactivation_enabled = true, reactivation_days = 30, reactivation_email = true where id = :'ra';
do $$ begin
  update restaurants set birthday_stamps = 50 where id = (select id from restaurants where owner_id = auth.uid());
  raise exception 'devia limitar os selos de aniversário';
exception when check_violation then null; end $$;
update restaurants set birthday_enabled = true where id = :'rb';
select set_config('request.jwt.claim.sub', :'CA', false);
update restaurants set reactivation_enabled = false where id = :'ra';
do $$ begin
  perform public.run_daily_automations(date '2026-06-15');
  raise exception 'cliente não pode rodar a automação';
exception when insufficient_privilege then null; end $$;
reset role;
select pg_temp.ok('dono liga as automações da própria loja',
  (select birthday_enabled and reactivation_enabled and birthday_stamps = 2 from restaurants where id = :'ra'));
select pg_temp.ok('dono não liga automação de outra loja nem cliente desliga',
  (select not birthday_enabled from restaurants where id = :'rb'));

-- ---------- rodada do dia 15/06/2026 ----------
select public.run_daily_automations(date '2026-06-15') as res1 \gset

select pg_temp.ok('aniversário: Ana ganha 2 selos na Aurora (saldo 3 -> 5)',
  (select balance from stamp_balances where customer_id = :'CA' and program_id = :'pa') = 5);
select pg_temp.ok('aniversário: movimento do tipo birthday registrado',
  (select count(*) from stamp_movements where customer_id = :'CA' and kind = 'birthday' and delta = 2) = 1);
select pg_temp.ok('aniversário: Bruno e Carla também ganham na Aurora',
  (select count(*) from birthday_grants where program_id = :'pa' and year = 2026) = 3);
select pg_temp.ok('aniversário: loja com benefício desligado não dá selo (Bistrô)',
  (select balance from stamp_balances where customer_id = :'CC' and program_id = :'pb') = 4);
select pg_temp.ok('aniversário: aviso no app criado',
  (select count(*) from notifications where customer_id = :'CA' and title like 'Feliz aniversário%') = 1);

select pg_temp.ok('reativação: Bruno (40 dias) e Carla (60 dias) recebem; Ana e Leo (ontem) não',
  (select array_agg(customer_id order by customer_id) from reactivation_sends where restaurant_id = :'ra')
    = array[:'CB'::uuid, :'CC'::uuid]);
select pg_temp.ok('reativação: aviso no app vai mesmo sem opt-in (Bruno)',
  (select count(*) from notifications where customer_id = :'CB' and title like 'Padaria Aurora: %') = 1);
select pg_temp.ok('reativação: e-mail só para quem aceitou (Carla sim, Bruno não)',
  (select bool_and((x->>'email')::boolean = (x->>'customer_id' = :'CC'))
   from jsonb_array_elements(:'res1'::jsonb) x where x->>'kind' = 'reactivation'));
select pg_temp.ok('resultado traz opt-in para o push',
  (select (x->>'opt_in')::boolean from jsonb_array_elements(:'res1'::jsonb) x
   where x->>'kind' = 'birthday' and x->>'customer_id' = :'CB') = false);

-- ---------- rodar de novo no mesmo dia e 10 dias depois não repete ----------
select public.run_daily_automations(date '2026-06-15') as res2 \gset
select pg_temp.ok('segunda rodada no mesmo dia não faz nada', :'res2'::jsonb = '[]'::jsonb);
select pg_temp.ok('selo de aniversário dado uma única vez', (select balance from stamp_balances where customer_id = :'CA' and program_id = :'pa') = 5);
select public.run_daily_automations(date '2026-06-25') as res3 \gset
select pg_temp.ok('reativação não repete em menos de 30 dias', :'res3'::jsonb = '[]'::jsonb);
-- 16/07: Bruno e Carla de novo (30 dias depois) e Ana e Leo pela 1ª vez (sem visita desde 14/06)
select public.run_daily_automations(date '2026-07-16') as res4 \gset
select pg_temp.ok('reativação volta depois de 30 dias para quem já recebeu',
  (select count(*) from reactivation_sends where customer_id = :'CB') = 2
  and (select count(*) from reactivation_sends where customer_id = :'CC') = 2);
select pg_temp.ok('quem ficou inativo depois também passa a receber',
  (select array_agg(x->>'customer_id' order by x->>'customer_id') from jsonb_array_elements(:'res4'::jsonb) x)
    = array[:'CA', :'CB', :'CC', :'CL']::text[]);

-- ---------- status do e-mail: dono vê só os da própria campanha ----------
insert into campaigns (id, restaurant_id, title, message, channel) values
 ('00000000-0000-0000-0000-0000000b0ca1', :'ra', 'Promo', 'Venha', 'email');
insert into campaign_deliveries (campaign_id, customer_id, channel, status, provider_id) values
 ('00000000-0000-0000-0000-0000000b0ca1', :'CA', 'email', 'sent', 'em_1');
set role authenticated;
select set_config('request.jwt.claim.sub', :'OB', false);
select pg_temp.ok('outra loja não vê as entregas', (select count(*) from campaign_deliveries) = 0);
select set_config('request.jwt.claim.sub', :'OA', false);
select pg_temp.ok('dono vê as entregas da própria campanha', (select count(*) from campaign_deliveries) = 1);
do $$ begin
  insert into campaign_deliveries (campaign_id, customer_id, channel, status)
  values ('00000000-0000-0000-0000-0000000b0ca1', '00000000-0000-0000-0000-0000000b00c2', 'email', 'sent');
  raise exception 'dono não deveria gravar entrega';
exception when insufficient_privilege then null; end $$;
select set_config('request.jwt.claim.sub', :'CA', false);
select pg_temp.ok('cliente vê o próprio presente de aniversário', (select count(*) from birthday_grants) = 1);
reset role;

select 'TODOS OS TESTES DA FASE B PASSARAM';
