# Site de vendas e login da loja

**Por quê:** o Rodrigo precisa vender assinaturas do Stamply a restaurantes. A página inicial fala só com o consumidor, e a da loja só aparece no rodapé. Aprovado em 2026-12-31.

## Objetivos
- `/` vende para o restaurante; o site do consumidor vai para `/clientes`, com link no topo. `/parceiros` continua valendo e leva a `/`.
- Apoiar vendas feitas em visita: WhatsApp e teste grátis logo no começo.
- Mostrar telas reais do produto (com dados de exemplo, e dizendo isso).
- Mostrar quantas visitas pagam a mensalidade.
- Login da loja mais forte, explicando como dono, equipe e balcão entram.
- Link enviado no WhatsApp aparece com imagem e texto da marca.

## Fora
- Depoimentos, números de clientes ou logos inventados. Entram quando houver reais.
- Mudanças no banco, na cobrança ou nos provedores. Material de divulgação vem depois.

## Limites
- Só laranja, azul-marinho e branco. Só fidelidade: nada de pedidos ou entrega.
- O botão de WhatsApp só aparece com `VITE_SUPPORT_WHATSAPP` válido.
- O app já instalado do cliente não pode abrir no site de vendas.

## Abordagens
1. **Escolhida:** a página da loja vira a inicial; rotas antigas redirecionam. Aproveita o que existe.
2. Página de escolha "sou loja / sou cliente": um clique a mais para quem compra.
3. Site separado em outro endereço: exige domínio e uma segunda publicação.

## Decisões minhas
- Manifest do cliente: `id: "/"` (mesmo app) e `start_url: "/app"`.
- Conta: visitas = teto(mensalidade ÷ (gasto médio × margem)). Padrões 30 reais e 30%, editáveis.
- Fotos das telas geradas por `scripts/fotos-do-site.mjs` com servidor falso, sem tocar no banco real.
- Foto de balcão: falta uma foto real de loja; até lá o topo usa as telas do produto.
