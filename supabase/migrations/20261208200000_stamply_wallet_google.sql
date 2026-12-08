-- Cartões salvos na carteira do celular (Google Wallet agora; Apple depois).
-- Só a função wallet-google (service role) escreve; o cliente lê só os seus.
create table if not exists public.wallet_passes (
  customer_id uuid not null references auth.users (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  provider text not null check (provider in ('google', 'apple')),
  object_id text not null,
  created_at timestamptz not null default now(),
  primary key (customer_id, restaurant_id, provider)
);

alter table public.wallet_passes enable row level security;

drop policy if exists wallet_passes_own on public.wallet_passes;
create policy wallet_passes_own on public.wallet_passes for select to authenticated
  using (customer_id = auth.uid());
