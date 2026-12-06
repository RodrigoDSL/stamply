# Stamply: status de entrega do e-mail (webhook do Resend)

Data: 2026-12-06
Status: aprovado e implementado (migration 20261206140000_stamply_email_status.sql)

## 1. Intenção

Hoje a campanha só sabe se o Resend **aceitou** o e-mail (`campaign_deliveries.status = sent/failed`). O dono quer saber quantos foram **entregues**, **abertos** e **devolvidos**, e o sistema deve parar de mandar e-mail para quem devolveu (bounce) ou marcou como spam (complaint).

## 2. Como funciona

1. Nova Edge Function `resend-webhook` (sem JWT). O Resend chama a função a cada evento do e-mail.
2. A assinatura é conferida pelo padrão Svix (cabeçalhos `svix-id`, `svix-timestamp`, `svix-signature`, segredo `RESEND_WEBHOOK_SECRET`). Sem assinatura válida, ou com horário a mais de 5 minutos, a resposta é 401. A comparação é em tempo constante.
3. O evento encontra a entrega pelo `provider_id`, que já é gravado hoje com o id do e-mail no Resend.
4. Eventos tratados:
   - `email.delivered`: entregue.
   - `email.opened`: aberto (só a primeira vez conta).
   - `email.bounced`: devolvido.
   - `email.complained`: spam.

   Os outros eventos são ignorados com resposta 200.
5. O status só avança: entregue → aberto. Devolvido e spam são finais. Um evento repetido ou fora de ordem não volta o status.
6. Devolução permanente ou spam grava o e-mail na lista `email_suppressions`. O `send-campaign` e o `daily-jobs` deixam de mandar e-mail para quem está nela. O aviso no app e o push continuam iguais.

## 3. Banco

- `campaign_deliveries`:
  - O `status` passa a aceitar também `delivered`, `opened`, `bounced` e `complained`.
  - Novas colunas `delivered_at` e `opened_at`.
- `campaigns`: novas colunas de contagem `email_delivered`, `email_opened` e `email_bounced`. A atualização é feita por uma função que só o serviço pode chamar (`service_role`).
- `email_suppressions (email, reason, created_at)`: sem acesso pelo app; só o serviço lê e escreve.

## 4. App

No card da campanha em Campanhas, o selo de e-mail passa a mostrar algo como "120 enviados · 112 entregues · 48 abertos · 3 devolvidos".

## 5. Configuração (manual, uma vez)

No painel do Resend, em Webhooks, cadastrar o endereço `…/functions/v1/resend-webhook` e marcar os eventos. Depois, copiar o segredo para o Supabase com `supabase secrets set RESEND_WEBHOOK_SECRET=…`. O README vai ganhar uma seção com esses passos.

## 6. Testes

- Unitário: conferência da assinatura (válida, alterada, horário velho) e a regra "status só avança".
- Banco: evento atualiza a entrega e os contadores; repetir o evento não conta duas vezes; devolução cria a supressão.
- Integração: sem assinatura dá 401; com assinatura válida dá 200 e o status muda.

## 7. Fora do escopo

- Cliques em links.
- Painel com a lista de supressões e a opção de remover alguém dela.
- E-mails da reativação automática: eles não geram linha em `campaign_deliveries` e só passam a respeitar a lista de supressão.
