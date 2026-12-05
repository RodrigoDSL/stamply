#!/usr/bin/env bash
# Dois caixas confirmam o MESMO resgate ao mesmo tempo: só um pode descontar.
set -euo pipefail
P="psql -U ${PGUSER:-postgres} -d stamply_test -At -q"
CODE=$(cat /tmp/stamply_code10.txt 2>/dev/null | tr -d '[:space:]' || true)
[ -z "$CODE" ] && CODE=$($P -c "select code from redemptions where status='pending' order by created_at desc limit 1")
R1=00000000-0000-0000-0000-0000000000a1
SQL="set role authenticated; select set_config('request.jwt.claim.sub','$R1',false);"
( $P -c "begin; $SQL select public.confirm_redemption('$CODE')::text; select pg_sleep(2); commit;" > /tmp/stamply_ca.txt ) &
sleep 0.5
( $P -c "$SQL select public.confirm_redemption('$CODE')::text;" > /tmp/stamply_cb.txt ) &
wait
A=$(grep -c '"ok": true' /tmp/stamply_ca.txt /tmp/stamply_cb.txt | awk -F: '{s+=$2} END {print s}')
U=$(grep -c 'already_used' /tmp/stamply_ca.txt /tmp/stamply_cb.txt | awk -F: '{s+=$2} END {print s}')
BAL=$($P -c "select balance from stamp_balances where customer_id='00000000-0000-0000-0000-0000000000c1'")
DEB=$($P -c "select count(*) from stamp_movements m join redemptions r on r.id=m.redemption_id where r.code='$CODE'")
if [ "$A" = 1 ] && [ "$U" = 1 ] && [ "$BAL" = 2 ] && [ "$DEB" = 1 ]; then
  echo "ok  confirmação simultânea: 1 sucesso, 1 'já usado', débito único (saldo $BAL)"
else
  echo "FALHOU concorrência: sucessos=$A usados=$U saldo=$BAL débitos=$DEB"; cat /tmp/stamply_ca.txt /tmp/stamply_cb.txt; exit 1
fi

# Dois toques/leitores no MESMO QR de venda ao mesmo tempo: selos entram uma vez só.
C2=00000000-0000-0000-0000-0000000000c2
TOKEN=$($P -c "set role authenticated; select set_config('request.jwt.claim.sub','$R1',false) is not null; select public.create_sale_qr(4,5)->>'token';" | tail -1)
SQLC="set role authenticated; select set_config('request.jwt.claim.sub','$C2',false);"
( $P -c "begin; $SQLC select public.claim_sale_qr('$TOKEN')::text; select pg_sleep(2); commit;" > /tmp/stamply_qa.txt ) &
sleep 0.5
( $P -c "$SQLC select public.claim_sale_qr('$TOKEN')::text;" > /tmp/stamply_qb.txt ) &
wait
OKS=$(grep -c '"ok": true' /tmp/stamply_qa.txt /tmp/stamply_qb.txt | awk -F: '{s+=$2} END {print s}')
USED=$(grep -c 'already_used' /tmp/stamply_qa.txt /tmp/stamply_qb.txt | awk -F: '{s+=$2} END {print s}')
BAL2=$($P -c "select balance from stamp_balances where customer_id='$C2'")
if [ "$OKS" = 1 ] && [ "$USED" = 1 ] && [ "$BAL2" = 4 ]; then
  echo "ok  QR de venda lido 2x ao mesmo tempo: selos creditados uma única vez (saldo $BAL2)"
else
  echo "FALHOU QR simultâneo: ok=$OKS usados=$USED saldo=$BAL2"; cat /tmp/stamply_qa.txt /tmp/stamply_qb.txt; exit 1
fi
