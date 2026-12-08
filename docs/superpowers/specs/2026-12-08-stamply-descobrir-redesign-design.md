# Design: nova tela "Descobrir" (cliente)

Status: **aprovado** (2026-12-08) com as respostas:
título "Seus prêmios"; seção só com lojas onde o cliente tem selos; categorias no estilo iFood/99Food; topo claro com a logo.

## Por quê
O cliente abre o Stamply nesta tela. Hoje ela não diz de quem é o app (sem logo), as categorias saem do texto que cada
loja escreveu (ícones de comida para tudo), os prêmios ficam numa faixa lateral difícil de ler e as lojas não mostram
o que oferecem. Objetivo: em 5 segundos o cliente entende **o que pode ganhar, onde e quanto falta**.

## Como está hoje (código)
- `src/pages/customer/Discover.tsx`. Cabeçalho laranja com "Olá" e **já existe um campo de busca** ali
  ("Buscar restaurantes ou categorias"), mas ele procura só nome e categoria, não recompensa. Talvez não tenha
  aparecido no print porque fica acima do bloco de localização.
- Chips de categoria: `Array.from(new Set(lojas.map(category)))` + emoji por palavra-chave (`categoryEmoji`, 🍽️ como padrão).
- Lista de categorias do sistema já existe (`CATEGORIES` em `src/lib/config.ts`, 16 itens) e o lojista escolhe num
  `<select>`, mas o banco aceita qualquer texto (`restaurants.category text`, sem CHECK) e as telas aceitam valor antigo.
- "Prêmios para resgatar": faixa horizontal, cards de 160 px.
- "Perto de você · 0 lugares": com raio ligado, lojas **sem endereço no mapa** (sem latitude/longitude) saem da lista.
  É provável que a loja de teste não tenha CEP salvo — por isso 0.

## Proposta (de cima para baixo)

```
┌──────────────────────────────────────┐
│ [logo] Stamply                  🔔 2 │  ← fundo claro, logo à esquerda
│ Olá, Ana                             │
│ 📍 Distâncias a partir de … Trocar CEP│
│ (1 km) (3 km) (5 km)                 │
├──────────────────────────────────────┤
│ 🔍 Buscar loja ou recompensa         │
│ [Todas][☕ Cafeterias][✂ Barbearias]… │  ← categorias fixas, ícone do sistema
│ [Aberto agora] [Com prêmio]          │
├──────────────────────────────────────┤
│ SEUS PRÊMIOS                         │
│ [img] Combo Cafe          5 selos    │
│       Burguer King · Pode resgatar ✓ │
│ [img] Combo Natal        10 selos    │
│       Burguer King · Faltam 4        │
│ … (até 5)              Ver todos (8) │
├──────────────────────────────────────┤
│ LUGARES · 3                          │
│ ┌ [logo] Burguer King  Lanchonetes ┐ │
│ │ 0,8 km · Aberto · 6 selos        │ │
│ │ [img] Combo Cafe   5 · pode ✓    │ │
│ │ [img] Combo Natal 10 · faltam 4  │ │
│ └──────────────────── Ver loja → ──┘ │
└──────────────────────────────────────┘
```

1. **Logo:** componente `Logo` que já existe (usa `public/icons/icon.svg` + "Stamply"), à esquerda, no topo, antes da localização.
2. **Categorias fixas** com ícone do sistema (lucide, mesmo estilo do resto do app):
   | Categoria do sistema | Ícone | Valores atuais que entram nela |
   |---|---|---|
   | Restaurantes | ChefHat | Restaurante, Japonês, Pizzaria |
   | Lanchonetes | Sandwich | Lanchonete, Hamburgueria, Açaí |
   | Cafeterias | Coffee | Cafeteria, Padaria, Doceria, Sorveteria |
   | Bares | Beer | Bar |
   | Barbearias | Scissors | Barbearia |
   | Pet shop | PawPrint | Pet shop |
   | Academias | Dumbbell | Academia |
   | Assistência técnica | Wrench | Assistência técnica |
   | Outros | Store | Outro e qualquer texto antigo desconhecido |
   Só aparecem chips das categorias que têm loja. O lojista passa a escolher dessa lista (cadastro, Configurações).
3. **Busca** em cima da lista: filtra por nome da loja **e** nome de recompensa; sem acento e sem diferença de maiúsculas.
   Achou pela recompensa → a loja aparece com aquela recompensa destacada. Sai do cabeçalho laranja (um campo só).
4. **Recompensas em linhas:** imagem 56 px, nome, loja, custo em selos e situação para o cliente ("Pode resgatar",
   "Faltam 4 selos", "Esgotada"). Ordem: pode resgatar → falta menos. Mostra 5 e "Ver todos (N)" abre a lista
   inteira na mesma página (sem rolagem dentro de rolagem, que atrapalha no celular).
5. **Lugares separados:** cada loja é um bloco com logo, nome, categoria, distância, "Aberto/Fechado", saldo do
   cliente e as recompensas em linhas (até 3, "+N recompensas" leva à loja). Uma recompensa = uma linha.
   Tocar numa linha abre os detalhes da recompensa na loja (`/app/loja/<slug>?recompensa=<id>`).
6. **Título** da seção de prêmios: ver opções abaixo.
7. **Lista vazia por distância:** em vez de "0 lugares", mostra "Nenhum lugar a 1 km" e, logo abaixo,
   "Mais longe ou sem endereço" com as outras lojas.

## Abordagens para as categorias fixas

### A) Lista fixa no app + mapa dos valores antigos (recomendada)
Categorias do sistema num arquivo (`src/lib/categories.ts`), com ícone e os sinônimos da tabela acima.
O valor gravado no banco continua sendo texto; o app converte para a categoria do sistema na hora de mostrar.
Os seletores do lojista passam a oferecer só a lista nova.
- **Sem migration e sem mexer em dados de produção.**
- Risco: o banco ainda aceita texto livre (só o app impede). Lojas antigas continuam funcionando pelo mapa.

### B) Lista fixa também no banco
Migration com tabela/CHECK de categorias e conversão dos valores atuais.
- Garante no banco, mas **altera dados de produção** (todas as lojas) e exige sua aprovação do SQL.
- Pode vir depois de A, quando a lista estiver estável. Não faço sem aprovação.

### C) Manter categorias livres e só trocar os ícones
- Mais barato, mas não resolve "não pode depender do que cada restaurante escreve". Descartada.

## Título da seção de prêmios — escolha uma
1. **"Seus prêmios"** — curto e pessoal; funciona porque a seção mostra o que **o cliente** já pode ou quase pode
   resgatar (só lojas onde ele tem selos). *Minha recomendação.*
2. **"Recompensas"** — neutro, igual ao resto do app; bom se a seção mostrar todas as recompensas de todas as lojas.
3. **"Para resgatar"** — direto, foca na ação; fica estranho quando ainda faltam selos.

## Fica de fora
- Mapa, avaliações e ordenação por popularidade.
- Banner/propaganda de loja na tela.
- Mudar a tela da loja e "Meus selos" (já reorganizadas).
- Migration de categorias (abordagem B) — só se você aprovar depois.

## Dúvidas para você
1. **Título:** 1, 2 ou 3?
2. **Seção de prêmios:** mostrar só lojas onde o cliente já tem selos (recomendo; senão repete o que está nos blocos
   das lojas logo abaixo) ou todas as recompensas?
3. **Categorias:** a tabela acima serve? Quer Bares e "Padarias e doces" separados?
4. **Cabeçalho:** trocar o laranja por fundo claro com a logo (proposta), ou manter o laranja com a logo branca?

## Testes (depois da aprovação, antes do código)
- Lógica: categoria do sistema a partir do texto antigo (incl. desconhecido → Outros); busca por loja e por recompensa,
  sem acento; ordem das recompensas (pode resgatar → falta menos); agrupamento por loja (1 recompensa = 1 linha).
- Tela: logo no topo; chips com os ícones do sistema; busca por recompensa mostra a loja certa; "Ver todos";
  bloco por loja; lista vazia por distância mostra "Mais longe ou sem endereço".
