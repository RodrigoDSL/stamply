# Stamply: onboarding do restaurante (desenho)

Data: 2026-12-05
Status: aguardando aprovação

## 1. Intenção

Os restaurantes vão se cadastrar sozinhos, sem ninguém do Stamply ao lado. O maior risco é o dono não entender o que ganha com o sistema: configura pela metade e nunca usa no caixa. O onboarding precisa mostrar o valor enquanto guia a configuração.

A promessa do Stamply, nas palavras do dono do produto:

> "Com o Stamply, seu cliente sabe quanto falta para o prêmio, você sabe quem parou de voltar e tem como chamá-lo de volta, sem cartão de papel e sem adivinhação."

Meta de sucesso: o dono dá o primeiro selo a um cliente real.

## 2. Objetivos, não objetivos e anti-objetivos

Objetivos
- Mostrar a promessa logo depois do cadastro.
- Levar o dono a criar a primeira recompensa, vendo o cartão como o cliente vê.
- Ensinar o uso no caixa (cliente pagou, gera o QR de venda, cliente escaneia).
- Guiar o resto da configuração (foto, horário, endereço) e o primeiro selo por uma lista no painel.
- Não mostrar aos clientes uma loja sem recompensa.

Não objetivos
- Reativação automática e WhatsApp (Fase B). O onboarding não promete isso.
- Landing page, cobrança, painel administrador.
- Refazer os formulários de Configurações.

Anti-objetivos (seria fracasso mesmo funcionando)
- Prometer algo que o painel não entrega.
- Prender o dono num assistente longo que ele não consegue pular.
- O assistente reaparecer para quem já configurou a loja.

## 3. Decisões tomadas com o dono do produto

- Cadastro sozinho; o foco é explicar o valor (não encurtar formulários).
- Prometer só o que já funciona. "Saber quem parou de voltar" e "chamar de volta" aparecem apenas como o que já existe: a lista de Clientes com a última visita e a campanha de e-mail para "inativos há 30 dias". Nada de reativação automática.
- Abordagem C (mista): assistente curto + lista de primeiros passos no painel.
- Loja sem recompensa ativa fica fora da descoberta dos clientes.

## 4. Abordagens consideradas

- A. Só a lista no painel. Simples, mas o valor fica em frases soltas e o dono pode ignorar.
- B. Assistente completo após o cadastro. Conta bem a história, mas repete formulários existentes e prende o dono.
- C. Misto (escolhida). Assistente de 3 telas focado no valor e na primeira recompensa; o resto vai para a lista, usando as telas que já existem.

## 5. Desenho

### 5.1 Assistente (rota nova `/restaurant/boas-vindas`)

Após o cadastro, o redirecionamento atual para `/restaurant/recompensas` passa a ir para `/restaurant/boas-vindas`. O painel também redireciona para lá quando a loja não tem recompensa ativa e o dono não pulou o assistente.

Tela 1, "O que você ganha": a promessa em três linhas (cliente vê quanto falta; você vê quem parou de voltar; você chama de volta por campanha). Botão "Começar".

Tela 2, "Sua primeira recompensa": nome do prêmio e número de selos, com a prévia ao vivo do cartão de selos como aparece para o cliente (reusar `StampGrid`). Salva na mesma tabela `rewards` do programa padrão da loja, como a tela Recompensas já faz.

Tela 3, "Como usar no caixa": três passos ilustrados (pagou, gere o QR de venda, cliente escaneia) e botão "Testar agora" que abre `/restaurant/qr-venda`. Botão "Ir para o painel".

Botão "Pular por agora" em todas as telas. Pular grava a escolha no navegador (localStorage, por loja) e não volta a redirecionar; o item "Criar primeira recompensa" da lista continua levando ao assistente.

### 5.2 Lista "Primeiros passos" no painel

Quadro no topo do Dashboard com itens marcados automaticamente a partir dos dados:

| Item | Concluído quando | Leva para | Frase de valor |
|---|---|---|---|
| Primeira recompensa | existe recompensa ativa no programa | assistente, tela 2 | "Sem prêmio, sua loja não aparece para os clientes." |
| Foto de capa | loja tem capa | Configurações | "Lojas com foto chamam mais atenção na busca." |
| Horário | `opening_schedule` preenchido | Configurações | "Clientes filtram por 'aberto agora'." |
| Endereço | loja tem localização | Configurações | "Aparece para quem está perto." |
| Primeiro selo | existe ao menos um selo dado pela loja | QR de venda | "É aqui que o cliente começa a voltar." |

O quadro some quando todos os itens estão concluídos. Mostra o progresso ("3 de 5").

### 5.3 Loja sem recompensa fora da descoberta

Em `loadStores`/`filterAndSort` (descoberta do cliente), excluir lojas cujo programa não tem recompensa ativa. É filtro de apresentação, não de segurança: o link direto da loja e o QR continuam funcionando. Sem mudança no banco.

### 5.4 Lógica pura e testes

Uma função pura (ex.: `src/lib/onboarding.ts`) que recebe os dados da loja e devolve o estado de cada item e se o assistente deve aparecer. Testada com `node --experimental-strip-types --test`, como as funções da Fase A. O filtro de "loja sem recompensa" também ganha teste em `discoverFilters.test.mjs`.

## 6. Restrições

- Sem dependências novas; sem chaves em variáveis `VITE_*`.
- Reusar componentes existentes (`StampGrid`, `ui.tsx`).
- Textos em português, tom simples, voltado a dono de pequena loja.

## 7. Escolhas deixadas ao construtor (marcadas como decisão minha)

- Guardar "pulou o assistente" no localStorage, e não no banco: evita migração e o pior caso é ver o assistente de novo em outro aparelho.
- Como detectar "primeiro selo" e "tem endereço/capa": usar as colunas e tabelas que o painel já consulta.
- Visual das telas, seguindo o estilo do painel atual.
