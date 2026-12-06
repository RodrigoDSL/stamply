# Stamply: avaliação depois do resgate

Data: 2026-12-06
Status: aprovado e implementado (migration 20261206150000_stamply_avaliacoes.sql, reescrita para o resgate)

Trabalho parado até este desenho ser aprovado. A migração `20261206150000_stamply_avaliacoes.sql` (avaliação pós-visita, já no repositório) **não** deve ir para o projeto Supabase antes disso. Depois da aprovação, ela é ajustada ou trocada conforme as decisões abaixo.

## 1. O que o cliente avalia

- **Proposta:** uma nota de 1 a 5 para **a recompensa resgatada** ("Como estava o seu Café grátis?"), com comentário opcional de até 280 caracteres.
- **Quando:** a pergunta aparece logo depois que o caixa confirma o resgate, na tela do cliente (que já atualiza em tempo real). Também dá para avaliar pelo Histórico, por até 7 dias.
- **Por quê:** é o momento em que a loja entrega o que prometeu; a nota diz se a recompensa agrada e se vale manter.
- **Alternativas:**
  - Avaliar a visita inteira (atendimento, ambiente), que é a versão já feita, ligada ao selo.
  - Avaliar os dois.

## 2. Quem vê a nota

- **Cliente:** só as próprias avaliações.
- **Dono e gerente da loja:**
  - média e distribuição por recompensa, com os comentários em Recompensas e um resumo no Início;
  - o nome do cliente, a menos que ele marque "anônimo".
- **Caixa:** não vê.
- **Outros clientes:** não veem nada; a nota não é pública no app.
- **Google (opcional):** quem dá 4 ou 5 recebe só um *convite* com o link da loja; nada é enviado automaticamente.

## 3. Pode responder?

- **Proposta:** a loja pode responder **uma vez** por avaliação, em até 280 caracteres.
  - Quem responde: dono ou gerente.
  - O cliente vê a resposta no Histórico e recebe um aviso no app (push só com opt-in).
- O cliente não responde de volta: não vira chat.
- A resposta pode ser editada por 24 horas e depois fica fixa.
- **Alternativa:** sem resposta nesta primeira versão (menos trabalho; entra depois).

## 4. Como evitar avaliação falsa

- Só avalia quem tem um **resgate confirmado** pelo caixa. O vínculo é com o resgate, não com algo que o cliente informa.
- Uma avaliação por resgate (chave única no banco).
- Prazo de 7 dias depois da confirmação.
- A gravação é feita por uma função do banco que confere que o resgate é do próprio cliente e está confirmado; o app não grava direto na tabela.
- A loja não cria, apaga nem altera avaliações. Só responde.
- Funcionário da loja (caixa ou gerente) não avalia resgate da própria loja.
- O caixa não confirma resgate de si mesmo: conferir se essa regra já existe e, se não existir, incluir.
- Limite de 1 avaliação por cliente, loja e dia, contra muitos resgates seguidos só para inflar a nota.

## 5. Decisões que preciso de você

1. Avaliar o **resgate** (proposta), a **visita** (já feito) ou **os dois**?
2. A loja pode **responder** (proposta: uma vez, editável por 24 horas) ou fica para depois?
3. Mantém o **convite ao Google** para notas 4 e 5?
4. O que fazer com a avaliação pós-visita já feita: **remover**, **manter guardada** sem publicar, ou **aproveitar** o código para a avaliação do resgate?
