# Stamply: cobrança e planos (desenho)

Data: 2026-12-06. Decisões delegadas por Rodrigo ("pode decidir"); tudo abaixo é escolha do Claude, revisável.

## Intenção
Restaurantes pagam assinatura mensal para usar o painel. É a frente 1 de 10 (ordem: cobrança, indicação, wallet, níveis, desafios, multi-unidade, antifraude, reconquista, página pública, CSV).

## Metas / não-metas / anti-metas
- Metas: teste grátis, dois planos, pagamento por Pix, boleto ou cartão recorrente, liberação automática ao pagar.
- Não-metas: nota fiscal automática, cupons de desconto, cobrança por uso.
- Anti-meta: **o cliente final nunca perde selos nem recompensas** por inadimplência da loja. Bloqueio só no painel do restaurante.

## Abordagens consideradas
1. **Asaas (escolhida)**: assinatura recorrente com Pix, boleto e cartão; feito para o Brasil; sandbox gratuito; webhook simples com token.
2. Stripe: ótimo para cartão, mas Pix não é recorrente; o pequeno restaurante brasileiro prefere Pix/boleto.
3. Mercado Pago assinaturas: recorrência só no cartão; API de assinatura mais limitada.

## Planos (valores iniciais, ajustáveis numa tabela)
| Plano | Preço | Inclui |
|---|---|---|
| Teste | grátis, 14 dias | tudo do Pro |
| Essencial | R$ 79/mês | 1 unidade, selos, recompensas, cardápio, kit de balcão, relatórios básicos, aviso na caixa do app |
| Pro | R$ 149/mês | Essencial + campanhas por push/e-mail, recomendações, avaliações/Google, funcionários ilimitados, unidades extras (R$ 49 cada, quando a frente multi-unidade existir) |

Restaurantes já cadastrados ganham 30 dias de teste a partir da publicação.

## Situação da assinatura
`trialing → active → past_due (7 dias de carência, painel normal com aviso) → blocked (painel só leitura + tela "Regularizar") → canceled`.
Bloqueado: não gera QR de venda nem dispara campanha; validar resgates continua funcionando (anti-meta).

## Como funciona
- Migração: tabela `subscriptions` (restaurant_id, plan, status, trial_ends_at, current_period_end, asaas_customer_id, asaas_subscription_id), tabela `plans` (preços/limites), tabela `billing_events` (id do evento Asaas, para idempotência). RLS: dono lê a sua; escrita só pelo servidor.
- Função SQL `restaurant_can(restaurant_id, feature)` usada pelas RPCs/funções que geram QR e enviam campanha (bloqueio no servidor, não só na tela).
- Edge function `billing-checkout`: cria cliente e assinatura no Asaas, devolve o link de pagamento.
- Edge function `asaas-webhook`: confere o token do cabeçalho, grava o evento uma vez só, atualiza a situação.
- `daily-jobs`: passa `trialing` vencido e `past_due` além da carência para `blocked`; avisa o dono 3 dias antes do fim do teste.
- Tela **Plano** no painel (Configurações → Plano): plano atual, dias de teste, botão assinar/trocar, histórico. Faixa de aviso no topo quando teste acabando, atrasado ou bloqueado.
- Segredos: `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `ASAAS_ENV` (sandbox|production). Rodrigo cria a conta e cola as chaves; nada vai para produção sem ele.

## Testes
Unitários para a máquina de situação e o webhook (assinatura inválida, evento repetido, pagamento confirmado/vencido); testes de banco para `restaurant_can` e RLS; teste de UI da tela Plano.

## Deixado ao construtor
Textos das telas, layout da faixa de aviso, nomes internos.
