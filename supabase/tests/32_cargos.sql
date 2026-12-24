-- Cargos no balcão com PIN
\set ON_ERROR_STOP 1
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.ok(p_name text, p_cond boolean) returns text language plpgsql as $$
begin
  if p_cond is distinct from true then raise exception 'FALHOU: %', p_name; end if;
  return 'ok  ' || p_name;
end $$;

\set OW '00000000-0000-0000-0000-0032ee0000a1'
\set CX '00000000-0000-0000-0000-0032ee0000b1'
insert into auth.users (id, email, raw_user_meta_data) values
 (:'OW', 'dono@cg.test', '{"account_type":"restaurant","restaurant_name":"Loja Cargos"}'),
 (:'CX', 'caixa@cg.test', '{"account_type":"staff"}');
insert into restaurant_staff (restaurant_id, email, role) select id, 'caixa@cg.test', 'cashier' from restaurants where owner_id = :'OW';
set role authenticated;
select set_config('request.jwt.claim.sub', :'CX', false);
select accept_staff_invite();
select pg_temp.ok('atendente com login não cadastra gente', save_counter_person(null, 'X', '7391', 'manager')->>'error' = 'not_owner');
select pg_temp.ok('atendente com login não administra a loja', my_restaurant_id() is null);

select set_config('request.jwt.claim.sub', :'OW', false);
-- chamada do app antigo, sem o cargo
select save_counter_person(p_id => null, p_name => 'Ana', p_pin => '7391')->>'id' as ana \gset
select save_counter_person(null, 'Gil', '8264', 'manager')->>'id' as gil \gset
select pg_temp.ok('sem cargo vira atendente; gerente fica gerente',
  (select string_agg(x->>'role', ',' order by x->>'name') = 'cashier,manager' from jsonb_array_elements(counter_people_list()) x));
select pg_temp.ok('cargo inventado é recusado', save_counter_person(:'ana', 'Ana', null, 'dono')->>'error' = 'invalid_role');
select counter_login(:'gil', '8264') as gl \gset
select pg_temp.ok('a entrada com PIN informa o cargo', :'gl'::jsonb->>'role' = 'manager');
select (:'gl'::jsonb->>'token') as tk \gset
select set_config('request.headers', json_build_object('x-counter-token', :'tk')::text, false);
select pg_temp.ok('a identificação vale', counter_check());
select pg_temp.ok('editar o nome não derruba nem muda o cargo', (save_counter_person(p_id => :'gil', p_name => 'Gilda', p_pin => null)->>'ok')::boolean);
select pg_temp.ok('continua valendo como gerente', counter_check() and counter_people_list()->1->>'role' = 'manager');
select pg_temp.ok('troca de cargo salva', (save_counter_person(:'gil', 'Gilda', null, 'cashier')->>'ok')::boolean);
do $$ begin
  perform public.counter_check();
  raise exception 'FALHOU: cargo antigo continuou valendo';
exception when others then if sqlerrm !~ 'counter_session_ended' then raise; end if; end $$;
select 'ok  trocar o cargo derruba a identificação antiga';
select set_config('request.headers', '', false);
select pg_temp.ok('sem PIN no aparelho, não há o que conferir', not counter_check());
reset role;
select pg_temp.ok('visitante não usa as funções', not has_function_privilege('anon', 'public.counter_check()', 'execute')
  and not has_function_privilege('anon', 'public.save_counter_person(uuid, text, text, text)', 'execute'));
select 'TODOS OS TESTES DE CARGOS PASSARAM';
