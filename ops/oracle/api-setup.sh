#!/usr/bin/env bash
# Dựng API tính toán Con Nước trên máy Oracle (chạy SAU setup.sh, trên máy ARM):   sudo bash /opt/connuoc/repo/ops/oracle/api-setup.sh
#  • dịch vụ systemd "connuoc-api": node server/api.js (người dùng connuoc, tự khởi động lại; tự nạp mã mới sau git pull)
#  • Caddy làm HTTPS tự động (Let's Encrypt) cho tên miền miễn phí <ip-có-gạch>.sslip.io (hoặc tên miền riêng: --domain api.vidu.vn)
#  • mở cổng 80/443 trong tường lửa của máy (iptables); cổng của Oracle (Security List) mở bằng ops/oracle/mo-cong.sh trong Cloud Shell
#  • kéo mã mới mỗi 15 phút; ghi địa chỉ API vào CSDL (app_data.cfg) để app tự dùng
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Chạy bằng sudo"; exit 1; }
BASE=/opt/connuoc U=connuoc ENVF=/etc/connuoc.env DOMAIN=""
while [ $# -gt 0 ]; do case "$1" in --domain) DOMAIN=$2; shift 2;; *) echo "Tham số lạ: $1"; exit 2;; esac; done
[ -f "$BASE/repo/server/api.js" ] || { echo "Chưa có code ở $BASE/repo – chạy setup.sh trước (và đợi git pull có server/)"; exit 1; }
say(){ printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

if [ -z "$DOMAIN" ]; then IP=$(curl -fsS -m 10 https://api.ipify.org || curl -fsS -m 10 https://ifconfig.me); DOMAIN="${IP//./-}.sslip.io"; fi
say "Tên miền API: $DOMAIN"

say "Dịch vụ connuoc-api (node server/api.js)"
MEM=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo); POOL=$(( MEM > 10000 ? 4 : MEM > 5000 ? 3 : 2 ))
cat > /etc/systemd/system/connuoc-api.service <<EOT
[Unit]
Description=Con Nuoc - API tinh toan
After=network-online.target
Wants=network-online.target
[Service]
User=$U
WorkingDirectory=$BASE/repo
Environment=PORT=8787 HOST=127.0.0.1 POOL=$POOL NODE_NO_WARNINGS=1
ExecStart=/usr/bin/node --max-old-space-size=$(( MEM * 6 / 10 )) server/api.js
Restart=always
RestartSec=3
[Install]
WantedBy=multi-user.target
EOT
systemctl daemon-reload; systemctl enable --now connuoc-api; systemctl restart connuoc-api

say "Caddy (HTTPS tự động)"
command -v caddy >/dev/null || { apt-get update -qq; apt-get install -y -qq caddy >/dev/null; }
cat > /etc/caddy/Caddyfile <<EOT
$DOMAIN {
	encode gzip
	reverse_proxy 127.0.0.1:8787
}
EOT
systemctl enable caddy >/dev/null 2>&1 || true; systemctl restart caddy

say "Tường lửa trong máy: mở 80, 443"
for p in 80 443; do iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport $p -j ACCEPT; done
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq iptables-persistent >/dev/null 2>&1 || true
netfilter-persistent save >/dev/null 2>&1 || iptables-save > /etc/iptables/rules.v4 2>/dev/null || true

say "Kéo mã mới mỗi 15 phút (API tự nạp lại khi server/ đổi)"
( crontab -l -u $U 2>/dev/null | grep -v 'connuoc-pull' || true; echo "*/15 * * * * git -C $BASE/repo pull -q --ff-only >/dev/null 2>&1 # connuoc-pull" ) | crontab -u $U -

say "Ghi địa chỉ API vào CSDL (app_data.cfg)"
set -a; . "$ENVF"; set +a
# địa chỉ API cho máy chủ / job (server/config.js đọc CN_API_URL từ $ENVF)
if grep -q '^CN_API_URL=' "$ENVF"; then sed -i "s#^CN_API_URL=.*#CN_API_URL=https://$DOMAIN#" "$ENVF"; else echo "CN_API_URL=https://$DOMAIN" >> "$ENVF"; fi
DB=${CN_SUPABASE_URL:-${SUPABASE_URL:-}}
if [ -z "$DB" ]; then echo "⚠️  Thiếu CN_SUPABASE_URL trong $ENVF – chưa ghi cfg (chạy lại setup.sh hoặc sudo nano $ENVF)"
elif [ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]; then
  H=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: application/json" -H "Prefer: resolution=merge-duplicates,return=minimal")
  [[ "$SUPABASE_SERVICE_ROLE_KEY" == sb_* ]] || H+=(-H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY")
  curl -fsS -X POST "$DB/rest/v1/app_data?on_conflict=key" "${H[@]}" \
    -d "[{\"key\":\"cfg\",\"data\":{\"api\":\"https://$DOMAIN\"},\"source\":\"ops/oracle/api-setup.sh\",\"updated_at\":\"$(date -u +%FT%TZ)\"}]" && echo "Đã ghi cfg.api = https://$DOMAIN"
else echo "⚠️  Thiếu SUPABASE_SERVICE_ROLE_KEY – chưa ghi cfg"; fi

say "Kiểm tra"
sleep 6
curl -fsS -m 10 http://127.0.0.1:8787/health && echo
if curl -fsS -m 20 "https://$DOMAIN/health" >/dev/null 2>&1; then echo "✅ API chạy: https://$DOMAIN/health"
else echo "⚠️  Chưa gọi được https://$DOMAIN từ ngoài – mở cổng 80/443 ở Oracle bằng ops/oracle/mo-cong.sh (Cloud Shell), đợi 1–2 phút rồi thử: curl https://$DOMAIN/health"; fi
