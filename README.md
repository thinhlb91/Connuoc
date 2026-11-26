<div align="center">

<img src="icons/icon-512.png" width="96" alt="Con Nước" />

# Con Nước

Trợ lý câu cá và thông tin chất lượng nước cho sông, kênh, rạch<br/>
<sub>A fishing companion and water-quality information for rivers and canals</sub>

[Tiếng Việt](#tiếng-việt) · [English](#english)

<br/>

<img src="docs/images/showcase-connuoc.jpg" width="100%" alt="Con Nước – app câu cá: dự báo, bản đồ sông kênh, Ống kính" />

<img src="docs/images/showcase-hoso.jpg" width="100%" alt="Hồ Sơ Con Nước – app theo dõi ô nhiễm nước: Hôm nay, bản đồ ô nhiễm, hồ sơ sự cố, trạm quan trắc" />

</div>

---

## Tiếng Việt

Con Nước bắt đầu từ một câu hỏi rất đời thường của người đi câu: *cá câu ở con kênh này có ăn được không?*

Để trả lời, cần biết đoạn kênh đó có ô nhiễm không – mà hầu hết kênh rạch nhỏ, nơi người dân câu cá, tưới rau, nuôi tôm cá, đều chưa có số liệu quan trắc. Dự án thử lấp khoảng trống đó bằng cách ghép những gì đang có: bản đồ nguồn thải và dòng chảy, tin báo, số đo công khai và ảnh chụp mặt nước. Mỗi nguồn riêng lẻ còn yếu; ghép lại, chúng cho một ước tính có lý do để người dùng tự cân nhắc.

**Mong muốn:** ai đứng cạnh một con kênh cũng biết được nước ở đó đang thế nào, vì sao, và nên làm gì.

**Làm cho điều kiện ở đây:** kênh rạch chịu triều chảy hai chiều trong ngày, xâm nhập mặn ở đồng bằng sông Cửu Long, bản tin triều và mặn của KTTV, quy chuẩn QCVN 08:2023, tin báo tiếng Việt với tên kênh rạch, tên tỉnh cũ và mới, cùng các cổng quan trắc của từng địa phương.

Dự án còn nhiều chỗ chưa đúng. Mọi đánh giá ô nhiễm là ước tính, không thay cho kết quả xét nghiệm.

### Hai app

**Con Nước** – app câu cá (iOS, Android, web)

- Dự báo giờ cá ăn theo giờ trong 7 ngày, theo loài và cách câu; hệ số giờ được hiệu chỉnh từ các pha bắt thực tế.
- Thuỷ triều từ bản tin KTTV (hiệu chỉnh lệch giờ so với mô hình quốc tế) và bản tin xâm nhập mặn.
- Bản đồ sông, kênh, rạch, hồ, ao từ OpenStreetMap, nối thành mạng có hướng chảy và lưu lượng: chạm để xem ở đây có cá gì, bấm giữ để xem dòng chảy và nguồn ô nhiễm phía thượng lưu.
- "Có nên ăn cá câu ở đây?": mô hình lan truyền ô nhiễm theo dòng chảy và triều; thiếu dữ liệu thì không báo là sạch.
- Ống kính: soi chỗ câu, nhận diện cá, đo dòng chảy. Mô hình AI mã nguồn mở chạy trên máy chủ riêng; ảnh xử lý xong là xoá.

**Hồ Sơ Con Nước** – app theo dõi ô nhiễm nước (iOS), cho hộ nuôi tôm cá, điểm lấy nước, phóng viên, cán bộ môi trường. Không cần đăng nhập.

| Tab | Nội dung |
|---|---|
| Hôm nay | Cảnh báo, điểm đang theo dõi, sự kiện mới (toàn quốc và quanh tôi), hồ sơ đang mở, độ mới của dữ liệu |
| Sự kiện | Tin cá chết, xả thải, nước đen đã định vị, kèm bài gốc; từ một sự kiện có thể tạo hồ sơ |
| Bản đồ | Mức ô nhiễm theo từng đoạn sông kênh (mô hình kết hợp số đo); chế độ Xem, Thẻ điểm, Bán kính, Vẽ vùng |
| Hồ sơ | Hồ sơ sự cố: nguồn phía thượng lưu, đối tượng phía hạ lưu, điểm lấy mẫu đề xuất, các giả thuyết cạnh tranh (luôn ít nhất 2), việc cần làm, bằng chứng; xuất PDF / CSV, link chia sẻ có hạn |
| Thêm | Theo dõi điểm và luật cảnh báo, trạm quan trắc công khai với biểu đồ diễn biến (WQI, QCVN 08:2023), số đo và nhập CSV |

### Kiến trúc

Hai app dùng chung một máy chủ và một CSDL.

```mermaid
flowchart LR
  subgraph Apps["Ứng dụng"]
    A1["Con Nước<br/>iOS · Android · Web"]
    A2["Hồ Sơ Con Nước<br/>iOS"]
  end
  subgraph Server["Máy chủ (server/api.js)"]
    V1["/v1/call<br/>engine dự báo"]
    V2["/v2/*<br/>lớp bằng chứng"]
    VI["/v1/vision<br/>Ống kính"]
  end
  DB[("Supabase<br/>Postgres + RLS")]
  JOBS["Job dữ liệu<br/>cron máy chủ + GitHub Actions"]
  SRC["Dữ liệu mở<br/>Open-Meteo · OSM · KTTV · GBIF…"]
  A1 -->|HTTPS| V1
  A1 --> VI
  A2 -->|HTTPS| V2
  Server --> DB
  JOBS --> DB
  SRC --> JOBS
  SRC --> Server
```

- **Một engine cho mọi nền tảng**: mã dự báo viết một lần trong `src/`. Web/Android chạy trực tiếp; máy chủ chạy bản đầy đủ `server/engine.js`; app iOS chỉ mang client mỏng `src/client.js` và gọi máy chủ (lưu bản gần nhất khi mất sóng).
- **Máy chủ** tự `git pull` và khởi động lại khi `server/engine.js`, `server/api.js`, `server/intel/*.js` đổi.
- **/v2** cần mã thiết bị (`x-device-id`) cho app công khai, hoặc khoá API (`x-api-key`) cho đối tác / người duyệt. Danh sách đường dẫn: `server/intel/routes.js`.
- **Repo không chứa khoá, địa chỉ máy chủ hay CSDL**. Cấu hình bằng `CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL` – xem [`docs/CAU_HINH.md`](docs/CAU_HINH.md).

| Lớp | Công nghệ |
|---|---|
| App | SwiftUI + MapKit + Charts (iOS) · JavaScript + Leaflet (web/PWA) · Capacitor (Android) |
| Engine | JavaScript dùng chung; JavaScriptCore trên iOS, `vm` trên máy chủ |
| Máy chủ | Node.js 22, Caddy, systemd, cron |
| AI | CLIPSeg, Florence-2, BioCLIP 2, Qwen3-VL (llama.cpp), chạy CPU |
| Dữ liệu | Supabase (Postgres, RLS, PostgREST), OpenStreetMap / Overpass, HydroRIVERS, osmium |
| Vận hành | Oracle Cloud Always Free (ARM) + GitHub Actions, dự phòng lẫn nhau |

### Chạy thử

Cần Node 22, Python 3.

```bash
git clone https://github.com/thinhlb91/Connuoc.git && cd Connuoc
cp config.example.json config.local.json      # điền địa chỉ CSDL / máy chủ của bạn (không commit)
cd src && npm install --no-save leaflet@1.9.4 esbuild@0.24.2 && python3 build.py && cd ..
bash tests/run.sh                              # mọi test (hoặc: bash tests/run.sh p1 web)
```

- CSDL: tạo dự án Supabase, áp lần lượt `supabase/migrations/`, nạp dữ liệu tham khảo bằng `tools/ref_build.js`.
- Máy chủ: `ops/oracle/setup.sh` + `api-setup.sh` – xem [`ops/oracle/README.md`](ops/oracle/README.md).
- App iOS: `./ios-native/open-xcode.sh` (Con Nước), `./ios-hoso/open-xcode.sh` (Hồ Sơ) – xem [`docs/BUILD_2_APP_IOS.md`](docs/BUILD_2_APP_IOS.md). Android: `mobile/` ([`docs/mobile-store.md`](docs/mobile-store.md)).

### Chi tiết kỹ thuật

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

### Quyền riêng tư

Không tài khoản, không quảng cáo, không theo dõi. Toạ độ chỉ dùng để tính dự báo; máy chủ đệm kết quả theo ô lưới bản đồ, không theo người dùng. Ảnh Ống kính được thu nhỏ, bỏ EXIF, phân tích trong bộ nhớ rồi xoá. Chi tiết: [`privacy.html`](privacy.html).

Đánh giá ô nhiễm và "có nên ăn cá" là ước tính từ bản đồ, mô hình và tin báo – không phải kết quả xét nghiệm. Nhận diện cá chỉ để tham khảo: chưa chắc loài thì đừng ăn.

### Tài liệu

| Tệp | Nội dung |
|---|---|
| [`docs/CAU_HINH.md`](docs/CAU_HINH.md) | Cấu hình máy chủ / CSDL |
| [`docs/CAU_CA_CHI_TIET.md`](docs/CAU_CA_CHI_TIET.md) | App câu cá: triều, loài, vùng nước, có nên ăn cá, dòng chảy, vùng ô nhiễm |
| [`docs/ONG_KINH.md`](docs/ONG_KINH.md) | Ống kính: mô hình, khử phản chiếu, kiểm định |
| [`docs/BUILD_2_APP_IOS.md`](docs/BUILD_2_APP_IOS.md) | Build 2 app iOS |
| [`docs/supabase.md`](docs/supabase.md), [`ops/oracle/README.md`](ops/oracle/README.md) | CSDL, máy chủ và job |
| [`ios-native/README.md`](ios-native/README.md), [`ios-hoso/README.md`](ios-hoso/README.md), [`docs/mobile-store.md`](docs/mobile-store.md) | Từng app |

---

## English

Con Nước began with an everyday question from people who fish: *is the fish from this canal safe to eat?*

Answering it means knowing whether that stretch of water is polluted – yet most small canals, where people fish, water vegetables and farm shrimp, have no monitoring data. The project tries to fill that gap with what already exists: maps of pollution sources and flow, news reports, public measurements and photos of the water. Each source is weak on its own; combined, they give an estimate with reasons that people can weigh for themselves.

**The aim:** anyone standing by a canal should be able to know what the water there is like, why, and what to do.

**Built for local conditions:** tidal canals that flow both ways within a day, salinity intrusion in the Mekong Delta, the national tide and salinity bulletins (KTTV), the QCVN 08:2023 water-quality standard, Vietnamese-language news with local canal names and old and new province names, and each province's monitoring portal.

There is still a lot to get right. All pollution assessments are estimates, not lab results.

### Two apps

**Con Nước** – fishing app (iOS, Android, web)

- Hourly bite forecast for 7 days, per species and fishing method; hour-of-day factors calibrated from real catches.
- Tides from official KTTV bulletins (time offset calibrated against global models) and salinity-intrusion bulletins.
- A map of rivers, canals, lakes and ponds from OpenStreetMap, stitched into a network with flow direction and discharge: tap to see which fish live there, long-press to see the flow path and upstream pollution sources.
- "Is it safe to eat fish caught here?": a pollution-transport model that follows flow and tides; missing data never reads as clean.
- Lens: fishing-spot scan, fish identification, flow measurement. Open-source AI models run on a self-hosted server; photos are deleted after processing.

**Hồ Sơ Con Nước** – water-pollution monitoring app (iOS), for fish and shrimp farmers, water intakes, journalists and local environmental officers. No login.

| Tab | Content |
|---|---|
| Today | Alerts, watched sites, new incidents (nationwide and nearby), open case files, data freshness |
| Events | Geolocated fish-kill, discharge and black-water reports with source articles; a case can be opened from any event |
| Map | Pollution level per waterway segment (model combined with measurements); View, Site card, Radius and Draw modes |
| Cases | Incident files: upstream sources, downstream receptors, suggested sampling points, competing hypotheses (always at least 2), tasks, evidence; PDF / CSV export, expiring share links |
| More | Watch points and alert rules, public monitoring stations with trend charts (WQI, QCVN 08:2023), measurements and CSV import |

### Architecture

Both apps share one server and one database (diagram above).

- **One engine for every platform**: the forecast code lives once in `src/`. Web/Android run it directly; the server runs the full build `server/engine.js`; the iOS app ships a thin client `src/client.js` that calls the server (with an offline cache).
- The **server** self-updates with `git pull` and restarts when `server/engine.js`, `server/api.js` or `server/intel/*.js` change.
- **/v2** requires a device id (`x-device-id`) for public apps, or an API key (`x-api-key`) for partners / reviewers. Routes: `server/intel/routes.js`.
- **No keys, server or database addresses in this repo.** Configure with `CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL` – see [`docs/CAU_HINH.md`](docs/CAU_HINH.md) (Vietnamese).

| Layer | Tools |
|---|---|
| Apps | SwiftUI + MapKit + Charts (iOS) · JavaScript + Leaflet (web/PWA) · Capacitor (Android) |
| Engine | Shared JavaScript; JavaScriptCore on iOS, Node `vm` on the server |
| Server | Node.js 22, Caddy, systemd, cron |
| AI | CLIPSeg, Florence-2, BioCLIP 2, Qwen3-VL (llama.cpp), CPU-only |
| Data | Supabase (Postgres, RLS, PostgREST), OpenStreetMap / Overpass, HydroRIVERS, osmium |
| Ops | Oracle Cloud Always Free (ARM) + GitHub Actions, each a fallback for the other |

### Getting started

Requires Node 22 and Python 3.

```bash
git clone https://github.com/thinhlb91/Connuoc.git && cd Connuoc
cp config.example.json config.local.json      # your own database / server addresses (never committed)
cd src && npm install --no-save leaflet@1.9.4 esbuild@0.24.2 && python3 build.py && cd ..
bash tests/run.sh                              # all tests (or: bash tests/run.sh p1 web)
```

- Database: create a Supabase project, apply `supabase/migrations/` in order, load reference data with `tools/ref_build.js`.
- Server: `ops/oracle/setup.sh` + `api-setup.sh` – see [`ops/oracle/README.md`](ops/oracle/README.md).
- iOS apps: `./ios-native/open-xcode.sh` (Con Nước), `./ios-hoso/open-xcode.sh` (Hồ Sơ) – see [`docs/BUILD_2_APP_IOS.md`](docs/BUILD_2_APP_IOS.md). Android: `mobile/` ([`docs/mobile-store.md`](docs/mobile-store.md)).

### Technical details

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

### Privacy

No accounts, no ads, no tracking. Coordinates are only used to compute forecasts; the server caches results per map grid cell, not per user. Lens photos are downscaled, stripped of EXIF, analysed in memory, then deleted. Details: [`privacy.html`](privacy.html).

Pollution levels and "safe to eat" are estimates from maps, models and news – not lab results. Fish identification is for reference only: if unsure of the species, don't eat it.

Code comments and most docs are in Vietnamese.
