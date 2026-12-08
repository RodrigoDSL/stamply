# Bug: trocar de aba e voltar reinicia a tela (2026-12-08)

## Investigação (nesta ordem)
1. **Reload forçado:** nenhum `location.reload/href/assign` em visibilitychange, focus ou pageshow. O único reload é o
   botão manual do ErrorBoundary. O PWA usa `registerType: "autoUpdate"` sem `virtual:pwa-register`, então não há
   reload automático em nova versão. Descartado.
2. **Autenticação: CAUSA.** `@supabase/auth-js` 2.120.0 (`GoTrueClient._onVisibilityChanged` → `_recoverAndRefresh`)
   emite **`SIGNED_IN`** toda vez que a aba volta a ficar visível com sessão válida. `AuthProvider` trata `SIGNED_IN` como
   login novo: `setLoading(true)` e recarrega papel/perfil. `RequireRole` vê `loading` e troca a área inteira por
   `<FullScreenLoader />`, desmontando a tela e todo o estado (texto digitado, rolagem, aba). Ao terminar, monta tudo de novo do zero.
3. **Refetch ao focar:** não há React Query nem refetch ao focar; `useLoad` só recarrega quando as dependências mudam
   (`user.id` não muda). Descartado.
4. **Rotas e chaves:** nenhuma `key` ligada à rota/foco; o redirect do `RequireRole` não roda porque `user` e papel
   continuam iguais. A desmontagem vem do ponto 2.

## Reprodução
- Automatizada: `src/test/tabReturn.spec.tsx` simula o `SIGNED_IN` que a biblioteca emite ao voltar; o campo digitado
  some (falha: "expected null to be <input>").
- Manual em `npm run dev`: não feita. O app local aponta para o Supabase de produção; reproduzir exigiria entrar com uma
  conta real. Fica para depois da correção, com o ok do usuário.

## Rulings
- Ruling: a causa é o `SIGNED_IN` repetido ao voltar para a aba, que o AuthProvider trata como login novo e liga o
  carregamento de tela cheia — a biblioteca faz isso por design e o código confirma o caminho até o desmonte — se
  errado, a correção não resolve e o bug segue igual (o teste e a checagem manual mostram).
- Ruling: corrigir no AuthProvider: só ligar `loading` e recarregar papel/perfil quando o **usuário muda** (entrou outra
  pessoa, saiu ou primeiro login); `SIGNED_IN` do mesmo usuário e `TOKEN_REFRESHED` só atualizam a sessão em silêncio
  — é a menor mudança na origem, sem trocar a arquitetura — se errado, um login real de outra conta sem recarregar
  papel deixaria permissões velhas (coberto por teste de troca de usuário).
- Ruling: `USER_UPDATED` (troca de nome/e-mail) recarrega o perfil **sem** tela de carregamento — o perfil muda, mas
  a tela não deve sumir — se errado, dados de perfil ficam velhos até recarregar a página.
- Ruling: rascunhos em `sessionStorage` com chave por tela, restaurados ao montar e limpos ao enviar com sucesso,
  como proteção extra — pedido do usuário; cobre também recarga real pelo navegador (ex.: celular que descarta a aba)
  — se errado, um rascunho antigo poderia reaparecer; o sessionStorage morre ao fechar a aba, o que limita o dano.

## Correção (aprovada e publicada a pedido do usuário)
- `AuthProvider`: guarda a conta já carregada. `SIGNED_OUT` ou `SIGNED_IN` de **outra** conta → carregador e recarga de
  papel/perfil (como antes). `SIGNED_IN` da mesma conta e `TOKEN_REFRESHED` → só a sessão, em silêncio. `USER_UPDATED`
  → recarrega o perfil em segundo plano, sem carregador.
- Rascunhos (`src/lib/draft.ts` + `useDraft`), em sessionStorage, chave por tela: busca do Descobrir
  (`descobrir-busca`), busca de Clientes (`clientes-busca`), campanha/mensagem (`campanha`), cartela de campanha
  (`cartela`), recompensa (`recompensa`). Fechar o formulário ou salvar com sucesso apaga o rascunho.
- Ruling: fechar o formulário de propósito também apaga o rascunho — quem fecha está desistindo; manter faria o texto
  reaparecer quando a pessoa abre outro item — se errado, quem fechar sem querer perde o texto (o mesmo de antes).

## Testes
- `tabReturn.spec.tsx`: antes da correção falhou ("expected null to be <input>"); depois passa. Caso novo: outra conta
  entrando ainda mostra o carregador e recarrega. `draft.test.mjs` (escrito antes, viu falhar) e rascunho da busca
  restaurado ao remontar em `discover.spec.tsx`.
- Total: 198 de lógica, 72 de tela; build ok. Teste manual com conta real: pendente, com o usuário.
