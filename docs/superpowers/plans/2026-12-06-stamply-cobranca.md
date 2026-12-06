# Cobrança e planos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** assinatura mensal dos restaurantes via Asaas, com teste grátis, planos Essencial/Pro e bloqueio do painel por inadimplência sem nunca afetar o cliente final.

**Architecture:** a situação efetiva é calculada no banco a partir de datas (`trial_ends_at`, `paid_until`), então o bloqueio vale mesmo se o cron falhar. Gatilhos no banco barram QR novo e envio de campanha; as Edge Functions `billing-checkout` (fala com o Asaas) e `asaas-webhook` (recebe pagamentos) atualizam a assinatura. Regras puras em `_shared/billingRules.ts` e `src/lib/billing.ts`.

**Tech Stack:** PostgreSQL/Supabase (RLS, plpgsql), Deno Edge Functions, React + Vite, node --test, vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-stamply-cobranca-design.md`

## Global Constraints
- Preços: Essencial 7900 centavos, Pro 14900 centavos; teste novo 14 dias; restaurantes existentes 30 dias a partir da migração; carência 7 dias.
- Cliente final nunca é bloqueado: `claim_sale_qr`, `create_redemption`, `confirm_redemption`, automações diárias e avisos seguem iguais.
- Segredos: `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `ASAAS_ENV` (`sandbox` padrão | `production`). Nunca no app.
- Nada de push/deploy/`db push` sem o Rodrigo; sem `--yes`.
- Textos em português do Brasil, no tom das telas existentes.

## Review Focus
1. Webhook repetido ou fora de ordem (Asaas reenvia): não pode estender `paid_until` duas vezes — teste em Task 3 (mesmo `id` de evento aplicado 2×).
2. Webhook sem/errado `asaas-access-token`: 401 e nada gravado — teste em Task 2.
3. Funcionário (caixa) gerando QR em loja bloqueada: recusa com `subscription_blocked`, e mensagem clara na tela — Tasks 1 e 5.
4. Gerente abre a tela Plano: vê, mas não consegue assinar/cancelar (só o dono) — Task 4 (função recusa) e Task 5 (botões ocultos).
5. CPF/CNPJ inválido ou Asaas fora do ar no checkout: mensagem amigável, nenhuma assinatura gravada pela metade — Task 2 (`validDocument`) e Task 4.

---

### Task 1: Banco — tabelas, situação efetiva e bloqueios

**Files:**
- Create: `supabase/migrations/20261206160000_stamply_cobranca.sql`
- Create: `supabase/tests/08_cobranca.sql`
- Modify: `supabase/tests/run.sh` (incluir a migração e o teste 08)

**Interfaces — Produces:**
- `plans(id text pk 'essencial'|'pro', name text, price_cents int, staff_limit int null)`; seed: essencial 7900 staff_limit 2, pro 14900 null.
- `subscriptions(restaurant_id uuid pk → restaurants, plan text → plans default 'pro', status text check in ('trialing','active','canceled') default 'trialing', trial_ends_at timestamptz, paid_until timestamptz null, asaas_customer_id text, asaas_subscription_id text unique, trial_reminder_sent_at timestamptz, updated_at)`.
- `billing_events(id text pk, event text, payload jsonb, created_at)`.
- `subscription_state(p_rid uuid) returns text` ∈ `trialing|active|past_due|blocked`:
  trialing → now ≤ trial_ends_at ? trialing : blocked; active → now ≤ paid_until ? active : now ≤ paid_until+7d ? past_due : blocked; canceled → now ≤ paid_until ? active : blocked; sem linha → trialing.
- `restaurant_can(p_rid uuid, p_feature text) returns boolean`: `'core'` = estado ≠ blocked; `'pro'` = estado ≠ blocked e (estado = trialing ou plan = 'pro').
- `my_subscription() returns jsonb` {plan, plan_name, price_cents, state, trial_ends_at, paid_until, has_subscription, is_owner} para `my_restaurant_id()`.
- Gatilhos: `sale_qr_codes` before insert e `campaigns` before update (status passa a `'sent'`) → `raise exception 'subscription_blocked'` se não `restaurant_can(...,'core')`. `restaurant_staff` before insert → `raise exception 'staff_limit'` se plano tem limite, estado ≠ trialing e já há ≥ limite funcionários.
- Gatilho em `restaurants` after insert cria assinatura trialing 14 dias; migração insere trialing 30 dias para os existentes (`on conflict do nothing`).
- `apply_billing_event(p_event_id text, p_event text, p_subscription_id text, p_due_date date, p_payload jsonb) returns jsonb` (só service_role): grava em `billing_events` (repetido → `{ok:true, duplicate:true}`, nada muda); `PAYMENT_RECEIVED`/`PAYMENT_CONFIRMED` → status active, `paid_until = greatest(coalesce(paid_until, now()), p_due_date + 1 month)`; `SUBSCRIPTION_DELETED` → canceled; outros só gravados.
- `trial_reminders(p_today date) returns table(restaurant_id uuid, owner_id uuid, restaurant_name text, trial_ends_at timestamptz)`: trialing que termina em ≤ 3 dias e `trial_reminder_sent_at` nulo; marca `trial_reminder_sent_at`. Só service_role.
- RLS: dono/gerente leem a própria linha de `subscriptions`; ninguém escreve pelo app; `plans` leitura pública; `billing_events` sem acesso.

- [ ] **Step 1:** escrever `08_cobranca.sql` no estilo de `07_avaliacoes.sql` com: restaurante novo nasce trialing; trial vencido → blocked e `create_sale_qr` como caixa falha com `subscription_blocked`; `confirm_redemption` continua funcionando bloqueado; active com paid_until ontem → past_due e QR funciona; paid_until −8 dias → blocked; Essencial ativo → `restaurant_can(...,'pro')` falso; 3º funcionário no Essencial ativo → `staff_limit`; `apply_billing_event` mesmo id 2× → paid_until avança uma vez só; dispatch de campanha bloqueado falha; dono não consegue `update subscriptions` direto.
- [ ] **Step 2:** escrever a migração; incluir em `run.sh`.
- [ ] **Step 3:** sem PostgreSQL local nesta máquina → validar no CI (job `bash supabase/tests/run.sh`). Expected: todas as linhas `ok`.
- [ ] **Step 4:** commit `Cobrança: tabelas, situação da assinatura e bloqueios no banco`.

### Task 2: Regras puras do Asaas

**Files:** Create `supabase/functions/_shared/billingRules.ts`, `supabase/functions/_shared/billingRules.test.mjs`

**Interfaces — Produces:**
- `asaasBase(env: string | undefined): string` → `production` ⇒ `https://api.asaas.com/v3`, senão `https://api-sandbox.asaas.com/v3`.
- `sameToken(got: string | null, expected: string | undefined): boolean` (comparação em tempo constante; vazio ⇒ false).
- `parseAsaasEvent(payload: unknown): { id: string; event: string; subscriptionId: string | null; dueDate: string | null } | null` (lê `id`, `event`, `payment.subscription`, `payment.dueDate`; sem `id`/`event` ⇒ null).
- `validDocument(doc: string): string | null` → só dígitos; 11 (CPF com dígitos verificadores) ou 14 (CNPJ com dígitos verificadores); inválido ⇒ null.
- `PLAN_IDS = ["essencial", "pro"] as const`.

- [ ] **Step 1:** testes: bases por ambiente; token igual/diferente/vazio; evento completo, sem `payment`, lixo ⇒ null; `validDocument("529.982.247-25") === "52998224725"`, `validDocument("11111111111") === null`, CNPJ `11.222.333/0001-81` válido.
- [ ] **Step 2:** `npm run test:unit` falha; implementar; passa.
- [ ] **Step 3:** commit.

### Task 3: Edge Function `asaas-webhook`

**Files:** Create `supabase/functions/asaas-webhook/index.ts`; Modify `supabase/config.toml` (`verify_jwt = false` para ela, como `resend-webhook`, se existir a seção).

**Interfaces — Consumes:** `sameToken`, `parseAsaasEvent`, RPC `apply_billing_event`.

- [ ] **Step 1:** no molde de `resend-webhook/index.ts`: só POST; cabeçalho `asaas-access-token` vs `ASAAS_WEBHOOK_TOKEN` (401 se errado); JSON inválido 400; evento ignorável 200; erro do banco 500 (Asaas tenta de novo).
- [ ] **Step 2:** caso no teste de integração existente (`supabase/integration/functions.test.mjs`): sem token ⇒ 401.
- [ ] **Step 3:** `npm run build` passa (tipos); commit.

### Task 4: Edge Function `billing-checkout`

**Files:** Create `supabase/functions/billing-checkout/index.ts`

**Interfaces:** POST com JWT `{ action: "subscribe", plan, document } | { action: "change", plan } | { action: "cancel" }` → `{ ok: true, invoice_url?: string } | { ok: false, message }`.
- Só o dono: `rpc("my_owned_restaurant_id")` nulo ⇒ 403 "Só o dono da loja gerencia o plano."
- subscribe: `validDocument` (inválido ⇒ mensagem); cria cliente (`POST /customers {name, cpfCnpj, email, externalReference: rid}`) se não houver `asaas_customer_id`; `POST /subscriptions {customer, billingType: "UNDEFINED", value: price/100, nextDueDate: hoje (ou trial_ends_at se no futuro), cycle: "MONTHLY", description: "Stamply <plano>", externalReference: rid}`; busca `GET /subscriptions/{id}/payments` → `invoiceUrl` do primeiro; só então grava ids e plano com a chave de serviço (falha no Asaas ⇒ nada gravado).
- change: `POST /subscriptions/{id} {value, updatePendingPayments: true}` e grava `plan`.
- cancel: `DELETE /subscriptions/{id}`; status `canceled` (acesso até `paid_until`).
- Cabeçalho `access_token: ASAAS_API_KEY`; sem chave ⇒ "Cobrança ainda não configurada."

- [ ] **Step 1:** implementar; `npm run build`; commit.

### Task 5: Tela Plano, faixa de aviso e mensagens

**Files:**
- Create: `src/lib/billing.ts`, `src/lib/billing.test.mjs`, `src/pages/restaurant/Plan.tsx`, `src/components/BillingBanner.tsx`, `src/test/billing.spec.tsx`
- Modify: `src/App.tsx` (rota `/restaurant/plano`), `src/layouts/RestaurantLayout.tsx` (item "Plano" com ícone `CreditCard`; `<BillingBanner/>` acima do `<Outlet/>`), `src/lib/errors.ts` (`subscription_blocked`, `staff_limit`), `src/pages/restaurant/Settings.tsx` (link para Plano).

**Interfaces — Produces (`src/lib/billing.ts`):**
- `type Sub = { plan: "essencial"|"pro"; plan_name: string; price_cents: number; state: "trialing"|"active"|"past_due"|"blocked"; trial_ends_at: string|null; paid_until: string|null; has_subscription: boolean; is_owner: boolean }`
- `daysLeft(iso: string | null, now?: Date): number` (arredonda para cima, mínimo 0).
- `bannerFor(s: Sub, now?: Date): { tone: "info"|"warn"|"error"; text: string } | null` — trialing com ≤ 3 dias ⇒ info "Seu teste grátis termina em N dias."; past_due ⇒ warn "Pagamento em atraso. Regularize em até N dias para não bloquear o painel."; blocked ⇒ error "Painel bloqueado: escolha um plano para voltar a gerar QR e enviar campanhas. Seus clientes continuam com os selos."; demais ⇒ null.
- `formatPrice(cents: number): string` ⇒ "R$ 79,00".

- [ ] **Step 1:** testes `billing.test.mjs` para `daysLeft`, `bannerFor` (cada estado, 4 dias de teste ⇒ null), `formatPrice`.
- [ ] **Step 2:** implementar `billing.ts`; passa.
- [ ] **Step 3:** `Plan.tsx`: lê `rpc("my_subscription")` e `plans`; mostra situação, dois cartões de plano com preço e o que inclui (textos do spec), campo CPF/CNPJ + "Assinar" (dono e sem assinatura), "Trocar para …" e "Cancelar assinatura" (dono com assinatura); gerente vê aviso "Só o dono gerencia o plano."; ao assinar abre `invoice_url` em nova aba.
- [ ] **Step 4:** `billing.spec.tsx`: estado blocked mostra a faixa de erro; gerente (`is_owner: false`) não vê botão Assinar.
- [ ] **Step 5:** `npm test` e `npm run build` passam; commit.

### Task 6: Lembrete de fim de teste no `daily-jobs` + README

**Files:** Modify `supabase/functions/daily-jobs/index.ts`, `README.md`

- [ ] **Step 1:** depois das automações, `rpc("trial_reminders", args)`; para cada item, e-mail ao dono (via `auth.admin.getUserById`) com `campaignHtml("Stamply", "Seu teste termina em breve", "...", appUrl + "/restaurant/plano")` se Resend configurado; incluir `trial_reminders` no JSON de resposta.
- [ ] **Step 2:** README: seção "Cobrança (Asaas)" — criar conta sandbox, `supabase secrets set ASAAS_API_KEY=... ASAAS_WEBHOOK_TOKEN=... ASAAS_ENV=sandbox`, cadastrar webhook `https://<projeto>.functions.supabase.co/asaas-webhook` com o token e os eventos PAYMENT_RECEIVED, PAYMENT_CONFIRMED, SUBSCRIPTION_DELETED; trocar para production depois.
- [ ] **Step 3:** `npm test`, `npm run build`; commit.
