# Stamply: papel de gerente na equipe (Fase C1)

Data: 2026-12-06
Status: aprovado e implementado (migration 20261206130000_stamply_gerente.sql)

## 1. Intenção

Hoje a loja tem o dono e funcionários do caixa. O dono precisa delegar o dia a dia (campanhas, recompensas, cardápio, clientes, relatórios) sem passar a própria senha. O gerente faz tudo isso, mas não mexe na equipe nem desativa a loja.

## 2. Papéis

| Pode | Dono | Gerente | Caixa |
|---|---|---|---|
| QR de venda, validar resgate | sim | sim | sim |
| Início, resgates, clientes (e CSV), relatórios | sim | sim | não |
| Recompensas, cardápio, campanhas, automações, IA, kit de balcão | sim | sim | não |
| Dados da loja, logo, capa, horário | sim | sim | não |
| Convidar, trocar papel e revogar acesso da equipe | sim | **não** | não |
| Desativar a loja (`is_active`) | sim | **não** | não |
| Senha e conta do dono | só o dono | não | não |

Sucesso: o gerente faz todo o trabalho de marketing e operação; ao ser revogado, perde o acesso na hora (como o caixa hoje).

Antimetas: gerente se promover a dono, convidar gente, revogar o dono ou outro gerente, ou desativar a loja.

## 3. Abordagem (escolhida: estender a tabela de funcionários)

1. **Coluna `role` em `restaurant_staff`** (`cashier` padrão, `manager`). Escolhida: reaproveita convite, aceite por e-mail confirmado e revogação imediata, que já estão testados.
2. Tabela nova `restaurant_members` (como a especificação original previa). Descartada: duplicaria o fluxo de convite que já existe e exigiria migrar os funcionários atuais.

## 4. Banco

- `restaurant_staff.role text not null default 'cashier' check (role in ('cashier','manager'))`.
- `my_owned_restaurant_id()`: a loja de que o usuário é dono (o corpo atual de `my_restaurant_id`).
- `my_manager_restaurant_id()`: loja onde o usuário é gerente ativo.
- `my_restaurant_id()` passa a ser `coalesce(dono, gerente)`. Assim as ~40 regras que já usam essa função (campanhas, recompensas, clientes, estatísticas, público de campanha etc.) passam a valer para o gerente sem reescrever cada uma.
- Só do dono (trocam para `my_owned_restaurant_id()`): políticas de `restaurant_staff` (ver, revogar, trocar papel) e a Edge Function `invite-staff`.
- `restaurants`: a política de update passa a aceitar o gerente (`id = my_restaurant_id()`), e um gatilho recusa mudança de `is_active` e `owner_id` por quem não é o dono.
- Storage (logo e capa) e cardápio seguem a mesma troca para aceitar o gerente.
- `my_staff_role()` devolve `cashier` ou `manager`, para o app montar o menu.

## 5. App

- O papel no app vira `manager` quando `my_staff_role()` = `manager`. `canOpen`: gerente abre todo o painel, exceto a tela de boas-vindas do dono.
- Configurações: gerente não vê a seção Equipe, o interruptor de loja ativa nem a troca de senha do dono.
- Equipe (só o dono): ao convidar, escolhe Caixa ou Gerente; pode trocar o papel depois.

## 6. Testes

- Banco (`05_gerente.sql`): gerente edita recompensa e campanha; não convida, não revoga, não troca papel, não desativa a loja; revogado perde tudo na hora; caixa continua sem acesso ao painel.
- Integração: gerente não convida (403); gerente manda aviso a cliente com opt-in.
- Unitário e tela: `canOpen` para gerente; Configurações sem a seção Equipe.

## 7. Fora do escopo

- Gerente em várias lojas da mesma marca (fica com a tela de multiunidades, C3).
- Caixa ver os resgates do dia (pode entrar depois, é só liberar a rota).
