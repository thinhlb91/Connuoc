# REPOSITORY AUDIT – Con Nước

> Ngày audit: 30/11/2026 · nhánh `main` @ `10f8eec` (merge PR #1 "câu lure bờ biển") – đã xác minh `HEAD == origin/main`.
> Phương pháp: đọc mã theo luồng thực thi (giao diện → engine → API → CSDL → job), build lại, chạy toàn bộ test,
> và **truy vấn chỉ-đọc** CSDL Supabase production + `GET /health` máy chủ API để kiểm chứng những gì đang chạy thật.
> Không ghi gì vào production.

**Về "báo cáo Con Nước vs Fishmap ngày 30/11/2026"**: báo cáo này *không có* trong tin nhắn bàn giao lẫn trong repo.
Audit này đối chiếu với README + `docs/` (mô tả chính thức hiện có) và ghi rõ chỗ nào tài liệu đã lỗi thời (mục 7).
Khi có báo cáo, cần đối chiếu lại mục 7.

---

## 1. Tóm tắt điều hành

| # | Phát hiện | Mức | Bằng chứng |
|---|---|---|---|
| 1 | **Nhật ký câu cá, chia sẻ pha bắt, bản đồ cộng đồng đã bị gỡ có chủ đích** ("app không lưu dữ liệu cá nhân"). Test `d1` khoá việc gỡ này; `privacy.html` cam kết không lưu nhật ký. Bảng `shared_catches` vẫn còn nhưng **0 dòng**. | Chiến lược | `tests/d1.test.js`, `docs/CAU_CA_CHI_TIET.md` ("Bỏ: nhật ký…"), SQL `pg_stat_user_tables` |
| 2 | **Vòng phản hồi dự báo đang đứt**: dữ liệu hiệu chỉnh (`app_data.congdong`, 21.953 pha bắt) là gói nhập tay một lần, cập nhật lần cuối **11/11/2026**; không còn nguồn pha bắt mới nào. | Chiến lược | `updated_at` của `congdong`; `shared_catches` = 0 |
| 3 | **Điểm "cá ăn" được hiển thị là "xác suất %" nhưng là chỉ số heuristic chưa hiệu chỉnh.** Đo baseline mới (`tools/forecast_eval.js`): hình dạng theo giờ của mô hình gốc **kém hơn** mốc "thói quen đi câu" (−0,012 nats/pha bắt); phần hiệu chỉnh từ dữ liệu (`calib`) mới làm nó dương (+0,009). Solunar/pha trăng **không có tác dụng đo được**. | Cao (độ tin cậy) | mục 5 |
| 4 | Kiến trúc "một engine cho mọi nền tảng" là **tài sản kỹ thuật mạnh nhất**: cùng mã JS chạy trên web, máy chủ (`vm`), iOS (client mỏng gọi máy chủ). Build tái lập byte-for-byte. | Tích cực | `src/build.py`; build lại không đổi file nào |
| 5 | Lớp Water Intelligence (dòng chảy OSM, mô hình lan truyền ô nhiễm, 20.617 trạm quan trắc, tin ô nhiễm định vị, "có nên ăn") **sâu hơn hẳn mọi đối thủ** – nhưng mới hiện ra như các mảnh rời trong bảng vùng nước. | Cơ hội | mục 3 |
| 6 | **Lịch sử migration production lệch repo**: CSDL có `xoa_tai_khoan` (`delete_my_account()`) không có trong repo; 10/13 migration của repo không có trong lịch sử production (áp tay). Không dựng lại được CSDL chính xác từ repo. | Trung bình | `list_migrations` |
| 7 | Mọi merge vào `main` **tự triển khai production** (máy chủ `git pull` 15 phút/lần và tự khởi động lại). Không có cổng CI bắt buộc trước khi máy chủ kéo mã. | Cao (vận hành) | `docs/CAU_HINH.md`, `server/api.js` (watch & exit) |
| 8 | Test: 44 bộ, **tất cả đạt** khi có cấu hình CSDL; một số bộ tự bỏ qua vì thiếu công cụ (osmium, trọng số AI, swiftc, root). Không có CI chạy `tests/run.sh` trên PR. | Trung bình | log baseline, `.github/workflows/` |

---

## 2. Kiến trúc hiện tại (đã lần theo mã)

```
src/*.js (34 mô-đun, biến toàn cục, không bundler)
   │  python3 src/build.py
   ├─► index.html + assets/<mô-đun>.<băm>.js + sw.js      → web/PWA (GitHub Pages), Android (Capacitor bọc web)
   ├─► server/engine.js  = headless.js + mô-đun web + ios-engine.js   → chạy trong vm pool của server/api.js
   └─► ios-native/ConNuoc/Resources/engine.js = headless + cfg + client.js (13 KB)
             └─ JavaScriptCore trong app iOS: mọi CN.* → POST /v1/call {fn,args,state} → máy chủ
```

- **Hợp đồng API iOS ↔ máy chủ**: `CN.<tên hàm>` (danh sách: `catalog, spots, forecast, here, waterInfo, waterFish, waterNews, waterRisk, eatAt, flowAt, pollutedZones, mapSpots, watersNear, lens*`…). Máy chủ nhận `fn` khớp `/^[a-zA-Z]{2,30}$/`, chỉ gọi được hàm có trên `CN`, tham số ≤ 8 KB, thời gian ≤ 45 s, 240 yêu cầu/phút/IP, đệm kết quả theo ô lưới. Trạng thái người dùng (vị trí, loài, lựa chọn) đi kèm mỗi yêu cầu, không lưu theo người dùng trên máy chủ.
- **Đổi hợp đồng an toàn = chỉ thêm trường**: app iOS đã phát hành bỏ qua trường lạ (ví dụ `S.ui` cho thẻ câu lure: máy chủ nhét nội dung mới vào ô cũ cho app cũ).
- **/v2** (`server/intel/*`): lớp bằng chứng cho app Hồ Sơ – cần `x-device-id` hoặc `x-api-key`.
- **/v1/vision**: proxy tới máy AI riêng (CLIPSeg, Florence-2, BioCLIP 2, Qwen3-VL trên CPU), hạn mức theo thiết bị+IP, hàng đợi phân tích sâu ≤ 40.
- **CSDL**: Supabase Postgres, RLS bật trên mọi bảng; app chỉ dùng khoá publishable (đọc `app_data` công khai); ghi qua job bằng service role.
- **Job**: Oracle Cloud (cron giờ VN, `ops/oracle/crontab`) + GitHub Actions dự phòng. Trạng thái job ghi ở `job_state.runner_oracle`.

## 3. Phân loại trạng thái tính năng (A–G)

A = có & giao diện đang dùng · B = logic có, UI chưa hoàn chỉnh · C = UI có, dữ liệu/API chưa hoàn thiện · D = thử nghiệm · E = chỉ có trong tài liệu · F = chưa có · G = có mã, cần xác minh thực tế.
Cột "Kiểm chứng" ghi cách đã xác minh trong audit này.

### Fishing Intelligence

| Tính năng | Mức | Kiểm chứng / ghi chú |
|---|---|---|
| Dự báo theo giờ 7 ngày (`evalFish`, `dayEval`) | A | test p*, fe1; chạy engine thật |
| Theo loài / theo cách câu | A (loài) · B (cách câu) | Cách câu ảnh hưởng *lời khuyên* và tín hiệu cắn câu, **không** ảnh hưởng điểm `evalFish` |
| Solunar, ánh sáng, trăng | A | Đo baseline: **không có tác dụng đo được** (mục 5) |
| Thời tiết (Open-Meteo), áp suất, gió, mưa | A | Chưa kiểm chứng được với kết quả câu (thiếu thời tiết lịch sử) |
| Thuỷ triều Open-Meteo + dời giờ theo bản tin KTTV | A | `app_data.kttv` cập nhật 30/11 04:40 UTC ✔ |
| Hiệu chỉnh giờ ăn từ pha bắt (`calib`) | A | `calib`: 21.776 pha bắt, 43 loài, backtest giờ +0,0224 nats (bật), tháng −0,0054 (tắt) – job chạy 23/11 ✔ |
| Độ sâu đáy (nhập tay → tầng nước) | A | |
| Câu lure bờ biển (hướng bờ OSM, sóng, an toàn ghềnh) | A | mới nhất (PR #1); test sh1 |
| Gợi ý mồi | B | Mồi tĩnh theo loài (`FISH.bait`) + lure theo điều kiện biển; **không** học từ dữ liệu |
| "Ở đây có cá gì" (iNat, GBIF, khảo sát, lưu vực, thả giống, điểm câu) | A | gộp nguồn độc lập, nhãn ≤ 6 tháng |
| Điểm câu (~6.500, gom cụm) | A | 6.511 điểm từ gói nhập `congdong` + điểm biên soạn |
| Pha bắt gần nhất của điểm câu | A (dữ liệu tĩnh) | chỉ dữ liệu nhập đến 11/11/2026 |
| Nhật ký câu cá / ghi pha bắt | **F (đã gỡ)** | d1 khoá; README `ios-native` còn mô tả – lỗi thời |
| Nhắc giờ cá ăn (thông báo cục bộ iOS) | A (iOS) | `Services.swift`; không có push máy chủ |

### Water Intelligence

| Tính năng | Mức | Ghi chú |
|---|---|---|
| Nhận diện vùng nước (OSM Overpass / vector tiles), loại nơi câu | A | |
| Mạng sông có hướng, lần ngược/xuôi dòng | A | `flow.js`; test web: 14,9 km trong ~2 s |
| Mô hình lan truyền ô nhiễm (`wqmodel.js`) + vùng tính sẵn toàn quốc (`pz_*`) | A | 443 ô `pz_`, job 29/11 ✔ |
| Độ mặn (bản tin KTTV) | A | `app_data.salinity` 30/11 ✔ |
| Trạm quan trắc công khai (20.617 trạm, chuỗi số đo) | A (Hồ Sơ) · C (Con Nước) | Con Nước chưa hiện trạm/số đo trong bảng vùng nước |
| Tin cá chết / ô nhiễm định vị | A | 213 tin, job 2 lần/ngày ✔ |
| "Có nên ăn cá câu ở đây" (3 mức, thiếu dữ liệu ≠ sạch) | A | đúng nguyên tắc an toàn |
| Bản đồ ô nhiễm 2.0 (/v2/pollution-map, hiệu chỉnh theo trạm) | A (Hồ Sơ) | |

### AI & Computer Vision (Ống kính)

| Tính năng | Mức | Ghi chú |
|---|---|---|
| Nhận diện cá (BioCLIP 2 + mẫu) | A/G | Kiểm định 324 ảnh: top-1 79,6%, top-3 92,0%; cảnh báo cá nóc 6/6. Cần mô hình thật để chạy lại (l7 bỏ qua ở đây) |
| Soi chỗ câu (CLIPSeg, màu nước, phản chiếu) | A/G | ~2 s chế độ nhanh (tài liệu) |
| Đo dòng chảy từ video/khung (`lensflow`) | D | |
| AR (`lensar`) | D | |
| Rác nổi | D | Tài liệu tự ghi: chưa cách nào đạt (IoU ≤ 0,2) |
| Fallback | A | Lỗi mạng → `{offline:true}`; quyết định an toàn ở mã cố định, không để AI quyết |

### Map & Discovery

| Lớp | Mức | Ghi chú |
|---|---|---|
| Điểm câu gom cụm, vệ tinh, vùng nước, ghi nhận cá, ô nhiễm & mặn | A | web: Leaflet canvas; iOS: MapKit |
| Pha bắt cộng đồng trên bản đồ | F (đã gỡ) | |
| Hai chế độ Fishing / Water | F | hiện là một bản đồ + bật/tắt lớp |
| Tải theo khung nhìn | A | vùng nước zoom ≥ 13, ô nhiễm zoom ≥ 12, ô dữ liệu 0,25° |

### Community

| Tính năng | Mức | Ghi chú |
|---|---|---|
| Chia sẻ pha bắt, đăng nhập ẩn danh, làm mờ vị trí 1/3/5 km, báo cáo 3 lần → ẩn, giới hạn 20 bài/24 h | **G – hạ tầng còn, app đã gỡ** | Bảng + RLS + trigger vẫn trên production, 0 dòng. Thiết kế quyền riêng tư tốt, tái dùng được |
| Feed, bình luận, theo dõi, đánh giá điểm câu | F | |

### Hồ Sơ Con Nước

| Tính năng | Mức | Ghi chú |
|---|---|---|
| Hôm nay, Sự kiện, Bản đồ, Hồ sơ sự cố (PDF/CSV), Thêm (theo dõi, trạm, số đo) | A | test h1–h4 đạt (79+69+30 mục) |
| Cảnh báo theo luật | G | job `alerts` chạy 30 phút/lần ✔ nhưng `alert_rules` = 0, `watches` = 0 → **chưa ai dùng** |
| Hồ sơ sự cố | G | `cases` = 2 |
| Liên kết dữ liệu với Con Nước | A | dùng chung `pz_*`, tin ô nhiễm, `wqmodel.js` |

### Nền tảng

| Hạng mục | Mức | Ghi chú |
|---|---|---|
| Web/PWA, offline (service worker lưu sẵn mọi asset) | A | |
| iOS native SwiftUI (4 tab) | A | build qua GitHub Actions (macOS) – không kiểm được ở đây |
| Android (Capacitor) | G | workflow `mobile.yml` có; không xác minh được bản phát hành |
| Analytics | A (web/Android) · F (iOS) | GA4 trên web, tắt được; **iOS native không có số liệu sử dụng** → không đo được KPI trên nền tảng chính |
| Monitoring | B | `/health` + `job_state`; không có cảnh báo khi job hỏng, không đo p95 |

## 4. Nợ kỹ thuật, lỗi, rủi ro

| # | Vấn đề | Tác động | Đề xuất |
|---|---|---|---|
| T1 | `server/engine.js` 441 KB biến toàn cục, mỗi mô-đun phụ thuộc thứ tự nạp | Khó kiểm tra phụ thuộc; chưa gây lỗi | Giữ nguyên (đúng nguyên tắc không viết lại); thêm test hợp đồng cho từng hàm `CN.*` mới |
| T2 | Merge vào `main` = triển khai production tự động | Lỗi lọt vào là lên thẳng | Thêm workflow CI chạy `tests/run.sh` (phần không cần mạng) trên PR + quy tắc bảo vệ nhánh |
| T3 | Lệch migration CSDL (mục 1.6) | Không dựng lại được prod; review khó | Kéo schema prod về repo (`supabase db pull`) thành 1 migration "baseline 30/11" – *cần chủ dự án chạy* |
| T4 | Hiển thị "xác suất %" cho chỉ số chưa hiệu chỉnh | Mất niềm tin khi người dùng đối chiếu thực tế | **Đã sửa ở M1** (web + lời iOS); iOS còn dấu "%" ở vài ô số – M2 |
| T5 | iOS còn lời mời "hãy ghi pha bắt", "kết hợp với nhật ký" dù tính năng đã gỡ | Ngõ cụt UX | **Đã sửa ở M1** |
| T6 | `ios-native/README.md` mô tả Nhật ký, `CatchStore`, repo `Fishing` | Tài liệu sai | Cập nhật (M1) |
| T7 | Rate limit dựa trên phần tử đầu `X-Forwarded-For` | An toàn **vì** Node chỉ nghe `127.0.0.1` và Caddy ghi đè XFF từ client không tin cậy; sẽ thành lỗ hổng nếu đổi `HOST` | Ghi chú trong mã khi động vào; không đổi bây giờ |
| T8 | Advisor Supabase: `rls_auto_enable()` (event trigger) và `shared_catches_before_insert()` là SECURITY DEFINER, anon gọi được qua RPC | Thấp – hàm trigger không gọi trực tiếp được | Thu hồi `EXECUTE` từ anon/authenticated trong migration kế tiếp |
| T9 | 22 bảng RLS bật, không policy (chỉ service role đọc) | Đúng ý đồ (đóng mặc định) | Giữ |
| T10 | Nguồn gốc gói `congdong` (21.953 pha bắt, 6.511 điểm) chỉ ghi "gói import"; cấu trúc (loại nơi câu "Hồ câu dịch vụ", kiểu "Câu Lăng Xê") giống dữ liệu của một app cộng đồng câu cá | **Rủi ro pháp lý / giấy phép chưa rõ** – đây là nền của calib & điểm câu | Chủ dự án cần ghi rõ nguồn & giấy phép vào `server/intel/licenses.js` như các nguồn khác |
| T11 | Không có analytics iOS, không có funnel | Không đo được Activation/Retention | Sự kiện ẩn danh tối thiểu qua `/v1/call` đã có (đếm theo `fn`) – xem PRODUCT_ARCHITECTURE §7 |
| T12 | `fishmap.vn` đang trả "Account Suspended" (30/11) | Thông tin đối thủ | xem PRODUCT_STRATEGY |

## 5. Chất lượng dự báo – baseline đo được (mới, M1)

Công cụ: `tools/forecast_eval.js` (chạy 45 s trên 21.776 pha bắt; test `tests/fe1.test.js`). Không sửa mô hình.

**Vì sao không dùng Brier / log loss trực tiếp**: dữ liệu chỉ có lần câu *được* (không có lần trượt) → không có nhãn âm,
nên xác suất tuyệt đối "cá ăn 75%" là **không kiểm chứng được** với dữ liệu hiện có. Đo được hai câu hỏi tương đối:

| Câu hỏi | Mốc so sánh | Kết quả (20% pha bắt mới nhất = 4.356) |
|---|---|---|
| A. Mô hình gốc biết **giờ nào** tốt hơn? | Thói quen đi câu P0(giờ) | **−0,0123 nats/pha bắt** (β=1); β tốt nhất học trên train = 0,25 → ≈ 0. Top-25% giờ của mô hình chứa 39,6% pha bắt, *thấp hơn* chính thói quen đi câu (54,2%) |
| A'. Mô hình + hiệu chỉnh `calib` (học trên 80% cũ) | như trên | **+0,0089** (β=1), +0,0119 (β=0,75) → phần có ích đến từ **dữ liệu thật**, không từ heuristic |
| B. Mô hình biết **ngày nào trong chu kỳ trăng** tốt hơn? | đều 1/30 | **−0,0005 nats** (β=1); 28,8% pha bắt rơi vào 8/30 ngày tốt nhất (ngẫu nhiên 26,7%) → **không có tín hiệu** |
| Theo loài (A, β=1) | | lóc +0,001 · trê +0,014 · chép −0,005 · rô phi −0,036 · tra −0,034 |

Giới hạn: không có thời tiết lịch sử (mưa/gió/áp suất/nhiệt độ nước chưa đo); giờ ghi có thể là giờ đăng; 98% dữ liệu là nước ngọt.
**Kết luận**: không được đổi trọng số mô hình dựa trên cảm giác; cần (1) dữ liệu kết quả mới có cả lần trượt, (2) thời tiết lịch sử cho các pha bắt cũ (Open-Meteo archive) để đo phần thời tiết. Đã ghi vào roadmap E3.

## 6. Hiệu năng (số đo có được)

| Đường đi | Số đo | Nguồn |
|---|---|---|
| Build | index.html 38 KB, 34 mô-đun + Leaflet 537 KB, engine máy chủ 441 KB, engine iOS 13 KB | `build.py` |
| Lần dòng chảy trên web (bấm giữ) | ~2,1 s cho 14,9 km | test `web` |
| Máy chủ | pool 3 ngữ cảnh, 859 mục đệm / 62 MB (lúc audit) | `/health` |
| Đánh giá baseline toàn bộ | 21.776 × 24 giờ trong 45 s | `forecast_eval` |

Chưa có: thời gian mở app iOS, p95 API, bộ nhớ bản đồ trên máy thật, tỉ lệ crash. Cần Xcode Instruments / MetricKit – xem KPI Reliability.

## 7. Điểm tài liệu đã lỗi thời

| Tài liệu | Nói | Thực tế |
|---|---|---|
| `ios-native/README.md` | có tab Nhật ký, `CatchStore`, chia sẻ cộng đồng; clone repo `Fishing` | đã gỡ; repo `Connuoc` → **đã sửa M1** |
| `docs/supabase.md` | "Bản đồ cộng đồng – đã cài xong" | hạ tầng còn, app đã gỡ, bảng 0 dòng |
| README "hệ số giờ được hiệu chỉnh từ các pha bắt thực tế" | đúng | nhưng dữ liệu đứng yên từ 11/11 |
| README "dự báo giờ cá ăn" (không nói xác suất) | đúng | giao diện cũ ghi "xác suất" → đã đổi |

## 8. Test

Baseline trước khi sửa (có cấu hình CSDL): **44 bộ, exit 0**. Tự bỏ qua: `pz` (osmium-tool), `l7/l8/l12` (dữ liệu & trọng số AI), `o2` (root), Swift trong `h2` (`SWIFTC`), `S1.1`.
Không có CI chạy test trên PR. iOS chỉ build trên GitHub Actions macOS (bấm tay).
