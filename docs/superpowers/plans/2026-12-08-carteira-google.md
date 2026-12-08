# Cartão no Google Wallet — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cliente salva o cartão de uma loja no Google Wallet e vê os selos atualizados.
**Architecture:** Edge function `wallet-google` (Deno) monta o Loyalty Class/Object, assina o JWT "Save to Google Wallet" com a conta de serviço e devolve a URL; `daily`-independente, a mesma função tem ação `sync` chamada pelo app após selo/resgate (PATCH no objeto). Regras puras em `_shared/walletRules.ts`, testadas com node --test.
**Tech Stack:** Deno edge functions, Web Crypto (RS256), Google Wallet REST API, React.
**Spec:** docs/superpowers/specs/2026-12-08-carteira-google-design.md

## Global Constraints
- Secrets lidos só por nome: `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON`. Nunca ler/mostrar valores.
- Sem db push, functions deploy ou secrets set por Claude. Migração: mostrar SQL e parar.
- Falha no Google nunca bloqueia selo/resgate (sync é "fire and forget").
- Ruling para cada decisão em `docs/superpowers/progress/2026-12-08-carteira-google.md`.
- Teste antes do código; rodar local e mostrar antes de publicar.

## Ruling já tomada (desvio do spec)
- Ruling: o cartão NÃO mostra "QR do cliente" — o Stamply não tem QR fixo de cliente (o cliente escaneia o QR de venda; o QR de resgate vale 15 min). O código de barras do cartão vira um link para a página da loja no app (`/app/loja/<id>`) — motivo: um QR fixo para o caixa não funcionaria no fluxo atual — custo se errado: trocar o conteúdo do barcode, 1 linha.

## Review Focus
1. Cliente sem selos na loja → cartão "0 de N", sem erro.
2. Loja sem recompensa ativa → meta usa `scanGoal` (fallback da cartela), texto "Sem prêmio ativo".
3. Secrets ausentes → função responde 503 com mensagem clara; botão some no app.
4. Clicar "Adicionar" duas vezes → mesmo object id (`<issuer>.<customer>-<store>`), sem duplicar.
5. Nome de loja com acento/emoji → aparece correto no cartão (UTF-8 no JWT base64url).

---

### Task 1: Regras puras do cartão
**Files:** Create `supabase/functions/_shared/walletRules.ts`, `walletRules.test.mjs`
**Interfaces — Produces:**
- `objectId(issuer: string, customerId: string, storeId: string): string` → `${issuer}.${customerId}-${storeId}` só com `[A-Za-z0-9._-]`.
- `classId(issuer: string, storeId: string): string` → `${issuer}.loja-${storeId}`.
- `buildLoyaltyObject(p:{issuer,customerId,store:{id,name,logo_url|null},balance,goal,nextRewardName|null,appUrl}): object` — `loyaltyPoints.balance.string = "X de Y selos"`, `textModulesData` com próximo prêmio ou "Sem prêmio ativo", `barcode {type:"QR_CODE", value: appUrl+"/app/loja/"+store.id}`, `state:"ACTIVE"`.
- `buildLoyaltyClass(p:{issuer,store}): object` — `programName: store.name`, `issuerName:"Stamply"`, `hexBackgroundColor:"#1F2A44"`, `reviewStatus:"UNDER_REVIEW"`, logo se houver.
- `saveJwtClaims(saEmail, origin, cls, obj, nowSec): object` — `{iss, aud:"google", typ:"savetowallet", iat, origins:[origin], payload:{loyaltyClasses:[cls], loyaltyObjects:[obj]}}`.
- [ ] Testes: ids (incl. caracteres inválidos removidos), balance "0 de 10", "Sem prêmio ativo", barcode com link, nome "Café ☕ São" preservado, claims com aud/typ.
- [ ] Rodar `node --test supabase/functions/_shared/walletRules.test.mjs` → FAIL; implementar; → PASS; commit.

### Task 2: Assinatura RS256
**Files:** Create `_shared/googleJwt.ts`, `googleJwt.test.mjs`
**Produces:** `signRs256(claims: object, pemPrivateKey: string): Promise<string>` (Web Crypto, base64url UTF-8); `accessToken(sa:{client_email,private_key}): Promise<string>` (OAuth JWT-bearer, scope `https://www.googleapis.com/auth/wallet_object.issuer`).
- [ ] Teste com chave RSA gerada no próprio teste (`crypto.subtle.generateKey`): assinatura verifica com a pública; header `{"alg":"RS256","typ":"JWT"}`; payload com acento decodifica igual.
- [ ] FAIL → implementar → PASS → commit.

### Task 3: Migração (PARAR para aprovação)
**Files:** Create `supabase/migrations/20261208200000_stamply_wallet_google.sql`
- Tabela `wallet_passes(customer_id uuid, store_id uuid, provider text check (provider in ('google','apple')), object_id text, created_at timestamptz default now(), primary key(customer_id,store_id,provider))`, RLS: cliente lê só as suas; escrita só service role.
- [ ] Mostrar SQL ao usuário e parar. Não rodar db push.

### Task 4: Edge function `wallet-google`
**Files:** Create `supabase/functions/wallet-google/index.ts`
**Consumes:** Task 1, Task 2, tabela da Task 3, RPC/consulta de saldo já usada por StorePage (mesmos campos de `scanGoal`).
- POST `{action:"save", store_id}` → autentica o usuário (JWT do Supabase), lê saldo/meta, upsert em `wallet_passes`, devolve `{url:"https://pay.google.com/gp/v/save/"+jwt}`.
- POST `{action:"sync", store_id}` → se existe linha em `wallet_passes`, PUT/PATCH `walletobjects/v1/loyaltyObject/{id}` com o objeto novo; senão 204.
- Sem secrets → 503 `{error:"wallet_indisponivel"}`.
- [ ] Teste de regras de entrada no estilo de `pushInput.test.mjs` (action inválida → 400, sem store_id → 400). FAIL → implementar → PASS → commit.

### Task 5: Botão no app + sync
**Files:** Create `src/lib/wallet.ts`, `src/components/GoogleWalletButton.tsx`; Modify `src/pages/customer/StorePage.tsx`, `src/pages/customer/Scan.tsx`, `src/pages/customer/RedeemScreen.tsx`; Test `src/test/wallet.spec.tsx`
**Produces:** `saveToGoogleWallet(storeId): Promise<string|null>`; `syncWallet(storeId): void` (catch silencioso).
- Botão "Adicionar ao Google Wallet" (selo oficial do Google, preto) na StorePage; some se a função responder 503; abre a URL.
- Após selo bem-sucedido (Scan) e resgate confirmado (RedeemScreen) chamar `syncWallet`.
- [ ] Testes: botão chama a função e abre a URL; 503 esconde o botão; erro de sync não muda a tela de sucesso. FAIL → implementar → PASS.
- [ ] `npm test` e `npx vite build` passam; screenshot 375px claro/escuro da StorePage; commit.

### Task 6: Instruções para o usuário
- [x] Passo a passo (sem valores): criar emissor no Pay & Wallet Console, conta de serviço no Google Cloud com acesso ao emissor, `supabase secrets set` dos dois nomes, `functions deploy wallet-google`, aplicar migração. Registrar Rulings no progresso.
