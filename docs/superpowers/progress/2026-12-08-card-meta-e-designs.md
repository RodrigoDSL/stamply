# Progresso: meta do cartão (bug), detalhes da recompensa e selo por compra específica (2026-12-08)

## 1. Bug: card mostra "0 / 10" e "Faltam 5 selos para Combo Cafe"

### Diagnóstico
- Dados reais da loja `burguer-king-8yxf` (consulta só de leitura): programa "Promoção Ano Novo BK" com
  `stamps_required = 10`; recompensas Combo Cafe (5 selos) e Combo Natal (10 selos).
  A "meta de 5" é o custo do Combo Cafe. A cartela do programa nunca foi 5.
- `src/pages/customer/StorePage.tsx`: "N / total" e a grade vinham de `program.stamps_required` (10);
  o "Faltam X selos para Y" vinha da próxima recompensa (`nextReward`, 5). Duas fontes no mesmo card.
- `MyStamps.tsx` tinha o mesmo problema. `Discover.tsx` já usava a próxima recompensa (terceira regra, diferente).

### Rulings
- **Ruling 1:** fonte única = `src/lib/cardGoal.ts`. Meta = próxima recompensa não alcançada; tudo liberado = a mais cara;
  sem recompensas = cartela do programa (ou 10). Motivo: o número que o cliente persegue é o prêmio, e o "Faltam" já dizia isso.
- **Ruling 2:** aplicar em StorePage, MyStamps e Discover (as três telas com card de cartão).
- **Ruling 3:** tela de "selo recebido" (`Scan.tsx`) fica fora: usa `stamps_required` devolvido pelo servidor e não tem
  as recompensas na mão. Registrado como pendência; corrigir exige mudar `claim_sale_qr` (migration).
- **Ruling 4:** o campo "Cartela" em Recompensas continua existindo (vale para lojas sem recompensa). Sem migration.
- **Ruling 5:** consulta à produção feita só com `--read-only`, sem chaves.

### Teste
- `src/test/storeCardGoal.spec.tsx`. Antes: `expected 'Seus selos0 / 10Faltam 5 selospara Co…' to contain '0 / 5'`.
- Depois: 3/3 passam; `src/lib/cardGoal.test.mjs` 4/4; suíte toda 174 lógica + 54 tela; build ok.

## 2 e 3. Designs
- `docs/superpowers/specs/2026-12-08-stamply-detalhe-recompensa-design.md`
- `docs/superpowers/specs/2026-12-08-stamply-selo-compra-especifica-design.md`
- **Ruling 6:** nenhum código das funções novas antes da aprovação dos dois documentos.

## 4. Implementação (designs aprovados; opção A para o selo por compra específica)

### Detalhes da recompensa (commit dcd5c97)
- **Ruling 7:** painel `RewardDetails` reaproveita o `Sheet` (sobe de baixo no celular, janela no computador) e a URL `?recompensa=<id>`.
- **Ruling 8:** a situação da recompensa (faltam, esgotada, limite do dia) sai de uma função só (`rewardStatus`), usada na lista e no painel.
- **Ruling 9:** validade de recompensa não foi criada (sem coluna no banco); o painel mostra a validade do código (15 min).

### Cartela de campanha (opção A)
- **Ruling 10:** usuário respondeu "sim aprovo" sem escolher a letra; segui a recomendação (A).
- **Ruling 11:** cada campanha é uma tabela própria (`stamp_campaigns`), não um segundo `loyalty_program`: evita mexer em
  saldo, níveis, resgates e telas que assumem um programa padrão por marca.
- **Ruling 12:** o selo de campanha entra por gatilho em `stamp_movements` (como o bônus de nível), sem reescrever
  `claim_sale_qr`. `create_sale_qr` ganha `p_campaign_id` e confere a regra (valor mínimo, dias, período no fuso da loja).
- **Ruling 13:** 1 selo de campanha por compra marcada, mesmo que o QR dê vários selos normais.
- **Ruling 14:** contra prêmio dobrado: `campaign_stamps` com chave (campanha, QR); saldo travado com `for update`;
  vale com `unique (campanha, cliente, ciclo)`; limite opcional "uma vez por cliente"; confirmação do vale trava a linha.
- **Ruling 15:** vale tem código de 7 letras (resgate de selos tem 6). O caixa usa a mesma tela "Validar resgate": se o código
  não é resgate, tenta vale de campanha.
- **Ruling 16:** "produto específico" fica pela regra escrita + decisão do caixa (marcar a compra), como o selo normal;
  sem lançamento de itens (isso é a opção B).
- **Ruling 17:** migration `20261208170000_stamply_cartela_campanha.sql` não foi aplicada em produção.

### Testes
- Banco: `supabase/tests/18_cartela_campanha.sql` (valor mínimo, período, selo normal intacto, vale ao completar, limite por
  cliente, QR repetido, vale alheio, confirmação única, cliente não cria campanha) — todos passam, junto com os 17 conjuntos antigos.
- Lógica: `stampCampaigns.test.mjs`, `rewardStatus.test.mjs`. Telas: `campaignCards.spec.tsx`, `rewardDetails.spec.tsx`.

## 5. Página da loja organizada em blocos (pedido do usuário)
- **Ruling 18:** três blocos com título e frase curta: "Seu cartão" (cartela + "Troque seus selos"), "Promoções com prêmio"
  (cartelas de campanha) e "Desafios". As recompensas ficam dentro de "Seu cartão", porque gastam os selos dele.
- **Ruling 19:** ordem = o que falta menos para virar prêmio (`sectionOrder`): prêmio já disponível conta como 0; empate
  mantém cartão, promoções, desafios. Feito com `order` do CSS, sem recarregar dados.
- **Ruling 20:** renomear o programa e criar a cartela "Ano Novo" são dados da loja: o usuário faz pelo painel (sem SQL em produção).
