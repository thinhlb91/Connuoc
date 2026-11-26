#!/usr/bin/env bash
# Chạy trong Oracle Cloud Shell: mở cổng 80, 443 (HTTPS cho API Con Nước) ở Security List của mạng chứa máy connuoc-arm.
#   bash mo-cong.sh            (tên máy khác: bash mo-cong.sh <tên máy>)
set -euo pipefail
NAME=${1:-connuoc-arm}; C=$OCI_TENANCY
ID=$(oci compute instance list -c "$C" --display-name "$NAME" --lifecycle-state RUNNING --query 'data[0].id' --raw-output)
[ -n "$ID" ] && [ "$ID" != null ] || { echo "❌ Không thấy máy $NAME đang chạy"; exit 1; }
SUB=$(oci compute instance list-vnics --instance-id "$ID" --query 'data[0]."subnet-id"' --raw-output)
for SL in $(oci network subnet get --subnet-id "$SUB" --query 'data."security-list-ids"' --raw-output | tr -d '[]", ' | tr '\n' ' '); do
  oci network security-list get --security-list-id "$SL" --query 'data."ingress-security-rules"' > /tmp/ing.json
  python3 - /tmp/ing.json <<'EOF'
import json,sys
r=json.load(open(sys.argv[1]))
have={(x.get('tcp-options') or {}).get('destination-port-range',{}).get('min') for x in r if x.get('protocol')=='6'}
for p in (80,443):
    if p not in have: r.append({"protocol":"6","source":"0.0.0.0/0","source-type":"CIDR_BLOCK","is-stateless":False,"tcp-options":{"destination-port-range":{"min":p,"max":p}},"description":"Con Nuoc API"})
json.dump(r,open(sys.argv[1],'w'))
EOF
  oci network security-list update --security-list-id "$SL" --ingress-security-rules file:///tmp/ing.json --force >/dev/null && echo "✅ Đã mở 80, 443 ở $SL"
done
