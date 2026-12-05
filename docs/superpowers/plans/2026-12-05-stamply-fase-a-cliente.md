# Stamply Fase A (cliente) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (ou subagent-driven-development) para implementar task a task. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Goal:** Dar ao cliente busca com filtros, status "aberto agora", push no celular, histórico com fotos e instalação como app, e tornar o programa de selos da marca (compartilhado entre unidades).

**Architecture:** Estrutura de marca no banco (`brands`, com `brand_id` em `restaurants` e `loyalty_programs`), de modo que unidades da mesma marca usam o mesmo programa e o mesmo saldo. Lógica de horário e filtros em funções puras (`src/lib/`), testadas com `node --test`. Push via Web Push, com envio por Edge Function `send-push` disparada pelo app após um resgate liberado.

**Tech Stack:** Vite + React + TypeScript + Tailwind, Supabase (Postgres, RLS, Edge Functions, secrets), vite-plugin-pwa, Web Push (VAPID).

**Spec:** `docs/superpowers/specs/2026-12-05-stamply-grupos-3-4-design.md` (seções 5 e 7, C3 e Fase A).

## Global Constraints

- Nenhuma dependência nova no `package.json`: instalação de pacotes está desligada nesta conta. Testes das funções puras usam `node --test` com `--experimental-strip-types` (Node 22.6+; confirmar com `node -v` antes da Task 3).
- Fuso padrão: `America/Sao_Paulo` (campo `restaurants.timezone` já existe).
- Limite de push: no máximo 1 por cliente por restaurante por dia.
- Chaves VAPID e de service role só em secrets do Supabase, nunca em `VITE_*`.
- Workspace não é repositório git: os passos de "checkpoint" substituem commits. Se o projeto for para o GitHub, cada task vira um commit.

## Review Focus

1. **Horário que cruza a meia-noite** (ex.: `18:00–02:00`): deve aparecer aberto às 23h e às 01h, e fechado às 03h.
2. **Dia sem horário cadastrado**: loja deve aparecer como "fechado hoje", nunca como aberta.
3. **Fuso do aparelho diferente do fuso da loja**: "aberto agora" usa o fuso da loja.
4. **Assinatura de push expirada** (resposta 404/410 do serviço de push): deve ser removida sem derrubar o envio para os demais clientes.
5. **Permissão de notificação negada ou iPhone sem app instalado**: o app não pode travar nem pedir permissão em loop; deve mostrar o convite de instalação.

Cada item tem teste na task dona do código (Tasks 3, 4, 7 e 8).

---

### Task 1: Migração da estrutura de marca, horário e push

**Files:**
- Create: `supabase/migrations/20261205160000_stamply_fase_a.sql`
- Modify: `supabase/tests/01_business_rules.sql` (novos casos ao final)

**Interfaces:**
- Consumes: tabelas `restaurants`, `loyalty_programs`, `profiles` e funções `has_role`, `my_restaurant_id` da migração inicial.
- Produces: `public.brands (id uuid pk, name text, created_at)`; `restaurants.brand_id uuid not null`; `loyalty_programs.brand_id uuid not null`; `restaurants.opening_schedule jsonb`; `public.push_subscriptions (id, customer_id, endpoint unique, p256dh, auth, created_at, last_used_at)`.

- [ ] **Step 1: Escrever os casos de teste que falham**

Em `supabase/tests/01_business_rules.sql`, adicionar:

```sql
-- Marca: uma loja nova sempre nasce com marca
select 'restaurante sem marca' as caso,
       (select count(*) from public.restaurants where brand_id is null) = 0 as ok;

-- Marca: unidades da mesma marca apontam para o mesmo programa
select 'cada marca tem no máximo um programa' as caso,
       not exists (select 1 from public.loyalty_programs
                   group by brand_id having count(*) > 1) as ok;

-- Push: assinatura é única por endpoint
select 'endpoint de push é único' as caso,
       exists (select 1 from pg_indexes
               where tablename = 'push_subscriptions' and indexdef ilike '%unique%endpoint%') as ok;
```

- [ ] **Step 2: Rodar a suíte e confirmar a falha**

Run: `npm run test:db`
Expected: os casos novos aparecem como FAIL (tabelas e colunas ainda não existem).

- [ ] **Step 3: Criar a migração**

No arquivo da migração, nesta ordem:
1. `create table public.brands`.
2. `alter table public.restaurants add column brand_id uuid references public.brands (id)`.
3. Backfill: uma marca por restaurante existente (`brands.name` = `restaurants.name`), e `restaurants.brand_id` preenchido.
4. `alter table public.loyalty_programs add column brand_id uuid references public.brands (id)`. Backfill a partir do restaurante de cada programa.
5. `alter ... set not null` em `restaurants.brand_id` e `loyalty_programs.brand_id`.
6. `alter table public.restaurants add column opening_schedule jsonb`. Formato: `{"mon":{"open":"08:00","close":"20:00"} | null, "tue": ..., "sun": ...}`, com chaves `sun, mon, tue, wed, thu, fri, sat`.
7. `create table public.push_subscriptions` com RLS: cliente lê e grava só as próprias linhas (`customer_id = auth.uid()`). Sem acesso para `anon`.
8. Grants por coluna para `restaurants.opening_schedule` (update, mesmo padrão de `cover_url`/`logo_url`).
9. `notify pgrst, 'reload schema';` no fim.

- [ ] **Step 4: Aplicar no projeto de teste e rodar a suíte**

Run: `npm run test:db`
Expected: todos os casos passam, incluindo os antigos.

- [ ] **Checkpoint:** a suíte inteira passa. Só então seguir para a Task 2.

---

### Task 2: Saldo e programa por marca nas funções

**Files:**
- Modify: `supabase/migrations/20261205160000_stamply_fase_a.sql` (acrescentar `create or replace function` das funções afetadas)
- Modify: `supabase/tests/01_business_rules.sql` (casos de duas unidades)

**Interfaces:**
- Consumes: Task 1 (`brand_id`).
- Produces: `claim_sale_qr(p_code text)` e `confirm_redemption(p_code text)` resolvem o programa pela marca do restaurante que está operando, não pelo `restaurant_id` isolado. Assinaturas inalteradas.

- [ ] **Step 1: Escrever o caso que falha**

```sql
-- Duas unidades da mesma marca: selo dado na unidade A conta na unidade B
select 'selo de uma unidade vale na outra' as caso,
       (select balance from public.stamp_balances
         where customer_id = :cliente and program_id = :programa_marca) = :esperado as ok;
```

Antes do teste, o cenário cria duas lojas na mesma marca, um cliente e uma venda em cada loja. O resultado esperado é a soma das duas vendas; o executor copia os valores para o caso no lugar dos placeholders.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm run test:db`
Expected: FAIL, porque o programa ainda é resolvido pelo restaurante.

- [ ] **Step 3: Ajustar as funções**

Em `claim_sale_qr` e `confirm_redemption`, trocar a busca do programa `where restaurant_id = v_rid` por `where brand_id = (select brand_id from public.restaurants where id = v_rid)`. Em `get_restaurant_stats`, contar clientes pela marca, para que cada unidade veja o total da marca em "clientes", e marcar a fonte como `marca` no retorno.

- [ ] **Step 4: Rodar a suíte**

Run: `npm run test:db`
Expected: PASS, inclusive os casos de concorrência (`bash supabase/tests/02_concurrency.sh`).

- [ ] **Checkpoint:** suíte e concorrência passando.

---

### Task 3: Função pura de "aberto agora"

**Files:**
- Create: `src/lib/openStatus.ts`
- Create: `src/lib/openStatus.test.mjs`

**Interfaces:**
- Produces: `type OpeningSchedule = Partial<Record<"sun"|"mon"|"tue"|"wed"|"thu"|"fri"|"sat", {open: string; close: string} | null>>`; `openStatus(schedule: OpeningSchedule | null, now: Date, timeZone: string): {open: boolean; label: string}`.

- [ ] **Step 1: Escrever os testes que falham**

`src/lib/openStatus.test.mjs` com `node:test` e `assert`, importando `./openStatus.ts`. Casos obrigatórios (Review Focus 1, 2 e 3):
- `18:00–02:00`, às 23:00 de segunda: `open: true`.
- `18:00–02:00`, às 01:00 de terça (vindo de segunda): `open: true`.
- `18:00–02:00`, às 03:00 de terça: `open: false`.
- Dia sem horário (`null`): `open: false`, label "Fechado hoje".
- Schedule `null` (loja sem horário cadastrado): `open: false`, label "Horário não informado".
- Mesmo instante, fuso `America/Sao_Paulo` vs `Europe/Lisbon`: resultado é o da loja (usar o fuso informado).

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --experimental-strip-types --test src/lib/openStatus.test.mjs`
Expected: FAIL, arquivo `openStatus.ts` ainda não existe.

- [ ] **Step 3: Implementar**

Usar `Intl.DateTimeFormat` com `timeZone` para obter dia da semana, hora e minuto no fuso da loja. Ao cruzar a meia-noite, considerar o turno do dia anterior: se `close < open`, a loja está aberta quando `now >= open` do dia, ou quando `now < close` com o turno do dia anterior.

- [ ] **Step 4: Rodar e ver passar**

Run: `node --experimental-strip-types --test src/lib/openStatus.test.mjs`
Expected: PASS em todos os casos.

- [ ] **Checkpoint:** testes da função passando; `npx tsc --noEmit` sem erros.

---

### Task 4: Filtros e ordenação da descoberta

**Files:**
- Create: `src/lib/discoverFilters.ts`
- Create: `src/lib/discoverFilters.test.mjs`
- Modify: `src/pages/customer/Discover.tsx`

**Interfaces:**
- Consumes: `openStatus` (Task 3).
- Produces: `type DiscoverFilters = {openNow: boolean; category: string | null; withReward: boolean; maxKm: number | null}`; `filterAndSort(stores: StoreCard[], f: DiscoverFilters, now: Date): StoreCard[]`. `StoreCard` tem `{id, name, category, schedule, distanceKm: number | null, availableRewards: number}`.

- [ ] **Step 1: Testes que falham**

Casos: filtro "aberto agora" esconde loja fechada; "com prêmio" só mantém `availableRewards > 0`; ordenação com prêmio disponível primeiro, depois distância crescente, lojas sem distância no fim; `maxKm` ignora lojas sem distância (não some com elas quando o filtro de distância não está ativo).

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --experimental-strip-types --test src/lib/discoverFilters.test.mjs`
Expected: FAIL.

- [ ] **Step 3: Implementar a função e ligar na página**

`Discover.tsx` mantém o cabeçalho, busca e categorias existentes; adiciona chips "Aberto agora", "Com prêmio" e seletor de distância (1, 3, 5 km, ativo só quando a localização já estiver disponível). Usa `filterAndSort` no lugar da lógica atual.

- [ ] **Step 4: Testes e build**

Run: `node --experimental-strip-types --test src/lib/discoverFilters.test.mjs && npm run build`
Expected: testes PASS, build sem erros.

- [ ] **Checkpoint:** filtros funcionando em `npm run dev`.

---

### Task 5: Horário na página da loja e no painel

**Files:**
- Modify: `src/lib/types.ts` (campo `opening_schedule` em `Restaurant`)
- Modify: `src/pages/customer/StorePage.tsx` (badge "Aberto agora"/"Fechado" e lista da semana)
- Modify: `src/pages/restaurant/Settings.tsx` (editor de horário: sete linhas, cada uma com abrir/fechar ou "Fechado")

**Interfaces:**
- Consumes: `openStatus` (Task 3), coluna da Task 1.

- [ ] **Step 1: Verificar tipos**

Run: `npx tsc --noEmit`
Expected: erro apontando que `opening_schedule` não existe no tipo, antes da alteração.

- [ ] **Step 2: Implementar**

Adicionar o campo em `types.ts`. Na `StorePage`, usar `openStatus(schedule, new Date(), restaurant.timezone)` para o badge. No `Settings`, salvar `opening_schedule` pelo mesmo `update` que já existe. O campo de texto livre `opening_hours` continua como rótulo, preenchido automaticamente a partir do editor.

- [ ] **Step 3: Verificação**

Run: `npx tsc --noEmit && npm run build`
Expected: sem erros.
Manual: cadastrar horário `18:00–02:00` na segunda, abrir a loja às 23h de segunda e conferir o badge.

- [ ] **Checkpoint:** horário salvo no painel aparece na loja.

---

### Task 6: Histórico com fotos

**Files:**
- Modify: `src/lib/customerData.ts` (incluir `image_url` da recompensa e `cover_url` da loja nas consultas do histórico)
- Modify: `src/pages/customer/History.tsx` (foto da recompensa resgatada e miniatura da loja)

**Interfaces:**
- Consumes: colunas `rewards.image_url` e `restaurants.cover_url` (já existem).

- [ ] **Step 1: Verificar a consulta atual**

Run: `npx tsc --noEmit`
Expected: sem erros antes da mudança.

- [ ] **Step 2: Implementar**

Usar o componente `Photo` existente (com fallback de cor da marca) em cada linha de resgate. Sem foto por selo (decisão do desenho, seção 5 A4).

- [ ] **Step 3: Verificação**

Run: `npm run build`
Manual: resgatar um prêmio com foto e conferir que o histórico mostra a foto; prêmio sem foto mostra o fallback.

- [ ] **Checkpoint:** histórico mostra fotos e fallback.

---

### Task 7: Push no celular (Web Push)

**Files:**
- Create: `src/lib/push.ts` (pedido de permissão, assinatura, salvar em `push_subscriptions`)
- Create: `src/components/PushPrompt.tsx` (convite contextual, mostrado após o primeiro selo)
- Create: `public/sw-push.js` (handler de `push` e `notificationclick`, carregado no service worker do vite-plugin-pwa via `importScripts`; aceito no lugar de `src/sw-push.ts` + `injectManifest`)
- Create: `supabase/functions/send-push/index.ts`
- Modify: `vite.config.ts` (`workbox.importScripts: ["sw-push.js"]`, mantendo `generateSW`)
- Modify: `src/pages/customer/Scan.tsx` (chamar `send-push` quando o resgate fica disponível)

**Interfaces:**
- Produces: `subscribeToPush(customerId: string): Promise<"subscribed" | "denied" | "unsupported">`; Edge Function `POST /send-push` com body `{customer_id, restaurant_id, title, body, url}`; resposta `{sent: number, removed: number}`.
- Consumes: tabela `push_subscriptions` (Task 1), secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

- [ ] **Step 1: Gerar chaves VAPID e guardar em secrets**

Gerar o par de chaves com a ferramenta do próprio Node (`crypto.generateKeyPairSync('ec', {namedCurve:'P-256'})`, exportado em base64url) e cadastrar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (`mailto:` do Stamply) com `supabase secrets set`. Só a chave pública vai para `VITE_VAPID_PUBLIC_KEY`.

- [ ] **Step 2: Teste da regra de frequência**

Caso obrigatório (Review Focus 4 e regra de 1 por dia): dois envios no mesmo dia para o mesmo cliente e restaurante resultam em um só envio. Para isso, `send-push` consulta `notifications` do dia antes de enviar.

- [ ] **Step 3: Implementar**

`send-push`: valida que quem chama é o restaurante do cliente ou o próprio sistema (JWT do usuário com papel `restaurant` ligado ao restaurante); aplica o limite diário; grava a linha em `notifications` (que aparece em Avisos); envia para cada assinatura; remove assinaturas que voltarem 404 ou 410 e conta em `removed`.

`Scan.tsx`: após `claim_sale_qr` indicar que um prêmio ficou disponível, chamar `send-push`.

- [ ] **Step 4: Testar o envio**

Run: `npm run build`
Manual: no Chrome do computador, aceitar a permissão, ganhar um selo que libera prêmio e confirmar a notificação. No iPhone, testar só depois de instalar o app na tela inicial.

- [ ] **Checkpoint:** notificação chega no Chrome; assinatura inválida é removida sem erro.

---

### Task 8: Instalação como app

**Files:**
- Modify: `src/components/InstallApp.tsx`

**Interfaces:**
- Consumes: `PushPrompt` (Task 7) para ordenar os convites.

- [ ] **Step 1: Teste manual que falha hoje**

Abrir o app no Chrome, sem instalação: o convite deve aparecer só após o primeiro selo e nunca mais de uma vez por semana se recusado. Hoje ele aparece sem essa regra.

- [ ] **Step 2: Implementar**

Capturar `beforeinstallprompt` (Android e Chrome) e mostrar o botão "Instalar". No iPhone (Safari, sem `beforeinstallprompt`), mostrar o passo a passo: Compartilhar > Adicionar à Tela de Início. Guardar a recusa em `localStorage` com a data; o convite só volta depois de 7 dias (Review Focus 5).

- [ ] **Step 3: Verificação**

Run: `npm run build`
Manual: conferir Chrome desktop (botão de instalar) e o texto de iPhone pelo modo de simulação do navegador.

- [ ] **Checkpoint:** convite aparece no momento certo e respeita a recusa.

---

### Task 9: Verificação final da Fase A

- [ ] **Step 1: Suíte de banco e concorrência**

Run: `npm run test:db && bash supabase/tests/02_concurrency.sh`
Expected: tudo PASS.

- [ ] **Step 2: Testes das funções puras**

Run: `node --experimental-strip-types --test src/lib/openStatus.test.mjs src/lib/discoverFilters.test.mjs`
Expected: PASS.

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: sem erros de tipo nem de build.

- [ ] **Step 4: Roteiro manual com duas unidades da mesma marca**

1. Cliente ganha selo na unidade A.
2. Mesmo cliente vê o saldo na unidade B.
3. Resgate na unidade B debita o mesmo saldo.
4. Loja com horário que cruza a meia-noite aparece aberta às 23h e fechada às 03h.
5. Notificação chega no Chrome, e a recusa de instalação não volta antes de 7 dias.

- [ ] **Checkpoint:** roteiro manual feito e resultados anotados no próprio plano.

---

## Resultados da Tarefa 9 (2026-12-05, máquina sem PostgreSQL)

- Step 1 (`npm run test:db` e concorrência): **não executado aqui** (sem `psql`). A Tarefa 2 foi verificada pelo usuário com o banco.
- Step 2 (funções puras): `node --experimental-strip-types --test src/lib/*.test.mjs supabase/functions/_shared/webpush.test.mjs` → 56/56 PASS.
- Step 3 (`npm run build`): sem erros.
- Step 4 (roteiro manual com duas unidades): **pendente**, depende de Supabase com as migrações, `.env`, deploy de `send-push` e chaves VAPID.
- Correção da revisão final: o app do cliente buscava o programa por `restaurant_id`; agora busca pela marca (`src/lib/brand.ts`), senão a unidade B não mostraria saldo (passo 2 do roteiro).
