# Stamply: desafios com prazo (desenho)

Data: 2026-12-06. Aprovado por Rodrigo ("sim continue"). Frente 5 de 10.

## Regras
- Dono cria desafio: título (2–80), visitas necessárias (2–30), início e fim (fim > início, no máx. 90 dias), bônus em selos (1–20). Até 3 ativos (não arquivados e com fim no futuro) por loja.
- Visita = movimento `earn` com QR de venda na marca, dentro do prazo.
- Ao atingir as visitas: bônus creditado (movimento `challenge`), aviso no app; uma vez por cliente por desafio (`challenge_completions` com chave única).
- Cliente vê desafios ativos da loja com progresso (`store_challenges(p_restaurant_id)`).
- Dono vê quantos completaram; pode encerrar (arquivar) antes do fim. Não edita regra depois que alguém começou a contar (simplificação: edição só de título).
- Todos os planos.

## Abordagens
1. **Prêmio em selos (escolhida)** — usa o resgate existente.
2. Brinde específico — exigiria outro tipo de resgate no caixa.

## Deixado ao construtor
Layout da seção, textos.
