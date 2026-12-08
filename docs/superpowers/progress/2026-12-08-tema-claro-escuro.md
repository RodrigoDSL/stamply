# Área do cliente: modo claro/escuro e fim da faixa listrada (2026-12-08)

Mudança visual. Sem dados, migrações, variáveis de ambiente ou publicação.

- **Ruling 1:** cabeçalho em Azul Marinho com malha de pontos (opção A do usuário). Logo e saudação em branco (14,3:1).
  No escuro o cabeçalho usa #182136 (um tom acima do fundo #0D1322) e a malha clareia (B8C2D6 a 16%).
- **Ruling 2:** tokens com nome de função (opção 1): canvas, surface, subtle, fg, muted, line, accent, ok, bad, head
  (variáveis em `src/index.css`, ligadas no `tailwind.config.ts`). Valores do pedido; `subtle` (chips/campos) = #F2F4F8 / #2B3754.
- **Ruling 3:** o tema vale só na área do cliente (`/app`). O painel do lojista continua claro: a classe `.dark` só é
  posta no `<html>` nas rotas /app e sai ao deixar o layout do cliente. Componentes compartilhados usam os tokens, que no
  claro têm os mesmos valores de antes.
- **Ruling 4:** sem piscar: script curto no `index.html` aplica `.dark` antes da primeira pintura, com a mesma regra de
  `src/lib/theme.ts` (testada). "Seguir o celular" é o padrão e acompanha a troca do aparelho em tempo real.
- **Ruling 5:** escolha salva em `localStorage` (`stamply-theme`); se o navegador bloquear, vale só na sessão.
  A cor da barra do navegador (`theme-color`) vira #0D1322 no escuro.
- **Ruling 6:** contraste conferido (mínimo 4,5:1): texto 14,3–18,5; apoio 6,7–10,4; Azul Marinho sobre laranja 5,5.
  Dois ajustes só no escuro: verde de sucesso #34D399 (o #047857 dá 2,6 no card escuro) e texto laranja #FF7A00
  (o #B85600 fica abaixo de 4,5).
- **Ruling 7:** texto sobre laranja sempre Azul Marinho (botão principal, chips ativos, item ativo da barra, badge de avisos,
  Aparência). O botão principal é compartilhado: no painel do lojista ele também passa a ter texto Azul Marinho (antes branco, 2,6:1).
- **Ruling 8:** a faixa listrada (`.stripe-top`) foi removida de vez dos cards de prêmio e de loja e do CSS; o destaque
  que fica é a estrelinha laranja que já existia.
- **Ruling 9:** blocos "de destaque" que eram Azul Marinho fixo (resumo em Meus selos, cartão do Perfil, ordenação ativa,
  Escanear) usam o token `head`, para não sumirem sobre os cards escuros. A câmera do Escanear continua escura nos dois modos.
- **Ruling 10:** cores que são da loja (logo, foto, iniciais) e os círculos coloridos das categorias não mudam com o tema.
- **Ruling 11:** seção Aparência fica no Perfil, logo abaixo do cartão do cliente, com três opções em botões de rádio.
- **Ruling 12:** prints com dados de exemplo numa pré-visualização temporária (login e banco simulados), apagada depois.

Testes: `theme.test.mjs` e `appearance.spec.tsx` escritos antes do código e vistos falhando. Total: 195 de lógica e 69 de tela; build ok.
