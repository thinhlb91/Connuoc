# Build 2 app iOS độc lập trên Mac

Repo có **2 app iOS riêng**, mỗi app một thư mục, một project Xcode, một mã ứng dụng (bundle id). Cài song song trên cùng iPhone được.

| | App câu cá **Con Nước** | App ô nhiễm **Hồ Sơ Con Nước** |
|---|---|---|
| Thư mục | `ios-native/` | `ios-hoso/` |
| Lệnh mở Xcode | `./ios-native/open-xcode.sh` | `./ios-hoso/open-xcode.sh` |
| Project / target | `ConNuoc.xcodeproj` / **ConNuoc** | `HoSo.xcodeproj` / **HoSo** |
| Bundle id | `io.github.thinhlebaodn.connuoc` (đã có trên App Store Connect) | `io.github.thinhlebaodn.hoso` (MỚI – chưa có trên App Store Connect) |
| Tên trên màn hình | Con Nước | Hồ Sơ Con Nước |
| Máy chủ | `/v1` (tính toán) + `/v2` | chỉ `/v2` |
| Workflow GitHub (bấm tay) | **App iOS native** (build + TestFlight) | **App iOS Hồ Sơ** (chỉ build kiểm tra) |

Hai project **không phụ thuộc nhau**: build app này không cần mở app kia. Chỉ dùng chung máy chủ.

## 1. Lấy code (1 lần cho cả 2 app)

Máy chưa có repo:
```bash
git clone https://github.com/thinhlb91/Fishing.git
```
```bash
cd Fishing
```
Mỗi lần cập nhật:
```bash
git checkout main && git pull
```

## 2. Build app câu cá Con Nước
```bash
./ios-native/open-xcode.sh
```
Xcode: target **ConNuoc** → Signing & Capabilities → Team → chọn iPhone → ▶ (⌘R).

## 3. Build app Hồ Sơ Con Nước
Đóng cửa sổ Xcode của app kia (không bắt buộc, chỉ cho đỡ nhầm), rồi:
```bash
./ios-hoso/open-xcode.sh
```
Xcode: target **HoSo** → Signing & Capabilities → Team → chọn iPhone → ▶ (⌘R).

## Lưu ý
- Sau mỗi lần `git pull`: chạy lại đúng script của app cần build (project sinh lại; chọn lại Team).
- **Apple ID miễn phí**: app chạy 7 ngày rồi phải build lại; tối đa 3 app tự ký trên 1 iPhone.
- iPhone báo "Nhà phát triển không tin cậy": Cài đặt → Cài đặt chung → VPN & Quản lý thiết bị → tin cậy Apple ID.
- Bật **Developer Mode** trên iPhone: Cài đặt → Quyền riêng tư & Bảo mật → Chế độ nhà phát triển.
- **TestFlight / App Store cho Hồ Sơ** (khi cần): developer.apple.com → Identifiers → ＋ App ID `io.github.thinhlebaodn.hoso`, rồi App Store Connect → Ứng dụng → ＋ ứng dụng mới với bundle id đó. Sau đó Xcode → Product → Archive → Distribute App. App câu cá giữ nguyên bản ghi cũ.
- Build lỗi: mở bảng lỗi (⌘5), gửi dòng `error:` kèm tên tệp, số dòng.
- Hồ Sơ cần migration CSDL `supabase/migrations/20261126120000_app_ho_so.sql` (Supabase → SQL Editor → dán → Run) cho phần Trạm, Cảnh báo, Giả thuyết – Việc.
