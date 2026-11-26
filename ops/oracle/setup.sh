#!/usr/bin/env bash
# Cài máy chủ chạy job dữ liệu Con Nước (Oracle Cloud Always Free – Ubuntu 22.04/24.04, ARM hoặc x86).
# Chạy 1 lần (chạy lại được, không mất cấu hình):
#   curl/scp tệp này lên máy rồi:  sudo bash setup.sh
#   tuỳ chọn:  sudo bash setup.sh --repo git@github.com:<chủ>/<repo>.git     (mặc định: repo Con Nước)
#              sudo bash setup.sh --from /đường/dẫn/code                     (không dùng git: chép code có sẵn trên máy)
# Kết quả: người dùng hệ thống "connuoc", code ở /opt/connuoc/repo, khoá ở /etc/connuoc.env (chỉ connuoc đọc được),
#          lịch cron giờ VN, log /var/log/connuoc/<job>.log.  Xem tình trạng: /opt/connuoc/bin/connuoc-status
set -euo pipefail
REPO_URL=git@github.com:thinhlb91/Fishing.git FROM=""
while [ $# -gt 0 ]; do case "$1" in --repo) REPO_URL=$2; shift 2;; --from) FROM=$2; shift 2;; *) echo "Tham số lạ: $1"; exit 2;; esac; done
[ "$(id -u)" = 0 ] || { echo "Chạy bằng sudo: sudo bash $0"; exit 1; }
. /etc/os-release; [ "${ID:-}" = ubuntu ] || echo "⚠️  Script viết cho Ubuntu (máy này: ${PRETTY_NAME:-?}) – vẫn thử tiếp"
U=connuoc BASE=/opt/connuoc LOGD=/var/log/connuoc ENVF=/etc/connuoc.env
say(){ printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

say "Múi giờ Asia/Ho_Chi_Minh (lịch cron viết theo giờ VN)"
timedatectl set-timezone Asia/Ho_Chi_Minh 2>/dev/null || ln -sf /usr/share/zoneinfo/Asia/Ho_Chi_Minh /etc/localtime

say "Gói hệ thống: git, rsync, python3, pdftotext (poppler-utils), osmium-tool, cron"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq ca-certificates curl git rsync unzip cron util-linux python3 python3-pip poppler-utils osmium-tool logrotate >/dev/null
apt-get install -y -qq python3-pyshp python3-shapely >/dev/null 2>&1 || echo "· không cài được pyshp/shapely (chỉ cần cho job hydrorivers chạy tay)"
systemctl enable --now cron >/dev/null 2>&1 || true

say "Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
node -v

# máy nhỏ (< 8 GB RAM): thêm swap 4 GB cho job vùng ô nhiễm
MEM=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
if [ "$MEM" -lt 8000 ] && ! swapon --show | grep -q /swapfile; then
  say "RAM ${MEM} MB – thêm swap 4 GB"
  fallocate -l 4G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=4096 status=none
  chmod 600 /swapfile; mkswap /swapfile >/dev/null; swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Người dùng hệ thống '$U' và thư mục"
id "$U" >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/$U --shell /bin/bash "$U"
mkdir -p "$BASE"/{bin,work,cache,state} "$LOGD"
chown -R "$U:$U" "$BASE" "$LOGD"

say "Code"
if [ -n "$FROM" ]; then
  rsync -a --delete --exclude node_modules "$FROM/" "$BASE/repo/"; chown -R "$U:$U" "$BASE/repo"
  echo "Đã chép code từ $FROM (không có git: muốn cập nhật thì chép lại rồi chạy lại setup.sh --from …)"
elif [ -d "$BASE/repo/.git" ]; then
  sudo -u "$U" git -C "$BASE/repo" pull -q --ff-only && echo "Đã cập nhật code" || echo "· git pull lỗi – giữ code đang có"
else
  K=/home/$U/.ssh/id_ed25519
  if [ ! -f "$K" ]; then sudo -u "$U" mkdir -p -m 700 /home/$U/.ssh; sudo -u "$U" ssh-keygen -q -t ed25519 -N '' -C "connuoc-jobs@$(hostname)" -f "$K"; fi
  sudo -u "$U" bash -c "ssh-keyscan -t ed25519 github.com >> ~/.ssh/known_hosts 2>/dev/null; sort -u -o ~/.ssh/known_hosts ~/.ssh/known_hosts"
  echo; echo "Repo private → cần 'deploy key' CHỈ ĐỌC. Mở GitHub: repo → Settings → Deploy keys → Add deploy key,"
  echo "dán khoá dưới đây, KHÔNG tick 'Allow write access':"; echo; cat "$K.pub"; echo
  read -rp "Thêm xong thì nhấn Enter để clone… " _
  until sudo -u "$U" git clone -q "$REPO_URL" "$BASE/repo"; do read -rp "Clone lỗi – kiểm tra deploy key rồi nhấn Enter để thử lại (Ctrl+C để thoát)… " _; done
fi
[ -f "$BASE/repo/tools/db_sync.js" ] || { echo "Không thấy code Con Nước ở $BASE/repo"; exit 1; }

say "Khoá CSDL ($ENVF)"
touch "$ENVF"; chown root:"$U" "$ENVF"; chmod 640 "$ENVF"
if ! grep -q '^SUPABASE_SERVICE_ROLE_KEY=.' "$ENVF"; then
  read -rsp "Dán SUPABASE_SERVICE_ROLE_KEY (Supabase → Project Settings → API Keys → secret / service_role), không hiện lên màn hình: " KEY || KEY=""; echo
  [ -n "$KEY" ] && echo "SUPABASE_SERVICE_ROLE_KEY=$KEY" >> "$ENVF" || echo "· bỏ trống – thêm sau bằng: sudo nano $ENVF"
fi
# địa chỉ CSDL + khoá publishable (chỉ đọc): repo công khai không chứa → lấy ở đây (server/config.js đọc tệp này)
if ! grep -q '^CN_SUPABASE_URL=.' "$ENVF"; then
  read -rp "Dán CN_SUPABASE_URL (Supabase → Project Settings → API → Project URL, dạng https://<mã>.supabase.co): " V || V=""
  [ -n "$V" ] && echo "CN_SUPABASE_URL=$V" >> "$ENVF" || echo "· bỏ trống – thêm sau bằng: sudo nano $ENVF"
fi
if ! grep -q '^CN_SUPABASE_KEY=.' "$ENVF"; then
  read -rp "Dán CN_SUPABASE_KEY (khoá publishable sb_publishable_…, KHÔNG phải khoá secret): " V || V=""
  [ -n "$V" ] && echo "CN_SUPABASE_KEY=$V" >> "$ENVF" || echo "· bỏ trống – thêm sau bằng: sudo nano $ENVF"
fi
if ! grep -q '^GITHUB_TOKEN=' "$ENVF"; then
  echo "Token GitHub CHỈ ĐỌC để Oracle biết GitHub đã chạy job chưa (github.com → Settings → Developer settings → Fine-grained tokens:"
  echo "chỉ repo này, quyền Actions: Read-only). Bỏ trống = Oracle luôn chạy thay mọi job (không chia với GitHub)."
  read -rsp "Dán GITHUB_TOKEN (không hiện lên màn hình): " GT || GT=""; echo
  echo "GITHUB_TOKEN=$GT" >> "$ENVF"
fi
grep -q '^GBIF_USER=' "$ENVF" || cat >> "$ENVF" <<'EOT'
# Chế độ chạy (xem ops/oracle/README.md): bỏ trống = job nhẹ chạy dự phòng cho GitHub, job nặng Oracle chạy chính.
#   CONNUOC_MODE=always → mọi job chạy trên Oracle · CONNUOC_MODE_<job>=always|fallback|off (vd. CONNUOC_MODE_occ_map=off)
CONNUOC_MODE=
# Tuỳ chọn – job occ-map (tải GBIF): điền nếu có tài khoản GBIF
GBIF_USER=
GBIF_PWD=
GBIF_EMAIL=
# Tuỳ chọn – báo khi job lỗi: URL nhận POST nội dung tin (vd. https://ntfy.sh/<tên-kênh-riêng-khó-đoán>)
NOTIFY_URL=
EOT

say "Lệnh chạy job, lịch cron, xoay vòng log"
install -m 755 -o "$U" -g "$U" "$BASE/repo/ops/oracle/run-job.sh" "$BASE/bin/connuoc-job"
install -m 755 -o "$U" -g "$U" "$BASE/repo/ops/oracle/status.sh" "$BASE/bin/connuoc-status"
sed "s#@BIN@#$BASE/bin/connuoc-job#" "$BASE/repo/ops/oracle/crontab" | crontab -u "$U" -
cat > /etc/logrotate.d/connuoc <<EOT
$LOGD/*.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  copytruncate
}
EOT
crontab -l -u "$U" | grep -v '^#' | grep connuoc-job

say "Tự kiểm tra (test job vùng ô nhiễm trên dữ liệu giả lập, không ghi CSDL)"
if sudo -u "$U" CONNUOC_NO_PULL=1 "$BASE/bin/connuoc-job" selftest; then echo "✅ Máy đã sẵn sàng"; else echo "❌ Tự kiểm tra lỗi – xem $LOGD/selftest.log"; fi
tail -n 4 "$LOGD/selftest.log"
cat <<EOT

Xong. Việc nên làm tiếp:
  • Chạy thử 1 job thật (ghi CSDL):   sudo -u $U $BASE/bin/connuoc-job pollution-rss
  • Tính vùng ô nhiễm lần đầu:        sudo -u $U $BASE/bin/connuoc-job pollution-zones   (tải OSM ~300 MB, 10–40 phút)
  • Xem tình trạng:                   $BASE/bin/connuoc-status        ·  log 1 job: $BASE/bin/connuoc-status pollution-zones
  • Lịch chạy:                        sudo crontab -l -u $U
EOT
