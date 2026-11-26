# Chạy job dữ liệu trên Oracle Cloud Always Free (không cần GitHub Actions)

Máy ảo miễn phí chạy đúng các job như workflow GitHub (cùng script trong `tools/`, cùng giờ), ghi vào CSDL Supabase như cũ. App không phải đổi gì.

| Tệp | Việc |
|---|---|
| `setup.sh` | Cài 1 lần: Node 22, python3, pdftotext, osmium, múi giờ VN, swap, người dùng `connuoc`, code, khoá CSDL, cron, xoay vòng log, tự kiểm tra |
| `run-job.sh` | Chạy 1 job (cron gọi bản sao `/opt/connuoc/bin/connuoc-job`): khoá chống chạy trùng → `git pull` → hỏi GitHub đã chạy chưa → chạy các bước → log, nhịp tim |
| `crontab` | Lịch theo giờ VN, giống các workflow |
| `status.sh` | Xem lần chạy gần nhất của từng job + log |

## 1. Tạo máy ảo (khoảng 10 phút)

1. Đăng ký <https://www.oracle.com/cloud/free/> (cần thẻ để xác minh, không bị trừ tiền với tài nguyên Always Free). Chọn **Home Region** gần VN, ví dụ Singapore. Home Region không đổi được về sau.
2. **Compute → Instances → Create instance**:
   - Image: **Canonical Ubuntu 24.04** (hoặc 22.04).
   - Shape: **VM.Standard.A1.Flex** (Ampere ARM), **2 OCPU / 12 GB RAM** là đủ; Always Free cho tới 4 OCPU / 24 GB. Báo *Out of capacity* thì thử Availability Domain khác hoặc lúc khác. Có thể chọn **VM.Standard.E2.1.Micro** (1 GB RAM, x86); setup tự thêm swap, nhưng job vùng ô nhiễm sẽ chậm.
   - Networking: để mặc định (cần public IP để SSH vào). Không cần mở thêm cổng: máy chỉ gọi ra ngoài.
   - Add SSH keys: tải khoá riêng (private key) về máy bạn.
3. SSH vào máy:

```bash
ssh -i ~/Downloads/ssh-key.key ubuntu@<public-ip>
```

## 2. Cài đặt

Repo đang private nên máy chủ cần tải code. Có 2 cách.

**Cách A – git + deploy key chỉ đọc** (khuyên dùng: mỗi lần chạy job tự `git pull` code mới; GitHub lỗi thì vẫn chạy bằng code đang có):

Chép `setup.sh` từ máy bạn lên máy chủ (repo private nên không tải thẳng bằng `curl` được):

```bash
scp -i ~/Downloads/ssh-key.key ops/oracle/setup.sh ubuntu@<public-ip>:
```

```bash
sudo bash setup.sh
```

Script in ra một khoá SSH công khai: vào GitHub → repo → **Settings → Deploy keys → Add deploy key**, dán vào, **không** tick *Allow write access*, rồi nhấn Enter để clone.

**Cách B – không dùng git** (hoàn toàn không phụ thuộc GitHub): chép cả thư mục code lên máy rồi cài từ đó; muốn cập nhật code thì chép lại và chạy lại lệnh này.

```bash
rsync -az --exclude node_modules --exclude .git -e "ssh -i ~/Downloads/ssh-key.key" ./ ubuntu@<public-ip>:~/Fishing/
```

```bash
sudo bash ~/Fishing/ops/oracle/setup.sh --from ~/Fishing
```

Khi được hỏi, dán `CN_SUPABASE_URL` (Project URL), `CN_SUPABASE_KEY` (khoá publishable) – repo công khai không chứa, xem `docs/CAU_HINH.md` – rồi `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API Keys, khoá *secret* / *service_role*). Khoá chỉ nằm ở `/etc/connuoc.env` trên máy chủ, không vào repo. Cuối cùng script tự chạy `selftest`; thấy **✅ Máy đã sẵn sàng** là xong.

## 3. Chạy thử trước khi để cron tự chạy

```bash
sudo -u connuoc /opt/connuoc/bin/connuoc-job pollution-rss
```

```bash
sudo -u connuoc /opt/connuoc/bin/connuoc-job pollution-zones
```

```bash
/opt/connuoc/bin/connuoc-status
```

```bash
/opt/connuoc/bin/connuoc-status pollution-zones 100
```

`pollution-rss` xong sẽ tự chạy `pollution-zones` ở nền (giống `workflow_run` trên GitHub). Lần đầu `pollution-zones` tải bản OSM Việt Nam (~300 MB) và trích bằng osmium, mất khoảng 10–40 phút; bản OSM được dùng lại trong 7 ngày.

## API tính toán cho app (máy chủ Con Nước)

App iOS và web/Android không còn tự tính: máy ARM chạy `server/api.js` (cùng mã engine, có test), app gửi vị trí + lựa chọn, nhận kết quả; app lưu bản gần nhất để xem khi mất sóng.

1. Trên máy ARM (sau `setup.sh`):
```bash
sudo bash /opt/connuoc/repo/ops/oracle/api-setup.sh
```
   Cài dịch vụ `connuoc-api`, HTTPS tự động (Caddy) ở `https://<ip-có-gạch>.sslip.io`, mở tường lửa trong máy, kéo mã mới mỗi 15 phút, ghi địa chỉ API vào CSDL (`app_data.cfg`).
2. Mở cổng 80/443 phía Oracle – upload `ops/oracle/mo-cong.sh` lên Cloud Shell rồi:
```bash
bash mo-cong.sh
```
3. Kiểm tra: `curl https://<ip-có-gạch>.sslip.io/health` → `{"ok":true,…}`.

Theo dõi: `sudo journalctl -u connuoc-api -n 50` · khởi động lại: `sudo systemctl restart connuoc-api`.

## Máy chủ AI cho Ống kính (camera)

Soi chỗ câu / Soi con cá gửi ảnh tới **dịch vụ AI tự chạy** (không mua gói AI): `server/vision/service.py` với Florence-2 base (dò vật thể, tách mặt nước, tìm con cá), BioCLIP 2 + bộ ảnh mẫu `server/vision/protos/` (nhận diện loài), Qwen3-VL 4B qua llama.cpp (phân tích sâu). CPU ARM, không GPU, nằm trong Always Free.

**Cách A – máy AI riêng (khuyên dùng):** tạo máy `connuoc-ai` (VM.Standard.A1.Flex, **3 OCPU / 18 GB**, Ubuntu 24.04, cùng VCN với `connuoc-arm`; máy cũ giữ 1 OCPU / 6 GB → tổng 4/24 miễn phí). Chép `ai-setup.sh` lên máy rồi:
```bash
sudo bash ai-setup.sh
```
Script lấy code bằng deploy key (giống `setup.sh`), cài Python + PyTorch CPU, tải mô hình (~8 GB), biên dịch llama.cpp, tạo dịch vụ `connuoc-vision` (cổng 8790) và `connuoc-vlm` (cổng 8791, chỉ 127.0.0.1), in ra lệnh nối. Rồi: Cloud Shell `bash mo-cong-ai.sh` (mở 8790 trong VCN), và trên `connuoc-arm`:
```bash
sudo bash /opt/connuoc/repo/ops/oracle/ai-link.sh http://<IP nội bộ máy AI>:8790 <VISION_TOKEN>
```
**Mã hoá đường connuoc-arm → máy AI (HTTPS, đang dùng từ 11/2026 vì 2 máy ở 2 VCN trùng dải, phải đi qua IP công khai):** Caddy trên máy AI lấy chứng chỉ Let's Encrypt cho `<ip-có-gạch>.sslip.io`, chỉ cho IP `connuoc-arm` (<IP connuoc-arm>) đi qua (IP khác nhận 403); dịch vụ AI chỉ nghe 127.0.0.1, cổng 8790 bị đóng; `--new-token` đổi token. Ống kính tạm ngừng vài phút giữa bước 2 và bước 3.
1. Oracle Cloud Shell (mở 80/443 – Let's Encrypt cần; gỡ luật 8790 cũ):
```bash
bash mo-cong-ai.sh --https
```
2. Termius vào `connuoc-ai`:
```bash
sudo bash /opt/connuoc/repo/ops/oracle/ai-https.sh --allow <IP connuoc-arm> --new-token
```
   Cuối cùng script in ra lệnh `ai-link.sh https://… <token>` (không gửi token vào chat).
3. Termius vào `connuoc-arm`: dán lệnh vừa in ra. Thấy `✅ API đã nối dịch vụ AI: https://…` là xong. Thử: soi chỗ câu trên app.

**Cách B – chạy chung trên `connuoc-arm`** (đã nâng lên 4 OCPU / 24 GB): `sudo bash /opt/connuoc/repo/ops/oracle/ai-setup.sh --local` rồi `ai-link.sh http://127.0.0.1:8790 <TOKEN>`. Dịch vụ AI chạy ưu tiên thấp (nice) để không làm chậm API.

Đo thử: `sudo -u connuoc env VISION_TOKEN=… /opt/connuoc/vision-venv/bin/python /opt/connuoc/repo/server/vision/bench.py` (tải ảnh mẫu iNaturalist, in thời gian + kết quả + RAM). Tắt Ống kính AI: `sudo bash ai-link.sh off`. Theo dõi: `sudo journalctl -u connuoc-vision -n 50`, `sudo journalctl -u connuoc-vlm -n 50`.

Chi phí: 0 đồng nếu tổng máy A1 ≤ 4 OCPU / 24 GB và tổng ổ đĩa ≤ 200 GB (kiểm cả ổ khởi động của `connuoc-micro`). Không dùng máy GPU (≈ 2 USD/giờ). Giới hạn lượt: `LENS_FAST_DAY` (30), `LENS_DEEP_DAY` (5) trong môi trường dịch vụ `connuoc-api`.

## Chạy cả GitHub lẫn Oracle (tự chuyển khi GitHub hết hạn mức)

| Job | Nơi chạy chính | Dự phòng |
|---|---|---|
| `pollution-rss`, `kttv-tide`, `stocking-rss`, `fresh-species`, `occ-map` (nhẹ, ~700 phút/tháng) | **GitHub** | Oracle, ~25 phút sau giờ GitHub |
| `pollution-zones` (nặng; ghi luôn nguồn thải OSM `ps_*` cho app – thay job "Nguồn thải OSM" quét Overpass nhiều giờ trước đây) | **Oracle** | GitHub |

- **Oracle dự phòng cho GitHub:** tới giờ, Oracle hỏi GitHub API (`tools/runner_state.js github`) xem workflow đã chạy **thành công** trong cửa sổ gần đây chưa. Thành công → bỏ lượt. Đang chạy → chờ (tối đa 25–60 phút). Hết hạn mức, lỗi, không chạy, hoặc không hỏi được GitHub → Oracle chạy thay. Không cần đọc số phút đã dùng: hết phút thì lượt GitHub hỏng ngay, Oracle tự nhận.
- **GitHub dự phòng cho Oracle:** mỗi lượt Oracle ghi "nhịp tim" vào CSDL (`job_state.runner_oracle`). Workflow job nặng trên GitHub kiểm tra trước (< 1 phút): Oracle còn sống (< 26 giờ) và đã chạy job đó thành công gần đây → bỏ lượt; Oracle tắt/hỏng → GitHub chạy. Ép GitHub chạy: *Run workflow* với `force = 1`.
- Cần `GITHUB_TOKEN` trong `/etc/connuoc.env`: fine-grained token **chỉ repo này, Actions: Read-only**. Thiếu token → Oracle coi như GitHub không chạy và tự chạy mọi job.
- Đổi chế độ trong `/etc/connuoc.env`: `CONNUOC_MODE=always` (Oracle chạy hết), hoặc từng job `CONNUOC_MODE_occ_map=off`, `…=fallback`, `…=always`. Chạy tay bỏ kiểm tra: `sudo -u connuoc FORCE=1 /opt/connuoc/bin/connuoc-job <job>`.
- Hiếm khi cả hai cùng chạy một job (GitHub chạy trễ quá giờ Oracle kiểm tra): các job đọc trạng thái mới nhất từ CSDL rồi ghi đè theo khoá, nên chỉ tốn thêm một lượt, không hỏng dữ liệu.

## Có tốn tiền Oracle không?

Không, nếu chỉ dùng tài nguyên **Always Free**:

| Tài nguyên | Always Free | Job Con Nước dùng |
|---|---|---|
| Máy ARM A1 | 4 OCPU, 24 GB RAM (3.000 OCPU-giờ/tháng) | 1 máy 2 OCPU / 12 GB |
| Ổ đĩa | 200 GB tổng | ổ boot ~47 GB, dữ liệu tạm ~2 GB |
| Mạng ra | 10 TB/tháng | < 5 GB/tháng (ghi CSDL, gọi API); tải OSM ~300 MB/tuần là chiều vào, không tính |

Có thể bị tính tiền khi: nâng tài khoản lên *Pay As You Go* rồi chọn shape khác Always Free (vd. E4/E5), tạo quá 200 GB ổ đĩa, thêm Load Balancer/IP… Tài khoản Free (chưa nâng cấp) không trừ tiền được, nhưng Oracle có thể **thu hồi máy rảnh** (CPU, mạng, RAM đều dưới ~20% suốt 7 ngày – job ở đây chạy ngắn nên có thể bị xếp vào diện rảnh). Muốn chắc chắn giữ máy: nâng lên Pay As You Go (vẫn 0 đồng trong hạn mức Always Free) và đặt **Budget** cảnh báo ở mức 1 USD (Billing → Budgets). Nếu máy bị thu hồi, GitHub tự chạy thay job nặng (xem trên), chạy lại `setup.sh` trên máy mới là xong.

## Lịch (giờ VN)

| Job | GitHub | Oracle |
|---|---|---|
| `pollution-rss` | 06:10, 17:10 | 06:35, 17:35 (dự phòng; Oracle chạy thì tính luôn vùng ô nhiễm) |
| `stocking-rss` | 07:40 | 08:05 (dự phòng) |
| `kttv-tide` | 09:45, 11:15 | 10:10, 11:40 (dự phòng) |
| `fresh-species` | 03:20 thứ Hai | 03:50 (dự phòng) |
| `occ-map` | 02:50 Chủ nhật | 03:20 (dự phòng) |
| `pollution-zones` | sau mỗi lượt tin ô nhiễm, 02:40 thứ Hai (chỉ khi Oracle im lặng) | 07:15, 18:15, 02:40 thứ Hai (chính) |

Chạy tay: `hydrorivers` (dữ liệu tĩnh), `selftest`. Đổi lịch: sửa `ops/oracle/crontab` rồi chạy lại `setup.sh`, hoặc `sudo crontab -e -u connuoc`.

## Lưu ý

- **Oracle thu hồi máy rảnh**: tài khoản Always Free có thể bị thu hồi máy ảo nếu CPU, mạng, bộ nhớ đều rất thấp suốt 7 ngày. Các job ở đây chạy hằng ngày nên thường không bị; muốn chắc chắn thì nâng tài khoản lên *Pay As You Go* (vẫn miễn phí trong hạn mức Always Free, nhưng nhớ đặt cảnh báo chi phí).
- **Báo lỗi**: điền `NOTIFY_URL` trong `/etc/connuoc.env` (ví dụ kênh ntfy.sh riêng, tên khó đoán) để nhận tin khi một job lỗi.
- **GBIF**: job `occ-map` cần `GBIF_USER`, `GBIF_PWD`, `GBIF_EMAIL` trong `/etc/connuoc.env` như secrets trên GitHub.
- Đổi khoá CSDL: `sudo nano /etc/connuoc.env`.
