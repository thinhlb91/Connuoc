#!/usr/bin/env bash
# Máy AI tự cập nhật mã (dùng khi cài bằng ai-setup.sh --from <thư mục git của người dùng ubuntu>):
#   kéo mã mới ở thư mục nguồn (git pull bằng khoá của chủ thư mục) → chép sang /opt/connuoc/repo → dịch vụ AI đổi mã thì khởi động lại.
#   Cài 1 lần (cron 15 phút/lần):   sudo bash ~/Fishing/ops/oracle/ai-update.sh --install
#   Chạy tay:                        sudo bash /opt/connuoc/repo/ops/oracle/ai-update.sh
#   Log: /var/log/connuoc/ai-update.log
set -uo pipefail
[ "$(id -u)" = 0 ] || { echo "Chạy bằng sudo"; exit 1; }
BASE=${AI_BASE:-/opt/connuoc}; CONF=${AI_CONF:-/etc/connuoc-ai-src}; LOG=${AI_LOG:-/var/log/connuoc/ai-update.log}; SYSTEMCTL=${AI_SYSTEMCTL:-systemctl}   # AI_*: chỉ để test
if [ "${1:-}" = --install ]; then
  SRC=${2:-$(cd "$(dirname "$0")/../.." && pwd)}
  [ -d "$SRC/.git" ] || { echo "❌ $SRC không phải thư mục git"; exit 1; }
  echo "$SRC" > "$CONF"; mkdir -p "$(dirname "$LOG")"
  [ -n "${AI_NOCRON:-}" ] || ( crontab -l 2>/dev/null | grep -v connuoc-ai-update || true; echo "*/15 * * * * bash $BASE/repo/ops/oracle/ai-update.sh >> $LOG 2>&1 # connuoc-ai-update" ) | crontab -
  echo "✅ Đã cài tự cập nhật mỗi 15 phút (nguồn: $SRC). Chạy thử lần đầu:"; exec bash "$0"
fi
SRC=$(cat "$CONF" 2>/dev/null); [ -n "$SRC" ] && [ -d "$SRC/.git" ] || { echo "$(date '+%F %T') chưa cài nguồn – chạy --install"; exit 1; }
OWNER=$(stat -c %U "$SRC")
H(){ cat "$BASE/repo/server/vision/"*.py "$BASE/repo/server/vision/protos/"* "$BASE/repo/server/vision/taxa/"* "$BASE/repo/server/vision/trashseg/"* 2>/dev/null | sha256sum | cut -c1-16; }   # mã, ảnh mẫu cá, danh sách mọi loài cá, mô hình tách rác đổi → khởi động lại
before=$(H)
sudo -u "$OWNER" git -C "$SRC" pull -q --ff-only 2>&1 | tail -2
rsync -a --delete --exclude node_modules --exclude .git "$SRC/" "$BASE/repo/" || { echo "$(date '+%F %T') chép mã lỗi"; exit 1; }
id connuoc >/dev/null 2>&1 && chown -R connuoc:connuoc "$BASE/repo"
after=$(H)
# mô hình mới trong server/vision/models.txt → tải trước khi khởi động lại (dịch vụ chạy HF_HUB_OFFLINE=1 nên không tự tải được)
PY=${AI_PY:-$BASE/vision-venv/bin/python}; ML="$BASE/repo/server/vision/models.txt"; MK="$BASE/models/.models-ok"
if [ -f "$ML" ] && [ "$(sha256sum < "$ML")" != "$(cat "$MK" 2>/dev/null)" ]; then
  if sudo -u "${AI_USER:-connuoc}" env HF_HOME="$BASE/models/hf" HF_HUB_DISABLE_XET=1 "$PY" -c "
import sys
from huggingface_hub import snapshot_download
for r in [l.strip() for l in open(sys.argv[1]) if l.strip() and not l.startswith('#')]: snapshot_download(r)" "$ML"; then
    sha256sum < "$ML" > "$MK"; echo "$(date '+%F %T') đã tải mô hình theo models.txt"; before=force
  else echo "$(date '+%F %T') tải mô hình lỗi – thử lại lần sau"; fi
fi
if [ "$before" != "$after" ]; then $SYSTEMCTL restart connuoc-vision; echo "$(date '+%F %T') mã dịch vụ AI đổi ($(git -C "$SRC" log -1 --format=%h)) → đã khởi động lại connuoc-vision"
else echo "$(date '+%F %T') không đổi ($(git -C "$SRC" log -1 --format=%h))"; fi
