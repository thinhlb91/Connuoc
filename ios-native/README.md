# Con Nước – app iOS native (SwiftUI)

App iOS viết bằng Swift/SwiftUI, **không** bọc trang web. Giao diện, bản đồ (MapKit), vị trí (CoreLocation), thông báo, ảnh, nhật ký đều là thành phần gốc của iOS.

**Toàn bộ logic** (mô hình dự báo, thuỷ triều KTTV, "ở đây có cá gì", vùng nước, ô nhiễm, độ mặn, dòng chảy, cộng đồng, ảnh loài) **dùng chung với bản web**: `src/build.py` ghép `src/headless.js` + nguyên các mô-đun web + `src/ios-engine.js` thành `ConNuoc/Resources/engine.js`. App chạy file này bằng **JavaScriptCore** (thư viện có sẵn của iOS, không phải WebView) ở chế độ "không giao diện":

- `headless.js` giả lập những gì trình duyệt có: `fetch` (Swift tải bằng URLSession), hẹn giờ, `localStorage` (lưu bền trong máy), DOM "trơ" (phần vẽ HTML của web chạy nhưng không làm gì).
- `ios-engine.js` gom kết quả thành JSON (`CN.forecast`, `CN.here`, `CN.waterInfo`, `CN.flowAt`…) để SwiftUI vẽ; các hàm vẽ của web (`renderDash`, `renderFishHere`…) chỉ báo cho Swift biết dữ liệu đã đổi.
- Sửa logic ở `src/` một chỗ, chạy `python3 src/build.py`, web và iOS cùng đổi.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `ConNuoc/App` | `ConNuocApp` (tab chính), `AppState` (lựa chọn, vị trí, dự báo), `CatchStore` (nhật ký + ảnh) |
| `ConNuoc/Engine` | `Engine` (JavaScriptCore, chạy trên hàng đợi riêng – không chặn giao diện), `Models` |
| `ConNuoc/Services` | Open-Meteo, dữ liệu cộng đồng (Supabase, chỉ tải khi có bản mới), vị trí, thông báo |
| `ConNuoc/Views` | Dự báo, Thiết lập, Chọn vị trí, Bản đồ (MapKit, gom cụm ~6.500 điểm), Nhật ký, Cẩm nang |
| `project.yml` | cấu hình XcodeGen (sinh `ConNuoc.xcodeproj`) |

Mã ứng dụng (bundle id) giữ nguyên `io.github.thinhlebaodn.connuoc` → bản native cập nhật thẳng lên app đã tạo trên App Store Connect.

## Build trên Mac bằng Xcode

Cần: Mac có **Xcode 26** trở lên (App Store), [Homebrew](https://brew.sh), Apple ID (miễn phí là chạy được trên iPhone của bạn 7 ngày; tài khoản Apple Developer để chạy lâu dài và nộp App Store).

```bash
git clone https://github.com/thinhlb91/Fishing.git
```

```bash
cd Fishing && git checkout main && git pull
```

```bash
./ios-native/open-xcode.sh
```

Script tự cài XcodeGen (nếu chưa có), sinh `ConNuoc.xcodeproj` từ `project.yml` rồi mở Xcode. Trong Xcode:

1. Chọn target **ConNuoc** → tab **Signing & Capabilities** → **Team**: chọn Apple ID / team của bạn (lần đầu: Xcode → Settings → Accounts → ＋ thêm Apple ID).
2. Thanh trên cùng: chọn máy ảo iPhone, hoặc cắm iPhone (bật **Developer Mode**: Cài đặt → Quyền riêng tư & Bảo mật → Chế độ nhà phát triển).
3. Bấm ▶ (⌘R). Chạy trên iPhone thật lần đầu: Cài đặt → Cài đặt chung → VPN & Quản lý thiết bị → tin cậy nhà phát triển.
4. Nộp App Store: Product → Archive → Distribute App → App Store Connect.

- Repo private: `git clone` cần đăng nhập GitHub (GitHub Desktop, hoặc `gh auth login`).
- Sau mỗi lần pull code mới: chạy lại `./ios-native/open-xcode.sh` (project sinh lại; Team phải chọn lại ở bước 1).
- Sửa logic ở `src/` thì chạy `cd src && python3 build.py` để cập nhật `engine.js` (cần `npm install --no-save leaflet@1.9.4` lần đầu).

## Build & TestFlight trên GitHub

- Chỉ chạy khi bấm tay: Actions → **App iOS native** → Run workflow, `testflight = 0` để build thử cho máy ảo.
- Đẩy TestFlight: Actions → **App iOS native** → Run workflow → `testflight = 1`. Dùng 4 secret giống workflow **App di động** (`APPSTORE_KEY_ID`, `APPSTORE_ISSUER_ID`, `APPSTORE_KEY_P8`, `APPLE_TEAM_ID`).

## Tính năng

- **Dự báo**: xác suất cá ăn theo giờ trong 7 ngày cho từng loài (lý do, tầng nước, giờ đẹp, kiểu ăn), chạm từng giờ để xem; thời tiết; mặt trời/mặt trăng/âm lịch/solunar; nhắc giờ cá ăn.
- **Thuỷ triều**: mô hình Open-Meteo, tự dời giờ theo bản tin KTTV Quốc gia khi gần trạm; thẻ bản tin KTTV (nước lớn/ròng hôm nay và 3 ngày tới).
- **Độ sâu đáy**: nhập độ sâu dò được → tầng nước theo mét, khoảng phao → lưỡi, tự chỉnh theo triều.
- **Ở đây có cá gì?**: gộp nhật ký của bạn, iNaturalist (≤ 6 tháng & cũ hơn), GBIF/OBIS, khảo sát khoa học, lưu vực, thả cá tái tạo, pha bắt cộng đồng, điểm câu; tự nhận diện nơi câu (OSM) hoặc chọn tay; đánh dấu loài bạn câu được.
- **Bản đồ (MapKit)**: ~6.500 điểm câu gom cụm, ảnh vệ tinh, lớp sông/kênh/hồ/ao (OpenFreeMap) – chạm để xem có cá gì, chất lượng nước, độ mặn, "có nên ăn"; bấm giữ để lần dòng chảy (thượng/hạ nguồn, nguồn ô nhiễm dọc dòng, ảnh hưởng triều); lớp ghi nhận cá, ô nhiễm & độ mặn, pha bắt cộng đồng 30 ngày.
- **Nhật ký**: ảnh (thư viện / chụp), vị trí (GPS / ghim bản đồ), mồi, cách câu; chia sẻ lên bản đồ cộng đồng (vị trí làm mờ 1–5 km, đăng nhập ẩn danh), gỡ, xoá mọi bài đã chia sẻ; xuất JSON.
- **Cẩm nang**: loài cá (ảnh có ghi công tác giả, tập tính, tín hiệu cắn câu, tầng nước, mồi), kỹ thuật câu, quyền riêng tư.
- **Mất mạng**: dự báo đã lưu ≤ 7 ngày cùng chỗ, dữ liệu KTTV/cộng đồng/vùng nước đã tải dùng lại.
