#!/usr/bin/env bash
# Uso: PGHOST=/tmp/pg PGPORT=5433 ./run.sh   (precisa de um PostgreSQL 15+ local)
set -euo pipefail
# os .sql são UTF-8; sem isto o psql do Windows lê como WIN1252 e quebra acentos
export PGCLIENTENCODING=UTF8
cd "$(dirname "$0")/.."
P="psql -U ${PGUSER:-postgres} -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists stamply_test" >/dev/null
$P -c "create database stamply_test" >/dev/null
$P -d stamply_test -f tests/00_supabase_mock.sql -f migrations/20261202120000_stamply_init.sql -f migrations/20261205160000_stamply_fase_a.sql -f migrations/20261205170000_stamply_marca_funcoes.sql -f migrations/20261205180000_stamply_staff_role.sql -f migrations/20261205190000_stamply_funcionarios.sql -f migrations/20261206120000_stamply_fase_b.sql -f migrations/20261206130000_stamply_gerente.sql -f migrations/20261206140000_stamply_email_status.sql -f migrations/20261206150000_stamply_avaliacoes.sql -f migrations/20261206160000_stamply_cobranca.sql -f migrations/20261206170000_stamply_indicacao.sql -f migrations/20261206180000_stamply_niveis.sql -f migrations/20261206190000_stamply_desafios.sql -f migrations/20261206200000_stamply_unidades.sql -f migrations/20261208120000_stamply_limite_resgates.sql -f migrations/20261208130000_stamply_monitoramento.sql -f migrations/20261208140000_stamply_whatsapp.sql -f migrations/20261208150000_stamply_diamante.sql -f migrations/20261208160000_stamply_grant_automacoes.sql -f migrations/20261208170000_stamply_cartela_campanha.sql -f migrations/20261208200000_stamply_wallet_google.sql -f migrations/20261211120000_stamply_cartao_wallet_caixa.sql -f migrations/20261223120000_stamply_ajustes_selos.sql -f migrations/20261224120000_stamply_lgpd_favoritos.sql -f migrations/20261225120000_stamply_admin_validade_meta.sql -f migrations/20261226120000_stamply_inteligencia_api.sql -f migrations/20261227120000_stamply_visita_por_dia.sql -f migrations/20261228120000_stamply_niveis_por_dia.sql -f migrations/20261229120000_stamply_fecha_funcoes.sql -f migrations/20261230120000_stamply_cartao_unico.sql -f migrations/20261231120000_stamply_lembretes.sql -f migrations/20270101120000_stamply_equipe_pin.sql -f migrations/20270102120000_stamply_avisos_loja.sql -f migrations/20270103120000_stamply_varias_lojas.sql -f migrations/20270104120000_stamply_cargos.sql >/dev/null 2>/tmp/stamply_migration.log || { cat /tmp/stamply_migration.log; exit 1; }
$P -d stamply_test -f tests/01_business_rules.sql | grep -E '^(ok|TODOS)'
$P -d stamply_test -f tests/03_staff.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/04_fase_b.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/05_gerente.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/06_email_status.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/07_avaliacoes.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/08_cobranca.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/09_indicacao.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/10_niveis.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/11_desafios.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/12_unidades.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/13_limite_resgates.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/14_monitoramento.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/15_whatsapp.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/16_diamante.sql | grep -E "^(ok|TODOS)"
$P -d stamply_test -f tests/17_automacoes_grants.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/18_cartela_campanha.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/19_cartao_wallet.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/20_ajustes_selos.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/21_lgpd_favoritos.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/22_admin_validade_meta.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/23_inteligencia_api.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/24_visita_por_dia.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/25_niveis_por_dia.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/26_fecha_funcoes.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/27_cartao_unico.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/28_lembretes.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/29_equipe_pin.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/30_avisos_loja.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/31_varias_lojas.sql | grep -E "^(ok|TODOS|FALHOU)"
$P -d stamply_test -f tests/32_cargos.sql | grep -E "^(ok|TODOS|FALHOU)"
bash tests/02_concurrency.sh
