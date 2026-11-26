<div align="center">

<img src="icons/icon-512.png" width="112" alt="Con Nước" />

# Con Nước

### Câu cá & nước sạch cho Việt Nam
**Fishing assistant & surface-water intelligence for Vietnam's rivers and canals**

<p>
<img alt="iOS" src="https://img.shields.io/badge/iOS-SwiftUI-0A1020?logo=swift&logoColor=F05138" />
<img alt="Android" src="https://img.shields.io/badge/Android-Capacitor-0A1020?logo=android&logoColor=3DDC84" />
<img alt="Web" src="https://img.shields.io/badge/Web-PWA-0A1020?logo=pwa&logoColor=5A0FC8" />
<img alt="Node.js" src="https://img.shields.io/badge/Node.js-22-0A1020?logo=nodedotjs&logoColor=5FA04E" />
<img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-0A1020?logo=supabase&logoColor=3FCF8E" />
<img alt="OpenStreetMap" src="https://img.shields.io/badge/OpenStreetMap-Leaflet-0A1020?logo=openstreetmap&logoColor=7EBC6F" />
<img alt="AI" src="https://img.shields.io/badge/AI-tự_chạy_·_self--hosted-0A1020?logo=pytorch&logoColor=EE4C2C" />
<img alt="Tests" src="https://img.shields.io/badge/kiểm_thử-760%2B-4FE3C1" />
</p>

**[🇻🇳 Tiếng Việt](#-tiếng-việt)** · **[🇬🇧 English](#-english)**

<br/>

<img src="docs/images/showcase-connuoc.jpg" width="100%" alt="Con Nước – app câu cá: dự báo, bản đồ sông kênh, Ống kính AI" />

<img src="docs/images/showcase-hoso.jpg" width="100%" alt="Hồ Sơ Con Nước – app ô nhiễm nước: Hôm nay, bản đồ ô nhiễm, hồ sơ sự cố, trạm quan trắc" />

</div>

---

## 🇻🇳 Tiếng Việt

> **"Cá câu ở con kênh này có ăn được không?"**
>
> Con Nước bắt đầu từ câu hỏi đó. Việt Nam có hàng nghìn kênh rạch nhỏ, nơi người dân câu cá, tưới rau, nuôi cá… nhưng **gần như không có số liệu quan trắc** cho từng đoạn kênh. Để trả lời, Con Nước ghép ba loại tín hiệu: **cấu trúc** (nguồn thải + dòng chảy), **sự kiện** (tin tức) và **quan sát** (ảnh chụp). Riêng lẻ thì yếu, gộp lại thì khớp với thực tế.

### ✨ Điểm nổi bật

| | |
|---|---|
| 🎣 **Dự báo giờ cá ăn** | Theo giờ, 7 ngày, theo từng loài và cách câu: thời tiết, áp suất, gió, mặt trăng, con nước. Hệ số giờ học từ ~22.000 pha bắt thật. |
| 🌊 **Thuỷ triều & độ mặn** | 17 trạm KTTV (tự đọc bản tin PDF, hiệu chỉnh lệch giờ so với mô hình quốc tế) + bản tin xâm nhập mặn ĐBSCL. |
| 🗺️ **Bản đồ mọi sông kênh** | Sông, kênh, rạch, hồ, ao từ OpenStreetMap, nối thành mạng có hướng chảy và lưu lượng (HydroRIVERS). Chạm → "ở đây có cá gì"; bấm giữ → dòng chảy, nguồn ô nhiễm ngược dòng. |
| 🐟 **Có nên ăn cá câu ở đây?** | Mô hình lan truyền ô nhiễm toàn quốc: tải lượng → pha loãng → phân huỷ theo thời gian nước chảy → triều đẩy ngược. Thiếu dữ liệu thì **không bao giờ báo "sạch"**. |
| 📰 **Máy đọc tin ô nhiễm** | Quét báo 2 lần/ngày, trích loại sự cố (cá chết, xả thải, nước đen…), tên kênh sông, tỉnh (theo địa giới mới), tự định vị. Có kênh RSS công khai. |
| 📷 **Ống kính AI** | Soi chỗ câu (tách mặt nước, khử phản chiếu, đo rác nổi), nhận diện cá (125 loài phổ biến, tra 12.400 loài thế giới), đo dòng chảy và "kính câu" chạy ngay trên máy. AI mã nguồn mở **tự chạy**, không thuê API; ảnh xử lý trong RAM rồi xoá. |
| 📡 **7.500+ trạm quan trắc** | 16 nguồn công khai (TP.HCM, Cần Thơ, Cà Mau, MRC, KTTV, MKDC…), chuẩn hoá về một bảng, **lưu cả chuỗi số đo** để vẽ diễn biến. Phân loại theo QCVN 08:2023. |
| 🗂️ **App Hồ Sơ Con Nước** | App thứ hai cho ô nhiễm nước: sự kiện, bản đồ ô nhiễm mọi sông kênh (mô hình + số đo), thẻ điểm, hồ sơ sự cố (giả thuyết, bằng chứng, chia sẻ), theo dõi điểm + cảnh báo. |

### 🗂️ Hồ Sơ Con Nước – app ô nhiễm nước

App thứ hai (iOS, SwiftUI) dành cho người cần **theo dõi và xác minh ô nhiễm**: hộ nuôi tôm cá, điểm lấy nước tưới, phóng viên, cán bộ môi trường. Công khai, **không cần đăng nhập** (định danh theo máy).

| Tab | Làm gì |
|---|---|
| ☀️ **Hôm nay** | Cảnh báo chưa đọc, điểm đang theo dõi, sự kiện mới (toàn quốc + quanh tôi ≤ 20 km), hồ sơ đang mở, độ mới của dữ liệu |
| 📰 **Sự kiện** | Tin cá chết / xả thải / nước đen đã định vị, mức độ, nguồn bài gốc; mở một sự kiện → "Tạo hồ sơ" |
| 🗺️ **Bản đồ** | Mức ô nhiễm **mọi đoạn sông kênh** (mô hình + số đo). 4 chế độ: Xem · **Thẻ điểm** (mức + căn cứ) · Bán kính · Vẽ vùng |
| 📁 **Hồ sơ** | Hồ sơ sự cố: tổng quan (nguồn phía thượng lưu, đối tượng phía hạ lưu, điểm lấy mẫu đề xuất), **giả thuyết cạnh tranh** (luôn ≥ 2), việc cần làm, bằng chứng, nhật ký; xuất PDF / CSV, link chia sẻ có hạn |
| ⋯ **Thêm** | Theo dõi điểm + luật cảnh báo, 7.500+ trạm quan trắc công khai + biểu đồ diễn biến (WQI, QCVN 08:2023), số đo & nhập CSV, trạm của tôi, duyệt vị trí tin |

### 📊 Con số

| ~51.000 | 7.500+ | 125 / 12.400 | ~22.000 | 760+ | ~0 đ |
|:---:|:---:|:---:|:---:|:---:|:---:|
| ghi nhận cá có toạ độ (iNaturalist, GBIF) | trạm / điểm quan trắc từ 16 nguồn | loài nhận diện bằng ảnh / loài tra cứu | pha bắt dùng để hiệu chỉnh giờ cá ăn | mục kiểm thử tự động | chi phí hạ tầng mỗi tháng (gói miễn phí) |

### 🏗️ Kiến trúc

Repo chứa **2 app** dùng chung một máy chủ và một CSDL:

```mermaid
flowchart LR
  subgraph Apps["📱 Ứng dụng"]
    A1["Con Nước<br/>iOS SwiftUI · Android Capacitor · Web PWA"]
    A2["Hồ Sơ Con Nước<br/>iOS SwiftUI"]
  end
  subgraph Server["🖥️ Máy chủ (server/api.js)"]
    V1["/v1/call<br/>engine dự báo"]
    V2["/v2/*<br/>lớp bằng chứng"]
    VI["/v1/vision<br/>Ống kính AI"]
  end
  DB[("🗄️ Supabase<br/>Postgres + RLS")]
  JOBS["⏱️ Job dữ liệu<br/>cron máy chủ + GitHub Actions"]
  SRC["🌐 Dữ liệu mở<br/>Open-Meteo · OSM · KTTV<br/>GBIF · iNaturalist · MRC…"]
  A1 -->|HTTPS| V1
  A1 --> VI
  A2 -->|HTTPS| V2
  Server --> DB
  JOBS --> DB
  SRC --> JOBS
  SRC --> Server
```

| | **Con Nước** – app câu cá | **Hồ Sơ Con Nước** – app ô nhiễm nước |
|---|---|---|
| Nền tảng | iOS (SwiftUI, `ios-native/`), Android (Capacitor, `mobile/`), web | iOS (SwiftUI, `ios-hoso/`) – web, Android làm sau |
| Máy chủ | `/v1` (engine dự báo) + `/v2` | `/v2` (lớp bằng chứng) |
| Tính năng chính | Dự báo cá ăn theo giờ 7 ngày theo loài, thời tiết, thuỷ triều KTTV, con nước, bản đồ vùng nước + loài, có nên ăn cá câu ở đây, Ống kính (nhận diện cá / soi chỗ câu) | **Hôm nay** (tổng quan), **Sự kiện** ô nhiễm (tin báo đã định vị), **Bản đồ** ô nhiễm mọi sông kênh (mô hình + số đo), thẻ điểm, tra bán kính / vùng vẽ, **Hồ sơ** sự cố, theo dõi điểm + cảnh báo, trạm quan trắc công khai + biểu đồ diễn biến, nhập số đo |

- **Một engine, mọi nền tảng**: mã dự báo viết một lần trong `src/`. Web/Android chạy trực tiếp; máy chủ chạy bản đầy đủ `server/engine.js`; app iOS chỉ mang client mỏng `src/client.js` và gọi máy chủ (có lưu bản gần nhất khi mất sóng).
- **Máy chủ** tự `git pull` và khởi động lại khi `server/engine.js`, `server/api.js`, `server/intel/*.js` đổi.
- **/v2** cần mã thiết bị (`x-device-id`, 16–64 ký tự) cho app công khai, hoặc khoá API (`x-api-key`) cho đối tác / người duyệt. Danh sách đường dẫn: `server/intel/routes.js`. Trả gzip.
- **Không có bí mật trong repo**: không khoá, không địa chỉ máy chủ hay CSDL. Cấu hình bằng `CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL` – xem [`docs/CAU_HINH.md`](docs/CAU_HINH.md). Test `s1` chặn việc lỡ ghi vào.

### 🚀 Bắt đầu nhanh

Cần Node 22, Python 3.

```bash
git clone https://github.com/thinhlb91/Connuoc.git && cd Connuoc
cp config.example.json config.local.json      # điền địa chỉ CSDL / máy chủ của bạn (không commit)
cd src && npm install --no-save leaflet@1.9.4 esbuild@0.24.2 && python3 build.py && cd ..
bash tests/run.sh                              # mọi test (hoặc: bash tests/run.sh p1 web)
```

`build.py` sinh `index.html`, `assets/`, `server/engine.js`, `ios-native/ConNuoc/Resources/engine.js`.

- **Tự dựng CSDL**: tạo dự án Supabase, áp lần lượt `supabase/migrations/` (SQL Editor; chạy lại không sao), nạp dữ liệu tham khảo bằng `tools/ref_build.js`.
- **Tự dựng máy chủ**: `ops/oracle/setup.sh` + `api-setup.sh` (Ubuntu ARM, HTTPS tự động bằng Caddy) – chi tiết [`ops/oracle/README.md`](ops/oracle/README.md).
- **2 app iOS trên Mac**: `./ios-native/open-xcode.sh` (Con Nước) · `./ios-hoso/open-xcode.sh` (Hồ Sơ) – từng bước: [`docs/BUILD_2_APP_IOS.md`](docs/BUILD_2_APP_IOS.md). Android: `mobile/` ([`docs/mobile-store.md`](docs/mobile-store.md)).

### 🧰 Công nghệ

| Lớp | Dùng gì |
|---|---|
| App | SwiftUI + MapKit + Charts (iOS, không thư viện ngoài) · JavaScript thuần + Leaflet (web/PWA) · Capacitor (Android) |
| Engine | JavaScript dùng chung; JavaScriptCore trên iOS, `vm` trên máy chủ |
| Máy chủ | Node.js 22 (không framework), Caddy (HTTPS), systemd, cron |
| AI | CLIPSeg, Florence-2, BioCLIP 2, Qwen3-VL (llama.cpp) – CPU, tự chạy |
| Dữ liệu | Supabase (Postgres, RLS, PostgREST), OpenStreetMap / Overpass, HydroRIVERS, vector tile, osmium |
| Vận hành | Oracle Cloud Always Free (ARM) + GitHub Actions, dự phòng lẫn nhau |

### 🔬 Chi tiết kỹ thuật

<details>
<summary><b>Bản đồ ô nhiễm & đánh giá</b></summary>

- **Mô hình nguồn thải v2** (`tools/pollution_zones_build.js`, `src/wqmodel.js`): khu công nghiệp, bãi rác, nhà máy XLNT, điểm xả, khu dân cư (OSM) + tin ô nhiễm → lan xuôi dòng (vùng triều cả ngược dòng), pha loãng theo lưu lượng HydroRIVERS → đoạn mức Trung bình / Cao lưu sẵn (`app_data pz_*`). "Cao" chỉ do khu dân cư → hạ "Trung bình – cần xác minh".
- **Phân loại số đo** (`server/intel/pollution.js`): QCVN 08:2023 Bảng 2–3 (A, B → Thấp · C → Trung bình · D → Cao) + Bảng 1 chỉ tiêu ô nhiễm (Amoni, Nitrit, E.coli, kim loại → Cao). Fe, Mn, Cl, F (phèn, mặn tự nhiên) không nâng mức.
- **Bản đồ ô nhiễm 2.0** (`/v2/pollution-map`): MỌI đoạn sông kênh và mặt nước có mức – mô hình làm nền, hiệu chỉnh bằng phần dư "số đo − mô hình" tại trạm, lan theo khoảng cách và cùng dòng. Phóng to / thu nhỏ (tới ~zoom 9) tự tải lại sông kênh và tính; chạm → mức + căn cứ, bấm giữ → chi tiết + thẻ điểm. Thẻ mô hình công khai: `/v2/model-card`.

</details>

<details>
<summary><b>Trạm quan trắc công khai & chuỗi số đo</b></summary>

Hơn 7.500 trạm / điểm từ 16 bộ chuyển đổi (`tools/stations/`), chuẩn hoá vào `monitoring_stations`. **Mọi lượt số đo lấy về được lưu vào CSDL riêng** (`mstation_readings`, 1 dòng / trạm / thời điểm) → biểu đồ diễn biến không phụ thuộc nguồn bên thứ 3 (`/v2/mstations/:id/history`).

| Nguồn | Nội dung | Nhịp job |
|---|---|---|
| TP.HCM – cổng quan trắc Sở NN&MT (`hcm`, `hcm_wqi`) | ~860 trạm tự động / định kỳ; WQI theo tháng của 128 điểm từ 01/2023 | 1 giờ · 7 ngày |
| Cần Thơ (+ Sóc Trăng, Hậu Giang cũ) (`cantho`) | trạm tự động mặn, pH, nhiệt độ | 2 giờ |
| Chi cục Thuỷ sản Cà Mau (`camau_ts`) | ~88 điểm nguồn nước cấp / vùng nuôi: DO, Amoni, TSS, COD, Coliform, Vibrio… (bản tin PDF) | 1 ngày |
| MarineMekong – Viện Kỹ thuật Biển (`marinemekong`) | 66 điểm thuỷ lợi ĐBSCL + Dầu Tiếng, từ 2020 | 7 ngày |
| MKDC – dữ liệu vùng ĐBSCL (`mkdc`, `mkdc_wq`) | 4.200 điểm; số đo nước mặt từ 2000 | 7 ngày |
| KTTV (`kttv_hydro`, `kttv_tide`, `kttv_salinity`) | mực nước thực đo, triều dự báo, mặn bản tin | 3 – 12 giờ |
| DAWACO Đà Nẵng (`dawaco`) | nước thô nhà máy nước Cầu Đỏ: mặn, pH, độ đục, mực nước | 1 giờ |
| MRC (`mrc`), CEWAFO (`cewafo`), Envisoft (`envisoft`), sông Hương (`songhuong`), OSM (`osm`) | mực nước Mê Kông, nước dưới đất, trạm tự động quốc gia, Huế | 3 giờ – 30 ngày |

Giấy phép từng nguồn: `server/intel/licenses.js` (`/v2/datasets`). Không lưu chuỗi CEWAFO (bảo lưu mọi quyền) và sông Hương (chưa kiểm chứng).

</details>

<details>
<summary><b>Job dữ liệu</b></summary>

Máy chủ (Oracle Cloud Always Free, ARM) chạy cron theo giờ VN – cài bằng `ops/oracle/setup.sh`. GitHub Actions chạy các job tương ứng làm dự phòng, và cho các nguồn chặn IP máy chủ.

| Job | Việc | Lịch |
|---|---|---|
| `stations` (`tools/stations_sync.js`) | trạm quan trắc + chuỗi số đo, mỗi nguồn nhịp riêng | mỗi giờ · 2 giờ (GitHub) |
| `stations-thin` | thưa chuỗi trạm tự động > 180 ngày còn 1 lượt / 6 giờ | Chủ nhật |
| `pollution-rss` | tin cá chết / ô nhiễm → sự kiện, định vị | 2 lần/ngày |
| `pollution-zones` | mô hình vùng ô nhiễm cả nước | sau tin ô nhiễm + hằng tuần |
| `alerts` | luật cảnh báo của người dùng (ngưỡng, thiếu dữ liệu, sự kiện, mặn) | 30 phút |
| `kttv-tide`, `stocking-rss`, `fresh-species`, `occ-map`, `calib`, `ref-data` | triều + mặn KTTV, tin thả cá, loài ≤ 6 tháng, ghi nhận cá, hiệu chỉnh giờ cá ăn, dữ liệu tham khảo | hằng ngày / tuần |

Chạy tay trên máy chủ: `sudo -u connuoc FORCE=1 /opt/connuoc/bin/connuoc-job <job>` (log `/var/log/connuoc/<job>.log`).

</details>

<details>
<summary><b>Dữ liệu trong CSDL (Supabase)</b></summary>

Repo chỉ chứa code; dữ liệu nằm trong CSDL. Áp migration theo thứ tự trong `supabase/migrations/`.

| Nhóm | Bảng |
|---|---|
| App câu cá | `app_data` (`kttv`, `salinity`, `fresh`, `occ_vn`, `ref`, `calib`, `cfg`, `congdong`, `pz_*`, `ps_*`), `stocking_news`, `shared_catches` |
| Tin & sự kiện ô nhiễm | `pollution_news`, `pollution_runs`, `events`, `event_documents`, `event_locations`, `documents`, `entities` |
| Đối tượng & mô hình | `sources`, `receptors`, `structures`, `assessments`, `standards`, `observations` |
| Số đo | `measurements` (số đo người dùng / đối tác, chờ duyệt → đã duyệt), `stations` (trạm của người dùng) |
| Trạm công khai | `monitoring_stations`, `mstation_readings` (chuỗi) |
| App Hồ Sơ | `cases`, `case_activity`, `case_items`, `watches`, `alert_rules`, `alerts` |
| Quản trị | `datasets` (giấy phép), `api_keys` (chỉ lưu mã băm), `audit_log`, `job_state` |

</details>

<details>
<summary><b>Kiểm thử</b></summary>

`bash tests/run.sh` – 43 kịch bản, 760+ mục:
`p1–p4`, `pz`, `web`, `d1–d4`, `m1`, `n1` (app câu cá, máy chủ, bản đồ vùng nước, tin ô nhiễm) · `l1–l13` (Ống kính) · `i1–i10`, `g1` (lớp bằng chứng /v2, định vị tin) · `h1–h4` (app Hồ Sơ, trạm quan trắc, chuỗi số đo, bản đồ ô nhiễm) · `h2` kiểm Swift trên Linux (biên dịch lõi + kiểm kiểu giao diện bằng SwiftUI giả – đặt `SWIFTC=`) · `o1`, `o2` (vận hành) · `s1` (repo không lộ địa chỉ / khoá).

</details>

### 🔒 Quyền riêng tư

Không tài khoản, không quảng cáo, không theo dõi, không bán dữ liệu. Toạ độ chỉ dùng để tính dự báo, máy chủ đệm kết quả theo ô lưới bản đồ, không theo người dùng. Ảnh Ống kính được thu nhỏ, bỏ EXIF, phân tích trong RAM rồi xoá. Chi tiết: [`privacy.html`](privacy.html).

> ⚠️ Đánh giá ô nhiễm và "có nên ăn cá" là **ước tính** từ bản đồ, mô hình và báo chí – không phải kết quả xét nghiệm. Nhận diện cá chỉ để tham khảo: chưa chắc loài thì đừng ăn.

### 📚 Tài liệu

| Tệp | Nội dung |
|---|---|
| [`docs/CAU_HINH.md`](docs/CAU_HINH.md) | Cấu hình máy chủ / CSDL (đọc đầu tiên khi tự dựng) |
| [`docs/CAU_CA_CHI_TIET.md`](docs/CAU_CA_CHI_TIET.md) | App câu cá: triều KTTV, loài ≤ 6 tháng, vùng nước, có nên ăn cá, dòng chảy, vùng ô nhiễm tính sẵn |
| [`docs/ONG_KINH.md`](docs/ONG_KINH.md) | Ống kính (camera AI): mô hình, khử phản chiếu, kiểm định |
| [`docs/BUILD_2_APP_IOS.md`](docs/BUILD_2_APP_IOS.md) | Build 2 app iOS |
| [`docs/supabase.md`](docs/supabase.md), [`ops/oracle/README.md`](ops/oracle/README.md) | CSDL, máy chủ & job |
| [`ios-native/README.md`](ios-native/README.md), [`ios-hoso/README.md`](ios-hoso/README.md), [`docs/mobile-store.md`](docs/mobile-store.md) | Từng app |

### 🤝 Đóng góp

Rất hoan nghênh báo lỗi, góp ý và pull request – nhất là **dữ liệu**: điểm ô nhiễm bạn biết, nguồn quan trắc công khai chưa có, ảnh kênh rạch (có đồng ý) để kiểm định Ống kính.

1. Fork, tạo nhánh, sửa trong `src/` / `server/` / `tools/`.
2. `cd src && python3 build.py` rồi `bash tests/run.sh` tới khi đạt hết.
3. **Không** đưa địa chỉ máy chủ, khoá hay `config.local.json` vào commit (test `s1` sẽ chặn).

### 🙏 Dữ liệu & ghi công

Open-Meteo · OpenStreetMap & OpenFreeMap · HydroRIVERS (WWF) · Trung tâm Dự báo KTTV Quốc gia · Sở NN&MT TP.HCM, Cần Thơ, Cà Mau · MRC · MKDC · Viện Kỹ thuật Biển · GBIF · iNaturalist · OBIS · FishBase · Tedesco et al. (2017) – giấy phép từng nguồn ghi trong app và `/v2/datasets`.

---

## 🇬🇧 English

> **"Is the fish I just caught in this canal safe to eat?"**
>
> Con Nước ("the tide" in Vietnamese) started from that question. Vietnam has thousands of small canals where people fish, irrigate and farm fish – yet **almost none of them are monitored**. Con Nước answers by fusing three kinds of signals: **structure** (pollution sources + flow), **events** (news reports) and **observations** (photos). Each is weak alone; together they match what is reported on the ground.

### ✨ Highlights

| | |
|---|---|
| 🎣 **Bite forecast** | Hourly, 7 days, per species and fishing method: weather, pressure, wind, moon, tides. Hour-of-day factors learned from ~22,000 real catches. |
| 🌊 **Tides & salinity** | 17 national tide stations (parsed from official PDF bulletins, time offset calibrated against global models) + Mekong Delta salinity intrusion bulletins. |
| 🗺️ **Every river and canal** | Rivers, canals, lakes and ponds from OpenStreetMap, stitched into a directed flow network with discharge (HydroRIVERS). Tap → "which fish live here"; long-press → flow path and upstream pollution sources. |
| 🐟 **Safe to eat?** | Nationwide pollution-transport model: load → dilution → decay over travel time → tidal back-flow. Missing data **never yields "clean"**. |
| 📰 **News reader** | Scans Vietnamese news twice a day, extracts incident type (fish kill, illegal discharge, black water…), water body and province (current boundaries after the 2025 merger), then geocodes. Public RSS feed. |
| 📷 **AI Lens** | Fishing-spot scan (water segmentation, glare removal, floating-trash ratio), fish ID (125 common species, lookup across 12,400 species worldwide), on-device flow meter and "fishing scope". Open-source models, **self-hosted** – no paid AI API; photos processed in RAM, then deleted. |
| 📡 **7,500+ monitoring stations** | 16 public sources normalised into one table, **full time series stored** for trend charts. Classified against Vietnam's QCVN 08:2023 standard. |
| 🗂️ **Hồ Sơ Con Nước app** | A second app focused on water pollution: incidents, pollution map for every waterway (model + measurements), site cards, case files (hypotheses, evidence, sharing), watch points and alerts. |

### 🗂️ Hồ Sơ Con Nước – water-pollution app

A second iOS app (SwiftUI) for people who need to **monitor and verify pollution**: shrimp and fish farmers, irrigation intakes, journalists, local environmental officers. Public, **no login** (device-based id).

| Tab | What it does |
|---|---|
| ☀️ **Today** | Unread alerts, watched sites, new incidents (nationwide + within 20 km), open case files, data freshness |
| 📰 **Events** | Geolocated fish-kill / discharge / black-water reports with severity and source articles; open one → "Create case" |
| 🗺️ **Map** | Pollution level for **every waterway segment** (model + measurements). Four modes: View · **Site card** (level + evidence) · Radius · Draw area |
| 📁 **Cases** | Incident case files: overview (upstream sources, downstream receptors, suggested sampling points), **competing hypotheses** (always ≥ 2), tasks, evidence, log; PDF / CSV export, expiring share links |
| ⋯ **More** | Watch points + alert rules, 7,500+ public monitoring stations with trend charts (WQI, QCVN 08:2023), measurements & CSV import, my stations, review queue |

### 📊 By the numbers

| ~51,000 | 7,500+ | 125 / 12,400 | ~22,000 | 760+ | ~$0 |
|:---:|:---:|:---:|:---:|:---:|:---:|
| geolocated fish records (iNaturalist, GBIF) | monitoring stations from 16 sources | species identified by photo / species searchable | catches used to calibrate bite hours | automated test checks | monthly infrastructure cost (free tiers) |

### 🏗️ Architecture

Two apps share one server and one database (see the diagram above):

| | **Con Nước** – fishing app | **Hồ Sơ Con Nước** – water-pollution app |
|---|---|---|
| Platforms | iOS (SwiftUI, `ios-native/`), Android (Capacitor, `mobile/`), web | iOS (SwiftUI, `ios-hoso/`) – web & Android later |
| Server | `/v1` (forecast engine) + `/v2` | `/v2` (evidence layer) |
| Main features | Hourly 7-day bite forecast per species, weather, official tides, water map + species, "safe to eat here?", AI Lens | **Today** overview, pollution **events**, pollution **map** for every waterway, site cards, radius / polygon queries, incident **case files**, watch points + alerts, public stations + trend charts, measurement entry |

- **One engine, every platform**: the forecast code lives once in `src/`. Web/Android run it directly; the server runs the full build `server/engine.js`; the iOS app ships a thin client `src/client.js` that calls the server (with offline cache).
- The **server** self-updates with `git pull` and restarts when `server/engine.js`, `server/api.js` or `server/intel/*.js` change.
- **/v2** requires a device id (`x-device-id`, 16–64 chars) for public apps, or an API key (`x-api-key`) for partners / reviewers. Routes: `server/intel/routes.js`. Responses are gzipped.
- **No secrets in this repo**: no keys, no server or database addresses. Configure with `CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL` – see [`docs/CAU_HINH.md`](docs/CAU_HINH.md) (Vietnamese). Test `s1` blocks accidental leaks.

### 🚀 Quick start

Requires Node 22 and Python 3.

```bash
git clone https://github.com/thinhlb91/Connuoc.git && cd Connuoc
cp config.example.json config.local.json      # your own database / server addresses (never committed)
cd src && npm install --no-save leaflet@1.9.4 esbuild@0.24.2 && python3 build.py && cd ..
bash tests/run.sh                              # all tests (or: bash tests/run.sh p1 web)
```

`build.py` generates `index.html`, `assets/`, `server/engine.js` and `ios-native/ConNuoc/Resources/engine.js`.

- **Database**: create a Supabase project, apply `supabase/migrations/` in order (SQL Editor; idempotent), load reference data with `tools/ref_build.js`.
- **Server**: `ops/oracle/setup.sh` + `api-setup.sh` (Ubuntu ARM, automatic HTTPS via Caddy) – see [`ops/oracle/README.md`](ops/oracle/README.md).
- **iOS apps (Mac)**: `./ios-native/open-xcode.sh` (Con Nước) · `./ios-hoso/open-xcode.sh` (Hồ Sơ) – [`docs/BUILD_2_APP_IOS.md`](docs/BUILD_2_APP_IOS.md). Android: `mobile/` ([`docs/mobile-store.md`](docs/mobile-store.md)).

### 🧰 Tech stack

| Layer | Tools |
|---|---|
| Apps | SwiftUI + MapKit + Charts (iOS, zero third-party deps) · vanilla JavaScript + Leaflet (web/PWA) · Capacitor (Android) |
| Engine | Shared JavaScript; JavaScriptCore on iOS, Node `vm` on the server |
| Server | Node.js 22 (no framework), Caddy (HTTPS), systemd, cron |
| AI | CLIPSeg, Florence-2, BioCLIP 2, Qwen3-VL (llama.cpp) – CPU-only, self-hosted |
| Data | Supabase (Postgres, RLS, PostgREST), OpenStreetMap / Overpass, HydroRIVERS, vector tiles, osmium |
| Ops | Oracle Cloud Always Free (ARM) + GitHub Actions, each a fallback for the other |

### 🔬 Technical details

<details>
<summary><b>Pollution map & assessment</b></summary>

- **Source model v2** (`tools/pollution_zones_build.js`, `src/wqmodel.js`): industrial parks, landfills, wastewater plants, outfalls, dense residential areas (OSM) + pollution news → propagated downstream (and upstream in tidal zones), diluted by HydroRIVERS discharge → Medium / High segments precomputed (`app_data pz_*`). "High" caused only by residential areas is downgraded to "Medium – needs verification".
- **Measurement classes** (`server/intel/pollution.js`): QCVN 08:2023 Tables 2–3 (A, B → Low · C → Medium · D → High) + Table 1 pollution indicators (ammonium, nitrite, E. coli, metals → High). Fe, Mn, Cl, F (natural acid-sulfate / salinity) do not raise the level.
- **Pollution map 2.0** (`/v2/pollution-map`): EVERY waterway segment and water body gets a level – the model as a prior, corrected by "measurement − model" residuals at stations, spread by distance and along the same flow path. Public model card: `/v2/model-card`.

</details>

<details>
<summary><b>Public monitoring stations & time series</b></summary>

7,500+ stations from 16 adapters (`tools/stations/`), normalised into `monitoring_stations`. **Every reading fetched is stored** (`mstation_readings`, one row per station per timestamp), so trend charts do not depend on third-party uptime (`/v2/mstations/:id/history`).

| Source | Content | Cadence |
|---|---|---|
| Ho Chi Minh City environmental portal (`hcm`, `hcm_wqi`) | ~860 automatic / periodic stations; monthly WQI for 128 sites since 01/2023 | 1 h · 7 d |
| Cần Thơ (+ former Sóc Trăng, Hậu Giang) (`cantho`) | automatic salinity, pH, temperature | 2 h |
| Cà Mau Fisheries Sub-department (`camau_ts`) | ~88 aquaculture intake sites: DO, ammonium, TSS, COD, coliform, Vibrio… (PDF bulletins) | 1 d |
| MarineMekong – Institute of Coastal Engineering (`marinemekong`) | 66 Mekong Delta irrigation sites + Dầu Tiếng, since 2020 | 7 d |
| MKDC – Mekong Delta data hub (`mkdc`, `mkdc_wq`) | 4,200 sites; surface-water readings since 2000 | 7 d |
| National hydro-meteorological service (`kttv_hydro`, `kttv_tide`, `kttv_salinity`) | observed water levels, tide forecasts, salinity bulletins | 3 – 12 h |
| DAWACO Đà Nẵng (`dawaco`) | raw water at Cầu Đỏ plant: salinity, pH, turbidity, level | 1 h |
| MRC (`mrc`), CEWAFO (`cewafo`), Envisoft (`envisoft`), Hương River (`songhuong`), OSM (`osm`) | Mekong water levels, groundwater, national automatic stations, Huế | 3 h – 30 d |

Licences per source: `server/intel/licenses.js` (`/v2/datasets`). CEWAFO (all rights reserved) and Hương River (unverified) series are not stored.

</details>

<details>
<summary><b>Data jobs</b></summary>

A server (Oracle Cloud Always Free, ARM) runs cron in Vietnam time – install with `ops/oracle/setup.sh`. GitHub Actions run the same jobs as a fallback, and for sources that block the server's IP.

| Job | Purpose | Schedule |
|---|---|---|
| `stations` (`tools/stations_sync.js`) | monitoring stations + time series, per-source cadence | hourly · 2 h (GitHub) |
| `stations-thin` | thin automatic-station series older than 180 days to one reading / 6 h | Sundays |
| `pollution-rss` | fish-kill / pollution news → events, geocoding | twice a day |
| `pollution-zones` | nationwide pollution-zone model | after news + weekly |
| `alerts` | user alert rules (thresholds, stale data, events, salinity) | 30 min |
| `kttv-tide`, `stocking-rss`, `fresh-species`, `occ-map`, `calib`, `ref-data` | tides + salinity, fish-restocking news, species seen ≤ 6 months, occurrences, bite-hour calibration, reference data | daily / weekly |

</details>

<details>
<summary><b>Database (Supabase)</b></summary>

This repo holds code only; data lives in the database. Apply migrations in order from `supabase/migrations/`.

| Group | Tables |
|---|---|
| Fishing app | `app_data` (`kttv`, `salinity`, `fresh`, `occ_vn`, `ref`, `calib`, `cfg`, `congdong`, `pz_*`, `ps_*`), `stocking_news`, `shared_catches` |
| Pollution news & events | `pollution_news`, `pollution_runs`, `events`, `event_documents`, `event_locations`, `documents`, `entities` |
| Entities & model | `sources`, `receptors`, `structures`, `assessments`, `standards`, `observations` |
| Measurements | `measurements` (user / partner readings, pending → approved), `stations` (user stations) |
| Public stations | `monitoring_stations`, `mstation_readings` (series) |
| Hồ Sơ app | `cases`, `case_activity`, `case_items`, `watches`, `alert_rules`, `alerts` |
| Admin | `datasets` (licences), `api_keys` (hashes only), `audit_log`, `job_state` |

</details>

<details>
<summary><b>Tests</b></summary>

`bash tests/run.sh` – 43 scenarios, 760+ checks:
`p1–p4`, `pz`, `web`, `d1–d4`, `m1`, `n1` (fishing app, server, water map, news) · `l1–l13` (AI Lens) · `i1–i10`, `g1` (evidence layer /v2, geocoding) · `h1–h4` (Hồ Sơ app, stations, series, pollution map) · `h2` type-checks Swift on Linux (compiles the core + checks UI against SwiftUI stubs – set `SWIFTC=`) · `o1`, `o2` (ops) · `s1` (no addresses / keys in the repo).

</details>

### 🔒 Privacy

No accounts, no ads, no tracking, no data sales. Coordinates are only used to compute forecasts; the server caches results per map grid cell, never per user. Lens photos are downscaled, stripped of EXIF, analysed in RAM, then deleted. Details: [`privacy.html`](privacy.html).

> ⚠️ Pollution levels and "safe to eat" are **estimates** from maps, models and news – not lab results. Fish identification is for reference only: if unsure of the species, don't eat it.

### 🤝 Contributing

Issues, ideas and pull requests are welcome – especially **data**: pollution hotspots you know, public monitoring sources we are missing, canal photos (with consent) to validate the Lens.

1. Fork, branch, edit `src/` / `server/` / `tools/`.
2. `cd src && python3 build.py`, then `bash tests/run.sh` until everything passes.
3. **Never** commit server addresses, keys or `config.local.json` (test `s1` will catch it).

Code comments and most docs are in Vietnamese – feel free to open issues in English.

### 🙏 Data & credits

Open-Meteo · OpenStreetMap & OpenFreeMap · HydroRIVERS (WWF) · Vietnam National Center for Hydro-Meteorological Forecasting · Departments of Agriculture & Environment of Ho Chi Minh City, Cần Thơ, Cà Mau · Mekong River Commission · MKDC · Institute of Coastal Engineering · GBIF · iNaturalist · OBIS · FishBase · Tedesco et al. (2017) – per-source licences are shown in the app and at `/v2/datasets`.

<div align="center">
<br/>
<sub>Làm ở Việt Nam, cho kênh rạch Việt Nam 🇻🇳 · Made in Vietnam, for Vietnam's waterways</sub>
</div>
