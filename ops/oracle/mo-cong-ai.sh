#!/usr/bin/env bash
# Chạy trong Oracle Cloud Shell – mở cổng cho máy AI connuoc-ai ở Security List của mạng chứa nó.
#   bash mo-cong-ai.sh            cổng 8790 CHỈ cho dải VCN (khi connuoc-arm cùng VCN – cách cũ, không mã hoá)
#   bash mo-cong-ai.sh --https    mở 80, 443 cho Internet (Let's Encrypt cần để cấp chứng chỉ; Caddy trên máy AI chỉ cho
#                                 IP connuoc-arm đi qua – xem ai-https.sh) và GỠ mọi luật cổng 8790 (đường cũ không mã hoá)
#   Tên máy khác: thêm tên ở cuối, vd. bash mo-cong-ai.sh --https may-ai-2
set -euo pipefail
MODE=vcn; [ "${1:-}" = --https ] && { MODE=https; shift; }
NAME=${1:-connuoc-ai}; C=$OCI_TENANCY
ID=$(oci compute instance list -c "$C" --display-name "$NAME" --lifecycle-state RUNNING --query 'data[0].id' --raw-output)
[ -n "$ID" ] && [ "$ID" != null ] || { echo "❌ Không thấy máy $NAME đang chạy"; exit 1; }
SUB=$(oci compute instance list-vnics --instance-id "$ID" --query 'data[0]."subnet-id"' --raw-output)
VCN=$(oci network subnet get --subnet-id "$SUB" --query 'data."vcn-id"' --raw-output)
CIDR=$(oci network vcn get --vcn-id "$VCN" --query 'data."cidr-block"' --raw-output)
for SL in $(oci network subnet get --subnet-id "$SUB" --query 'data."security-list-ids"' --raw-output | tr -d '[]", ' | tr '\n' ' '); do
  oci network security-list get --security-list-id "$SL" --query 'data."ingress-security-rules"' > /tmp/ing.json
  python3 - /tmp/ing.json "$CIDR" "$MODE" <<'EOF'
import json,sys
r=json.load(open(sys.argv[1])); cidr, mode = sys.argv[2], sys.argv[3]
port=lambda x: (x.get('tcp-options') or {}).get('destination-port-range',{}).get('min') if x.get('protocol')=='6' else None
if mode=='https':
    n=len(r); r=[x for x in r if port(x)!=8790]; print('  gỡ %d luật cổng 8790' % (n-len(r)))
    have={port(x) for x in r}
    for p in (80,443):
        if p not in have: r.append({"protocol":"6","source":"0.0.0.0/0","source-type":"CIDR_BLOCK","is-stateless":False,"tcp-options":{"destination-port-range":{"min":p,"max":p}},"description":"Con Nuoc AI HTTPS"})
elif not any(port(x)==8790 for x in r):
    r.append({"protocol":"6","source":cidr,"source-type":"CIDR_BLOCK","is-stateless":False,"tcp-options":{"destination-port-range":{"min":8790,"max":8790}},"description":"Con Nuoc AI (noi bo)"})
json.dump(r,open(sys.argv[1],'w'))
EOF
  oci network security-list update --security-list-id "$SL" --ingress-security-rules file:///tmp/ing.json --force >/dev/null \
    && { [ $MODE = https ] && echo "✅ Đã mở 80, 443 ở $SL" || echo "✅ Đã mở 8790 cho $CIDR ở $SL"; }
done
