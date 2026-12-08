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
