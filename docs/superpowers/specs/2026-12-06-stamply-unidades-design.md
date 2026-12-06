# Stamply: várias unidades na mesma conta (desenho)

Data: 2026-12-06. Aprovado por Rodrigo ("continue"). Frente 6 de 10.

## Regras
- Um dono pode ter várias lojas (unidades) na mesma marca. A primeira criada é a **principal**.
- Unidade atual: `profiles.current_restaurant_id`; `my_owned_restaurant_id()` devolve a atual (ou a principal). Assim as ~58 funções que usam `my_restaurant_id()` passam a valer para a unidade escolhida sem mudança.
- `create_unit(nome, cidade, endereço)`: só o dono, só com Pro ou em teste, até 20 unidades; nasce na mesma marca (mesmo programa e recompensas), com cor e categoria da principal.
- `switch_unit(id)`, `my_units()`, `units_summary(de, até)` (visitas, selos, resgates e clientes novos por unidade).
- Cobrança: a assinatura da principal vale para todas (`primary_restaurant_id`). Pro: R$ 149 + R$ 49 por unidade extra; o checkout calcula o valor e tem a ação `sync` para atualizar o Asaas quando uma unidade é criada. Trocar para Essencial com mais de 1 unidade é recusado.
- Recompensas e programa são da marca e são editados na unidade principal; nas outras a tela mostra o aviso.
- Funcionários continuam por unidade (convite vai para a unidade atual).

## Abordagens
1. **Seletor de unidade numa conta só (escolhida).**
2. Uma conta por unidade — o dono troca de login para cada loja e a cobrança fica separada.

## Deixado ao construtor
Layout do seletor e da tela de unidades.
