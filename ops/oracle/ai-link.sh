#!/usr/bin/env bash
# Nối API Con Nước (máy connuoc-arm) với dịch vụ AI nhìn ảnh.   sudo bash ai-link.sh <VISION_URL> <VISION_TOKEN>
#   ví dụ: sudo bash /opt/connuoc/repo/ops/oracle/ai-link.sh https://<ip-máy-AI>.sslip.io AbCd…   (máy AI riêng, sau ai-https.sh)
#          sudo bash /opt/connuoc/repo/ops/oracle/ai-link.sh http://127.0.0.1:8790 AbCd…               (chạy chung máy, --local)
# Ghi vào /etc/connuoc-api-vision.env (chỉ root đọc), thêm vào dịch vụ connuoc-api rồi khởi động lại. Gỡ: sudo bash ai-link.sh off
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Chạy bằng sudo"; exit 1; }
D=/etc/systemd/system/connuoc-api.service.d; F=/etc/connuoc-api-vision.env
if [ "${1:-}" = off ]; then rm -f "$D/vision.conf" "$F"; systemctl daemon-reload; systemctl restart connuoc-api; echo "Đã tắt Ống kính AI"; exit 0; fi
[ $# -ge 2 ] || { echo "Cách dùng: sudo bash $0 <VISION_URL> <VISION_TOKEN>"; exit 2; }
URL=$1 TOK=$2
curl -fsS -m 5 "$URL/health" >/dev/null || echo "⚠️  Chưa gọi được $URL/health (máy AI riêng: đã chạy ai-https.sh + mo-cong-ai.sh --https chưa? token đúng chưa?) – vẫn ghi cấu hình"
printf 'VISION_URL=%s\nVISION_TOKEN=%s\n' "$URL" "$TOK" > "$F"; chmod 600 "$F"
mkdir -p "$D"; printf '[Service]\nEnvironmentFile=%s\n' "$F" > "$D/vision.conf"
systemctl daemon-reload; systemctl restart connuoc-api
sleep 3; curl -fsS -m 5 http://127.0.0.1:8787/health && echo && echo "✅ API đã nối dịch vụ AI: $URL"
