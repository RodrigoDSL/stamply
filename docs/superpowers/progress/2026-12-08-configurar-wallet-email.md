# Passo a passo — Carteira do Google e e-mail (Resend)

Projeto Supabase: `elnknbjvtjdlugdjgixd`. Rode os comandos na raiz do projeto (no Claude Code, com `!` na frente).

## Parte 1 — Carteira do Google

### 1. Emissor (Google Pay & Wallet Console)
1. Entre em https://pay.google.com/business/console → **Google Wallet API**.
2. Crie o perfil de emissor (nome do negócio: Stamply). Anote o **Issuer ID** (número longo).
3. Enquanto a conta não for aprovada para produção, os cartões funcionam só em modo demonstração, para usuários de teste: em **Users**, adicione os e-mails de teste.
4. Depois de testar, peça o acesso de produção (**Request publishing access**).

### 2. Conta de serviço (Google Cloud)
1. https://console.cloud.google.com → crie ou escolha um projeto.
2. **APIs e serviços → Biblioteca** → ative a **Google Wallet API**.
3. **IAM → Contas de serviço → Criar** (ex.: `stamply-wallet`). Nenhum papel é necessário.
4. Na conta criada: **Chaves → Adicionar chave → JSON**. Guarde o arquivo baixado em local seguro (fora do projeto, nunca no git).
5. Volte ao Pay & Wallet Console → **Users → Invite a user** → cole o e-mail da conta de serviço (`...@...iam.gserviceaccount.com`) com acesso **Developer**.

### 3. Chaves no Supabase
```
npx supabase secrets set GOOGLE_WALLET_ISSUER_ID=SEU_ISSUER_ID
npx supabase secrets set GOOGLE_WALLET_SA_JSON="$(cat C:/caminho/da/chave.json)"
```
(No PowerShell, para a segunda: `npx supabase secrets set GOOGLE_WALLET_SA_JSON="$(Get-Content C:\caminho\chave.json -Raw)"`. Se der erro de aspas, cole o JSON pelo painel: Project Settings → Edge Functions → Secrets.)

### 4. Migração `20261208200000_stamply_wallet_google.sql`
Cria a tabela `wallet_passes` (cartões salvos por cliente e loja), com RLS: o cliente só lê os seus; só a função escreve.
```
npx supabase db push
```
Confira na lista que aparece que só essa migração será aplicada e confirme.

### 5. Publicar a função
```
npx supabase functions deploy wallet-google
```

### 6. Ligar o botão no app
Na hospedagem do front (variáveis de build) e no `.env` local: `VITE_GOOGLE_WALLET=1`. Faça um novo build/deploy do front.

### 7. Testar
Com um usuário de teste do passo 1.3, no Android: abrir uma loja → **Adicionar ao Google Wallet** → salvar. Dar um selo e resgatar um prêmio → o cartão na carteira deve atualizar em alguns segundos.

## Parte 2 — E-mail (Resend)

### 1. Domínio
1. https://resend.com → **Domains → Add Domain** (use um subdomínio, ex.: `mail.seudominio.com`).
2. Copie os registros DNS que o Resend mostra (MX e TXT do SPF, TXT do DKIM) para o seu provedor de DNS.
3. Recomendado: TXT `_dmarc` com `v=DMARC1; p=none;`.
4. Espere ficar **Verified**.

### 2. Chave de API
**API Keys → Create** com permissão **Sending access**, restrita ao domínio. Copie (só aparece uma vez).

### 3. Webhook
**Webhooks → Add Endpoint**:
- URL: `https://elnknbjvtjdlugdjgixd.supabase.co/functions/v1/resend-webhook`
- Eventos: `email.delivered`, `email.opened`, `email.bounced`, `email.complained`
- Copie o **Signing secret** (começa com `whsec_`).

### 4. Chaves no Supabase
```
npx supabase secrets set RESEND_API_KEY=re_xxx
npx supabase secrets set RESEND_FROM="Stamply <contato@mail.seudominio.com>"
npx supabase secrets set RESEND_WEBHOOK_SECRET=whsec_xxx
```
As funções `send-campaign` e `resend-webhook` já estão publicadas e leem as chaves na hora; não precisa publicar de novo.

### 5. Testar
Crie uma campanha de e-mail para um cliente de teste com o seu endereço (com opt-in de e-mail). Confira a chegada (e a caixa de spam) e se o status do envio muda para entregue/aberto.
