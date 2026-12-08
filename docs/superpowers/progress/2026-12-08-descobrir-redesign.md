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
