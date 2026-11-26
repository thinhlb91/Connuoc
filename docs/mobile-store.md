# Đưa Con Nước lên App Store và Google Play

App Android nằm trong `mobile/` (Capacitor 8): đóng gói bản web build trong repo, cộng các tính năng gốc của máy. App iOS nộp App Store là bản native ở `ios-native/` (workflow **App iOS native**, cùng 4 secret Apple bên dưới):
vị trí (hộp thoại xin quyền của hệ thống), rung Taptic khi bấm giữ kênh rạch, chia sẻ, **thông báo nhắc trước khung giờ cá ăn đẹp**,
mở được khi mất mạng (dữ liệu đóng gói sẵn, có mạng thì lấy bản mới từ CSDL Supabase), nút Back Android.

- Mã ứng dụng (bundle ID / applicationId): `io.github.thinhlebaodn.connuoc` – **không đổi được sau khi đã lên store**.
- Build: GitHub Actions → **App di động** → Run workflow. Không cần máy Mac: iOS build trên máy Mac của GitHub.
- Chính sách quyền riêng tư: `privacy.html` đóng gói trong cả 2 app (Cẩm nang → Quyền riêng tư). Repo đã chuyển private nên **GitHub Pages không còn**: App Store Connect và Google Play vẫn bắt buộc một **địa chỉ web công khai** cho chính sách – đăng nội dung `privacy.html` lên một trang công khai (vd. GitHub Gist công khai, Google Sites, Notion) rồi điền địa chỉ đó.

## Chi phí, thời gian

| | Apple App Store | Google Play |
|---|---|---|
| Phí | 99 USD/năm (Apple Developer Program) | 25 USD một lần |
| Xác minh | Giấy tờ tùy thân; tài khoản tổ chức cần mã D-U-N-S | Giấy tờ tùy thân, số điện thoại |
| Trước khi lên | TestFlight (tùy chọn), duyệt thường 1–3 ngày | Tài khoản cá nhân mới: **thử kín ≥ 12 người trong 14 ngày** rồi mới xin lên chính thức |
| Yêu cầu kỹ thuật (đã đáp ứng) | Build bằng Xcode 26 / iOS 26 SDK | targetSdk 36 (Android 16) |

## A. iPhone (App Store)

1. **Đăng ký Apple Developer Program**: https://developer.apple.com/programs/enroll/ (cần Apple ID bật xác thực 2 lớp).
2. **Lấy Team ID**: https://developer.apple.com/account → Membership details → Team ID (10 ký tự).
3. **Tạo app trên App Store Connect**: https://appstoreconnect.apple.com → Apps → ＋ New App
   - Platform iOS · Name `Con Nước` (nếu trùng, thêm chữ, vd `Con Nước – Giờ cá ăn`) · Primary language Vietnamese
   - Bundle ID: chọn `io.github.thinhlebaodn.connuoc` (nếu chưa có trong danh sách: Certificates, IDs & Profiles → Identifiers → ＋ → App IDs → nhập đúng mã trên)
   - SKU: `connuoc`
4. **Tạo khoá API để GitHub tự ký và đẩy bản build**: App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys → ＋
   - Name `github-build`, Access **Admin** (cần để Xcode tự tạo chứng chỉ ký) → Generate
   - Ghi lại **Issuer ID** và **Key ID**, bấm **Download API Key** (tệp `AuthKey_XXXX.p8`, chỉ tải được 1 lần).
5. **Thêm 4 secret vào GitHub**: https://github.com/thinhlb91/Fishing/settings/secrets/actions/new
   | Name | Giá trị |
   |---|---|
   | `APPLE_TEAM_ID` | Team ID |
   | `APPSTORE_KEY_ID` | Key ID |
   | `APPSTORE_ISSUER_ID` | Issuer ID |
   | `APPSTORE_KEY_P8` | Mở tệp .p8 bằng TextEdit/Notepad, chép **toàn bộ** (cả dòng BEGIN/END) |
6. **Build**: Actions → App di động → Run workflow (version `1.0.0`). Xong (~15–25 phút) bản build hiện trong App Store Connect → TestFlight sau ít phút xử lý.
7. **Thử trên iPhone**: cài app **TestFlight** từ App Store → App Store Connect → TestFlight → Internal Testing → thêm chính bạn.
8. **Điền trang App Store** (App Store Connect → app → phiên bản 1.0):
   - Ảnh màn hình iPhone 6.9" (1320×2868) – tối thiểu 3 ảnh (Dự báo, Bản đồ kênh rạch, Có nên ăn cá…); app chỉ chạy dạng iPhone nên không cần ảnh iPad.
   - Mô tả, từ khoá (`câu cá, giờ cá ăn, thủy triều, con nước, bản đồ câu cá, kênh rạch`), Privacy Policy URL ở trên. Ô **Support URL** của App Store Connect là bắt buộc: điền cùng trang công khai đó (app không có kênh hỗ trợ riêng).
   - Category: Sports (phụ: Weather) · Age rating: trả lời "Không" hết → 4+ (có nội dung người dùng đăng: chọn có, đã có báo cáo/ẩn bài).
   - **App Privacy** (nhãn dữ liệu): *Location – Coarse Location* · App Functionality · **không** liên kết danh tính · **không** theo dõi. *User ID* (mã ẩn danh) · App Functionality · không liên kết · không theo dõi. *User Content – Other* (pha bắt chia sẻ) · App Functionality · không liên kết.
   - **App Review notes** (quan trọng để không bị từ chối "4.2 Minimum Functionality"), dán đoạn sau:
     > Con Nước is a fishing assistant for Vietnam. Native features: location (to forecast fish feeding hours, tides and weather for the user's spot), local notifications 30 minutes before the best feeding window, haptic feedback when long-pressing a canal on the map to identify it and trace pollution sources along the water flow, native share sheet, and offline use (bundled data). Catch log and photos are stored only on the device. No login required. Community sharing is optional, location is blurred to 1–5 km, users can report posts (3 reports hide a post) and delete all their posts in Guide → Privacy & data.
9. Bấm **Add for Review** → **Submit**.

## B. Android (Google Play)

1. **Tạo khoá ký (upload key)** – làm 1 lần, **giữ kỹ tệp và mật khẩu** (mất thì phải nhờ Google đặt lại):
   ```bash
   keytool -genkeypair -v -keystore connuoc-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
   (Cần Java. Trên Mac: `brew install openjdk` hoặc cài Android Studio – có sẵn keytool.)
   Chuyển sang base64 để dán vào GitHub:
   ```bash
   base64 -i connuoc-upload.jks | pbcopy
   ```
   (Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("connuoc-upload.jks")) | Set-Clipboard`)
2. **Thêm 4 secret vào GitHub**: `ANDROID_KEYSTORE_BASE64` (chuỗi vừa chép), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`upload`), `ANDROID_KEY_PASSWORD`.
3. **Build**: Actions → App di động → Run workflow → tải mục *Artifacts* `con-nuoc-android-…`: có `app-debug.apk` (cài thử thẳng lên điện thoại Android) và `app-release.aab` (nộp Google Play).
4. **Google Play Console**: https://play.google.com/console → tạo tài khoản (25 USD) → Create app → `Con Nước`, Vietnamese, App, Free.
5. Làm các mục bắt buộc trong *Dashboard → Set up your app*: Privacy policy URL, App access (không cần đăng nhập), Ads (không), Content rating, Target audience (18+ hoặc 13+), Data safety (như phần App Privacy ở trên: vị trí gần đúng, không chia sẻ cho bên thứ ba, có thể xoá), Government app (không).
6. **Testing → Closed testing** → tạo track, tải `app-release.aab`, thêm ≥ 12 người thử (email Gmail) → họ cài qua link và **dùng app 14 ngày liên tục**.
7. Sau 14 ngày: *Apply for production* → trả lời câu hỏi → tạo bản Production với cùng AAB (hoặc bản mới hơn) → gửi duyệt.

## C. Cập nhật về sau

- **Dữ liệu** (thủy triều, tin ô nhiễm, loài, cộng đồng) app tự lấy mới từ CSDL, không cần nộp lại. Sửa mã ở `src/` → `python3 src/build.py` → build lại app.
- Đổi giao diện/tính năng → chạy lại workflow với version mới (vd `1.0.1`); số build tự tăng. iOS tự lên TestFlight; Android tải AAB mới lên Play Console.
