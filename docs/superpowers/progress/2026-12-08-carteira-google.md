# Progresso — cartão no Google Wallet
Plano: docs/superpowers/plans/2026-12-08-carteira-google.md

- Ruling: sem "QR do cliente"; o código do cartão abre /app/loja/<slug> — o Stamply não tem QR fixo de cliente — custo se errado: trocar o valor do barcode.
- Ruling: link usa o slug da loja (rota real é /app/loja/:slug), não o id — o plano dizia id, mas a rota não aceita id — custo se errado: link quebrado, 1 linha.
- Ruling: sem logo da loja, a classe usa /icons/icon-512.png — o Google exige programLogo — custo se errado: classe recusada pelo Google.
- Ruling: meta do cartão = próximo prêmio > maior liberado > cartela (walletGoal), igual à tela de selo — consistência — custo se errado: número diferente do app.
- Task 1: complete (walletRules, 6/6 testes)
- Task 2: complete (googleJwt, 2/2 testes)
- Task 3: SQL escrito em supabase/migrations/20261208200000_stamply_wallet_google.sql — NÃO aplicado, aguarda aprovação
- Ruling: coluna restaurant_id (não store_id) — o banco chama loja de restaurants — custo se errado: nenhum
- Task 4: complete (parseWalletInput 7/7; função wallet-google escrita, não publicada)
- Ruling: rewards ativos filtrados por estoque (igual send-push) — prêmio esgotado não aparece como próximo — custo se errado: texto do prêmio diferente do app
- Ruling: sync faz PATCH só de selos e prêmio; 404 do Google (cartão não confirmado) não é erro — falha da carteira nunca bloqueia selo — custo se errado: cartão desatualizado até o próximo selo
- Ruling: botão só aparece com VITE_GOOGLE_WALLET=1 (além de sumir em 503) — evita uma chamada à função a cada visita de loja só para descobrir se está configurado — custo se errado: esquecer de ligar a variável e o botão não aparecer.
- Ruling: botão preto com ícone de carteira e texto, não o selo oficial em imagem — sem arquivo oficial no repo; trocar pelo selo do Google antes de pedir publicação ao Google — custo se errado: Google pede ajuste na revisão.
- Ruling: sem screenshot nesta etapa — o botão fica escondido até a variável existir; coberto por testes — custo se errado: ajuste visual depois.
- Task 5: complete (wallet.spec 4/4; npm test 208 + 76; tsc e vite build ok)
- Final review: self-review (sem subagente; o usuário não pediu)
- Task 6: complete (passo a passo em docs/superpowers/progress/2026-12-08-configurar-wallet-email.md)
