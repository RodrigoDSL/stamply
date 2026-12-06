# Indique um amigo — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** bônus de selos para quem indica e para o amigo no primeiro selo real do amigo na loja.
**Architecture:** captura por gatilho em `auth.users` (metadados do cadastro); bônus por gatilho em `stamp_movements` — sem reescrever `claim_sale_qr`.
**Tech Stack:** PostgreSQL/Supabase, React + Vite, node --test, vitest.
**Spec:** `docs/superpowers/specs/2026-12-06-stamply-indicacao-design.md`

## Global Constraints
- Padrões: desligado; 2 selos a quem indica, 1 ao amigo; limites 1–10; máx. 10 bônus por indicador por mês por loja.
- Todos os planos. Nada de deploy/push.

## Review Focus
1. Amigo que já tinha selo na marca antes (conta antiga reusando link) — rejeitado (teste no banco).
2. Indicar a si mesmo pelo próprio link — não registra (teste no banco).
3. Funcionário do caixa como amigo ou indicador — rejeitado (teste no banco).
4. Loja com indicação desligada no momento do primeiro selo — rejeitado, sem bônus (teste no banco).
5. Código `ref` inválido na URL — cadastro segue normal (teste no banco: código inexistente não cria linha).

---

### Task 1: Banco
**Files:** Create `supabase/migrations/20261206170000_stamply_indicacao.sql`, `supabase/tests/09_indicacao.sql`; Modify `supabase/tests/run.sh`.
**Produces:** `profiles.referral_code text unique`; `my_referral_code() returns text` (gera se vazio, `gen_short_code(8)`); `referrals(id, referrer_id, friend_id unique, restaurant_id, brand_id, status 'pending'|'rewarded'|'rejected', reason text, rewarded_at, created_at)`; `restaurants.referral_enabled bool default false, referral_referrer_stamps int default 2 (1..10), referral_friend_stamps int default 1 (1..10)`; enum `movement_kind` + `'referral'`; gatilho `auth.users` after insert `capture_referral()`; gatilho `stamp_movements` after insert `grant_referral_bonus()`; `referral_stats(p_from timestamptz, p_to timestamptz) returns int` (loja de `my_restaurant_id()`); RLS: cliente lê as próprias indicações (como indicador); escrita só por gatilhos.
- [ ] testes 09 (os 5 do Review Focus + bônus correto para os dois + limite de 10/mês + segunda compra não repete); [ ] migração; [ ] run.sh verde; [ ] commit.

### Task 2: App
**Files:** Create `src/lib/referral.ts` + `src/lib/referral.test.mjs` (`referralLink(appUrl, code, slug): string`, `readReferral(search: string): { ref: string; loja: string } | null` — ref 4–16 alfanum maiúsculo, slug `[a-z0-9-]{1,80}`), `src/components/ReferFriend.tsx`, `src/test/referral.spec.tsx`; Modify `AuthPage.tsx` (metadados `ref_code`, `ref_store` no cadastro de cliente; aviso "Você foi indicado"), `StorePage.tsx` (bloco ReferFriend quando `referral_enabled`), `AutomationsSection.tsx` + `automations.ts` (interruptor e quantidades; contagem 30 dias), `Reports.tsx` (cartão "Clientes por indicação").
- [ ] testes puros; [ ] componentes; [ ] spec de tela (botão compartilha link certo; cadastro com ?ref envia metadados); [ ] `npm test` + build; [ ] commit.
