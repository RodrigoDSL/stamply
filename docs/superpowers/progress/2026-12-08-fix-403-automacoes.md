# Correção: 403 em "Salvar automações" (2026-12-08)

## Diagnóstico
- Tela: `src/components/AutomationsSection.tsx` (botão "Salvar automações"), função `save`.
- Chamada: `supabase.from("restaurants").update({ ...s }).eq("id", restaurant.id)` → PATCH em `public.restaurants`.
- Colunas enviadas: reactivation_* (5), birthday_enabled, birthday_stamps, referral_enabled, referral_referrer_stamps,
  referral_friend_stamps, tiers_enabled, tier_silver_visits, tier_gold_visits, tier_silver_bonus, tier_gold_bonus,
  tier_diamond_visits, tier_diamond_bonus.
- Permissões: `20261202120000_stamply_init.sql` revoga UPDATE da tabela e concede por coluna.
  - reactivation_* e birthday_*: grant em `20261206120000_stamply_fase_b.sql`.
  - tier_diamond_*: grant em `20261208150000_stamply_diamante.sql`.
  - referral_* (`20261206170000_stamply_indicacao.sql`) e tiers_enabled/tier_silver_*/tier_gold_* (`20261206180000_stamply_niveis.sql`): **sem grant**.
- RLS: política `rest_update` (`20261206130000_stamply_gerente.sql`) já cobre: `id = my_restaurant_id()`. Não é a causa.
- Postgres responde `permission denied for table restaurants` (42501), que o PostgREST devolve como 403.
- Os testes antigos de indicação e níveis não pegaram porque alteravam a loja como superusuário, não como `authenticated`.

## Rulings
- **Ruling 1:** a causa é só o grant por coluna. Não mexer na RLS (já correta) nem em migrações antigas.
- **Ruling 2:** conceder UPDATE apenas nas 8 colunas que faltam, ao papel `authenticated`. Nada para `anon`.
- **Ruling 3:** não trocar o `update` da tela por uma função RPC: o padrão do projeto é grant por coluna + RLS + CHECK.
- **Ruling 4:** teste `supabase/tests/17_automacoes_grants.sql` faz o mesmo update da tela como dono logado; confere
  também que loja de outro dono não muda e que visitante sem login é barrado.
- **Ruling 5:** produção só depois da aprovação do usuário; nada de db push/deploy/secrets nesta tarefa.

## Resultado
- Antes da migração: `ERROR: permission denied for table restaurants` na linha do update do teste 17.
- Depois de `20261208160000_stamply_grant_automacoes.sql`: os 17 conjuntos de testes do banco passam.
