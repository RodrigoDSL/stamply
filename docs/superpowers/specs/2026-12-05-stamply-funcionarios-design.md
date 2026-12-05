# Stamply: contas de funcionário do caixa (desenho)

Data: 2026-12-05
Status: aprovado e implementado em 2026-12-05

## Intenção
Hoje quem gera o QR de venda usa a conta do dono, que dá acesso a tudo. O dono precisa dar ao funcionário só o que o caixa usa, saber quem deu cada selo e tirar o acesso de quem sai.

## Decisões já tomadas
- Convite por e-mail (opção A): cada funcionário tem login próprio.
- Funcionário só pode: gerar/cancelar QR de venda, ver os QRs da loja e validar resgate.

## Desenho
Banco (migração nova):
- Papel novo `staff` no enum `app_role`.
- Tabela `restaurant_staff(id, restaurant_id, email, user_id null, created_by, created_at, revoked_at null)`. Único por (restaurant_id, lower(email)) entre os não revogados. RLS: o dono lê/insere/revoga os da própria loja; o funcionário lê a própria linha.
- Função `my_staff_restaurant_id()`: loja onde o usuário é funcionário ativo.
- Função `my_cashier_restaurant_id()` = `coalesce(my_restaurant_id(), my_staff_restaurant_id())`, usada **só** em `create_sale_qr`, `cancel_sale_qr`, `confirm_redemption` e nas políticas de leitura de `sale_qr_codes` e de `redemptions` pendentes. `my_restaurant_id()` continua só do dono: as outras 30+ regras não mudam, então o funcionário não vê clientes, campanhas, números nem configurações.
- `sale_qr_codes.created_by` já guarda quem gerou o QR: é o "quem deu cada selo".
- Vínculo: quando o convidado entra pela primeira vez, `handle_new_user` (ou função `accept_staff_invite()` chamada no login) liga `user_id` pelo e-mail confirmado do `auth.users`, nunca por metadados enviados pelo app.

Servidor:
- Edge Function `invite-staff`: confere que quem chama é dono, grava o convite e chama `auth.admin.inviteUserByEmail` (chave de serviço só no servidor). O e-mail leva ao link de criar senha.
- Revogar = `revoked_at = now()`; o acesso cai na hora porque todas as funções olham `revoked_at is null`.

App:
- Configurações ganha a seção "Equipe": lista, campo de e-mail para convidar, botão remover.
- Funcionário entra pelo login de restaurante e vê um layout reduzido: só "QR de venda" e "Validar resgate".
- Histórico de QRs mostra quem gerou (nome do funcionário ou "Dono").

## Fora de escopo
Permissões configuráveis por funcionário, várias lojas por funcionário, PIN no caixa.

## Testes
- SQL em `supabase/tests/`: funcionário gera QR; não lê clientes/campanhas; revogado perde acesso; dono de outra loja não convida para a sua.
- Função pura de navegação do funcionário (itens do menu por papel) com `node --test`.
- `npm run test:db` exige PostgreSQL: nesta máquina não roda; aviso no fim.
