# Stamply: avaliação pós-visita

Data: 2026-12-06
Status: em espera (não publicar a migration 20261206150000_stamply_avaliacoes.sql; ver 2026-12-06-stamply-avaliacao-resgate-design.md)

## 1. Intenção

O dono quer saber como foi a visita, logo depois dela, sem pesquisa separada. Quem gostou é convidado a deixar a nota também no Google, o que ajuda a loja a ser encontrada.

Sucesso: o dono vê a média, a distribuição das notas e os comentários recentes, e sabe quando a nota cai.

Antimetas:
- Avaliação falsa (só avalia quem ganhou selo de verdade naquela visita).
- Várias notas para a mesma visita.
- Mostrar a nota de um cliente para outros clientes.
- Esconder notas baixas do convite ao Google. A loja só *convida*; o Google recebe o que o cliente quiser escrever.

## 2. Como funciona

1. Depois de ganhar o selo pelo QR de venda, a tela de sucesso mostra "Como foi sua visita?" com 5 estrelas e um comentário opcional (até 280 caracteres). Dá para pular.
2. A avaliação fica ligada à **visita** (o movimento de selo `earn`): uma por visita. Também dá para avaliar depois, pelo Histórico, por até 7 dias.
3. Com nota 4 ou 5, e se a loja cadastrou o link do Google, aparece "Avaliar também no Google". O botão é só um link; o Stamply não manda nada ao Google.
4. O comentário é visível só para a loja (dono e gerente). O cliente pode marcar "anônimo": a loja vê a nota e o comentário, mas não o nome.

## 3. Banco

- Tabela `visit_reviews`:
  - Colunas: `id`, `movement_id` (único), `customer_id`, `restaurant_id`, `rating` (1 a 5), `comment` (até 280 caracteres), `anonymous`, `created_at`.
- Função `submit_review(p_movement_id, p_rating, p_comment, p_anonymous)`:
  - Confere que o movimento é do próprio cliente, é do tipo `earn` e tem no máximo 7 dias.
  - Grava a avaliação; se a visita já tem avaliação, a resposta é "já avaliada".
- Leitura:
  - O cliente vê só as próprias avaliações.
  - A loja vê as da loja por uma função que esconde o nome quando a avaliação é anônima. Ela não lê a tabela direto.
- `restaurants.google_review_url`: link opcional para avaliação no Google, editável por dono e gerente, e precisa começar com `https://`.

## 4. App

- Cliente:
  - Estrelas na tela de sucesso do selo.
  - Botão "Avaliar visita" no Histórico enquanto a visita estiver no prazo.
- Painel, novo bloco "Avaliações" no Início:
  - Média dos últimos 30 dias, com a variação contra os 30 dias anteriores.
  - Total de avaliações e barras de 1 a 5.
  - Os 5 comentários mais recentes.
  - Link "ver todas", que abre a lista em Clientes.
- Configurações: campo "Link de avaliação no Google".
- Relatórios: média de nota no período e coluna de nota no CSV diário.

## 5. Testes

- Banco:
  - Só avalia a própria visita do tipo `earn`, até 7 dias.
  - Segunda nota para a mesma visita é recusada.
  - Nota fora de 1 a 5 é recusada.
  - Outra loja não vê.
  - A avaliação anônima esconde o nome.
  - O caixa não vê as avaliações.
- Unitário: média, variação e distribuição; quando aparece o convite ao Google.
- Tela: estrelas → enviar → convite ao Google só com nota 4 ou 5.

## 6. Fora do escopo

- Responder ao comentário.
- Avisar o dono quando chega nota baixa (pode entrar depois, por push).
- Avaliação de itens do cardápio.
