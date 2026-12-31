# Site de vendas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** `/` vende o Stamply para restaurantes, com telas reais, conta da mensalidade e login explicado.
**Architecture:** troca de rotas e de `SITES`; seções novas em `src/components/landing`; imagens geradas por script com API falsa.
**Tech Stack:** React, Tailwind, Vitest, node:test.
**Spec:** docs/superpowers/specs/2026-12-31-site-de-vendas-design.md

## Global Constraints
- Cores `brand`, `navy`, `ink`, branco. Nada inventado como prova social. Sem dependência nova. Sem mudança no banco.

## Review Focus
- App instalado aberto em `/`: vai para `/clientes`, não para o site de vendas.
- `/parceiros#planos` salvo ou impresso: mantém a âncora.
- Sem número de WhatsApp: nenhum botão quebrado.
- Margem ou gasto zerado: a conta não mostra Infinity/NaN.
- Preço que não chega do banco: a conta não mostra número errado.

### Task 1: Endereços
Files: `src/lib/site.ts`, `src/App.tsx`, `vite.config.ts`, `index.html`, `src/pages/customer/ProfilePage.tsx`; tests `src/lib/site.test.mjs`, `src/test/siteRoutes.spec.tsx`.
- [ ] Testes: `audienceOf("/")` = partner; `audienceOf("/clientes")` = customer; `/parceiros#planos` → `/#planos`; conta excluída → `/clientes`.
- [ ] Implementar e commitar.

### Task 2: Fotos das telas
Files: `scripts/fotos-do-site.mjs`, `public/site/{painel,caixa,cliente}.webp`, `public/site/capa.jpg` (1200×630).
- [ ] Rodar o script e conferir cada imagem.

### Task 3: Conta da mensalidade
Files: `src/lib/payback.ts` (`visitsToPay(priceCents: number, ticket: number, marginPct: number): number | null`), `src/lib/usePlans.ts`, `src/components/landing/PaybackCalc.tsx`.
- [ ] Testes: (7900,30,30) = 9; (14900,30,30) = 17; zero em qualquer valor = null.

### Task 4: Página de vendas
Files: `src/pages/PartnerLanding.tsx`, `src/components/landing/{ProductScenes,WhatsAppLink}.tsx`; test `src/test/landing.spec.tsx`.
- [ ] Testes: link para `/clientes` no topo; WhatsApp só com número; imagens com texto alternativo; conta presente.

### Task 5: Login da loja
Files: `src/components/auth/AuthShells.tsx`, `src/pages/auth/AuthPage.tsx`; test `src/test/authShells.spec.tsx`.
- [ ] Teste: no login aparecem Dono, Gerente e atendente, Balcão; no cadastro continua a vitrine com o nome digitado.

### Task 6: Verificação
- [ ] `npm test`, `npm run build`, fotos em 1366 px e 390 px.
