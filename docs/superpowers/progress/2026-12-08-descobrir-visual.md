# Descobrir: identidade visual (2026-12-08)

Mudança só visual; sem lógica, dados, migrações ou variáveis de ambiente. Nada publicado.

- **Ruling 1:** contraste: branco sobre Laranja Brasa dá 2,6:1 (reprova 4,5:1). Usuário escolheu A: texto Azul Marinho
  #1F2A44 sobre #FF7A00 (5,5:1) no cabeçalho, chip ativo e item ativo da barra.
- **Ruling 2:** elementos gráficos em CSS (opção 1, escolhida pelo usuário): `.bg-dots` (página, 12%), `.bg-dots-dark`
  (cabeçalho, 15%), `.dash-brand` (tracejado de perfuração), `.stripe-top` (listra diagonal no topo do card).
- **Ruling 3:** paleta do manual confere com o tema; único ajuste: Cinza Aço Escuro ink-500 #4A5674 → #4B5670 (vale para o app todo).
- **Ruling 4:** texto laranja sobre branco usa Laranja Texto #B85600 (brand-700): "Ver todos", "+N recompensas".
  "Pode resgatar" em verde #047857 (emerald-700), o verde de sucesso do manual.
- **Ruling 5:** tracejado entre filtros e "Seus prêmios" e entre "Seus prêmios" e "Lugares" (o segundo só aparece com prêmios).
- **Ruling 6:** estrelas pequenas (duas, laranja) no canto de cima de cada card de prêmio e de loja; estrela no chip
  "Com prêmio" (laranja; Azul Marinho quando ativo).
- **Ruling 7:** categoria ativa (inclui "Todas"): círculo Laranja Brasa com ícone e rótulo Azul Marinho.
- **Ruling 8:** barra inferior: item ativo com círculo laranja atrás do ícone (ícone Azul Marinho); texto ativo Azul Marinho.
  Escanear segue Azul Marinho, com anel laranja fino de 2 px.
- **Ruling 9:** badge de avisos passou a Azul Marinho (laranja sobre laranja sumiria).
- **Ruling 10:** prints feitos com dados de exemplo numa pré-visualização temporária (supabase e login simulados),
  apagada depois; não entrou no commit. Celular renderizado num quadro de 375 px (o navegador sem janela não abre menor que ~500 px).
- **Ruling 11:** no computador o conteúdo continua em coluna de 576 px; as bolinhas de fundo ficam só nessa coluna.

Testes: 192 de lógica e 67 de tela passam; build ok.
