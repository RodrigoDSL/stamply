-- Testes: painel da plataforma só para admin, validade dos selos e meta mensal. Rodar depois das migrations (run.sh).
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OA '00000000-0000-0000-0000-0000ff0000a1'
\set AD '00000000-0000-0000-0000-0000ff0000ad'
\set C1 '00000000-0000-0000-0000-0000ff0000c1'
\set C2 '00000000-0000-0000-0000-0000ff0000c2'

insert into auth.users (id, email, raw_user_meta_data) values
 (:'OA', 'dono@adm.test', '{"account_type":"restaurant","restaurant_name":"Loja Validade"}'),
 (:'AD', 'admin@adm.test', '{"full_name":"Admin"}'),
 (:'C1', 'c1@adm.test', '{"full_name":"Ana"}'),
 (:'C2', 'c2@adm.test', '{"full_name":"Bia"}');
insert into platform_admins (user_id) values (:'AD');
select id as ra from restaurants where owner_id = :'OA' \gset
select id as prog from loyalty_programs where brand_id = (select brand_id from restaurants where id = :'ra') and is_default \gset

-- painel
set role authenticated;
select set_config('request.jwt.claim.sub', :'OA', false);
do $$ begin perform public.admin_overview(); raise exception 'FALHOU: dono viu o painel da plataforma';
exception when insufficient_privilege then null; end $$;
select 'ok  dono de loja não abre o painel da plataforma';
select set_config('request.jwt.claim.sub', :'AD', false);
select pg_temp.ok('admin vê o painel com a loja', jsonb_path_exists(public.admin_overview(), '$.stores[*] ? (@.name == "Loja Validade")'));
reset role;

-- validade: 3 meses. C1 sem visita há 3 meses e 2 dias (vence); C2 há 3 meses menos 3 dias (aviso)
update loyalty_programs set stamps_expire_months = 3 where id = :'prog';
insert into stamp_balances (customer_id, restaurant_id, program_id, balance, visits, last_visit_at) values
 (:'C1', :'ra', :'prog', 4, 4, now() - interval '3 months' - interval '2 days'),
 (:'C2', :'ra', :'prog', 2, 2, now() - interval '3 months' + interval '3 days');
select pg_temp.ok('rodada avisa 1 e vence 1', public.expire_stamps() = '{"warned": 1, "expired": 1}'::jsonb);
select pg_temp.ok('saldo vencido zera', (select balance from stamp_balances where customer_id = :'C1') = 0);
select pg_temp.ok('vencimento fica no histórico', exists (select 1 from stamp_movements where customer_id = :'C1' and delta = -4 and kind = 'adjust'));
select pg_temp.ok('aviso não repete no dia seguinte', public.expire_stamps() = '{"warned": 0, "expired": 0}'::jsonb);
select pg_temp.ok('cliente avisado mantém os selos', (select balance from stamp_balances where customer_id = :'C2') = 2);
update loyalty_programs set stamps_expire_months = null where id = :'prog';
update stamp_balances set last_visit_at = now() - interval '5 years' where customer_id = :'C2';
select pg_temp.ok('sem validade, nada vence', public.expire_stamps() = '{"warned": 0, "expired": 0}'::jsonb);

-- meta mensal
set role authenticated;
select set_config('request.jwt.claim.sub', :'OA', false);
update restaurants set monthly_stamp_goal = 300 where id = :'ra';
select pg_temp.ok('selos do mês ignoram ajustes e vencimentos', public.my_month_stamps() = 0);
reset role;
select pg_temp.ok('dono define a meta do mês', (select monthly_stamp_goal from restaurants where id = :'ra') = 300);
select 'TODOS OS TESTES DE PAINEL, VALIDADE E META PASSARAM';
