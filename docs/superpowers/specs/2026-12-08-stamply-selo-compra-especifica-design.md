# Design: selo por compra específica ("cartela de campanha")

## Por quê
O lojista quer premiar um comportamento específico — compra acima de R$50, um produto, um dia de promoção — e, ao
completar 10 selos dessa compra, o cliente ganhar outra recompensa **na hora**, sem misturar com o cartão normal.

## O que já existe e ajuda
- O QR de venda (`sale_qr_codes`) já guarda `amount` (valor digitado pelo caixa) e `program_id`.
  `create_sale_qr` já aceita `p_program_id`. Ou seja, o banco já suporta mais de um programa por loja.
- Desafios (`challenges`): "N visitas entre X e Y valem K selos" — conta visitas, dá selos bônus, não dá recompensa.

## Formas de modelar

### A) Cartela de campanha escolhida pelo caixa (recomendada)
O lojista cria uma **campanha de selos**: nome, regra mostrada ao cliente, condição opcional (valor mínimo, dias da
semana, período), meta (ex.: 10) e a recompensa ganha ao completar. Cada campanha é um programa extra (não padrão).
No caixa, ao gerar o QR, aparece "Esta compra vale também: [Compra acima de R$50]". O servidor confere a condição:
valor ≥ mínimo (com o valor digitado), dia/período válidos.
- **Complexidade:** média. 1 migration (campos de regra no programa + tabela de prêmios ganhos), ajuste em
  `create_sale_qr`/`claim_sale_qr`, telas de criar campanha, seletor no caixa, cartela extra no app.
- **Risco:** baixo/médio. Quem decide "foi um whopper" é o caixa, como hoje decide o selo normal. Valor mínimo é
  checado no servidor, mas depende do valor digitado (mesmo risco do selo normal).

### B) Regras automáticas por valor/produto
O caixa informa valor e itens (do cardápio) em toda venda; regras (`min_amount`, `menu_item_id`, dias, período) são
avaliadas sozinhas e cada regra atendida soma selo na sua cartela.
- **Complexidade:** alta. Caixa precisa lançar itens a cada venda (mais lento no balcão), tabela de regras + itens
  da venda, motor de regras, telas maiores.
- **Risco:** médio/alto. Fila no caixa, erro de digitação gera selo indevido, e sem integração com PDV o "automático"
  ainda depende do caixa.

### C) Estender os Desafios
Desafio passa a ter condição (valor/produto) e dar recompensa em vez de selos.
- **Complexidade:** baixa/média, reaproveita tabelas.
- **Risco:** confunde dois conceitos: desafio tem prazo curto (até 90 dias) e conta visitas; não serve para
  "toda compra acima de R$50 vale selo" permanente. Vira remendo.

## Selo extra × selo normal
- A compra continua dando o **selo normal** (cartão principal). O selo da campanha é **adicional**, numa cartela separada.
  Opção por campanha: "esta compra também conta no cartão normal" (padrão: sim).
- Saldos separados (`stamp_balances` por programa já é assim); níveis e desafios continuam contando só visitas do cartão normal.

## Como evitar ganhar duas vezes
- **Um selo de campanha por QR:** `unique (sale_qr_id, program_id)` nos movimentos de campanha; o QR já é de uso único.
- **Prêmio dado uma vez por ciclo:** ao chegar na meta, dentro da mesma transação com `select ... for update` no saldo,
  o servidor desconta a meta da cartela e grava 1 linha em `reward_grants (program_id, customer_id, cycle)`
  com `unique (program_id, customer_id, cycle)`. Dois scans simultâneos: um espera o outro; o segundo já vê o saldo zerado.
- **Repetir ou não:** campo `max_per_customer` (padrão: sem limite = a cada 10 ganha de novo; 1 = só uma vez).
- **Prêmio "na hora":** vira um vale (status "disponível") que aparece no app com o botão "Usar" e passa pelo mesmo
  código de 15 min + confirmação do caixa de hoje. Validade do vale configurável (padrão 30 dias).

## Recomendação
**A.** Entrega exatamente o pedido (valor, produto, dia da promoção, prêmio ao completar), usa o que o banco já tem
(QR com valor e programa), mantém o balcão rápido e o risco de fraude igual ao de hoje. B pode vir depois, se houver
integração com PDV. C não serve para regra permanente.

## Fica de fora (nesta fase)
Integração com PDV/maquininha, leitura de nota fiscal, regras combinadas ("whopper E acima de R$50"), campanha entre
lojas de marcas diferentes.
