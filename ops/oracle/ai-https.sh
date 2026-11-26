#!/usr/bin/env bash
# MÃ HOÁ đường connuoc-arm → máy AI (connuoc-ai): Caddy HTTPS (Let's Encrypt, tên miền miễn phí <ip-có-gạch>.sslip.io)
# trước dịch vụ AI; dịch vụ AI chỉ còn nghe 127.0.0.1:8790, đóng cổng 8790 ra ngoài; tuỳ chọn đổi token.
#   Trên máy AI:  sudo bash /opt/connuoc/repo/ops/oracle/ai-https.sh [--allow <IP connuoc-arm>] [--new-token]
#     --allow     IP công khai của connuoc-arm (BẮT BUỘC; xem: curl -s https://api.ipify.org trên connuoc-arm); IP khác nhận 403.
#     --new-token tạo VISION_TOKEN mới (token cũ từng gửi qua chat) – API ngừng gọi được máy AI tới khi chạy ai-link.sh với token mới.
#     --domain    tên miền riêng thay cho <ip>.sslip.io
# Trước đó: Oracle Cloud Shell → bash mo-cong-ai.sh --https (mở 80/443 ở Security List – Let's Encrypt cần để cấp chứng chỉ;
#   lọc IP do Caddy làm). Sau đó: trên connuoc-arm → sudo bash /opt/connuoc/repo/ops/oracle/ai-link.sh https://<tên miền> <TOKEN>
set -euo pipefail
ALLOW="" NEWTOK=0 DOMAIN=""
ENVV=${AI_ENVV:-/etc/connuoc-vision.env}; CADDYF=${AI_CADDYFILE:-/etc/caddy/Caddyfile}   # AI_*: chỉ để test
while [ $# -gt 0 ]; do case "$1" in --allow) ALLOW=$2; shift 2;; --new-token) NEWTOK=1; shift;; --domain) DOMAIN=$2; shift 2;; *) echo "Tham số lạ: $1"; exit 2;; esac; done
[ -n "$ALLOW" ] || { echo "❌ Thiếu --allow <IP công khai connuoc-arm> (trên connuoc-arm: curl -s https://api.ipify.org)"; exit 2; }
[[ "$ALLOW" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}(/[0-9]{1,2})?$ ]] || { echo "❌ --allow phải là IPv4 (vd. 203.0.113.7)"; exit 2; }
say(){ printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

caddyfile(){ cat <<EOT
# Con Nuoc – dịch vụ AI Ống kính (sinh bởi ops/oracle/ai-https.sh). Chỉ IP $ALLOW (connuoc-arm) được đi qua.
$1 {
	@vao remote_ip $ALLOW 127.0.0.1/8
	handle @vao {
		reverse_proxy 127.0.0.1:8790
	}
	handle {
		respond "khong duoc phep" 403
	}
}
EOT
}

if [ -n "${AI_DRY:-}" ]; then caddyfile "${DOMAIN:-1-2-3-4.sslip.io}"; exit 0; fi   # chỉ in Caddyfile (test)
[ "$(id -u)" = 0 ] || { echo "Chạy bằng sudo"; exit 1; }
[ -f "$ENVV" ] || { echo "❌ Chưa có $ENVV – chạy ai-setup.sh trước"; exit 1; }

if [ -z "$DOMAIN" ]; then IP=$(curl -fsS -m 10 https://api.ipify.org || curl -fsS -m 10 https://ifconfig.me); DOMAIN="${IP//./-}.sslip.io"; fi
say "Tên miền máy AI: $DOMAIN (chỉ cho $ALLOW)"

say "Caddy"
command -v caddy >/dev/null || { apt-get update -qq; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq caddy >/dev/null; }
[ -f "$CADDYF" ] && ! grep -q 'ai-https.sh' "$CADDYF" && cp "$CADDYF" "$CADDYF.bak.$(date +%s)"
caddyfile "$DOMAIN" > "$CADDYF"
caddy validate --config "$CADDYF" --adapter caddyfile >/dev/null 2>&1 || { echo "❌ Caddyfile lỗi:"; caddy validate --config "$CADDYF" --adapter caddyfile; exit 1; }
systemctl enable caddy >/dev/null 2>&1 || true; systemctl restart caddy

say "Dịch vụ AI chỉ nghe 127.0.0.1$([ $NEWTOK = 1 ] && echo ' + token mới')"
sed -i 's/^VISION_HOST=.*/VISION_HOST=127.0.0.1/' "$ENVV"; grep -q '^VISION_HOST=' "$ENVV" || echo 'VISION_HOST=127.0.0.1' >> "$ENVV"
if [ $NEWTOK = 1 ]; then
  T=$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)
  sed -i "s/^VISION_TOKEN=.*/VISION_TOKEN=$T/" "$ENVV"
fi
systemctl restart connuoc-vision

say "Tường lửa trong máy: mở 80, 443 (Caddy lọc IP); đóng 8790 ra ngoài"
for p in 80 443; do iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport $p -j ACCEPT; done
while R=$(iptables -S INPUT | grep -- '--dport 8790' | head -1) && [ -n "$R" ]; do iptables ${R/-A /-D }; done
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq iptables-persistent >/dev/null 2>&1 || true
netfilter-persistent save >/dev/null 2>&1 || iptables-save > /etc/iptables/rules.v4 2>/dev/null || true

say "Chờ dịch vụ AI nạp mô hình + Caddy lấy chứng chỉ (tới 3 phút)"
ok=0
for i in $(seq 1 45); do
  curl -fsS -m 5 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/health" 2>/dev/null | grep -q '"ok"' && { ok=1; break; }; sleep 4
done
. "$ENVV"
echo
if [ $ok = 1 ]; then echo "✅ HTTPS chạy: https://$DOMAIN/health"; else
  echo "⚠️  Chưa gọi được https://$DOMAIN/health – kiểm tra: đã chạy 'bash mo-cong-ai.sh --https' trong Cloud Shell chưa? sudo journalctl -u caddy -n 30"; fi
echo
echo "Bước tiếp theo – trên máy connuoc-arm (KHÔNG gửi token vào chat):"
echo "  sudo bash /opt/connuoc/repo/ops/oracle/ai-link.sh https://$DOMAIN $VISION_TOKEN"
