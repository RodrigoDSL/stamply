# Progresso: redesenho da tela Descobrir (2026-12-08)

## Rulings
- **Ruling 1:** só o documento de design nesta etapa; nada de código antes da aprovação.
- **Ruling 2:** já existe busca no cabeçalho (nome/categoria). A proposta move para cima da lista e inclui recompensa.
- **Ruling 3:** usar o componente `Logo` existente (já usa `public/icons/icon.svg` + "Stamply").
- **Ruling 4:** recomendar categorias fixas no app com mapa dos valores antigos (abordagem A), sem migration nem mudança
  de dados de produção; migration de categorias (B) só com aprovação do SQL.
- **Ruling 5:** recompensas: mostrar 5 + "Ver todos" em vez de rolagem interna (rolagem dentro de rolagem atrapalha no celular).
- **Ruling 6:** "0 lugares" vem do filtro de raio que tira lojas sem endereço no mapa; proposta mostra "Mais longe ou sem endereço".
- **Ruling 7:** nenhuma consulta nem alteração em produção nesta etapa.

## Implementação (design aprovado)
- **Ruling 8:** respostas do usuário: título 1 ("Seus prêmios"); seção só com lojas onde o cliente tem selos; categorias no
  estilo iFood/99Food; topo claro com a logo.
- **Ruling 9:** "estilo iFood" = categorias mais específicas para comida (Restaurantes, Lanches, Pizza, Japonesa, Cafés,
  Padarias, Doces e sorvetes, Açaí, Bares) + serviços (Barbearias, Pet shop, Academias, Assistência técnica) + Outros;
  círculo colorido com ícone e nome embaixo, em rolagem lateral. Só aparecem categorias que têm loja.
- **Ruling 10:** abordagem A: lista fixa em `src/lib/categories.ts`; valores antigos do banco convertidos por sinônimos
  (Hamburgueria → Lanches, Sorveteria → Doces e sorvetes, texto desconhecido → Outros). Sem migration, sem mudar dados.
- **Ruling 11:** cadastro e Configurações oferecem só a lista nova; ao salvar Configurações, a categoria antiga é gravada
  já convertida (ação do próprio lojista, não um ajuste em massa).
- **Ruling 12:** modelos por nicho passam a usar os nomes do sistema ("Restaurantes", "Barbearias", "Academias") e a
  sugestão de modelo usa a categoria do sistema.
- **Ruling 13:** a busca saiu do cabeçalho e foi para cima da lista; procura nome da loja e de recompensa, sem acento.
  A recompensa achada aparece destacada no bloco da loja.
- **Ruling 14:** "Seus prêmios" mostra 5 linhas + "Ver todos (N)"; tocar numa linha abre os detalhes da recompensa na loja.
- **Ruling 15:** lojas fora do raio ou sem endereço no mapa aparecem em "Mais longe ou sem endereço" (não somem mais).
- **Ruling 16:** um teste de tela foi ajustado depois de escrito: ele exigia uma ordem de texto dentro da linha
  (custo antes da situação); passou a conferir cada informação, sem ordem. Comportamento testado é o mesmo.

## Testes
- Antes do código: `categories.test.mjs` e `discoverView.test.mjs` falharam (módulos inexistentes); `discover.spec.tsx`
  falhou nos 5 casos.
- Depois: 192 testes de lógica e 67 de tela passam; build ok. Nada publicado.
