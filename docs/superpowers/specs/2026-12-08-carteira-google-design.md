# Cartão no Google Wallet — design (aprovado 2026-12-08)

## Intenção
Cliente guarda o cartão de fidelidade de cada loja no Google Wallet, vê os selos sem abrir o app e mostra o QR no balcão. Apple Wallet fica para uma fase posterior, com a mesma base.

## Metas
- Um cartão (Loyalty Object) por cliente+loja: nome e logo da loja, "X de Y selos", próximo prêmio, QR do cliente.
- Botão "Adicionar ao Google Wallet" na tela da loja (área do cliente).
- Atualização automática após selo ou resgate (PATCH no objeto via API do Google).

## Fora do escopo
- Apple Wallet (fase 2). Notificações pela carteira. Endereço da loja no cartão.

## Anti-metas
- Nunca ler/mostrar chaves. Nada em produção sem ok. Falha no Google nunca pode impedir o selo/resgate.

## Restrições
- Usuário cria conta de emissor (Google Pay & Wallet Console) e conta de serviço; grava secrets ele mesmo (GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SA_JSON).
- Migração (tabela de cartões salvos) mostrada como SQL e aprovada antes.

## Abordagens
1. **Edge function assina JWT "Save to Google Wallet" + PATCH na atualização (escolhida)** — Google entrega a mudança ao celular; sem servidor de push próprio.
2. Cartão estático (sem atualização) — mais simples, mas não mostra selos atuais.
3. Serviço de terceiros (PassKit etc.) — custo mensal e dados de clientes fora.

## Decidido
Google primeiro; cartão que se atualiza; conteúdo acima; QR = mesmo payload do QR atual do cliente.

## Fica para o construtor
Nome da classe/objeto, formato do QR reaproveitado, onde disparar a atualização (função após selo/resgate), layout do botão seguindo as diretrizes de marca do Google.
