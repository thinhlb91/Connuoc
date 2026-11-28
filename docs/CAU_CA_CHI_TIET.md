# App câu cá Con Nước – chi tiết tính năng & dữ liệu

> Chuyển từ README cũ (11/2026). Tổng quan cả 2 app, kiến trúc và cách build: xem `README.md`.

## Câu lure bờ biển (`src/shore.js`)

Hướng bờ từ OSM, gió vào/ra bờ, sóng & sóng lừng tại bờ, độ trong, an toàn ghềnh theo giờ, hệ số triều, gợi ý mồi lure – chi tiết và so sánh với các app câu biển: `docs/CAU_BIEN_LURE.md`.

## Thuỷ triều KTTV

- `.github/workflows/kttv-tide.yml` chạy mỗi ngày 9:45 và 11:15 (giờ VN): tải *Bản tin dự báo thủy triều 10 ngày* (PDF) của Trung tâm Dự báo KTTV Quốc gia, đọc bằng `tools/kttv_tide.py` (cần `pdftotext`) (17 trạm × 10 ngày) rồi ghi vào CSDL (`app_data.kttv`). Chạy tay: tab **Actions → Thuỷ triều KTTV → Run workflow**.
- App hiện giờ & độ cao nước lớn/ròng của trạm gần nhất (≤ 150 km, cảnh báo nếu > 50 km).
- Mỗi ngày bản tin chỉ nêu nước lớn cao nhất và nước ròng thấp nhất, nên không thay được cả đường triều theo giờ. Khi cách trạm ≤ 50 km, app so giờ KTTV với mô hình Open-Meteo **tại toạ độ trạm**; nếu lệch ổn định (≥ 6 cặp, lệch chuẩn ≤ 35 phút) thì dời đường triều mô hình theo độ lệch đó, ngược lại giữ nguyên và ghi rõ.
- So sánh bản tin 10/11/2026: KTTV muộn hơn Open-Meteo ổn định ở Vũng Tàu (+42′), Sơn Trà (+44′), Hòn Dấu (+49′), Lý Sơn (+19′), Quy Nhơn (+85′); không ổn định ở Côn Đảo, Sầm Sơn, Bạch Long Vỹ.

## Khảo sát cá Việt Nam (`src/vnsrc.js`)

10 khảo sát thành phần loài cá đã công bố, mỗi khảo sát gắn vùng áp dụng (toạ độ, bán kính, loại nơi câu) và trích dẫn đầy đủ: hồ Dầu Tiếng, hồ Trị An, nội địa TP.HCM, RNM Cần Giờ, phá Tam Giang – Cầu Hai, sông Hậu (Hậu Giang cũ), hạ lưu sông Hồng (Thái Bình – Nam Định cũ), hồ Ayun Hạ, sông Thương (Bắc Ninh), sông Phan (Lâm Đồng). Danh sách loài trích bằng `tools/survey_species.js` từ bảng danh lục trong bài gốc rồi soát tay; chỉ giữ loài có trong app.

## Độ mới dữ liệu loài (≤ 6 tháng)

- Mỗi loài ở mỗi nơi có **ngày ghi nhận gần nhất**. Chỉ ghi nhận trong 183 ngày (iNaturalist có định danh, pha bắt cộng đồng, nhật ký của bạn) mới là dữ liệu hiện tại; khảo sát khoa học, GBIF (mọi năm), danh sách tổng hợp của điểm câu được gắn nhãn *dữ liệu cũ* kèm năm.
- Mức **Rất có thể** chỉ dành cho loài có ghi nhận ≤ 6 tháng; loài có dữ liệu mới xếp trước.
- `.github/workflows/fresh-species.yml` chạy 03:20 thứ Hai hằng tuần: `tools/fresh_species.js` chụp dữ liệu ≤ 6 tháng cho mọi điểm câu & vùng khảo sát vào `data/fresh.json` (dùng khi mất mạng; app cảnh báo nếu ảnh chụp quá 6 tháng).
- Cộng đồng: bằng chứng loài đọc 183 ngày (cần áp dụng `supabase/migrations/20261111000000_doc_183_ngay.sql`; chưa áp dụng thì máy chủ chỉ trả 60 ngày). Bản đồ cộng đồng vẫn hiện 30 ngày.

## Nguồn bổ sung & gộp nguồn (11/2026)

- **Lưu vực** (`data/basins.json`, `tools/basins_build.py`): 27 lưu vực có phần ở Việt Nam từ Tedesco et al. (2017), CC0 – lớp nền, dữ liệu cũ, có trạng thái bản địa/du nhập.
- **Thả cá tái tạo** (bảng `stocking_news`, `tools/stocking_rss.js`, workflow `stocking-rss.yml` chạy 07:40 hằng ngày): Google News RSS → giải mã link → đọc bài gốc → nơi thả, tỉnh, loài, số lượng; toạ độ từ điểm câu/khảo sát, bảng tay `places_vn` (CSDL `job_state`) hoặc Wikipedia tiếng Việt. Sông dài không đoán toạ độ một điểm: chỉ hiện ở điểm câu cùng tên sông, ghi rõ tỉnh.
- **Cá rạn**: thêm 5 loài (bàng chài, sơn đá, lịch biển, mối, chim dơi) và khảo sát cá rạn Nam Trung Bộ (Nguyễn Văn Long 2009) cho 4 khu vực Vân Phong, Nha Trang, Ninh Hải, Cà Ná.
- **Gộp nguồn** (`src/sources.js`): mỗi nhóm nguồn độc lập (Bạn, iNaturalist, Khảo sát, GBIF/OBIS, Điểm câu, Cộng đồng, Thả giống, Lưu vực) cùng xác nhận một loài được +12 điểm (tối đa +36); app hiện "✔ N nguồn độc lập". Mức "Rất có thể" vẫn cần ít nhất một ghi nhận ≤ 6 tháng.

## Bản đồ: mọi vùng nước & ghi nhận cá

- **💧 Vùng nước** (`src/watermap.js`): khi phóng to (zoom ≥ 13), tải từ OpenStreetMap (Overpass) mọi sông, kênh, rạch, mương, suối, hồ, ao trong khung nhìn. Chạm vào một vùng nước → suy loài cho đúng vùng nước đó (ghi nhận iNaturalist/GBIF gần, khảo sát, lưu vực, thả giống, điểm câu, nhật ký, cộng đồng), lọc theo loại nước, gộp nguồn, có nút "Dự báo tại đây".
- **🐟 Ghi nhận cá** (`data/occ_vn.json`, `tools/occ_build.js`, workflow `occ-map.yml` 02:50 Chủ nhật): mọi bản ghi cá có toạ độ ở VN (iNaturalist ~6.000, GBIF ~45.000), gộp ô ~2 km, ghim xanh = có ghi nhận ≤ 6 tháng.

## Chất lượng nước (`src/waterq.js`)

Không có quan trắc cho từng kênh rạch nhỏ; app ghép nguồn có thật và ghi rõ loại:
- **Độ mặn ĐBSCL** (`data/salinity.json`, `tools/salinity_kttv.py`, chạy cùng workflow KTTV): bản tin xâm nhập mặn Nam Bộ của KTTV (10 ngày/lần mùa khô) – Smax theo trạm; ghim tô màu ngọt/lợ/mặn; toạ độ trạm gần đúng theo địa danh (Wikipedia).
- **Tin cá chết, ô nhiễm** (bảng `pollution_news`, `TOPIC=onhiem node tools/stocking_rss.js`, workflow `pollution-rss.yml` 06:10 và 17:10): khớp theo tên kênh/hồ trên OSM; tin không có toạ độ ghi "cùng tên, chưa rõ đoạn".
- **Nguy cơ ô nhiễm ước tính**: khu công nghiệp, bãi rác, nhà máy xử lý nước thải, ao nuôi, khu dân cư dày trong ~700 m (OSM) – không phải số đo.

## Có nên ăn cá câu ở đây? (`src/waterq.js`)

Đánh giá rủi ro 3 mức (Không nên ăn / Hạn chế ăn / Rủi ro thấp hơn) cho vị trí đang xem và cho mỗi vùng nước chạm trên bản đồ, kèm lý do: mương thoát nước, hồ điều hoà, tin xả thải/nước đen (12 tháng), cá chết ở nước nhỏ/tù (ở hồ/sông lớn chỉ "Hạn chế" vì thường do thiếu ôxy), khu công nghiệp/bãi rác/điểm xả gần. Thiếu dữ liệu không bao giờ ra "Rủi ro thấp hơn". Hướng dẫn giảm rủi ro theo US EPA, NY Dept. of Health; bằng chứng VN: chì trong cá rô phi hồ Huế, kim loại nặng kênh TP.HCM. Không thay cho xét nghiệm.

## Bấm giữ vào kênh rạch: nhận diện & ảnh hưởng theo dòng chảy (`src/flow.js`)

Bấm giữ (iPhone ~0,6 s) hoặc chuột phải trên bản đồ → hỏi OpenStreetMap xem ≤ 30 m có sông/kênh/rạch/mương/suối hay điểm nằm trong mặt nước; **không phải vùng nước thì không hiện gì**. Với sông kênh, app lần theo mạng lưới theo **hướng vẽ OSM = hướng nước chảy**: ~5 km ngược dòng (gồm nhánh đổ vào) và ~3 km xuôi dòng, tô màu trên bản đồ, tìm nguồn ô nhiễm trong 300 m dọc đường (khu công nghiệp, bãi rác, nhà máy xử lý nước thải, điểm xả, tin cá chết/ô nhiễm) kèm quãng đường dọc dòng. Vùng chịu triều (ĐBSCL, TP.HCM, ≤ 40 km quanh trạm triều KTTV) xét cả hai phía vì nước đổi chiều theo con nước. Kết quả nâng mức "Có nên ăn" khi dòng chảy mang ô nhiễm tới.

## Vùng nước ô nhiễm tính sẵn (máy chủ) (`tools/pollution_zones_build.js`, `src/pzones.js`)

Trước đây mỗi lần chạm vào kênh rạch app phải tải bản đồ ~15 km quanh đó, lần dòng chảy và chấm mô hình trên điện thoại (2–6 s). Nay job **Vùng nước ô nhiễm** (`pollution-zones.yml`) tính sẵn cho cả Việt Nam:
- Dữ liệu: bản OSM Việt Nam của Geofabrik (sông, kênh, rạch, suối, mương – nối theo đúng nút OSM; khu công nghiệp, bãi rác, nhà máy XLNT, điểm xả, khu dân cư), tin ô nhiễm 2 năm (`pollution_news`), lưu lượng HydroRIVERS (`hr_*`). Chuẩn bị bằng `tools/pollution_zones_prep.sh` (osmium-tool).
- Mô hình: nạp **nguyên mã** `src/wqmodel.js` của app (tải lượng, pha loãng theo lưu lượng, phân huỷ theo thời gian nước chảy, triều đẩy ngược) → máy chủ và bấm giữ trên app cho cùng kết luận (test `tests/pz.test.js` so số ≤ 2%). Đi từ mỗi nguồn xuôi dòng ≤ 15 km (vùng triều thêm ngược dòng ≤ 8 km), điểm tính cách nhau ≤ 200 m. Khác app: lưu lượng dùng HydroRIVERS trung bình nhiều năm (không có GloFAS theo ngày).
- Kết quả: `app_data` `pz_<i>_<j>` (ô 0,25°, chỉ đoạn mức Trung bình/Cao, kèm tối đa 3 nguồn góp chính) + `pz_meta`. Cùng lượt ghi luôn nguồn thải theo ô 1° (`ps_<lat>_<lon>` + `ps_meta`) cho phần bấm giữ trên app – thay job "Nguồn thải OSM" quét Overpass trước đây (đã bỏ). Chạy sau mỗi lượt quét tin ô nhiễm (2 lần/ngày) và hằng tuần (OSM mới); bản OSM cache theo tuần.
- App: "Chất lượng nước", "Có nên ăn", tab Dự báo và chế độ an toàn ăn cá của iOS đọc ô quanh chỗ chạm (`flowQuick`) – không có đoạn tính sẵn ở đó = mức Thấp; ngoài vùng / chưa có dữ liệu / lỗi mạng thì tự lần dòng chảy như cũ. Bản đồ (nút ⚠️ Ô nhiễm & mặn, zoom ≥ 12) tô đỏ/cam các đoạn ô nhiễm; engine iOS có `pollutedZones(s,w,n,e)` cho Swift vẽ. Bấm giữ vẫn lần dòng chảy trên máy để vẽ đường nước.
- Chạy tay: `bash tools/pollution_zones_prep.sh vietnam-latest.osm.pbf /tmp/pz && SUPABASE_SERVICE_ROLE_KEY=… node --max-old-space-size=12000 tools/pollution_zones_build.js /tmp/pz/ways.opl /tmp/pz/src.geojsonseq` (không có khoá: chỉ ghi `data/pz/`).

## Kiến trúc (11/2026): máy chủ tính, CSDL giữ dữ liệu, app hiển thị

- **Máy chủ tính toán** (`server/api.js`, máy Oracle, HTTPS qua Caddy): chạy nguyên engine dự báo (`server/engine.js`, `src/build.py` sinh từ `src/`) trong pool ngữ cảnh; app gửi `{fn,args,state}` tới `POST /v1/call`. Bộ đệm dùng chung theo URL cho Open-Meteo (toạ độ làm tròn ~2 km), iNaturalist, GBIF, Overpass…; `GET /v1/fetch?u=` cho app web lấy dữ liệu công cộng qua máy chủ. Dựng: `ops/oracle/api-setup.sh` + `ops/oracle/mo-cong.sh`.
- **App iOS**: `engine.js` trong app là client mỏng (`src/client.js`, ~12 KB) cùng tên hàm `CN.*` – mọi tính toán ở máy chủ, lưu bản gần nhất để xem khi mất sóng. Địa chỉ máy chủ đọc từ CSDL (`app_data.cfg.api`).
- **App web/Android**: dữ liệu công cộng đi qua máy chủ khi máy chủ trả lời (`/health`), không thì gọi thẳng.
- **Dữ liệu tham khảo** (loài, tập tính, điểm câu biên soạn, khảo sát, ảnh, trạm KTTV): sửa ở `refdata/*.js`, `tools/ref_build.js` đẩy lên `app_data.ref` (workflow `ref-data.yml`); app tải từ CSDL, lưu trên máy, làm mới ở nền.
- **Hiệu chỉnh từ dữ liệu lớn**: `tools/calib_build.js` (Oracle, thứ Ba) học hệ số giờ cá ăn của từng loài từ ~22.000 pha bắt (`app_data.congdong`), khử thói quen giờ đi câu, kiểm định ngược (80% cũ học / 20% mới chấm) – chỉ bật phần có ích → `app_data.calib`; `evalFish` nhân hệ số và ghi lý do.
- **Bỏ**: nhật ký, ảnh pha bắt, hộp đồ nghề, chia sẻ & bản đồ cộng đồng – app không lưu dữ liệu cá nhân.
- **Test theo đợt**: `tests/d1` (bỏ cộng đồng/cá nhân) · `d2` (dữ liệu lên CSDL) · `d3` (máy chủ + client, mất sóng, nhiều người) · `d4` (hiệu chỉnh) + `p1–p4`, `pz`, `web`; `bash tests/run.sh`.

## Dữ liệu ở đâu

Repo chỉ chứa code. Mọi dữ liệu nằm trong CSDL Supabase (project `<mã-dự-án>`):

| Dữ liệu | Bảng | Job ghi |
|---|---|---|
| Thủy triều KTTV, độ mặn | `app_data` (`kttv`, `salinity`) | `kttv-tide.yml` |
| Loài ≤ 6 tháng | `app_data` (`fresh`) | `fresh-species.yml` |
| Ô ghi nhận cá | `app_data` (`occ_vn`) | `occ-map.yml` |
| Lưu vực Tedesco | `app_data` (`basins`) | (tĩnh) |
| Tin thả cá | `stocking_news` | `stocking-rss.yml` |
| Tin ô nhiễm + hình kênh | `pollution_news`, `pollution_runs` | `pollution-rss.yml` |
| Vùng nước ô nhiễm tính sẵn | `app_data` (`pz_meta`, `pz_<i>_<j>`) | `pollution-zones.yml` |
| Dữ liệu tham khảo (loài, điểm câu, khảo sát, ảnh) | `app_data` (`ref`) | `ref-data.yml` (sửa `refdata/`) |
| Hiệu chỉnh giờ cá ăn | `app_data` (`calib`) | Oracle `calib` (thứ Ba) |
| Địa chỉ máy chủ API | `app_data` (`cfg`) | `ops/oracle/api-setup.sh` |
| Cache toạ độ, tin đã gộp | `job_state` (riêng tư) | các job trên |
| Pha bắt cộng đồng | `shared_catches` | app |
| Điểm câu & pha bắt nhập (21.953 pha bắt, 6.511 điểm câu) | `app_data` (`congdong`) | `tools/gen_congdong.py` (chạy tay) |

Chạy job không cần GitHub Actions: máy ảo Oracle Cloud Always Free – xem `ops/oracle/README.md` (`setup.sh` cài 1 lần, cron giờ VN).

Mỗi job: `node tools/db_sync.js pull …` → chạy → `node tools/db_sync.js push …` (secret `SUPABASE_SERVICE_ROLE_KEY`).
App đọc bằng khoá publishable (`src/datasrc.js`). RSS tin ô nhiễm:
`<CN_SUPABASE_URL>/rest/v1/rpc/pollution_rss?apikey=<CN_SUPABASE_KEY>`

## Điểm câu & pha bắt nhập (`src/catchdata.js`)

- Dữ liệu nằm ở Supabase `app_data` (khoá `congdong`), không nằm trong HTML. Sinh bằng `python3 tools/gen_congdong.py <du_lieu_cau_ca.db>` rồi `SUPABASE_SERVICE_ROLE_KEY=… node tools/db_sync.js push congdong`.
- Gộp thẳng vào bản đồ hiện có: điểm câu mới vào `SPOTS` (cách điểm sẵn có ≤ 300 m thì gộp loài vào điểm đó); pha bắt hiện cùng pha bắt của bạn. Lọc theo loại nước và nơi câu (kênh rạch, sông…) áp dụng cho cả hai.
- Tải nhanh: mở app dùng ngay bản lưu trên máy (localStorage); chỉ hỏi `updated_at` (vài chục byte), khi CSDL có bản mới mới tải lại khối dữ liệu (~340 KB nén). Điểm câu và pha bắt vẽ bằng canvas.
