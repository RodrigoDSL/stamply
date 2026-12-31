# Stamply · fidelidade digital para restaurantes e cafés

PWA em português que troca o cartão de papel por selos digitais ganhos via QR Code.
Stack: React 18 + TypeScript + Vite + Tailwind + Framer Motion, com Supabase (Postgres, Auth, Realtime e Edge Functions). É o mesmo stack dos projetos Lovable.

## O que tem

**Várias unidades** (Configurações → Unidades, plano Pro): o dono cria unidades na mesma marca e troca entre elas pelo seletor do painel. QR, equipe e relatórios são por unidade; programa e recompensas são da marca (editados na principal). A assinatura da principal vale para todas: Pro + R$ 49/mês por unidade extra. Relatórios mostram "Todas as unidades".

**Desafios com prazo** (em Campanhas): "N visitas entre duas datas valem K selos". Até 3 ativos por loja, no máximo 90 dias cada; o cliente vê o progresso na página da loja e ganha o bônus ao completar (uma vez por desafio).

**Níveis de cliente** (ligar em Configurações → Automações): Bronze, Prata (padrão 5 visitas) e Ouro (padrão 15), contando as visitas dos últimos 12 meses na marca. Prata e Ouro ganham selos extras por compra (padrão +0 e +1). O cliente vê o nível na loja e em Meus selos; o dono filtra clientes por nível e pode mandar campanha só para "Clientes Ouro".

**Indique um amigo** (ligar em Configurações → Automações): o cliente compartilha um link `/cadastro?ref=CODIGO&loja=slug`; quando o amigo ganha o primeiro selo no caixa, os dois ganham selos bônus (padrão 2 e 1). Funcionários e donos não contam, e cada cliente ganha no máximo 10 bônus por mês em cada loja.

**Privacidade (LGPD)**: no Perfil, "Privacidade e meus dados" baixa um JSON com tudo o que o Stamply guarda do cliente (`export_my_data`) e exclui a conta depois de digitar EXCLUIR (`delete_my_account`, só para clientes; o histórico de vendas da loja fica sem apontar para a pessoa). Páginas `/termos` e `/privacidade` (texto-base: revise com um advogado e preencha razão social e CNPJ).

**Lojas favoritas**: coração na página da loja e filtro "Favoritas" em Descobrir (tabela `customer_favorites`, cada cliente vê só as suas).

**Painel da plataforma** (`/admin`): receita mensal, lojas, clientes, selos e uma tabela de lojas com cobrança (pagante, teste, vencida) e saúde ("parada" = 14+ dias sem selo). Só abre para quem está em `platform_admins`. Para se incluir, no SQL Editor do Supabase:
`insert into public.platform_admins (user_id) select id from auth.users where email = 'seu@email';`

**O que é uma visita nos números do painel**: 1 por cliente por dia, no fuso da loja. Duas compras no mesmo dia são uma visita, e só voltar em outro dia conta como retorno (Início, Clientes, Relatórios, Clientes em risco, campanhas, API, níveis e desafios). O selo extra de nível continua valendo em cada compra.

**Selos com validade** (Recompensas → Validade dos selos): nunca vencem (padrão) ou vencem após N meses sem visita. A rodada diária (`daily-jobs` → `expire_stamps`) avisa o cliente 7 dias antes e zera o saldo vencido, registrando no histórico.

**Meta do mês** (Início): o dono define quantos selos quer dar no mês e vê a barra de progresso com o ritmo esperado.

**Modo Caixa** (`/restaurant/caixa`): tela para o tablet do balcão com "Dar selos", "Validar resgate", relógio e selos do dia. Funcionários também abrem.

**Conquistas** (Perfil do cliente): 8 conquistas calculadas pelo histórico (primeiro selo, 5 lojas, cliente fiel, 50 selos...).

**Dois sites públicos** (`src/lib/site.ts`): `/` vende para a loja (telas, recursos, conta da mensalidade, planos) e `/clientes` fala com o consumidor. `/parceiros` leva a `/`. O botão de WhatsApp da página inicial usa `VITE_SUPPORT_WHATSAPP`. As telas mostradas são do app de verdade com dados de exemplo; refaça com `node scripts/fotos-do-site.mjs`. A imagem do link (`og:image` em `index.html`) leva o endereço completo: troque ao mudar de domínio.

**Ajuda e suporte**: Central de ajuda do cliente em `/ajuda` e da loja em `/parceiros/ajuda` (com busca), link no Perfil, no rodapé e no topo do Portal do Parceiro. Com `VITE_SUPPORT_WHATSAPP` (ex.: 5511999990000) aparece o botão de WhatsApp; sem ele, só o e-mail. Uma faixa vermelha avisa quando o aparelho fica sem internet.

**Contas**
- Login e cadastro separados: `/login` (cliente) e `/restaurant/login` (restaurante), com "Esqueci minha senha" e redefinição.
- O papel fica em `user_roles`, uma tabela que nenhum usuário consegue escrever. O tipo de conta escolhido no cadastro é lido uma única vez, quando a conta nasce; editar os metadados depois não muda nada.
- Conta de restaurante nunca entra no app do cliente (e vice-versa): as rotas, o login e as funções do banco conferem o papel.

**App do cliente** (`/app`)
- Descobrir lojas, página da loja com progresso ("Faltam 3 selos") e recompensas.
- Meus selos ("7 de 10 selos"), histórico com data e hora, perfil, avisos das lojas.
- Botão Escanear no centro do menu, com câmera dentro do app e opção de digitar o código.
- Resgate: QR de uso único válido por 15 minutos. A confirmação aparece na hora em que o caixa valida, por tempo real.

**Painel do restaurante** (`/restaurant`)
- Início: clientes ativos, selos emitidos, resgates, taxa de retorno, selos por dia, horários de movimento e atividade ao vivo.
- QR de venda: de 1 a 50 selos, validade de 2 a 15 minutos e uso único. A tela avisa quando o cliente leu.
- Validar resgate por câmera ou código, com a lista de pedidos abertos.
- Resgates com as movimentações ligadas a cada um.
- Clientes com histórico e exportação em CSV (abre direto no Excel).
- Recompensas (X selos = prêmio Y) e configuração do programa.
- Campanhas por push (aviso no app), WhatsApp e e-mail.
- **Recomendações com IA**: o restaurante informa os objetivos, e a IA usa os números reais dos últimos 30 dias para sugerir 3 campanhas. Cada número citado é conferido contra os dados da loja; se aparecer um número inventado, a IA é corrigida e, se insistir, a frase é removida.
- Configurações da loja e endereço publicado dos QR.

## Regras garantidas no banco (testadas)

Todas ficam em `supabase/migrations/…_stamply_init.sql`, em funções `SECURITY DEFINER` com bloqueio de linha:

| Regra | Onde |
|---|---|
| Leitura do QR de venda atômica: confere existência, validade e uso, marca como usado, credita selos e devolve o saldo e as recompensas liberadas | `claim_sale_qr` |
| Mensagens distintas para QR expirado, já usado, inativo ou inexistente | códigos `expired`, `already_used`, `inactive`, `not_found` |
| Resgate desconta selos uma única vez, mesmo com cliques repetidos ou simultâneos, e é bloqueado sem saldo | `confirm_redemption` |
| Cada selo ganho ou gasto registrado com data e hora | `stamp_movements` |
| Cada restaurante vê só os próprios dados, e cada cliente só os seus | políticas RLS |

Para rodar os testes num PostgreSQL 15+ local, use `npm run test:db` (com `PGHOST`/`PGPORT` apontando para o servidor). São 49 verificações em sequência e 2 de concorrência: dois caixas confirmando o mesmo resgate e duas leituras simultâneas do mesmo QR.

## Como colocar no ar

### 1. Supabase
1. Crie um projeto no Supabase (ou use o que o Lovable conectou).
2. Rode a migration: cole `supabase/migrations/20261202120000_stamply_init.sql` no SQL Editor, ou use `supabase db push`.
3. Em **Authentication → URL Configuration**:
   - *Site URL*: o endereço publicado (ex.: `https://stamply.seudominio.com.br`).
   - *Redirect URLs*: `…/login`, `…/restaurant/login` e `…/redefinir-senha`.
4. Publique as funções e configure os segredos:
   ```bash
   supabase functions deploy campaign-recommendations
   supabase functions deploy send-campaign
   supabase secrets set LOVABLE_API_KEY=...        # ou OPENAI_API_KEY=...  (IA)
   supabase secrets set RESEND_API_KEY=... RESEND_FROM="Stamply <ofertas@seudominio.com.br>"   # e-mail
   supabase secrets set PUBLIC_APP_URL=https://stamply.seudominio.com.br
   supabase secrets set ALERT_EMAIL=voce@seudominio.com.br   # alerta diário quando algo quebra (vários: separe por vírgula)
   ```
   Status da plataforma: página pública `/status`. Erros do app e das funções ficam 30 dias em `app_errors`.
   Sem chave de IA, a tela de recomendações mostra um aviso. Sem Resend, só o envio de e-mail fica indisponível; push e WhatsApp continuam funcionando.

### 2. App
```bash
cp .env.example .env    # preencha URL, chave pública do Supabase e VITE_PUBLIC_APP_URL
npm install
npm run dev             # http://localhost:8080
npm run build           # gera dist/ com o PWA (manifest + service worker)
```
`VITE_PUBLIC_APP_URL` é o endereço publicado. Todo QR aponta para ele, nunca para a pré-visualização. O painel avisa quando a variável está faltando ou parece ser de preview.

### 2.1 Automações diárias (aniversário e reativação)
A rodada diária roda na Edge Function `daily-jobs`, chamada uma vez por dia pelo pg_cron.
1. Crie um segredo longo e aleatório e guarde nas funções: `supabase secrets set CRON_SECRET=<segredo>`.
2. Publique a função: `supabase functions deploy daily-jobs` (ela usa `verify_jwt = false` e confere o cabeçalho `x-cron-secret`).
3. No SQL Editor, ative as extensões `pg_cron` e `pg_net` (Database → Extensions) e agende às 9h de Brasília (12h UTC):
   ```sql
   select vault.create_secret('<segredo>', 'cron_secret');
   select cron.schedule('stamply-daily', '0 12 * * *', $$
     select net.http_post(
       url := 'https://SEU-PROJETO.supabase.co/functions/v1/daily-jobs',
       headers := jsonb_build_object('Content-Type', 'application/json',
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
       body := '{}'::jsonb)
   $$);
   ```
O banco aplica as regras (um presente por cliente e marca por ano; reativação no máximo a cada 30 dias) e grava o aviso no app. A função só manda push e e-mail para quem aceitou receber ofertas.

A mesma rodada roda o **anti-fraude** (`run_fraud_scan`, sobre o dia anterior) e manda e-mail ao dono quando aparece alerta novo. Os alertas ficam em **Segurança** no painel.

### 2.1.1 Clientes em risco, NPS, API e webhooks
- **Clientes em risco** (`/restaurant/risco`): compara a última visita com o ritmo de cada cliente; o botão leva a uma campanha com o público `at_risk`.
- **NPS** (`/restaurant/nps`): o cliente responde no app até 7 dias depois de ganhar selo, no máximo 1 vez a cada 60 dias por loja. A loja pode desligar.
- **API de parceiros** (plano Pro): `supabase functions deploy partner-api`. Rotas `GET /v1/me`, `GET /v1/customers`, `POST /v1/sale-qr`, com `Authorization: Bearer stp_live_...` (chave criada em **Integrações**). Limite: 120 chamadas por minuto por chave.
- **Webhooks**: `supabase functions deploy webhooks-dispatch` e agende a cada minuto (mesmo segredo do cron):
  ```sql
  -- só chama a função quando há algo na fila
  select cron.schedule('stamply-webhooks', '* * * * *', $$
    select net.http_post(
      url := 'https://SEU-PROJETO.supabase.co/functions/v1/webhooks-dispatch',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
      body := '{}'::jsonb)
    where exists (select 1 from public.webhook_deliveries where status = 'pending' and next_attempt_at <= now())
  $$);
  ```
  Cada envio leva `Stamply-Signature: t=<segundos>,v1=<hex>`, o HMAC-SHA256 de `"<t>.<corpo>"` com o segredo `whsec_...` do endpoint. Falhas voltam em 1 min, 5 min, 30 min, 2 h e 12 h; 20 falhas seguidas desligam o endpoint.

### 2.2 Status de entrega do e-mail (webhook do Resend)

1. No painel do Resend, em **Webhooks → Add endpoint**, use o endereço `https://<seu-projeto>.supabase.co/functions/v1/resend-webhook` e marque `email.delivered`, `email.opened`, `email.bounced` e `email.complained`.
2. Copie o **Signing secret** (começa com `whsec_`) e guarde nas funções:
   ```bash
   supabase secrets set RESEND_WEBHOOK_SECRET=whsec_...
   supabase functions deploy resend-webhook
   ```
3. Pronto: as campanhas passam a mostrar entregues, abertos e devolvidos. Quem devolve de vez ou marca como spam entra em `email_suppressions` e não recebe mais e-mail (aviso no app e push continuam).

### 2.3 Cobrança (Asaas)

Cada restaurante novo ganha 14 dias de teste com tudo liberado (os que já existiam ganham 30). Depois escolhe **Essencial (R$ 79/mês)** ou **Pro (R$ 149/mês)** na tela **Plano** do painel. Preços e limites ficam na tabela `plans`.

1. Crie uma conta no [Asaas sandbox](https://sandbox.asaas.com) e gere a chave de API (Integrações → Chave de API).
2. Defina os segredos (sem `--yes`; confira antes):
   ```bash
   supabase secrets set ASAAS_API_KEY='$aact_...' ASAAS_WEBHOOK_TOKEN=<um-token-longo-que-voce-inventa> ASAAS_ENV=sandbox
   ```
3. No Asaas, em **Integrações → Webhooks**, crie um webhook para `https://<seu-projeto>.supabase.co/functions/v1/asaas-webhook`, com o mesmo token em "Token de autenticação", e marque os eventos `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED` e `SUBSCRIPTION_DELETED`.
4. Publique as funções `billing-checkout` e `asaas-webhook` e aplique a migration `20261206160000_stamply_cobranca.sql`.
5. Quando tudo funcionar no sandbox, troque para a chave de produção e `ASAAS_ENV=production`.

Atraso: 7 dias de carência com aviso; depois o painel não gera QR novo, não envia campanha e não convida funcionário. **O cliente nunca perde selos nem prêmios**, e o caixa continua validando resgates.

### 2.4 Cartão no Google Wallet

O cliente salva o cartão no celular e o caixa lê o QR dele em "Validar resgate". O QR (no app e na carteira) leva só um código aleatório de `customer_cards`, um por cliente e loja; embaixo dele fica o código curto de 7 caracteres.
- **Leitura**: `scan_counter_code` mostra nome, saldo, nível e prêmios, e nunca desconta. Dar selos (`give_stamp_from_card`, 1 a 10 por visita) e resgatar (`redeem_from_card`) exigem o clique de confirmação.
- **Limite**: visitas por dia pelo cartão em Configurações → Cartão do cliente (padrão 1, `restaurants.card_daily_visits`).
- **Registro**: toda leitura vai para `card_reads` e aparece em Segurança → Leituras do cartão.
- **Código vazado**: o cliente toca em "Trocar código" no app; o antigo deixa de valer e o passe é atualizado.
- **Passes já emitidos**: um administrador da plataforma chama `wallet-google` com `{"action":"resync_all"}` (só conta) e depois com `"apply": true` (troca o QR de todos).

Passo a passo em `docs/superpowers/progress/2026-12-08-configurar-wallet-email.md`. Resumo:
1. Segredos `GOOGLE_WALLET_ISSUER_ID` e `GOOGLE_WALLET_SA_JSON` nas funções do Supabase. A chave JSON nunca entra no projeto.
2. `supabase db push` e `supabase functions deploy wallet-google`.
3. `VITE_GOOGLE_WALLET=1` na hospedagem do app e novo deploy.

### 3. No Lovable
Se o seu projeto Lovable está ligado ao GitHub, envie este código para o repositório conectado: o Lovable sincroniza nos dois sentidos. Depois, rode a migration no Supabase do projeto e defina `VITE_PUBLIC_APP_URL` com o domínio publicado.

## Observações
- **Push** aparece no app (aba Avisos) e, para quem aceitou, como notificação do celular com o app fechado (Web Push). Gere as chaves com `node scripts/gen-vapid.mjs`: a pública vai em `VITE_VAPID_PUBLIC_KEY`; `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` vão nos segredos das funções. Sem elas, o aviso sai só dentro do app.
- **WhatsApp** tem dois modos. Manual (sem custo): abre a conversa de cada cliente com a mensagem pronta (wa.me). Automático (plano Pro): envia pela API oficial do WhatsApp Business com **limite de gasto mensal por loja**. Cada mensagem reserva o preço (`app_settings.whatsapp_price_cents`, padrão R$ 0,35) e nunca passa do limite; se o WhatsApp avisar que não entregou, o valor volta.
  Configurar (uma vez, para a plataforma):
  1. Na Meta, crie um modelo de mensagem de marketing em pt_BR com 3 variáveis no corpo: `{{1}}` loja, `{{2}}` título, `{{3}}` mensagem. Espere a aprovação.
  2. `supabase functions deploy send-whatsapp` e `supabase functions deploy whatsapp-webhook`
  3. `supabase secrets set WHATSAPP_TOKEN=... WHATSAPP_PHONE_ID=... WHATSAPP_TEMPLATE=nome_do_modelo WHATSAPP_VERIFY_TOKEN=<segredo> WHATSAPP_APP_SECRET=...`
  4. No app da Meta, aponte o webhook para `https://<projeto>.supabase.co/functions/v1/whatsapp-webhook` com o mesmo `WHATSAPP_VERIFY_TOKEN` e assine o campo `messages`.
  Preço: ajuste com `update app_settings set value = '40' where key = 'whatsapp_price_cents';` quando a tabela da Meta mudar.
- E-mail e celular só aparecem para o restaurante quando o cliente aceitou receber ofertas (LGPD).
- A câmera exige HTTPS (ou `localhost`).

## Estrutura
```
src/
  auth/          sessão, papel e proteção de rotas
  components/    tíquete, cartela de selos, leitor de QR, gráficos, animações
  layouts/       menu inferior (cliente) e lateral (restaurante)
  pages/auth     login, cadastro, esqueci/redefinir senha
  pages/customer descobrir, loja, selos, escanear, resgate, histórico, perfil, avisos
  pages/restaurant início, QR de venda, validar, resgates, clientes, recompensas, campanhas, configurações
supabase/
  migrations/    esquema, RLS e funções de regra
  functions/     IA de campanhas e envio de e-mail
  tests/         testes das regras e de concorrência
```
