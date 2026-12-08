-- Testes: "Salvar automações" (indicação e níveis) pelo dono logado. Reproduz o 403 (permission denied).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

\set OW '00000000-0000-0000-0000-000000a17001'
\set OT '00000000-0000-0000-0000-000000a17002'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@auto.test', '{"account_type":"restaurant","restaurant_name":"Auto Lanches"}'),
 (:'OT', 'outro@auto.test', '{"account_type":"restaurant","restaurant_name":"Outra Loja"}');
select id as rid from restaurants where owner_id = :'OW' \gset
select id as oid from restaurants where owner_id = :'OT' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', :'OW', false);

-- mesmo update que AutomationsSection.tsx envia (todas as colunas da tela)
update restaurants set
  reactivation_enabled = true, reactivation_days = 30, reactivation_title = 'Volte', reactivation_message = 'Saudade',
  reactivation_email = false, birthday_enabled = true, birthday_stamps = 1,
  referral_enabled = true, referral_referrer_stamps = 3, referral_friend_stamps = 2,
  tiers_enabled = true, tier_silver_visits = 4, tier_gold_visits = 12, tier_silver_bonus = 1, tier_gold_bonus = 2,
  tier_diamond_visits = 30, tier_diamond_bonus = 3
where id = :'rid';
select 'ok  dono salva as automações (indicação, níveis e Diamante)';

-- a política continua valendo: loja de outro dono não muda
update restaurants set tiers_enabled = true, referral_enabled = true where id = :'oid';
reset role;
select case when (select not tiers_enabled and not referral_enabled from restaurants where id = :'oid')
  then 'ok  loja de outro dono não é alterada' else 'FALHOU: alterou loja de outro dono' end;
select case when (select tiers_enabled and tier_gold_visits = 12 and referral_referrer_stamps = 3 and tier_diamond_visits = 30
                  from restaurants where id = :'rid')
  then 'ok  valores gravados' else 'FALHOU: valores não gravados' end;

-- visitante sem login continua sem poder
set role anon;
do $$ begin
  update restaurants set tiers_enabled = false;
  raise exception 'FALHOU: anon conseguiu alterar';
exception when insufficient_privilege then null; end $$;
reset role;
select 'ok  visitante sem login não altera';

select 'TODOS OS TESTES DE PERMISSÃO DAS AUTOMAÇÕES PASSARAM';
