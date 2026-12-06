# Níveis de cliente — plano

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** níveis Bronze/Prata/Ouro com bônus por compra. **Spec:** `docs/superpowers/specs/2026-12-06-stamply-niveis-design.md`
**Architecture:** gatilho em `stamp_movements` (como a indicação); nível calculado na hora.

## Global Constraints
Padrões: desligado; Prata 5, Ouro 15 visitas; bônus Prata 0, Ouro 1; limites 1 ≤ Prata < Ouro ≤ 200, bônus 0–5.

## Review Focus
1. Visitas com mais de 365 dias não contam (teste banco).
2. Bônus de nível não dispara de novo por causa do próprio movimento de bônus nem do bônus de indicação (teste banco).
3. Loja com níveis desligados: nada (teste banco).
4. Outra unidade da mesma marca conta visita (teste banco, via brand).
5. Configuração inválida (Prata ≥ Ouro) recusada no banco e na tela (testes).

### Task 1: Banco — `supabase/migrations/20261206180000_stamply_niveis.sql`, `supabase/tests/10_niveis.sql`, run.sh
Produces: colunas `tiers_enabled, tier_silver_visits, tier_gold_visits, tier_silver_bonus, tier_gold_bonus`; enum `movement_kind` + `tier`; `tier_for(p_visits int, p_silver int, p_gold int) returns text`; `brand_visits(p_customer uuid, p_brand uuid) returns int`; gatilho `grant_tier_bonus()`; `my_tiers() returns table(restaurant_id uuid, enabled boolean, tier text, visits int, next_tier text, missing int)`; `restaurant_customers()` ganha `tier text, visits_12m int`; `campaign_audience('tier_gold')` e constraint de `campaigns.audience`.

### Task 2: App
`src/lib/tiers.ts` (+ test): `TIER_LABEL`, `tierProblem(s)`, `progressText(t)`; `src/components/TierBadge.tsx`; StorePage + MyStamps (badge e progresso via `my_tiers`); Customers (coluna e filtro); AutomationsSection (configuração); config AUDIENCES `tier_gold`; types. Spec de tela `src/test/tiers.spec.tsx`.
