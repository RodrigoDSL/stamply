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
