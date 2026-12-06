# Stamply: níveis de cliente (desenho)

Data: 2026-12-06. Aprovado por Rodrigo ("sim"). Frente 4 de 10 (Wallet adiado por decisão dele: precisa de contas Apple/Google).

## Intenção
Recompensar quem volta com frequência: Bronze → Prata → Ouro, com selos extras por compra.

## Regras
- Nível = visitas (movimentos `earn` com QR de venda) nos últimos 365 dias na marca. Bronze < Prata (padrão 5) < Ouro (padrão 15); dono ajusta (1 ≤ Prata < Ouro ≤ 200).
- Bônus por compra: Prata +0, Ouro +1 (0 a 5), creditado como movimento `tier` logo após o selo do QR. Conta a visita atual.
- Subiu de nível → aviso no app.
- Desligado por padrão; todos os planos.
- Cliente: selo do nível e "faltam N visitas para X" na página da loja e em Meus selos (`my_tiers()`).
- Dono: configuração em Automações; nível na lista de Clientes com filtro; público de campanha "Clientes Ouro" (`tier_gold`).

## Abordagens
1. **Visitas em 12 meses (escolhida)** — desce sozinho quando o cliente some.
2. Gasto em R$ — valor da venda é opcional.
3. Selos acumulados — só sobe.

## Deixado ao construtor
Cores dos selos de nível, textos.
