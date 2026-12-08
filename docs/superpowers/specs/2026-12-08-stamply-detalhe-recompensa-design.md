# Design: detalhes da recompensa (tela do cliente)

## Por quê
Hoje o cliente toca em "Combo Natal (10 selos · 99 restantes · Faltam 10 selos)" e nada acontece. Ele não vê a foto
grande, a descrição ("Compre whopper e uma coca e ganhe…"), nem as regras. Sem isso ele não sabe o que está juntando.

## O que mostra (de cima para baixo)
1. **Foto grande** (`rewards.image_url`; sem foto: cor da loja com ícone de presente) e **nome**.
2. **Progresso deste cliente:** "6 de 10 selos" + barra + "Faltam 4 selos" — mesmo cálculo da meta (`cardGoal`).
   Se já pode: "Você já pode resgatar".
3. **Descrição da recompensa** (`rewards.description`).
4. **Disponibilidade** (só o que existir):
   - "Restam 99 unidades" (`stock`) ou "Esgotada".
   - "Até 20 por dia na loja · restam 7 hoje" e "1 por cliente por dia" (`daily_limit`, `customer_daily_limit`, `reward_limits_today`).
5. **Regras do programa:** a descrição do programa (ex.: "1 whopper grátis para cada compra acima de R$50,00").
6. **Como funciona o resgate:** "Ao resgatar, você recebe um código válido por 15 minutos para mostrar no caixa.
   Os selos só saem do seu cartão quando o caixa confirmar."
7. **Botões:** "Resgatar" (abre a confirmação que já existe) ou, bloqueado, o motivo ("Faltam 4 selos", "Volte amanhã",
   "Esgotada"); e **Voltar**.

## Como aparece
- **Celular:** painel que sobe de baixo (o `Sheet` que a tela já usa na confirmação), ocupando até 90% da altura,
  com rolagem; arrastar para baixo, tocar fora ou "Voltar" fecha. A URL ganha `?recompensa=<id>`, então o botão
  voltar do celular fecha o painel em vez de sair da loja, e o link pode ser compartilhado.
- **Computador:** a mesma peça vira janela centralizada (largura ~480 px), foto à esquerda não — empilhado, igual ao celular,
  para não manter dois layouts.
- Toda a linha da recompensa fica clicável; o botão "Resgatar" da linha continua indo direto para a confirmação.

## Validade
Hoje não existe validade de recompensa no banco. Proposta: **não criar agora**; mostrar só a validade do código (15 min).
Se você quiser "válida até 31/12", é uma coluna `valid_until` opcional + bloqueio em `create_redemption` — fica como
item separado, com migration.

## Fica de fora
- Avaliações de outros clientes, histórico de quem resgatou, compartilhar em redes.
- Recompensas de outras lojas da marca no mesmo painel.
- Edição pelo lojista (continua em Recompensas).

## Técnica
- Só front: componente `RewardDetails` (dados que a página já carrega + `reward_limits_today`). Sem migration.
- Testes de tela: abre ao tocar, mostra estoque/limites/regras, "Voltar" fecha, `?recompensa=` abre direto,
  bloqueios mostram o motivo certo.
