# Onboarding do restaurante: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar o dono que se cadastrou sozinho até o primeiro selo, mostrando o valor do Stamply no caminho.

**Architecture:** Uma função pura (`src/lib/onboarding.ts`) calcula o estado dos passos a partir dos dados da loja. Um assistente de 3 telas em `/restaurant/boas-vindas` e um quadro "Primeiros passos" no Dashboard consomem essa função. A descoberta do cliente passa a esconder lojas sem recompensa ativa (filtro de apresentação, sem mudança no banco).

**Tech Stack:** React + TypeScript + Vite, Supabase JS, testes com `node --experimental-strip-types --test`.

**Spec:** `docs/superpowers/specs/2026-12-05-stamply-onboarding-restaurante-design.md`

## Global Constraints

- Sem dependências novas.
- Sem chaves secretas em `VITE_*` nem no código.
- Sem migração de banco nesta frente.
- Não prometer reativação automática nem WhatsApp (Fase B). "Chamar de volta" = campanha de e-mail para inativos de 30 dias, que já existe.
- Reusar `StampGrid` e `src/components/ui.tsx`. Textos em português simples.
- Ao fim de cada tarefa: rodar todos os `src/lib/*.test.mjs` e `npm run build`, mostrar o resultado e esperar confirmação do usuário.

## Review Focus

1. Loja cujo programa só tem recompensas inativas (`is_active = false`): conta como "sem recompensa" (some da busca, assistente aparece). Teste na Task 1 e na Task 2.
2. Dono que pulou o assistente e recarrega o painel: não é redirecionado de novo. Teste na Task 1 (`shouldShowWizard` com `skipped = true`).
3. Loja com tudo pronto, exceto o primeiro selo: o quadro continua visível com "4 de 5". Teste na Task 1.
4. Cliente com link direto `/app/loja/:slug` de uma loja sem recompensa: a página abre normalmente (o filtro é só na lista da descoberta). Verificação manual na Task 2.
5. Endereço preenchido só com texto, sem coordenadas: conta como endereço feito (`address` ou `latitude`). Teste na Task 1.

---

### Task 1: Função pura do onboarding

**Files:**
- Create: `src/lib/onboarding.ts`
- Test: `src/lib/onboarding.test.mjs`

**Interfaces:**
- Produces:
  ```ts
  export type OnboardingInput = {
    activeRewards: number;          // recompensas com is_active no programa padrão
    hasCover: boolean;              // cover_url não vazio
    hasSchedule: boolean;           // opening_schedule não nulo
    hasAddress: boolean;            // address não vazio OU latitude não nula
    stampsGiven: number;            // stamp_movements kind = 'earn' da loja (count)
  };
  export type StepId = "reward" | "cover" | "schedule" | "address" | "firstStamp";
  export type Step = { id: StepId; done: boolean; title: string; why: string; to: string };
  export function onboardingSteps(i: OnboardingInput): Step[];   // sempre 5, nesta ordem
  export function shouldShowWizard(i: OnboardingInput, skipped: boolean): boolean; // activeRewards === 0 && !skipped
  export const WIZARD_SKIP_KEY = (restaurantId: string) => `stamply.onboarding.skip.${restaurantId}`;
  ```
  Textos e destinos (copiar exatamente):

  | id | title | why | to |
  |---|---|---|---|
  | reward | Primeira recompensa | Sem prêmio, sua loja não aparece para os clientes. | /restaurant/boas-vindas |
  | cover | Foto de capa | Lojas com foto chamam mais atenção na busca. | /restaurant/configuracoes |
  | schedule | Horário | Clientes filtram por "aberto agora". | /restaurant/configuracoes |
  | address | Endereço | Aparece para quem está perto. | /restaurant/configuracoes |
  | firstStamp | Primeiro selo | É aqui que o cliente começa a voltar. | /restaurant/qr-venda |

- [ ] **Step 1: Escrever os testes** em `src/lib/onboarding.test.mjs` (mesmo cabeçalho de `discoverFilters.test.mjs`):
  - `onboardingSteps` devolve 5 passos na ordem `reward, cover, schedule, address, firstStamp`.
  - loja nova (tudo zero/false): nenhum passo `done`; `shouldShowWizard(i, false) === true`.
  - `activeRewards: 0` com `skipped = true` → `shouldShowWizard === false`.
  - `activeRewards: 1` → passo `reward` done e `shouldShowWizard(i, false) === false`.
  - tudo pronto exceto `stampsGiven: 0` → 4 passos done, `firstStamp` não done.
  - `hasAddress` é um booleano já calculado: teste de `hasAddressOf({ address: "Rua X", latitude: null }) === true`, `hasAddressOf({ address: "  ", latitude: null }) === false`, `hasAddressOf({ address: null, latitude: -23.5 }) === true` (ver Step 3).
  - `WIZARD_SKIP_KEY("abc") === "stamply.onboarding.skip.abc"`.

- [ ] **Step 2: Rodar e ver falhar**
  Run: `node --experimental-strip-types --test src/lib/onboarding.test.mjs`
  Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar** `onboardingSteps`, `shouldShowWizard`, `WIZARD_SKIP_KEY` e o auxiliar `export function hasAddressOf(r: { address: string | null; latitude?: number | null }): boolean` em `src/lib/onboarding.ts`. Sem importar Supabase nem React.

- [ ] **Step 4: Rodar e ver passar**
  Run: `node --experimental-strip-types --test src/lib/onboarding.test.mjs`
  Expected: todos PASS.

- [ ] **Step 5: Testes gerais + build, commit**
  Run: `for f in src/lib/*.test.mjs; do node --experimental-strip-types --test "$f"; done` e `npm run build`.
  `git commit -m "Onboarding, Tarefa 1: função pura dos primeiros passos"`

### Task 2: Loja sem recompensa fora da descoberta

**Files:**
- Modify: `src/lib/discoverFilters.ts` (tipo `DiscoverItem` e `filterAndSort`)
- Modify: `src/pages/customer/Discover.tsx:~117` (preencher o novo campo)
- Test: `src/lib/discoverFilters.test.mjs`

**Interfaces:**
- Produces: `DiscoverItem` ganha `activeRewards: number` (total de recompensas ativas do programa, independente do saldo). `filterAndSort` sempre exclui itens com `activeRewards === 0`, em qualquer combinação de filtros.

- [ ] **Step 1: Teste** `"loja sem recompensa ativa nunca aparece"`: duas lojas, uma com `activeRewards: 0`; com todos os filtros desligados o resultado tem só a outra. Atualizar o construtor de itens dos testes existentes para incluir `activeRewards: 1` por padrão.
- [ ] **Step 2: Rodar e ver falhar** — `node --experimental-strip-types --test src/lib/discoverFilters.test.mjs`, novo teste FAIL.
- [ ] **Step 3: Implementar** o campo e o filtro (primeiro `.filter` da cadeia). Em `Discover.tsx`, preencher `activeRewards: s.rewards.length` (`loadStores` já só traz `is_active = true`).
- [ ] **Step 4: Rodar e ver passar** — todos PASS.
- [ ] **Step 5: Verificação manual** com `npm run dev`: abrir `/app/loja/<slug>` de uma loja sem recompensa; a página abre.
- [ ] **Step 6: Testes gerais + build, commit** — `"Onboarding, Tarefa 2: descoberta esconde loja sem recompensa"`

### Task 3: Assistente de boas-vindas

**Files:**
- Create: `src/pages/restaurant/Welcome.tsx`
- Modify: `src/App.tsx` (rota `/restaurant/boas-vindas` dentro de `RequireRole role="restaurant"`, **fora** do `RestaurantLayout`, tela cheia)
- Modify: `src/pages/auth/AuthPage.tsx:79` (após cadastro/login de restaurante, navegar para `/restaurant` em vez de `/restaurant/recompensas`; o Dashboard decide, Task 4)

**Interfaces:**
- Consumes: `WIZARD_SKIP_KEY` (Task 1); `loadProgram`, `loadRewards` de `@/lib/restaurantData`; `StampGrid({ total, filled })`; `useAuth().restaurant`.

Telas (estado local `step: 1 | 2 | 3`; "Pular por agora" visível em todas — grava `localStorage.setItem(WIZARD_SKIP_KEY(id), "1")` e navega para `/restaurant`):

1. **O que você ganha** — título "Com o Stamply:" e três linhas: "Seu cliente vê quanto falta para o prêmio."; "Você vê quem parou de voltar."; "Você chama de volta com uma campanha por e-mail." Botão "Começar".
2. **Sua primeira recompensa** — campos "Nome do prêmio" (obrigatório) e "Selos necessários" (inteiro 1–30, padrão = `program.stamps_required`). Prévia ao vivo: `StampGrid total={selos} filled={Math.min(3, selos)}` com o nome do prêmio abaixo, legenda "Assim o cliente vê seu cartão". Salvar = mesmo `insert` em `rewards` que `Rewards.tsx` faz (`restaurant_id`, `program_id`, `name`, `stamps_cost`, `sort_order`). Se já houver recompensa ativa, pular direto para a tela 3. Erro de rede: mensagem com `techError` e o botão continua ativo.
3. **Como usar no caixa** — três passos numerados: "O cliente pagou."; "Gere o QR de venda."; "Ele escaneia e ganha o selo." Botões "Testar agora" (`/restaurant/qr-venda`) e "Ir para o painel" (`/restaurant`).

- [ ] **Step 1:** Implementar `Welcome.tsx` e a rota.
- [ ] **Step 2:** Ajustar o redirecionamento do `AuthPage`.
- [ ] **Step 3: Verificação manual** (`npm run dev`): criar conta de restaurante nova → passa pelas 3 telas → recompensa aparece em Recompensas. Repetir com "Pular por agora" na tela 1.
- [ ] **Step 4: Testes gerais + build, commit** — `"Onboarding, Tarefa 3: assistente de boas-vindas"`

### Task 4: Quadro "Primeiros passos" e redirecionamento no painel

**Files:**
- Create: `src/components/FirstSteps.tsx`
- Modify: `src/pages/restaurant/Dashboard.tsx`

**Interfaces:**
- Consumes: `onboardingSteps`, `shouldShowWizard`, `hasAddressOf`, `WIZARD_SKIP_KEY` (Task 1).
- Produces: `FirstSteps({ steps }: { steps: Step[] })` — retorna `null` se todos `done`; senão mostra "N de 5" e a lista (feito = check; pendente = título, `why` e link para `to`).

- [ ] **Step 1:** No Dashboard, montar `OnboardingInput`: `activeRewards` = recompensas `is_active` de `loadRewards(program.id)`; `hasCover`/`hasSchedule`/`hasAddress` do `restaurant` de `useAuth()`; `stampsGiven` = `supabase.from("stamp_movements").select("id", { count: "exact", head: true }).eq("restaurant_id", id).eq("kind", "earn")`.
- [ ] **Step 2:** Se `shouldShowWizard(input, localStorage.getItem(WIZARD_SKIP_KEY(id)) === "1")`, `navigate("/restaurant/boas-vindas", { replace: true })`. Só decidir depois que os dados carregaram (nada de redirecionar durante o carregamento).
- [ ] **Step 3:** Renderizar `<FirstSteps steps={onboardingSteps(input)} />` no topo do Dashboard.
- [ ] **Step 4: Verificação manual:** conta nova pulando o assistente → painel mostra "0 de 5" e não redireciona ao recarregar; após criar recompensa, foto, horário, endereço → "4 de 5"; após gerar QR e escanear com conta de cliente → quadro some.
- [ ] **Step 5: Testes gerais + build, commit** — `"Onboarding, Tarefa 4: primeiros passos no painel"`

### Task 5: Verificação final

- [ ] Rodar todos os `src/lib/*.test.mjs` e `npm run build`.
- [ ] `npm run test:db` se houver PostgreSQL; senão avisar que foi pulado (esta frente não muda o banco).
- [ ] Conferir cada item da spec (seções 5.1–5.4) contra o que foi feito e listar diferenças para o usuário.
- [ ] Commit `"Onboarding, Tarefa 5: verificação final"` se houver ajustes.
