# Bản đồ cộng đồng – cài đặt Supabase

**Trạng thái (10/11/2026): đã cài xong** – migration đã chạy, đã bật đăng nhập ẩn danh. Các bước dưới chỉ cần khi dựng lại dự án.

Dự án: `<mã-dự-án>` → `<CN_SUPABASE_URL>`

## 1. Tạo bảng (một lần)

Trong thư mục repo đã `supabase link`:

```bash
supabase db push
```

Lệnh này chạy `supabase/migrations/20261110000000_cong_dong.sql`: tạo bảng `shared_catches` và `catch_reports`, quy tắc quyền (RLS), giới hạn 20 bài/24 giờ và hàm báo cáo `report_catch`. Không có CLI thì dán file đó vào **SQL Editor → Run**.

## 2. Bật đăng nhập ẩn danh

Dashboard → **Authentication → Sign In / Providers** → bật **Allow anonymous sign-ins**.
Người dùng không cần email hay mật khẩu. Mỗi máy có một tài khoản ẩn danh để xoá được bài của chính mình.

## 3. Lấy key công khai

```bash
supabase projects api-keys --project-ref <mã-dự-án>
```

Lấy key **publishable** (`sb_publishable_…`) và Project URL, đặt vào GitHub Secrets `CN_SUPABASE_KEY`, `CN_SUPABASE_URL` (và `/etc/connuoc.env` trên máy Oracle, hoặc `config.local.json` khi chạy thử) – xem `docs/CAU_HINH.md`. Repo công khai không chứa giá trị thật. **Không bao giờ** dùng key `service_role` / `sb_secret_…` trong app.

## Dữ liệu được chia sẻ

| Gửi lên | Không gửi |
|---|---|
| Loài, số lượng, dài/nặng, hình thức câu, mồi (≤ 60 ký tự) | Ảnh, ghi chú |
| Giờ câu (máy chủ làm tròn về đầu giờ), con nước, triều | Toạ độ chính xác |
| Vị trí là **tâm ô lưới 1/3/5 km** (người dùng chọn, mặc định 3 km) | Tên, email, mã người dùng (không ai đọc được `user_id`) |

- Xem công khai: pha bắt trong 30 ngày (máy chủ cho đọc tối đa 60 ngày).
- Không sửa được bài: sửa pha bắt trong nhật ký thì app gỡ bài cũ và đăng lại.
- Xoá pha bắt hoặc chọn "Không" rồi lưu thì bài bị gỡ khỏi máy chủ.
- 3 người khác nhau báo cáo sai/spam thì bài bị ẩn.
- Mất mạng: chia sẻ/gỡ được xếp hàng, có mạng lại thì tự gửi.

## Lưu ý gói miễn phí

- Dự án miễn phí bị **tạm dừng nếu 7 ngày không có hoạt động**. Khi đó vào Dashboard bấm Restore; app vẫn chạy bình thường, chỉ thiếu phần cộng đồng.
- Nếu bị spam tạo tài khoản ẩn danh, bật CAPTCHA trong Authentication → Attack Protection.

## Đã kiểm thử

- Migration chạy trên PostgreSQL 16 có giả lập vai trò `anon`/`authenticated` và `auth.uid()` (chạy 2 lần không lỗi). Kết quả: khách không đăng được; tên loài lạ, toạ độ ngoài VN, pha bắt quá 30 ngày đều bị chặn; không tự đặt được `user_id` của người khác; không sửa được; khách không đọc được `user_id`; B không xoá được bài của A; bài thứ 21 trong 24 giờ bị chặn; 3 báo cáo thì bài bị ẩn; không tự báo cáo bài mình.
- App: Playwright với Supabase giả lập (đăng, đọc theo khung bản đồ, gỡ, xoá, báo cáo, hàng đợi khi mất mạng; 320/375/390 px).
- Dự án thật: đăng nhập ẩn danh, khách đăng bị chặn, đăng/đọc/xoá, khách đọc `user_id` bị chặn; app trong Chromium đăng → hiện trên bản đồ cộng đồng → gỡ (bảng đã dọn sạch dữ liệu thử).
