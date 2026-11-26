#!/usr/bin/env bash
# Dựng DỊCH VỤ AI NHÌN ẢNH cho tính năng Ống kính (Oracle Always Free, CPU ARM, không GPU).
#   Máy AI riêng (khuyên dùng, A1 Flex 3 OCPU / 18 GB):   sudo bash ai-setup.sh
#   Chạy chung trên máy connuoc-arm (đã nâng lên 4 OCPU / 24 GB): sudo bash /opt/connuoc/repo/ops/oracle/ai-setup.sh --local
#   Tuỳ chọn: --from <thư mục code>   (không dùng git)      --vlm 2b|4b|off   (mô hình phân tích sâu, mặc định 4b)
# Cài: Python + PyTorch (CPU), Florence-2 base, CLIPSeg, BioCLIP 2, llama.cpp + Qwen3-VL (GGUF 4-bit); dịch vụ systemd
#   connuoc-vision (server/vision/service.py, cổng 8790) và connuoc-vlm (llama-server, cổng 8791, chỉ 127.0.0.1).
# Không ghi ảnh ra đĩa, không ghi log yêu cầu. Mô hình lưu ở /opt/connuoc/models (~10 GB).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Chạy bằng sudo: sudo bash $0"; exit 1; }
U=connuoc BASE=/opt/connuoc REPO_URL=git@github.com:thinhlb91/Fishing.git FROM="" LOCAL=0 VLM=4b
while [ $# -gt 0 ]; do case "$1" in --local) LOCAL=1; shift;; --from) FROM=$2; shift 2;; --vlm) VLM=$2; shift 2;; *) echo "Tham số lạ: $1"; exit 2;; esac; done
say(){ printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
MEM=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo); CPU=$(nproc)
say "Máy: $CPU lõi, $MEM MB RAM ($(uname -m))"
[ "$MEM" -ge 11000 ] || echo "⚠️  RAM dưới 12 GB: nên dùng --vlm 2b hoặc --vlm off"

say "Gói hệ thống"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq; apt-get install -y -qq git curl rsync ca-certificates python3 python3-venv python3-pip build-essential cmake iptables >/dev/null

id "$U" >/dev/null 2>&1 || useradd --system --create-home --home-dir /home/$U --shell /bin/bash "$U"
mkdir -p "$BASE" "$BASE/models"; chown "$U:$U" "$BASE" "$BASE/models"
# --from: chép code (không kèm .git → không tự kéo mã; cập nhật: git pull ở thư mục nguồn rồi chạy lại script với --from)
if [ -n "$FROM" ]; then mkdir -p "$BASE/repo"; rsync -a --delete --exclude node_modules --exclude .git "$FROM/" "$BASE/repo/"; chown -R "$U:$U" "$BASE/repo"
elif [ ! -d "$BASE/repo/.git" ]; then
  say "Lấy code (deploy key chỉ đọc)"
  sudo -u "$U" mkdir -p /home/$U/.ssh; [ -f /home/$U/.ssh/id_ed25519 ] || sudo -u "$U" ssh-keygen -q -t ed25519 -N '' -f /home/$U/.ssh/id_ed25519 -C connuoc-ai
  echo; echo "Dán khoá này vào GitHub → repo → Settings → Deploy keys → Add deploy key (KHÔNG tick Allow write access):"; echo; cat /home/$U/.ssh/id_ed25519.pub; echo
  read -r -p "Thêm xong thì nhấn Enter… " _
  sudo -u "$U" sh -c "ssh-keyscan -t ed25519 github.com >> /home/$U/.ssh/known_hosts 2>/dev/null"; sudo -u "$U" git clone -q "$REPO_URL" "$BASE/repo"
fi
[ -f "$BASE/repo/server/vision/service.py" ] || { echo "❌ Thiếu $BASE/repo/server/vision/service.py"; exit 1; }

say "Python + PyTorch CPU + Florence-2 + BioCLIP (vài phút)"
V=$BASE/vision-venv; [ -d "$V" ] || sudo -u "$U" python3 -m venv "$V"
sudo -u "$U" "$V/bin/pip" install -q --upgrade pip
# aarch64: bản torch trên PyPI là bản CPU; x86: lấy bản CPU cho nhẹ
if [ "$(uname -m)" = x86_64 ]; then sudo -u "$U" "$V/bin/pip" install -q torch torchvision --index-url https://download.pytorch.org/whl/cpu; else sudo -u "$U" "$V/bin/pip" install -q torch torchvision; fi
sudo -u "$U" "$V/bin/pip" install -q "transformers>=4.56" open_clip_torch pillow timm einops huggingface_hub
say "Tải mô hình (~2,6 GB Florence-2 base + BioCLIP 2 + CLIPSeg)"
sudo -u "$U" env HF_HOME=$BASE/models/hf HF_HUB_DISABLE_XET=1 "$V/bin/python" - <<'EOF'
from huggingface_hub import snapshot_download
for r in [l.strip() for l in open('/opt/connuoc/repo/server/vision/models.txt') if l.strip() and not l.startswith('#')]: print(r, snapshot_download(r))
EOF

if [ "$VLM" != off ]; then
  say "llama.cpp (biên dịch cho CPU này) + Qwen3-VL $VLM"
  L=$BASE/llama.cpp
  if [ ! -x "$L/build/bin/llama-server" ]; then
    [ -d "$L/.git" ] || sudo -u "$U" git clone -q --depth 1 https://github.com/ggml-org/llama.cpp "$L"
    sudo -u "$U" sh -c "cd $L && cmake -B build -DGGML_NATIVE=ON -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF >/dev/null && cmake --build build -j $CPU --target llama-server >/dev/null"
  fi
  N=$([ "$VLM" = 2b ] && echo 2B || echo 4B)
  for f in "Qwen3VL-$N-Instruct-Q4_K_M.gguf" "mmproj-Qwen3VL-$N-Instruct-F16.gguf"; do
    [ -s "$BASE/models/$f" ] || sudo -u "$U" curl -fsSL -o "$BASE/models/$f" "https://huggingface.co/Qwen/Qwen3-VL-$N-Instruct-GGUF/resolve/main/$f"
  done
  VT=$(( CPU > 2 ? CPU - 1 : CPU ))
  cat > /etc/systemd/system/connuoc-vlm.service <<EOT
[Unit]
Description=Con Nuoc - Qwen3-VL (llama.cpp) cho phan tich sau
After=network-online.target
[Service]
User=$U
Nice=$([ $LOCAL = 1 ] && echo 15 || echo 5)
ExecStart=$L/build/bin/llama-server -m $BASE/models/Qwen3VL-$N-Instruct-Q4_K_M.gguf --mmproj $BASE/models/mmproj-Qwen3VL-$N-Instruct-F16.gguf --host 127.0.0.1 --port 8791 -c 4096 -t $VT -np 1 --no-webui
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
EOT
  systemctl daemon-reload; systemctl enable --now connuoc-vlm; systemctl restart connuoc-vlm
fi

say "Dịch vụ connuoc-vision"
ENVV=/etc/connuoc-vision.env
if [ ! -f "$ENVV" ]; then
  TOKEN=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)
  if [ $LOCAL = 1 ]; then HOSTV=127.0.0.1; else HOSTV=0.0.0.0; fi
  printf 'VISION_HOST=%s\nVISION_PORT=8790\nVISION_TOKEN=%s\nVLM_URL=http://127.0.0.1:8791\nHF_HOME=%s/models/hf\nHF_HUB_OFFLINE=1\nTHREADS=%s\n' "$HOSTV" "$TOKEN" "$BASE" "$(( CPU > 3 ? 3 : CPU ))" > "$ENVV"
  chmod 600 "$ENVV"; chown "$U" "$ENVV"
fi
cat > /etc/systemd/system/connuoc-vision.service <<EOT
[Unit]
Description=Con Nuoc - dich vu AI nhin anh (Florence-2, CLIPSeg, BioCLIP)
After=network-online.target
[Service]
User=$U
EnvironmentFile=$ENVV
WorkingDirectory=$BASE
Nice=$([ $LOCAL = 1 ] && echo 10 || echo 0)
ExecStart=$V/bin/python -u $BASE/repo/server/vision/service.py
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
EOT
systemctl daemon-reload; systemctl enable --now connuoc-vision; systemctl restart connuoc-vision
# kéo mã mới mỗi 15 phút (máy riêng); dịch vụ khởi động lại mỗi ngày lúc 04:30 để nạp mã mới
if [ $LOCAL = 0 ] && [ -d "$BASE/repo/.git" ]; then
  ( crontab -l -u $U 2>/dev/null | grep -v 'connuoc-pull' || true; echo "*/15 * * * * git -C $BASE/repo pull -q --ff-only >/dev/null 2>&1 # connuoc-pull" ) | crontab -u $U -
fi
( crontab -l 2>/dev/null | grep -v connuoc-vision-restart || true; echo "30 4 * * * systemctl restart connuoc-vision # connuoc-vision-restart" ) | crontab -
# --from <thư mục git>: tự cập nhật mã 15 phút/lần (kéo ở thư mục nguồn → chép sang $BASE/repo → đổi mã thì khởi động lại dịch vụ)
if [ -n "$FROM" ] && [ -d "$FROM/.git" ]; then bash "$BASE/repo/ops/oracle/ai-update.sh" --install "$FROM" || true; fi

if [ $LOCAL = 0 ]; then
  say "Tường lửa trong máy: cổng 8790 chỉ cho mạng nội bộ Oracle (10.0.0.0/8)"
  iptables -C INPUT -p tcp --dport 8790 -s 10.0.0.0/8 -j ACCEPT 2>/dev/null || iptables -I INPUT 5 -p tcp --dport 8790 -s 10.0.0.0/8 -j ACCEPT
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq iptables-persistent >/dev/null 2>&1 || true
  netfilter-persistent save >/dev/null 2>&1 || iptables-save > /etc/iptables/rules.v4 2>/dev/null || true
fi

say "Chờ mô hình nạp xong (1–3 phút)"
for i in $(seq 1 90); do curl -fsS -m 3 http://127.0.0.1:8790/health 2>/dev/null | grep -q '"ok": true' && break; sleep 4; done
curl -fsS -m 3 http://127.0.0.1:8790/health || echo "⚠️  Chưa sẵn sàng – xem: sudo journalctl -u connuoc-vision -n 50"
. "$ENVV"
IPV=$(hostname -I | awk '{print $1}')
echo
echo "✅ Xong. Bước tiếp theo:"
echo "  1) Đo thử:   sudo -u $U env VISION_TOKEN=$VISION_TOKEN $V/bin/python $BASE/repo/server/vision/bench.py"
if [ $LOCAL = 1 ]; then
  echo "  2) Nối API:  sudo bash $BASE/repo/ops/oracle/ai-link.sh http://127.0.0.1:8790 $VISION_TOKEN"
else
  echo "  2) Oracle Cloud Shell → bash mo-cong-ai.sh --https   (mở 80/443 cho chứng chỉ HTTPS)"
  echo "  3) Máy này:  sudo bash $BASE/repo/ops/oracle/ai-https.sh   (HTTPS, chỉ IP connuoc-arm; in lệnh nối cho bước 4)"
  echo "  4) Trên máy connuoc-arm: lệnh ai-link.sh mà bước 3 in ra"
  echo "  (Cùng VCN với connuoc-arm thì có thể nối thẳng, không mã hoá: bash mo-cong-ai.sh; ai-link.sh http://$IPV:8790 <token>)"
fi
