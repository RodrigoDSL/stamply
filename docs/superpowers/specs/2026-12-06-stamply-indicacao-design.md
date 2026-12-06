# Stamply: indique um amigo (desenho)

Data: 2026-12-06. Aprovado por Rodrigo ("sim"). Frente 2 de 10.

## Intenção
Cliente indica um amigo para uma loja; quando o amigo ganha o primeiro selo de verdade nessa loja (QR de venda no caixa), os dois ganham selos bônus. Traz cliente novo sem custo de anúncio. Todos os planos.

## Metas / não-metas / anti-metas
- Metas: link de indicação por loja, bônus automático no primeiro selo real, configuração na tela de automações, contagem de clientes trazidos.
- Não-metas: ranking de indicadores, prêmios em dinheiro, indicação entre lojas diferentes.
- Anti-metas: bônus por conta falsa sem compra; funcionário/dono se beneficiando.

## Abordagens
1. **Link por loja + bônus no primeiro selo real (escolhida).**
2. Código único do Stamply sem loja: não ajuda a loja que paga.
3. Bônus no cadastro: fácil de fraudar.

## Regras
- Link: `/cadastro?ref=<código do cliente>&loja=<slug>`. O cadastro grava `ref_code` e `ref_store` nos metadados; um gatilho em `auth.users` registra a indicação pendente (só se o código existe, a loja existe e não é a própria pessoa).
- Bônus: gatilho depois de inserir em `stamp_movements` com `kind = 'earn'` e `sale_qr_id` preenchido. Se o cliente tem indicação pendente para a marca dessa loja, é o primeiro `earn` dele na marca, a loja ligou a indicação, nenhum dos dois é dono/funcionário ativo e quem indicou tem menos de 10 bônus no mês nessa loja: credita `referral_referrer_stamps` (padrão 2) a quem indicou e `referral_friend_stamps` (padrão 1) ao amigo, no mesmo programa, com movimento `referral` e aviso no app para os dois. Senão, a indicação vira `rejected` com o motivo.
- Cada amigo só gera bônus uma vez (uma indicação por amigo).
- Configuração: `restaurants.referral_enabled` (padrão desligado), `referral_referrer_stamps` e `referral_friend_stamps` (1 a 10).
- Contagem: `referral_stats(p_from, p_to)` → indicações recompensadas da loja no período; aparece na seção de automações e nos relatórios.

## Deixado ao construtor
Textos, ícones, onde exatamente fica o botão na página da loja.
