# Stamply: grupos 3 e 4 (experiência do cliente e painel do restaurante)

Data: 2026-12-05
Status: aprovado em 2026-12-05 (Fase A autorizada; Fase B aguarda resposta sobre aniversário)

## 1. Intenção e porquê

O Stamply já tem as telas básicas: descoberta de lojas, avisos, campanhas, recomendações de IA, clientes com CSV e instalação como app. Esta etapa aprofunda essas telas para que o cliente sinta uma experiência parecida com iFood/99Food e para que o restaurante consiga, sozinho, trazer de volta clientes que sumiram, sem depender de planilha ou de alguém digitando mensagem no celular.

Sucesso, para quem usa:
- Cliente: encontra a loja, vê se ela está aberta, recebe aviso quando tem prêmio para resgatar e instala o app sem confusão.
- Restaurante: liga campanhas de WhatsApp, e-mail e reativação, acompanha resultados com números reais e dá acesso a funcionários sem dar acesso total.

## 2. Metas, não-metas e antimetas

Metas
- Push real no celular (Web Push), com aviso de prêmio disponível e de campanha.
- Busca e filtros na descoberta: aberto agora, categoria, com prêmio disponível, distância.
- Página da loja com horário estruturado e status "aberto agora".
- Campanhas de WhatsApp pela API oficial da Meta, com templates aprovados.
- Reativação automática de clientes inativos.
- Aniversário do cliente com benefício automático.
- Equipe com papéis (dono, gerente, caixa).
- Relatórios exportáveis em CSV e PDF.
- Multi-unidades (fase final, ver seção 9).

Não-metas
- Carrinho, pedido ou pagamento dentro do app (cardápio continua só de leitura).
- Chat entre cliente e restaurante.
- Envio de WhatsApp sem opt-in do cliente.

Antimetas (seria falha mesmo funcionando)
- Mandar mensagem a cliente que não aceitou marketing.
- Permitir que um caixa altere campanhas, recompensas ou configurações.
- Expor chaves da Meta, do Resend ou do Web Push no navegador.
- Mostrar "aberto agora" errado por causa de fuso horário.

## 3. Restrições

- Stack atual: Vite + React + TypeScript + Tailwind, Supabase (Postgres, Auth, RLS, Storage, Edge Functions).
- Regras de negócio críticas ficam no banco, como hoje (resgate atômico, débito único de selos).
- Credenciais de terceiros só nas Edge Functions, como secrets do Supabase.
- A distância depende da etapa de localização por CEP (pedido anterior). Filtro por raio só funciona depois dela.
- WhatsApp Cloud API exige conta Meta Business verificada e templates de marketing aprovados pela Meta. Mensagens livres só são aceitas dentro de 24 h da última resposta do cliente, então o envio de campanhas usa templates.
- Web Push no iPhone só funciona quando o app está instalado na tela inicial (iOS 16.4+).
- LGPD: data de nascimento é dado pessoal. Só é coletada com consentimento explícito.

## 4. Abordagens consideradas (decidido pelo usuário: WhatsApp pela API oficial)

Para o WhatsApp, foram consideradas três abordagens:
1. API oficial da Meta. Escolhida. Custo por mensagem, verificação do negócio, templates aprovados. É a opção estável para escala.
2. Provedor intermediário (ex.: Z-API). Descartada: depende de serviço de terceiro instável e não é oficial.
3. Texto pronto para o restaurante enviar manualmente. Descartada como caminho principal: não é automática. Fica como plano B caso a verificação da Meta atrase.

Push: Web Push com VAPID (padrão do navegador, sem custo de terceiro). Escolhido.
Reativação e aniversário: job agendado no Supabase (pg_cron chamando uma Edge Function). Escolhido sobre disparo manual.

## 5. Fase A: experiência do cliente

A1. Push (Web Push)
- Nova tabela `push_subscriptions` (customer_id, endpoint único, chaves p256dh e auth, criada em, última vez usada). RLS: cliente só vê e grava as próprias.
- Service worker via vite-plugin-pwa, com tela de pedido de permissão contextual (depois que o cliente ganha o primeiro selo, não logo no login).
- Edge Function `send-push` (usa secrets VAPID). Disparada por evento: prêmio liberado, campanha enviada. Remove assinaturas que retornarem 404/410.
- Limite de frequência: no máximo 1 push por cliente por restaurante por dia.

A2. Busca e filtros na descoberta
- Filtros: aberto agora, categoria, com prêmio disponível, distância (ativa quando a localização estiver pronta).
- Ordenação padrão: com prêmio disponível primeiro, depois distância, depois nome.
- Estado vazio com mensagem clara quando nenhum filtro encontra loja.

A3. Página da loja: horário e status
- Horário estruturado: nova coluna `opening_hours` (jsonb) em `restaurants`, um intervalo por dia da semana, e campo de fuso já existente.
- Status "aberto agora" calculado no navegador com o fuso do restaurante, não do aparelho do cliente.
- O campo de texto livre atual vira apenas um rótulo de apoio, preenchido a partir da estrutura.

A4. Histórico com fotos
- Histórico de selos e resgates mostra a foto do prêmio e a foto da loja (usa os campos de imagem já existentes).
- Decisão minha: não guardar foto de cada selo, só a da recompensa resgatada, para não crescer o Storage à toa.

A5. Instalação como app
- Revisar `InstallApp`: capturar o evento de instalação do Chrome/Android e mostrar passo a passo para iPhone (Compartilhar > Adicionar à Tela de Início).
- Mostrar o convite só depois do primeiro selo, e não mais de uma vez por semana se o cliente recusar.

## 6. Fase B: campanhas e relacionamento

B1. WhatsApp pela API oficial
- Uma conta Meta Business do Stamply, com um número único verificado, usado por todos os restaurantes. As mensagens levam o nome da loja. (Decidido na pergunta 1.)
- Campanhas de WhatsApp usam templates aprovados. A tela de campanhas lista os templates aprovados e preenche as variáveis (nome do cliente, nome da loja, prêmio).
- Só envia para clientes com `marketing_opt_in = true` e número válido.
- Status de entrega (enviado, entregue, lido, falhou) gravado por campanha, vindo dos webhooks da Meta.
- Credenciais da Meta só nas Edge Functions.

B2. Campanhas por e-mail
- Mantém o Resend atual. Adiciona status de envio por campanha e respeita `marketing_opt_in`.

B3. Reativação automática
- Nova configuração no restaurante: ligar/desligar, dias sem visita (padrão 30), mensagem (template) e canal.
- Job diário (pg_cron) seleciona clientes inativos e envia pelo canal escolhido.
- Limite: um envio de reativação por cliente a cada 30 dias, por restaurante.

B4. Aniversário com benefício
- Coleta opcional de data de nascimento no perfil do cliente, com texto de consentimento. Pode ser editada ou removida.
- Job diário dá o benefício a quem faz aniversário no dia (decisão minha: um selo bônus, uma vez por ano, por restaurante). Ver pergunta 3 na seção 10.
- Registro em `stamp_movements` com tipo próprio ("aniversário") para aparecer no histórico e nos relatórios.
- Envia push e, se houver opt-in, mensagem de aniversário.

## 7. Fase C: painel do restaurante e negócio

C1. Equipe e papéis
- Nova tabela `restaurant_members` (restaurant_id, user_id, papel: dono, gerente, caixa). Dono continua sendo `owner_id` em `restaurants`.
- Gerente: tudo, exceto excluir a loja e gerenciar equipe.
- Caixa: só gera QR de venda, valida resgate e vê resgates do dia.
- As funções `my_restaurant_id` e as políticas de RLS passam a checar a membership, não só o dono.
- Convite por e-mail: se a pessoa já tem conta, vira membro na hora; se não tem, recebe link de cadastro e entra ao confirmar.

C2. Relatórios com exportação
- Relatórios: vendas e selos por período, resgates, clientes novos vs. recorrentes, campanhas (alcance e resultado), reativações.
- Exportação CSV pronta para qualquer período. Reaproveita `csv.ts`.
- PDF: página de impressão com CSS próprio, e o navegador gera o PDF (sem biblioteca extra). Decisão minha.

C3. Multi-unidades (fase final)
- Decidido: a marca tem um programa único. Selos e recompensas valem em todas as unidades da marca.
- Modelo: `brands` agrupa `restaurants` (unidades). O saldo de selos passa a ser ligado à marca. Toda loja já nasce com uma marca, mesmo com uma unidade só, para evitar migração difícil depois.
- Recompensas são definidas no nível da marca. Cada unidade aceita as mesmas. Regra de ajuste entre unidades fica configurável na marca.
- A estrutura de marca entra já na Fase A (tabelas e saldo). A tela de múltiplas unidades fica para a Fase C.

## 8. Dados e segurança (resumo)

Tabelas novas: `push_subscriptions`, `restaurant_members`, `whatsapp_templates` (cache dos templates aprovados), `campaign_deliveries` (status por destinatário), `birthday_grants` (um por cliente, restaurante e ano). Campos novos: `restaurants.opening_hours`, `profiles.birth_date`.

Cada tabela nova tem RLS e grants por coluna, no mesmo padrão do projeto. Os testes de banco (`npm run test:db`) ganham casos para: caixa não altera campanha, cliente sem opt-in não recebe, duplo benefício de aniversário é bloqueado, inativo não recebe reativação duas vezes em 30 dias.

## 9. Ordem de entrega

1. Fase A (cliente): push, filtros, horário, histórico, instalação.
2. Fase B (campanhas): WhatsApp (depende da verificação da Meta, que pode demorar), e-mail com status, reativação, aniversário.
3. Fase C (negócio): equipe, relatórios, e por último multi-unidades.

Cada fase termina com `npm run build` passando e os testes de banco passando.

## 10. Perguntas em aberto (só você responde)

1. WhatsApp (RESPONDIDA: número único do Stamply, com o nome da loja nas mensagens): um número único do Stamply, com o nome da loja nas mensagens, ou cada restaurante conecta o próprio número? O número único é mais simples e mais barato de verificar. O número próprio é melhor para a marca do restaurante, mas cada um precisa passar pela verificação da Meta.
3. Aniversário (RESPONDIDA em 2026-12-06: selos bônus, de 1 a 10, escolhidos pelo restaurante; padrão 1): o benefício é um selo bônus fixo, ou o restaurante escolhe a recompensa (ex.: um prêmio específico)?

## 11. O que fica para quem constrói

- Escolha de bibliotecas de UI além do que já existe no projeto.
- Nomes exatos das colunas, índices e funções SQL, seguindo as migrações atuais.
- Detalhes de layout das telas novas, seguindo a identidade visual do projeto.

## 12. Fase B: o que foi feito em 2026-12-06

Decidido pelo usuário: aniversário com selos bônus; WhatsApp (B1) fica para quando a conta Meta estiver verificada.

- B2 e-mail: `campaign_deliveries` guarda enviado/falhou e o id do Resend por destinatário; `campaigns.email_sent/email_failed` mostram o resumo no card. Status de entrega (entregue, aberto, devolvido) depende do webhook do Resend: não incluído.
- B3 reativação e B4 aniversário: configurados na tela Campanhas (seção Automações), executados por `run_daily_automations(p_today)` no banco e pela Edge Function `daily-jobs` (pg_cron, cabeçalho `x-cron-secret`).
- Aniversário: um presente por cliente, programa (marca) e ano (`birthday_grants`); 29/02 comemora em 28/02 nos anos comuns; movimento `birthday` no histórico. Data de nascimento só com consentimento (constraint no banco), com botão para apagar.
- Reativação: inatividade medida pela última visita no programa da marca; no máximo 1 a cada 30 dias por cliente e loja (`reactivation_sends.sent_on`). Aviso no app para todos, como nas campanhas (decisão de 2026-12-05); push e e-mail só com `marketing_opt_in`.

## 13. Fase C2: relatórios (2026-12-06)

- Tela `/restaurant/relatorios` (só o dono; funcionário do caixa não abre): 7, 30, 90 dias ou período escolhido, contado no fuso da loja.
- Indicadores: clientes ativos (novos e que voltaram), selos (inclui aniversário), visitas, vendas com o valor informado no QR, resgates, recompensas mais resgatadas e campanhas com alcance e status do e-mail.
- Cálculo no navegador por `buildReport` (função pura, testada) sobre as linhas que o RLS já libera ao dono; até 20 mil linhas por tabela no período.
- CSV diário (separador `;`, vírgula decimal) e PDF pela impressão do navegador, como no kit de balcão.
