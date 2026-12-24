-- Avisos da loja (dono e gerente): avaliação baixa, nota baixa e prêmio acabando.
-- Só acrescenta. O resgate esperando no caixa não precisa de tabela: a tela lê os pedidos abertos.

create table if not exists public.store_notices (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  kind text not null check (kind in ('low_rating', 'low_nps', 'low_stock', 'out_of_stock')),
  title text not null,
  body text not null,
  url text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_store_notices on public.store_notices (restaurant_id, created_at desc);

-- até quando cada pessoa já viu os avisos de cada loja
create table if not exists public.store_notice_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, restaurant_id)
);

alter table public.store_notices enable row level security;
alter table public.store_notice_reads enable row level security;
revoke all on public.store_notices, public.store_notice_reads from anon, authenticated;
grant select on public.store_notices to authenticated; -- para o aviso chegar ao vivo
drop policy if exists store_notices_select on public.store_notices;
create policy store_notices_select on public.store_notices for select to authenticated
  using (restaurant_id = public.my_restaurant_id());

-- Um aviso nunca pode impedir a avaliação ou o resgate: qualquer falha aqui é ignorada.
create or replace function public.add_store_notice(p_rid uuid, p_kind text, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.store_notices (restaurant_id, kind, title, body, url) values (p_rid, p_kind, p_title, p_body, p_url);
  delete from public.store_notices where restaurant_id = p_rid and created_at < now() - interval '90 days';
exception when others then null;
end $$;

-- sem nome do cliente: a avaliação pode ser anônima
create or replace function public.notice_low_rating()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.add_store_notice(new.restaurant_id, 'low_rating', 'Avaliação baixa',
    new.reward_name || ' recebeu ' || new.rating || case when new.rating = 1 then ' estrela' else ' estrelas' end || ' de 5. Responda ao cliente.', '/restaurant');
  return null;
end $$;
drop trigger if exists trg_notice_rating on public.reward_reviews;
create trigger trg_notice_rating after insert on public.reward_reviews
  for each row when (new.rating <= 2) execute function public.notice_low_rating();

create or replace function public.notice_low_nps()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.add_store_notice(new.restaurant_id, 'low_nps', 'Cliente insatisfeito',
    'Um cliente deu nota ' || new.score || ' de 10 para a visita. Veja o que aconteceu.', '/restaurant/nps');
  return null;
end $$;
drop trigger if exists trg_notice_nps on public.nps_responses;
create trigger trg_notice_nps after insert on public.nps_responses
  for each row when (new.score <= 6) execute function public.notice_low_nps();

-- só na baixa de um resgate (menos 1); editar o estoque no painel não avisa
create or replace function public.notice_stock()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.stock = 0 then
    perform public.add_store_notice(new.restaurant_id, 'out_of_stock', 'Prêmio esgotado',
      new.name || ' acabou. Reponha o estoque ou pause o prêmio.', '/restaurant/recompensas');
  else
    perform public.add_store_notice(new.restaurant_id, 'low_stock', 'Prêmio acabando',
      'Restam ' || new.stock || ' de ' || new.name || '.', '/restaurant/recompensas');
  end if;
  return null;
end $$;
drop trigger if exists trg_notice_stock on public.rewards;
create trigger trg_notice_stock after update of stock on public.rewards
  for each row when (old.stock - new.stock = 1 and new.stock in (0, 5)) execute function public.notice_stock();

create or replace function public.store_notices_list()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
    select n.id, n.kind, n.title, n.body, n.url, n.created_at,
      n.created_at > coalesce((select s.seen_at from public.store_notice_reads s
                               where s.user_id = auth.uid() and s.restaurant_id = n.restaurant_id), '-infinity') as unread
    from public.store_notices n
    where n.restaurant_id = public.my_restaurant_id() and n.created_at >= now() - interval '90 days'
    order by n.created_at desc limit 100) x
$$;

create or replace function public.mark_store_notices_seen()
returns void language sql security definer set search_path = public as $$
  insert into public.store_notice_reads (user_id, restaurant_id)
  select auth.uid(), public.my_restaurant_id() where auth.uid() is not null and public.my_restaurant_id() is not null
  on conflict (user_id, restaurant_id) do update set seen_at = now()
$$;

revoke execute on function public.add_store_notice(uuid, text, text, text, text), public.notice_low_rating(), public.notice_low_nps(),
  public.notice_stock() from public, anon, authenticated;
revoke execute on function public.store_notices_list(), public.mark_store_notices_seen() from public, anon;
grant execute on function public.store_notices_list(), public.mark_store_notices_seen() to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'store_notices') then
    alter publication supabase_realtime add table public.store_notices;
  end if;
end $$;

notify pgrst, 'reload schema';
