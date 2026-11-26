# Cấu hình máy chủ / CSDL (repo công khai)

Repo chỉ chứa **mã nguồn**. Địa chỉ máy chủ API, địa chỉ / mã dự án Supabase, khoá publishable và mọi khoá bí mật **không** nằm trong repo
(test `tests/s1.test.js` chặn việc lỡ ghi vào).

## Ba giá trị cấu hình

| Tên | Ý nghĩa | Ví dụ dạng |
|---|---|---|
| `CN_SUPABASE_URL` | địa chỉ CSDL Supabase | `https://<mã-dự-án>.supabase.co` |
| `CN_SUPABASE_KEY` | khoá **publishable** (chỉ đọc dữ liệu công khai, RLS chặn ghi) | `sb_publishable_…` |
| `CN_API_URL` | máy chủ API Con Nước (`server/api.js`) | `https://<máy-chủ>` |

Khoá ghi `SUPABASE_SERVICE_ROLE_KEY` (và `VISION_TOKEN`, `GITHUB_TOKEN`, khoá Apple/Android…) vẫn như cũ: chỉ ở GitHub Secrets và `/etc/connuoc.env`.

## Mã đọc cấu hình ở đâu

- **Node (máy chủ, job, test)** – `server/config.js`, thứ tự ưu tiên: biến môi trường → `config.local.json` ở gốc repo (đã `.gitignore`, mẫu `config.example.json`) → `/etc/connuoc.env`.
  `server/api.js` thiếu `CN_SUPABASE_URL` / `CN_SUPABASE_KEY` thì **dừng ngay với lỗi rõ ràng** (xem `journalctl -u connuoc-api`).
- **Web / Android / iOS** – mã chỉ có chỗ giữ chỗ `__CN_SUPABASE_URL__`, `__CN_SUPABASE_KEY__`, `__CN_API_URL__` (`src/cfg.js`, `ios-hoso/HoSo/Core/APIClient.swift`, `ios-native/ConNuoc/Views/EvidenceView.swift`).
  Lúc triển khai, `node server/config.js apply <thư mục>` thay bằng giá trị thật:
  - GitHub Pages: `.github/workflows/pages.yml` (chép bản build ra `_site`, chèn, xuất bản)
  - Android: `mobile/scripts/prepare-www.js` (chèn vào `mobile/www`)
  - iOS: `ios-native.yml`, `ios-hoso.yml` (chèn trước khi build)
- **Engine trên máy chủ / test**: `server/api.js` và `tests/harness.js` đưa cấu hình vào engine qua biến `__CN_CFG`.
- Địa chỉ API trong app vẫn **đọc từ CSDL** (`app_data.cfg.api`, do `ops/oracle/api-setup.sh` ghi) – `CN_API_URL` chỉ là giá trị mặc định khi chưa đọc được.

## Lưu ý quan trọng

Địa chỉ CSDL, khoá publishable và địa chỉ API **vẫn nhìn thấy được trong app đã phát hành** (ai mở công cụ dev của trình duyệt hoặc soi gói app đều thấy) –
mọi app có máy chủ đều vậy. Bỏ khỏi repo giúp không phơi bày hạ tầng trong mã nguồn, nhưng **an toàn thật nằm ở**: RLS của Supabase (khoá publishable
chỉ đọc được bảng công khai), khoá ghi chỉ ở máy chủ / GitHub Secrets, máy chủ API kiểm tra khoá / mã thiết bị và giới hạn lượt gọi.

## Thiết lập (một lần)

### 1. Máy Oracle (connuoc-arm) – làm TRƯỚC khi merge mã này vào `main`
Máy chủ tự `git pull` nhánh `main` 15 phút/lần; mã mới không còn địa chỉ CSDL nên phải có cấu hình trước:

```bash
sudo nano /etc/connuoc.env
```
Thêm 3 dòng (giá trị thật):
```
CN_SUPABASE_URL=https://<mã-dự-án>.supabase.co
CN_SUPABASE_KEY=sb_publishable_…
CN_API_URL=https://<máy-chủ>
```
Kiểm tra (không in giá trị): `sudo -u connuoc node /opt/connuoc/repo/server/config.js check` (sau khi đã pull mã mới).
Máy AI (connuoc-ai) không cần.

### 2. GitHub → Settings → Secrets and variables → Actions → New repository secret
`CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL` (cùng giá trị như trên).

### 3. GitHub → Settings → Pages → Build and deployment → Source = **GitHub Actions**
Trang web được xuất bản bởi workflow `pages.yml` (có cấu hình), không còn xuất bản thẳng từ nhánh (bản trong repo chỉ có chỗ giữ chỗ).

### 4. Máy cá nhân / Claude Code (chạy thử, test)
```bash
cp config.example.json config.local.json   # rồi điền giá trị thật – tệp này không bao giờ được commit
```

### 5. Claude Code trên web (session đám mây)
Container mới không có `config.local.json` → đặt 3 biến `CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL` trong phần **Environment variables**
của môi trường Claude Code (claude.ai/code → cài đặt môi trường) để test cần CSDL chạy được.
