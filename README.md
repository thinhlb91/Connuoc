# Con Nước – câu cá & chất lượng nước mặt Việt Nam

Repo chứa **2 app** dùng chung một máy chủ và một CSDL:

| | **Con Nước** – app câu cá | **Hồ Sơ Con Nước** – app ô nhiễm nước |
|---|---|---|
| Nền tảng | iOS (SwiftUI, `ios-native/`), Android (Capacitor, `mobile/`) | iOS (SwiftUI, `ios-hoso/`) – web, Android làm sau |
| Bundle id | `io.github.thinhlebaodn.connuoc` | `io.github.thinhlebaodn.hoso` |
| Máy chủ | `/v1` (engine dự báo) + `/v2` | `/v2` (lớp bằng chứng) |
| Tính năng chính | Dự báo cá ăn theo giờ 7 ngày theo loài, thời tiết, thuỷ triều KTTV, con nước, bản đồ vùng nước + loài, có nên ăn cá câu ở đây, Ống kính (nhận diện cá / soi chỗ câu) | **Hôm nay** (tổng quan), **Sự kiện** ô nhiễm (tin báo đã định vị), **Bản đồ** ô nhiễm mọi sông kênh (mô hình + số đo), thẻ điểm, tra bán kính / vùng vẽ, **Hồ sơ** sự cố (giả thuyết, bằng chứng, chia sẻ), theo dõi điểm + cảnh báo, trạm quan trắc công khai + biểu đồ diễn biến, nhập số đo |

App Hồ Sơ hiện **công khai, không đăng nhập** (định danh theo máy). Tên miền và đăng nhập làm sau cùng.

## Kiến trúc

```
App iOS / Android ──HTTPS──► Máy chủ Oracle (server/api.js, <CN_API_URL>)
                              ├─ /v1/call   engine dự báo (server/engine.js – build từ src/)
                              ├─ /v2/*      lớp bằng chứng + app Hồ Sơ (server/intel/*)
                              └─ /v1/vision Ống kính (server/vision, AI chạy trên máy)
                                        │
                                        ▼
                              CSDL Supabase (project <mã-dự-án>)
                                        ▲
              Job dữ liệu: máy Oracle (cron, ops/oracle/) + GitHub Actions (.github/workflows/) – dự phòng lẫn nhau
```

- **Máy chủ** tự `git pull` mỗi 15 phút và tự khởi động lại khi `server/engine.js`, `server/api.js`, `server/intel/*.js` đổi → merge `main` là máy chủ có bản mới.
- **/v2** cần mã thiết bị (`x-device-id`, 16–64 ký tự) cho app công khai, hoặc khoá API (`x-api-key`) cho đối tác / người duyệt. Danh sách đường dẫn: `server/intel/routes.js`. Trả gzip.
- Repo chỉ có mã nguồn: không có khoá, địa chỉ máy chủ hay địa chỉ CSDL. Cấu hình (`CN_SUPABASE_URL`, `CN_SUPABASE_KEY`, `CN_API_URL`) ở GitHub Secrets, `/etc/connuoc.env` trên máy chủ hoặc `config.local.json` khi chạy thử – xem `docs/CAU_HINH.md`.

## Bản đồ ô nhiễm & đánh giá

- **Mô hình nguồn thải v2** (`tools/pollution_zones_build.js`, `src/wqmodel.js`): khu công nghiệp, bãi rác, nhà máy XLNT, điểm xả, khu dân cư (OSM) + tin ô nhiễm → lan xuôi dòng (vùng triều cả ngược dòng), pha loãng theo lưu lượng HydroRIVERS → đoạn mức Trung bình / Cao lưu sẵn (`app_data pz_*`). "Cao" chỉ do khu dân cư → hạ "Trung bình – cần xác minh".
- **Phân loại số đo** (`server/intel/pollution.js`): QCVN 08:2023 Bảng 2–3 (A, B → Thấp · C → Trung bình · D → Cao) + Bảng 1 chỉ tiêu ô nhiễm (Amoni, Nitrit, E.coli, kim loại → Cao). Fe, Mn, Cl, F (phèn, mặn tự nhiên) không nâng mức.
- **Bản đồ ô nhiễm 2.0** (`/v2/pollution-map`): MỌI đoạn sông kênh và mặt nước có mức – mô hình làm nền, hiệu chỉnh bằng phần dư "số đo − mô hình" tại trạm, lan theo khoảng cách và cùng dòng. Như app câu cá: phóng to / thu nhỏ (tới ~zoom 9) tự tải lại sông kênh và tính; chạm → mức + căn cứ, bấm giữ → chi tiết + thẻ điểm. Thẻ mô hình công khai: `/v2/model-card`.

## Trạm quan trắc công khai & chuỗi số đo

Hơn 7.500 trạm / điểm từ 16 bộ chuyển đổi, chuẩn hoá vào `monitoring_stations`. **Mọi lượt số đo lấy về được lưu vào CSDL riêng** (`mstation_readings`, 1 dòng / trạm / thời điểm) → biểu đồ diễn biến theo giai đoạn không phụ thuộc nguồn bên thứ 3 (`/v2/mstations/:id/history`).

| Nguồn | Nội dung | Nhịp job |
|---|---|---|
| TP.HCM – cổng quan trắc Sở NN&MT (`hcm`, `hcm_wqi`) | ~860 trạm tự động / định kỳ; WQI theo tháng của 128 điểm từ 01/2023 | 1 giờ · 7 ngày |
| Cần Thơ (+ Sóc Trăng, Hậu Giang cũ) (`cantho`) | trạm tự động mặn, pH, nhiệt độ | 2 giờ (GitHub) |
| Chi cục Thuỷ sản Cà Mau (`camau_ts`) | ~88 điểm nguồn nước cấp / vùng nuôi: DO, Amoni, TSS, COD, Coliform, Vibrio… (bản tin PDF) | 1 ngày |
| MarineMekong – Viện Kỹ thuật Biển (`marinemekong`) | 66 điểm thuỷ lợi ĐBSCL + Dầu Tiếng, từ 2020 | 7 ngày |
| MKDC – dữ liệu vùng ĐBSCL (`mkdc`, `mkdc_wq`) | 4.200 điểm; số đo nước mặt từ 2000 (ngừng nhận số liệu tỉnh từ 2023) | 7 ngày |
| KTTV (`kttv_hydro`, `kttv_tide`, `kttv_salinity`) | mực nước thực đo, triều dự báo, mặn bản tin | 3 – 12 giờ |
| DAWACO Đà Nẵng (`dawaco`) | nước thô nhà máy nước Cầu Đỏ: mặn, pH, độ đục, mực nước | 1 giờ |
| MRC (`mrc`), CEWAFO (`cewafo`), Envisoft (`envisoft`, bản chụp), sông Hương (`songhuong`), OSM (`osm`) | mực nước Mê Kông, nước dưới đất, trạm tự động quốc gia, Huế | 3 giờ – 30 ngày |

Giấy phép từng nguồn: `server/intel/licenses.js` (`/v2/datasets`). Không lưu chuỗi CEWAFO (bảo lưu mọi quyền) và sông Hương (chưa kiểm chứng). Bộ chuyển đổi từng nguồn: `tools/stations/`.

## Build & test

```bash
cp config.example.json config.local.json                                            # điền địa chỉ CSDL / máy chủ của bạn (không commit)
cd src && npm install --no-save leaflet@1.9.4 esbuild@0.24.2 && python3 build.py   # sinh index.html, assets/, server/engine.js, ios-native/ConNuoc/Resources/engine.js
bash tests/run.sh                                                                     # mọi test (hoặc: bash tests/run.sh h3 h4)
```

- **2 app iOS trên Mac**: `./ios-native/open-xcode.sh` (Con Nước) · `./ios-hoso/open-xcode.sh` (Hồ Sơ) – hướng dẫn từng bước: `docs/BUILD_2_APP_IOS.md`. Android: `mobile/` (`docs/mobile-store.md`).
- **Test** (`tests/`): `p1–p4`, `pz`, `web`, `d1–d4`, `m1`, `n1` (app câu cá, máy chủ, bản đồ vùng nước, tin ô nhiễm) · `l1–l13` (Ống kính) · `i1–i10`, `g1` (lớp bằng chứng /v2, định vị tin) · `h1–h4` (app Hồ Sơ, trạm quan trắc, chuỗi số đo, bản đồ ô nhiễm) · `h2` kiểm Swift trên Linux (biên dịch lõi + kiểm kiểu giao diện bằng SwiftUI giả – đặt `SWIFTC=` tới swiftc 6.0.3) · `o1`, `o2` (vận hành).

## Job dữ liệu

Máy Oracle Cloud (Always Free, ARM) chạy cron theo giờ VN – cài: `ops/oracle/setup.sh`, chi tiết `ops/oracle/README.md`. GitHub Actions chạy các job tương ứng làm dự phòng, và các nguồn chặn IP máy Oracle (Cần Thơ, Overpass).

| Job | Việc | Lịch |
|---|---|---|
| `stations` (`tools/stations_sync.js`) | trạm quan trắc + chuỗi số đo, mỗi nguồn nhịp riêng | mỗi giờ (Oracle) · 2 giờ (GitHub `stations.yml`) |
| `stations-thin` | thưa chuỗi trạm tự động > 180 ngày còn 1 lượt / 6 giờ | Chủ nhật 03:45 |
| `pollution-rss` | tin cá chết / ô nhiễm → sự kiện, định vị | 06:10, 17:10 |
| `pollution-zones` | mô hình vùng ô nhiễm cả nước | sau tin ô nhiễm + hằng tuần |
| `alerts` | luật cảnh báo của người dùng (ngưỡng, thiếu dữ liệu, sự kiện, mặn) | 30 phút |
| `kttv-tide`, `stocking-rss`, `fresh-species`, `occ-map`, `calib`, `ref-data` | triều + mặn KTTV, tin thả cá, loài ≤ 6 tháng, ghi nhận cá, hiệu chỉnh giờ cá ăn, dữ liệu tham khảo | hằng ngày / tuần |

Chạy tay trên Oracle: `sudo -u connuoc FORCE=1 /opt/connuoc/bin/connuoc-job <job>` (log `/var/log/connuoc/<job>.log`). Đổi lịch: sửa `ops/oracle/crontab` rồi cài lại (`sed "s#@BIN@#/opt/connuoc/bin/connuoc-job#" /opt/connuoc/repo/ops/oracle/crontab | sudo crontab -u connuoc -`).

## Dữ liệu ở đâu (Supabase)

Repo chỉ chứa code; dữ liệu nằm trong CSDL. Áp migration theo thứ tự trong `supabase/migrations/` (SQL Editor; chạy lại không sao).

| Nhóm | Bảng |
|---|---|
| App câu cá | `app_data` (`kttv`, `salinity`, `fresh`, `occ_vn`, `ref`, `calib`, `cfg`, `congdong`, `pz_*`, `ps_*`), `stocking_news`, `shared_catches` |
| Tin & sự kiện ô nhiễm | `pollution_news`, `pollution_runs`, `events`, `event_documents`, `event_locations`, `documents`, `entities` |
| Đối tượng & mô hình | `sources`, `receptors`, `structures`, `assessments`, `standards`, `observations` |
| Số đo | `measurements` (số đo người dùng / đối tác, chờ duyệt → đã duyệt; độ mặn trạm), `stations` (trạm của người dùng) |
| Trạm công khai | `monitoring_stations`, `mstation_readings` (chuỗi) |
| App Hồ Sơ | `cases`, `case_activity`, `case_items`, `watches`, `alert_rules`, `alerts` |
| Quản trị | `datasets` (giấy phép), `api_keys`, `audit_log`, `job_state` (trạng thái job, riêng tư) |

## Tài liệu

| Tệp | Nội dung |
|---|---|
| `docs/CAU_HINH.md` | **Cấu hình máy chủ / CSDL** (đọc đầu tiên khi tự dựng) |
| `docs/BUILD_2_APP_IOS.md` | Build 2 app iOS độc lập |
| `docs/CAU_CA_CHI_TIET.md` | App câu cá: triều KTTV, loài ≤ 6 tháng, vùng nước, có nên ăn cá, dòng chảy, vùng ô nhiễm tính sẵn |
| `docs/ONG_KINH.md` | Ống kính (camera AI) |
| `docs/supabase.md`, `ops/oracle/README.md` | CSDL, máy chủ & job trên Oracle |
| `ios-native/README.md`, `ios-hoso/README.md`, `docs/mobile-store.md` | Từng app |

Dữ liệu nền: Open-Meteo, OpenStreetMap, HydroRIVERS, KTTV, các Sở NN&MT, MKDC, MRC… – ghi nguồn trong app và `/v2/datasets`.
