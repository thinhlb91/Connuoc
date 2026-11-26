# Hồ Sơ Con Nước – app iOS (SwiftUI)

App chuyên về ô nhiễm nước, tách khỏi app câu cá Con Nước. **Định vị:** biến tín hiệu môi trường rời rạc thành hồ sơ có nguồn gốc,
bản đồ ngữ cảnh và danh sách việc cần xác minh – cho tổ chức cần hiểu rủi ro tại một địa điểm cụ thể.

- **Không chứa logic tính toán**: mọi thứ gọi máy chủ `/v2` (dùng chung với app câu cá – `server/intel/`). Sửa logic ở máy chủ, app không cần cập nhật.
- **Chưa có đăng nhập** (bản công khai): mỗi máy có 1 mã thiết bị ngẫu nhiên (header `x-device-id`). Hồ sơ, điểm theo dõi, trạm, cảnh báo
  gắn với mã này, máy khác không thấy. Duyệt vị trí / số đo cần **khoá người duyệt** (Thêm → Cài đặt).
- iOS 17+, SwiftUI, MapKit, Swift Charts. Không thư viện ngoài.

## Màn hình

| Tab | Nội dung |
|---|---|
| Hôm nay | cảnh báo chưa đọc, điểm theo dõi, sự kiện 7/30 ngày + quanh tôi, hồ sơ đang mở, việc chờ duyệt, độ mới dữ liệu, thống kê đỏ hoá |
| Sự kiện | bảng tin (tìm không dấu, lọc vị trí / loại / quanh tôi), xuất CSV, thêm sự kiện nhập tay (báo trùng) → chi tiết: tài liệu gốc, đoạn trích, SHA-256, nhãn nguồn gốc, ứng viên vị trí, tin trùng / liên quan, **Tạo hồ sơ** |
| Bản đồ | 10 lớp bật/tắt; đoạn sông **đánh giá v2** (vàng nét đứt = "Cao" chỉ do khu dân cư → cần xác minh); chế độ Xem · Thẻ điểm · Bán kính · Vẽ vùng |
| Hồ sơ | theo vòng đời 7 bước → Tổng quan (đánh giá 4 chiều, dòng chảy + cờ topology, nguồn phía trên – đánh dấu sau đập, đối tượng phía dưới, điểm lấy mẫu, điều chưa biết) · Giả thuyết cạnh tranh · Việc · Bằng chứng · Nhật ký; PDF, CSV, link chia sẻ có hạn |
| Thêm | Theo dõi theo điểm + bản tin · Cảnh báo (ngưỡng kéo dài, thiếu dữ liệu, sự kiện mới, mặn) · Số đo + biểu đồ có ngưỡng QCVN · Nhập CSV · Trạm & tình trạng trạm · Chuẩn QCVN 08:2023 · Duyệt · Minh bạch (thẻ mô hình, giấy phép, việc KHÔNG làm) · Nhật ký · Cài đặt |

## Build trên Mac

Cần Mac có Xcode 16+ (App Store), Homebrew, Apple ID.

```bash
git checkout main && git pull
```

```bash
./ios-hoso/open-xcode.sh
```

Trong Xcode: chọn target **HoSo** → Signing & Capabilities → Team (Apple ID của bạn) → chọn iPhone → ▶.
Bundle id `io.github.thinhlebaodn.hoso` (khác app câu cá – cài song song được).

## Máy chủ

- App gọi `<CN_API_URL>/v2/...` (đổi ở Thêm → Cài đặt). Máy chủ Oracle tự kéo mã nhánh **main** mỗi 15 phút →
  API mới của app chỉ có sau khi nhánh này được merge vào main.
- CSDL: các phần Trạm / Cảnh báo / Giả thuyết – Việc cần migration `supabase/migrations/20261126120000_app_ho_so.sql`
  (Supabase → SQL Editor → dán → Run). Chưa áp thì các phần đó báo rõ "CSDL chưa áp migration…", phần còn lại vẫn chạy.
- Tắt bản công khai (chỉ cho khoá API): đặt `INTEL_PUBLIC_APP=0` trong `/etc/connuoc.env`.

## Kiểm tra không cần Mac

`SWIFTC=<swiftc Linux> node tests/h2.test.js`: cú pháp mọi tệp Swift, biên dịch thật phần lõi (Models, APIClient) và giải mã mọi JSON
mẫu của máy chủ (`tests/fixtures/hoso`, do `tests/h1.test.js` sinh), kiểm kiểu giao diện với SwiftUI giả. Không thay được Xcode.
