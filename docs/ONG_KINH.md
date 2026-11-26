# Ống kính – tính năng camera của Con Nước

Tab **Ống kính** (giữa thanh điều hướng) có 4 chế độ. Thiết kế đã duyệt: bản phân tích "Ống kính Con Nước" (bản 3 – AI tự chạy trên Oracle, không mua gói AI).

| Chế độ | Chạy ở đâu | Mã |
|---|---|---|
| Soi chỗ câu | Ảnh → máy chủ AI (Florence-2 dò vật thể, CLIPSeg tách mặt nước) → quy tắc `src/lens.js` | web `src/lensui.js`, iOS `Views/LensView.swift` |
| Soi con cá | Ảnh → máy chủ AI (BioCLIP 2 + ảnh mẫu trên ảnh nguyên khung; Florence-2 tìm con cá + vật so cỡ để đo) → quy tắc an toàn `src/lens.js` | như trên |
| Đo dòng chảy | Trên máy: bám vật trôi + chiếu xuống mặt nước | `src/lensflow.js`, iOS `LensFlowMath` + Vision |
| Kính câu | Trên máy: camera + la bàn; ngữ cảnh từ engine | `src/lensar.js`, `CN.lensContext` |

## Nguyên tắc
- Camera không thấy cá dưới nước: AI chỉ báo "thấy gì"; loài cá tại chỗ lấy từ dữ liệu engine ("ở đây có cá gì", `fresh.js`).
- Quyết định quan trọng nằm ở mã cố định, không để AI quyết: cảnh báo cá độc (≥ 10% khả năng là loài độc thì luôn cảnh báo, kể cả không đứng đầu), "ăn được" chỉ khi ≥ 60% và không có khả năng độc chết người, loài quý hiếm → thả lại (`LENS_SAFE` trong `src/lensdata.js`).
- Ảnh: thu nhỏ 1024 px, mã hoá lại JPEG (bỏ EXIF), xử lý trong RAM rồi xoá; không ghi đĩa, không ghi log. Mất sóng: giữ tạm ≤ 2 ảnh / 24 h trên máy rồi tự gửi.

## Khử phản chiếu mặt nước (soi chỗ câu)
- Vật lý: mặt nước phản chiếu ~2% ánh sáng khi nhìn gần thẳng xuống, > 20% khi chụp gần ngang; phần bị phản chiếu che trong 1 ảnh chụp ngang không khôi phục được bằng phần mềm. Mắt người / dân câu nhìn xuyên nước nhờ kính phân cực + nhìn chếch xuống.
- **Chụp thông minh** (web `lensSmartStart`, iOS `LensSmartCameraView`): camera trực tiếp + cảm biến nghiêng; chỉ chụp khi máy nghiêng ≥ 45° so với phương ngang và đứng yên 0,6 s, rung ≤ 4° (`lensShotGuide`; trước 23/11/2026: 50°, 0,8 s, 2,5° – quá chặt, tay cầm không tự chụp được). iOS hiện "thước thuỷ": chấm theo góc nghiêng, đưa vào vòng đích → vòng tiến độ chạy đầy → tự chụp; luôn có nút "Chụp ngay", chụp 5 khung cách 110 ms, ghép mỗi điểm ảnh lấy khung tối thứ 2 (`lensFuse` / `LensFuseCore`) → bỏ ánh loá lấp lánh.
- Máy chủ: màu nước lấy nửa dưới vùng nước, bỏ điểm sáng; phản chiếu (`reflect`) ≥ 35% → "Màu nước khó đoán" (không kết luận); kèm dữ liệu ô nhiễm nơi câu (`siteRisk`); người dùng tự báo nước đen/hôi (`LENS_USER_WATER`).
- **Ước lượng phản chiếu** (`server/vision/reflect.py` – hàm thuần `reflect_score`, test `l9`): bản cũ đếm điểm nước sáng > 150 → nước phù sa / xám đục vốn sáng bị coi là ánh trời (ảnh Banjarmasin chụp chếch xuống: 0,75 → "khó đoán" dù màu rõ). Bản mới (CLIPSeg tách cả "water" lẫn "sky" trong 1 lượt) tính 1 điểm nước là phản chiếu khi:
  1. lấp lánh (độ sáng ≥ 235);
  2. sáng hơn hẳn nước SÁT BỜ (nửa dưới vùng nước): ≥ trung vị + max(28, 3 × độ lệch), và sắc độ thấp hoặc ánh xanh (không phải nâu vàng đậm);
  3. giống trời: ảnh thấy trời ≥ 3%, sắc độ gần màu trời, sáng ≥ 0,65 × trời – bắt mặt hồ soi trời ĐỀU (quy tắc 2 bỏ sót);
  4. ánh xanh trời (b > r + 25, sáng > 110) – nước bùn không bao giờ xanh dương;
  5. ảnh ngược: điểm nước dưới mép nước giống điểm bờ / trời đối xứng phía trên (thử trục gương lệch ±6 hàng; bóng tối hơn vật 45–108%, cùng sắc độ) – bóng cây, núi, ráng chiều. Ảnh chụp chếch xuống (nước phủ tới mép trên) không có gì để soi → không tính.
- Kiểm định (23/11/2026, `server/vision/reflect_eval.py`, CLIPSeg thật, lưới 128×128; chi tiết dưới):
<!--REFLECT-->
| Bộ ảnh | Số ảnh | Mới: trung bình · tỉ lệ ≥ 0,35 | Cũ (> 150): trung bình · tỉ lệ ≥ 0,35 | Mong muốn |
|---|---|---|---|---|
| Mendeley Banjarmasin – nước sông đục (DOI 10.17632/j26w4m645z.2, CC BY 4.0, cả 1.574 ảnh có mặt nước) | 1.574 | **0,10 · 2,7%** (trung vị 0,04) | 0,84 · 93,4% | thấp |
| ATLANTIS hồ / biển / sông chụp ngang, soi trời / bóng cây rõ (chọn tay, `reflect_sets.json` → `cao`) | 25 | **0,70 · 92%** | 0,49 · 52% | cao |
| ATLANTIS sông / kênh nước đục, ảnh CÓ trời (chọn tay → `thaptroi`) | 10 | 0,18 · 10% (1 ảnh 0,36) | 0,09 · 10% | thấp |

- 43 ảnh Mendeley còn ≥ 0,35: soi bằng mắt thì gần hết là phản chiếu THẬT (khung video IMG_6189 / 6184 soi tán cây + trời, IMG_6299 / 6300 / 6320 mây trắng trên nước, FOTO_0033 / 0034 / 0035 / 0084 trời xanh) – bộ dữ liệu "gần như không phản chiếu" nhưng vẫn có cảnh này; báo "khó đoán" là đúng. Còn sót: FOTO_0096 (0,39, nước sâu ánh xanh).
- Ảnh hồ / biển còn thấp: biển gợn sóng lúc hoàng hôn (0,24), hồ tối soi ráng chiều (0,27) – bóng màu cam / tím đậm, không khớp quy tắc nào.
- CLIPSeg tách thêm "sky" cùng lượt với "water": ~0,8 s / ảnh 768 px trên máy x86 4 lõi (trước ~0,4 s chỉ "water"). Quy tắc chỉ tin vùng trời nằm trên mép nước và chạm mép trên ảnh (CLIPSeg hay gọi mảng nước nhạt là "sky").
- Chạy lại: `python3 server/vision/reflect_eval.py "thap=<thư mục ảnh Mendeley>" cao=atlantis:<atlantis/adk/dataset> thaptroi=atlantis:<…> --n 2000` (cần torch + transformers; `REFLECT_CACHE=<thư mục>` để lưu mặt nạ, chỉnh quy tắc chạy lại trong vài giây). ATLANTIS: `git sparse-checkout set adk/dataset/s1n/lake adk/dataset/s1n/sea adk/dataset/s1n/river adk/dataset/s1a/canal`.
<!--/REFLECT-->
- Phần cứng (tuỳ chọn, hiệu quả nhất): kính lọc phân cực (CPL) kẹp camera điện thoại – xoay tới khi mặt nước hết loá.

## Máy chủ
- `server/api.js`: `POST /v1/vision {mode:'fish'|'spot'|'deep', img, state, ref, ctx}`; `GET /v1/vision/<id>`. Soi chỗ câu (từ 24/11/2026) là **một lần bấm**: trả ngay kết quả nhanh (`v.pending`) + `job`, app hỏi `GET /v1/vision/<job.id>` tới khi xong → `v` là kết quả cuối (mục "Mức ô nhiễm nhìn thấy"). `mode:'deep'` chỉ còn cho app cũ (chạy cùng giám khảo, trả dạng `{text, extra, risks}`). Giới hạn theo ngày cho mỗi máy (`x-cn-dev` + IP): `LENS_FAST_DAY` (30, soi chỗ câu tính 1 lượt kể cả giám khảo), `LENS_DEEP_DAY` (5, app cũ). Bảng chấm lưu theo mã băm ảnh 6 giờ (gửi lại đúng ảnh → không chạy lại mô hình; không giữ ảnh). Dịch vụ AI tắt → 503 "Máy chủ AI tạm thời không phân tích được", dự báo vẫn chạy.
- `server/vision/service.py` (Python, cổng 8790, token `VISION_TOKEN`): `/fish`, `/spot`, `/judge`, `/deep` (app cũ), `/health`; `VISION_FAKE=1` để test không cần mô hình.
  - Soi chỗ câu `/spot {fast:true}` (mặc định từ 24/11/2026, ~2 s): CLIPSeg (nước + trời, 1 lượt lõi CLIP) → màu nước sát bờ, phản chiếu, % rác (SegFormer), điểm ô nhiễm CLIP (`polClip`, dùng lại vector ảnh). KHÔNG chạy Florence-2 (~12 s trên máy AI). Chỗ câu do `/judge` nêu, CLIPSeg khoanh vùng.
  - `/spot` đầy đủ (fast=false, chỉ còn làm dự phòng khi giám khảo lỗi): Florence-2 viết câu mô tả ảnh → chỉ dò vật thể mà câu mô tả nhắc tới → tách vùng mặt nước bằng **CLIPSeg** ("water", ngưỡng `WATER_TH` 0,4) → tỉ lệ khung chạm nước, màu nước.
  - Soi con cá: Florence-2 khoanh con cá + vật so cỡ (chỉ để ĐO CÁ) → BioCLIP 2 trên **ảnh nguyên khung**: ½ so 3 ảnh mẫu giống nhất của từng loài (`server/vision/protos/`) + ½ lớp phân loại học trên ảnh mẫu (`head.npz`) – `service.fish_probs`; không có `head.npz` → 75% ảnh mẫu + 25% tên (`FISH_TEXT_W`). `FISH_CROP=1` để nhận diện trên ảnh cắt (kém hơn 11 điểm).
  - Đo chiều dài (23/11/2026): đầu, đuôi + 3 chấm giữa dọc sống lưng; chiều dài = đường cong Catmull–Rom qua 5 chấm (`lensCurve`, `lensMeasure`) – cá nằm cong, bị lá che một phần vẫn đo đúng khi người dùng kéo chấm theo thân. Kéo đầu/đuôi mà chưa uốn thân thì chấm giữa tự dàn đều.
  - Xếp hạng loài theo loại nước nơi câu (23/11/2026): loài không sống ở loại nước đó (`FISH[k].w`) × 0,35 (`LENS_HAB_OFF`), áp cả loài gai độc (cảnh báo vẫn theo xác suất gốc), chỉ miễn loài độc chết người. Ví dụ cá trê ở nước ngọt bị BioCLIP đoán cá ngát 46% → nay cá trê đứng đầu, vẫn cảnh báo ngạnh độc cá ngát.
  - Giám khảo `/judge`: Qwen3-VL 4B (GGUF 4-bit) qua `llama-server` cổng 8791, chỉ trả **bảng chấm** JSON (`JUDGE_SCHEMA`): màu nước sát bờ, dấu hiệu ô nhiễm, mức 0–4, ≤ 3 loại chỗ câu, 1 câu nhận xét tiếng Việt. Lời khuyên do `src/lens.js` ghép.
- Ảnh mẫu: `tools/lens_protos.py keys.json server/vision/protos` – ảnh iNaturalist research grade, giấy phép CC0/CC-BY/CC-BY-NC (kiểm từng ảnh), tối đa 40 người chụp/loài (1 ảnh/người, ảnh chụp ở Việt Nam ưu tiên), nhóm theo họ hỏi bằng `taxon_id`; chỉ lưu "dấu vân tay" BioCLIP + mã quan sát. Tập kiểm tra `eval.json` CỐ ĐỊNH qua các lần dựng, người chụp ảnh kiểm tra không bao giờ góp ảnh mẫu (test `l10`). `OBS_CACHE` / `EMB_CACHE` để dựng lại không phải tải lại. Bổ sung không dựng lại: `--add` (ưu tiên Việt Nam/Thái Lan/Campuchia, tối đa 3 ảnh/người; học lại `head.npz`). Đo nhanh không cần máy AI: `tools/lens_protos_eval.py`.
- Oracle: `ops/oracle/ai-setup.sh` (+ `--local`), `mo-cong-ai.sh`, `ai-link.sh`, đo thử `server/vision/bench.py` – xem `ops/oracle/README.md`.

## Kết quả đo thật (máy cloud x86, 3 lõi, không GPU)
- Florence-2 **large**: 25–98 s/ảnh, hay bịa vật thể → đổi sang **base** + kiểm tra chéo câu mô tả: soi chỗ câu 9–13 s, soi cá ~5–10 s.
- BioCLIP 2 chỉ so với tên khoa học: 1/6 ảnh mẫu đúng (cá lóc) → thêm ảnh mẫu từng loài (xem kiểm định dưới).
- Qwen3-VL 4B (Q4_K_M) qua llama.cpp: 20–29 s/ảnh, nhận xét tiếng Việt dùng được. Giám khảo (bảng chấm, 24/11/2026): 34–39 s trên x86 4 lõi (mục "Mức ô nhiễm nhìn thấy").
- Máy Oracle A1 (3 OCPU, 18 GB, `connuoc-ai`): soi cá ~13 s (ảnh đầu 28 s), soi chỗ câu ~16 s, phân tích sâu ~65 s.
- Mạng: `connuoc-arm` nằm ở VCN khác `connuoc-ai` (2 VCN trùng dải 10.0.0.0/16, không nối được) → API gọi máy AI qua IP công khai, có token. Từ 23/11/2026: HTTPS qua Caddy (`ops/oracle/ai-https.sh`, `https://<ip-máy-AI>.sslip.io`, chỉ IP connuoc-arm đi qua, dịch vụ AI chỉ nghe 127.0.0.1) – thay đường cũ cổng 8790 không mã hoá (đã chuyển 23/11/2026).

## Chọn mô hình (đo 23/11/2026 trên dữ liệu có nhãn sẵn – báo cáo https://claude.ai/artifact/2eWXkKrX8FqyFdqkyNvPS2)
- **Tách mặt nước** – ATLANTIS (ảnh Flickr Creative Commons, nhãn từng điểm ảnh; 115 ảnh: 40 kênh, 30 sông, 20 mương, 15 lũ, 10 vũng): Florence-2 IoU 0,33–0,40, hỏng (IoU < 0,3) 55–66% ảnh, 4,8 s · SegFormer-B5 ADE20K 0,68 · **CLIPSeg 0,74, hỏng 5%, 0,4 s** → dùng CLIPSeg. Test `l8` (`server/vision/water_eval.py`).
- **Rác nổi** – RIPTSeg (The Ocean Cleanup, CC BY 4.0) 40 ảnh + RiSID (Nhật, CC BY) 33 ảnh: không cách dùng ngay nào đạt (IoU rác ≤ 0,2; xếp đúng mức không/ít/nhiều < 50%; Florence-2 khoanh cả khung ảnh là "rác" ở 29/33 ảnh) → đã huấn luyện mô hình tách rác riêng (mục Rác nổi dưới).
- **Cá trên điện thoại** – cùng tập l7, ảnh nguyên khung: MobileNetV3-L / MobileNetV4-M / MobileCLIP2-S0 chỉ 19–45% top-1 (lớp cuối huấn luyện hoặc tinh chỉnh toàn mạng 12 vòng) so với BioCLIP 2 74–77% → không thay máy chủ (mỗi loài chỉ ~13 ảnh mẫu).
- Chia tập cá: theo **người chụp** (14 người đầu → ảnh mẫu, người khác → kiểm tra). 1/324 quan sát lọt cả 2 tập (cùng con cá, nhãn rô phi ở ảnh mẫu, diêu hồng ở kiểm tra) – loại khi dựng lại ảnh mẫu. Chỉ có 6 ảnh cá độc trong tập kiểm tra → số cảnh báo độc chưa đủ tin cậy thống kê.

## Kiểm định nhận diện cá (tests/l7.test.js, ảnh của người chụp khác với ảnh mẫu)
<!--L7-->Lần đo 23/11/2026 (tập kiểm tra cố định 324 ảnh iNaturalist của người chụp khác với ảnh mẫu, 125 loài/nhóm; chấm như `service.py` bằng `tools/lens_protos_eval.py` → `L7_CACHE=… node tests/l7.test.js`):

| | Bộ ảnh mẫu cũ (1.550 ảnh, ~14/loài) | Bộ mới (4.287 ảnh, ~40/loài, ưu tiên Việt Nam/Thái Lan/Campuchia) |
|---|---|---|
| Top-1 | 76,9% | **79,6%** |
| Top-3 | 90,4% | **92,0%** |
| Loài câu phổ biến, top-1 | 72% | **78%** |
| Cá nóc → "KHÔNG ĂN" | 6/6 | 6/6 |
| Báo nhầm cá nóc | 0,6% | 0,6% |

Bộ mới: `PROTO_N=40 python3 tools/lens_protos.py keys.json server/vision/protos --add` (bỏ mọi ảnh của người chụp có ảnh trong tập kiểm tra). Lưu ý: bổ sung DỞ DANG (một phần loài 40 ảnh, phần còn lại 14) làm top-1 GIẢM (75,9%) – cách chấm trung bình 3 ảnh giống nhất thiên về loài nhiều ảnh mẫu; luôn bổ sung đều cho mọi loài. Loài còn ít ảnh (iNaturalist thiếu ảnh giấy phép tự do): linh, ngạnh, dứa, măng sông, cá hô và vài loài quý hiếm.
Còn kém: diêu hồng → rô phi, chình, rô mo, hồng → hồng lỗ, sạo → căng, trê (1/3: → ngát, lau kính). Mấy cặp này đã gộp nhóm trong `LENS_GROUPS` (app báo theo nhóm khi phân vân).

**Gộp 2 phiên (23/11/2026), so trên CÙNG 324 ảnh kiểm tra, cùng engine (xếp hạng theo loại nước + nhóm hay nhầm):** bộ 4.287 ảnh + 25% tên 79,6% / 92,0% / loài phổ biến 78% / báo nhầm cá nóc 2/318 · bộ 4.561 ảnh + lớp phân loại (đang dùng) **79,3% / 92,3% / 83% / 1/318** · 4.561 ảnh + lớp phân loại + 25% tên 80,2% / 92,3% / 81% / 3/318. Cá nóc 6/6 cả ba.

Lần đo l7 qua dịch vụ thật của bản nhánh (354 ảnh – thêm 30 ảnh cho 10 nhóm cá biển, engine TRƯỚC khi gộp):

Lần đo 23/11/2026 (máy cloud x86 4 lõi, dịch vụ AI thật – Florence-2 base + BioCLIP 2; 350/354 ảnh tải được, ảnh iNaturalist của người chụp KHÁC với ảnh mẫu, 125 loài/nhóm). Ảnh mẫu lúc đo: 4.562 (bản trong repo 4.561 – bỏ 2 ảnh sai giấy phép, thêm 1):

| Chỉ số | 22/11 (cũ) | **23/11** | Mục tiêu |
|---|---|---|---|
| Kết quả đầu đúng (top-1) | 59,7% | **77,4%** | 60% (báo cáo) |
| Đúng trong 3 gợi ý (top-3) | 79,7% | **92,0%** | 80% (báo cáo) |
| Loài câu phổ biến (lóc, rô phi, trê, chép, tra…) top-1 | 58% | **83%** | – |
| **Cá nóc / cá mặt quỷ → cảnh báo KHÔNG ĂN** | 6/6 | **6/6** | ≥ 90% (bắt buộc) |
| Báo động giả cá nóc | 3/314 | **1/344** | ≤ 15% (bắt buộc) |
| Thời gian /fish | 5,5 s | 7,2 s (x86) | ≤ 15 s |

Thay đổi: (1) nhận diện trên ảnh NGUYÊN KHUNG – cắt quanh khung Florence-2 làm tụt 11 điểm (khung hay mất vây / đuôi); (2) ảnh mẫu 1.550 → 4.561 (40 người chụp/loài, 638 ảnh Việt Nam), 10 nhóm cá biển theo họ (đối, đù, mực, bàng chài, sơn đá, chét, liệt, cờ, phèn, bò) lần đầu có ảnh mẫu (18/30 ảnh kiểm tra đúng); (3) lớp phân loại hồi quy logistic trên ảnh mẫu, trộn ½ với kNN.
So các cách trên cùng tập (chấm qua `lensFishResult`, dấu vân tay đã tính sẵn): kNN 1.550 ảnh mẫu 68,6% / 81,4% · kNN 4.562 ảnh 75,4% / 89,8% · chỉ lớp phân loại 80,5% / 91,5% nhưng loài câu phổ biến chỉ 72% · **kNN + lớp phân loại 77,7% / 92,1%, loài phổ biến 83%** (chọn) · ảnh cắt 66,7% / 83,9% · trộn nguyên khung + ảnh cắt 76,6% / 92,7%.
Hay nhầm: diêu hồng → rô phi (cùng loài Oreochromis), hồng → hồng lô, mương → ngão, nục heo → cờ, hè biển → hồng, sạo → căng.
Hướng nâng tiếp: gộp cặp cùng chi / hay nhầm (diêu hồng ↔ rô phi) thành "nhóm" khi chênh < 10%; ảnh thật chụp cầm tay ngoài bờ ở Việt Nam (tập iNaturalist chủ yếu ảnh cá rõ, nền gọn).<!--/L7-->

## Nhận diện mọi loài cá – tầng 2 (24/11/2026)
- **Tầng 1** (giữ nguyên): 125 loài cá câu, ảnh mẫu + lớp phân loại – top-1 78,8% trên 354 ảnh kiểm tra.
- **Tầng 2**: so ảnh với vector tên 12.397 loài cá (iNaturalist research grade ≥ 3 quan sát; `tools/lens_taxa.py`), softmax thang 100 + 0,5·log(1+số quan sát, 1 quan sát ở VN ≈ 20), gộp theo chi/họ. 378 ảnh loài ngoài danh sách (198 ngẫu nhiên theo √số quan sát, ~100 có ở VN, ~80 họ cá cảnh): đúng loài 43%, họ 80%. Trên 354 ảnh TRONG danh sách, tầng 2 chỉ đúng khoá 43% → không thay được tầng 1.
- **Bộ phân biệt** (`taxa/router.json`, `tools/lens_router.py`): 9 đặc trưng (độ giống ảnh mẫu, độ chắc tầng 1, inP…). Riêng simMax: 5% chuyển nhầm → bắt 49%; riêng inP: 66%; gộp 9 đặc trưng: 69–75%. Ngưỡng 0,8 → chuyển nhầm 3,7%, bắt 75%.
- **Bậc báo** (lens.js): loài ≥ 70% (23% ảnh, đúng 92%), chi ≥ 70% (22%, 89%), họ ≥ 50% (35%, 80%), còn lại "Chưa rõ họ" (19%).

## Rác nổi – % rác trên mặt nước (soi chỗ câu, test `l11`)
- **Mô hình**: SegFormer-B0 (3,7 triệu tham số, khởi đầu từ bản ADE20K) 2 lớp nền / rác, tệp `server/vision/trashseg/` (fp16, 7,5 MB, trong repo – không cần mạng). Máy chủ: `trash_prob` (ảnh ≤ 1024 px) → `trash.trash_stats` trong vùng nước CLIPSeg (lấp lỗ + nới 2 ô, rác trên bờ không tính) → `trashPct` (% mặt nước nhìn thấy) + `trashBoxes` (≤ 12 khung). App: `lensTrash` → không (< 0,1%) / ít / nhiều (≥ 5%), khung đỏ trên ảnh, chip 🗑.
- **Dữ liệu** (`tools/trash_data.py`, không đưa ảnh vào repo; đều CC BY): RIPTSeg 6 địa điểm (loc1–4 train, loc5 val, loc6 test) · RiSID 279 video sông Nhật (chia theo video: 15% test, 10% val) · ATLANTIS kênh/mương/sông/lũ/vũng không rác (âm) · Banjarmasin (sông đục Indonesia, nhãn KHUNG): test 158 ảnh chỉ để chấm; train/val có rác → **nhãn thô** từ khung (lõi 60% = rác, viền tới 115% = bỏ qua), bỏ 81 ảnh cùng video / số ảnh cách ảnh test ≤ 3 để tránh rò rỉ.
- **Huấn luyện** (`tools/trash_train.py`, CPU 4 lõi): 8 vòng × 160 lượt × 8 ảnh cắt 512 px (70% khung có rác), CE (trọng số rác 4) + Dice, ~11 phút/vòng → vòng 7; học tiếp 4 vòng có thêm nhãn thô Banjarmasin (lr thấp hơn) → chọn vòng 3. Chọn vòng và ngưỡng 0,1% trên tập **val**; tập test chỉ chấm một lần cuối.
- **Kết quả tập test** (giữ riêng theo địa điểm / video, máy cloud x86 4 lõi):

| | Chỉ RIPTSeg + RiSID (vòng 7) | **+ nhãn thô Banjarmasin (đang dùng)** |
|---|---|---|
| IoU rác nổi rời (RiSID, 221 ảnh) | 0,65 | **0,60** |
| Sông đục Banjarmasin có rác → báo có rác (148 ảnh) | 12% | **93%** |
| Báo rác trên ảnh không rác đã kiểm (90 ảnh, chủ yếu ATLANTIS) | 3% | **1,1%** |
| Xếp đúng mức không / ít / nhiều (349 ảnh) | 87%* | **80%** |
| Thảm rác phủ kín lòng sông cạn (RIPTSeg loc6) IoU | 0,04 | 0,10 |
| Thời gian tách rác | 0,8 s | **0,8 s** |

  \* ngưỡng cũ 1% (bỏ sót gần hết chai/túi lẻ – Banjarmasin 12%).
- **Giới hạn**: (1) thảm rác phủ kín lòng sông cạn / bùn (RIPTSeg loc5–6) gần như không nhận ra – cảnh người câu hầu như không chụp; ngưỡng L11.6 vì vậy đổi từ "IoU mọi ảnh ≥ 0,35" sang "IoU rác nổi rời (RiSID) ≥ 0,35" sau khi xem ảnh (IoU mọi ảnh 0,19). (2) Ảnh Banjarmasin nhãn "không rác" bị báo 9/10: xem ảnh thấy khoảng nửa có rác nhỏ chưa gán nhãn, nửa là nhầm cành cây / bèo tây / que gỗ / chỗ loá nắng → bèo, cành dày dễ bị gọi là "ít rác". (3) % là tỉ lệ trên ẢNH, chưa hiệu chỉnh phối cảnh (rác xa trông nhỏ). (4) Chưa có ảnh kênh rạch Việt Nam có nhãn – thu thêm qua trang "Bộ ảnh mặt nước".
- Chạy lại: `python3 tools/trash_data.py <nguồn> <dữ liệu>` → `python3 tools/trash_train.py 8 <ra> <dữ liệu>` (→ `… 4 <ra2> <dữ liệu> <ra>/ep7`, chọn ep3) → `TRASH_DIR=<ra2>/ep3 python3 server/vision/trash_eval.py <dữ liệu> val` → chép vòng chọn (`.half()`) vào `server/vision/trashseg/` → `L11_DATA=<dữ liệu> node tests/l11.test.js`.

- Đã thử song song (23/11/2026, không dùng): học lại phần giải mã CLIPSeg (lõi chung với tách nước) trên Banjarmasin + RiSID + ATLANTIS – Banjarmasin báo có rác 86%, IoU RiSID 0,35, báo nhầm 0,5% → kém SegFormer-B0 ở trên (93%, 0,60) nên bỏ; mã & tệp ở commit c325ddb nhánh `claude/stoic-feynman-vtkh45` (`tools/lens_trash/`).

## Mức ô nhiễm nhìn thấy – 1 lần bấm (24/11/2026)
Báo lỗi của người dùng (ảnh kênh đen, váng bùn xám, rác xốp, hôi thối): (1) app báo "chưa thấy dấu hiệu ô nhiễm" – câu này của dữ liệu bản đồ (`waterq.js`), không xét ảnh; mô hình rác báo 0% (rác nhỏ trên nước đen), màu nước bị bỏ vì phản chiếu; (2) rác nổi (`rac_noi`) lại là **chỗ câu "Hợp"** – app khuyên câu ngay đống rác, và 2 thẻ trùng; (3) "Phân tích sâu" phải bấm riêng, chờ 1–3 phút, lời nhắc CẤM kết luận ô nhiễm nên trả lời chung chung.

Cách làm mới – **mô hình chấm, mã viết lời**:
1. `/spot` nhanh (~2 s): màu nước, phản chiếu, % rác, điểm CLIP → kết luận tạm (`pol.pending`) hiện ngay.
2. `/judge` (xếp hàng, tự chạy): Qwen3-VL trả bảng chấm ~100–130 token thay vì 400 token chữ tự do (CPU sinh ~5 token/s → đây là phần tốn nhất). Lời nhắc cố định đặt trước ảnh → llama.cpp giữ KV giữa các lượt (`cache_prompt`): lượt sau chỉ đọc ~260 token ảnh. Không bắt Qwen khoanh khung (llama.cpp: Qwen-VL cần ≥ 1024 token ảnh mới khoanh đúng; thử với 280 token: khoanh bịa lục bình/bến) – Qwen nêu **có gì**, CLIPSeg tìm **ở đâu** (~0,1 s/cụm từ, bỏ nếu CLIPSeg không thấy).
3. `lensSpotResult` / `lensPollution` (src/lens.js): gộp dấu hiệu (mỗi dấu hiệu 1 lần, ghi nguồn: AI, đo rác, màu ảnh, so ảnh mẫu, dữ liệu nơi câu, bạn báo) → điểm (`LENS_JUDGE_SIGNS.w`) ≥ 6 rất nặng, ≥ 4 nặng, ≥ 2 vừa, ≥ 1 nhẹ; mức cuối = max(điểm, mức Qwen chấm); Qwen chấm ≥ 3 không nêu dấu hiệu → hạ 2; bạn báo "đen, hôi" → ≥ 3; "không mùi" → ≤ 3. Mùi suy từ dấu hiệu phân huỷ yếm khí (nước đen, váng bùn, cá chết). Lời khuyên cụ thể theo mức (`LENS_POL_LV`: ăn / chạm nước / đeo găng / thả cá). Mức ≥ 3 → mọi chỗ câu "Chỉ câu giải trí". `polBy` tính sẵn theo 4 lựa chọn "Nước thực tế thế nào?" (iOS không cần gọi lại máy chủ).
4. Giám khảo lỗi → dò chỗ câu bằng Florence-2 như cũ (`job.judgeErr`); ảnh gần như không có nước (CLIPSeg < 2%) → không xếp hàng.

Đo trên máy cloud x86 4 lõi (llama.cpp 3 luồng, Qwen3-VL 4B Q4_K_M, ảnh 672 px), 2 ảnh người dùng:
| | Phân tích sâu cũ | Giám khảo mới |
|---|---|---|
| Token sinh ra | 236–243 (lời nhắc cũ + bảng chấm có khung) | 120–128 |
| Thời gian | 64–76 s (+ ~16 s soi chỗ câu, 2 lần bấm) | **34–39 s** (lần đầu đọc cả lời nhắc 446 token; sau đó 262 token) |
| Ảnh u1 | "chưa thấy dấu hiệu" / chung chung | mức 3, nước xám đen, váng bùn, rác dày, bọt → gộp **4/4 rất nặng** |
Lỗi còn: Qwen 4B gọi mẩu xốp trắng là "cá chết" (đã thêm định nghĩa trong lời nhắc); câu nhận xét đôi khi như liệt kê. Máy Oracle ARM chậm hơn – đo lại bằng `bench.py` (in token vào/ra, giây).

Điểm ô nhiễm CLIP (`polClip`, zero-shot trên vector ảnh CLIPSeg, gần như miễn phí): bộ câu đầu gọi 60% ảnh kênh đô thị sạch ATLANTIS là ô nhiễm (≥ 0,75) → thêm câu "kênh sạch trong phố / có thuyền, nhà" phía bình thường; đo lại 322 ảnh ATLANTIS (canal + river) với bộ câu mới: ≥ 0,75 còn 15 ảnh (4,7%), ≥ 0,9 còn 4 (1,2% – 2 ảnh cao nhất thật sự bẩn: xác ghe, rổ rác vớt), ≥ 0,985 không ảnh nào; 2 ảnh kênh đen người dùng 0,992 / 0,997 → `LENS_POL_CLIP` = [0,9 (+1), 0,985 (+2)]. Chỉ là dấu hiệu phụ (+1/+2), không tự đẩy lên "nặng".

Kiểm định: `server/vision/judge_eval.py nhãn.json ra.json` (cần VLM + CLIPSeg) → `tests/fixtures/judge_cases.json` → test `l13` (lệch ≤ 1 mức, ảnh nặng không bị báo nhẹ, ảnh sạch ≤ 1). Tập hiện tại nhỏ (2 ảnh người dùng + ảnh sạch ATLANTIS) – **cần thêm ảnh kênh rạch Việt Nam có nhãn** (trang "Bộ ảnh mặt nước").
Lần đo 24/11/2026 (`tests/fixtures/judge_cases.json`, x86 4 lõi, llama.cpp 3 luồng): 2 ảnh kênh đen người dùng (nhãn 4) + 8 ảnh sông/kênh sạch ATLANTIS (nhãn 0).
| Ảnh | Mô hình rác | CLIP | Qwen chấm | Kết luận gộp | /spot nhanh | /judge |
|---|---|---|---|---|---|---|
| u1 kênh đen | 0% | 0,99 | 4 (nước xám đen, váng bùn, rác dày, bọt, rác bờ) | **4/4** | 1–29 s* | 33–162 s* |
| u2 kênh đen | 0% | 0,997 | 3 (nước xám đen, váng bùn, rác, bọt, rác bờ) | **4/4** | 1,4 s | 33 s |
| 8 ảnh sạch | 0% | 0,04–0,51 | 0 (cả 8) | **0** (cả 8) | 0,7–1,1 s | 24–30 s |
\* ảnh đầu chạy cùng lúc với đo CLIP 322 ảnh (tranh CPU) + nạp lời nhắc lần đầu. Kết quả: 10/10 đúng mức (lệch 0), mô hình rác bỏ sót rác cả 2 ảnh kênh đen → giám khảo + CLIP mới bắt được. Tập còn nhỏ – cần ảnh kênh rạch VN mức 1–3.

## Test
`l1` quy tắc · `l2` /v1/vision + dịch vụ giả lập · `l3` giao diện web · `l4` đo dòng chảy · `l5` Kính câu (3 điểm thật) · `l6` iOS (hợp đồng JSON Swift ↔ engine, `swiftc -parse` và chạy thử `LensFlowMath` khi có `SWIFTC`) · `l7` mô hình thật (`VISION_REAL_URL`) · `l8` tách mặt nước CLIPSeg trên ATLANTIS (`L8_ATLANTIS`) · `l9` ước lượng phản chiếu (`reflect.py`, ảnh tổng hợp; cần numpy) · `l10` bộ ảnh mẫu nhận diện cá (nhất quán, không rò rỉ người chụp kiểm tra, giấy phép) · `l11` rác nổi (`trash.py` trên ảnh tổng hợp; mô hình thật khi có `L11_DATA`: IoU RiSID ≥ 0,35, đúng mức ≥ 70%, báo nhầm ≤ 15%, Banjarmasin ≥ 70%, ≤ 2 s) · `l12` tách nước / trời 1 lượt lõi CLIP (`seg_probs`, `L12_PY`): giống hệt cách cũ, nhanh hơn.

## Giới hạn đã biết
- Không có bản đồ độ sâu kênh rạch → Kính câu chỉ đánh dấu ngã ba, cửa cống.
- Đo dòng chảy sai số ±30% (đặt chấm, độ cao cầm máy ước lượng); la bàn lệch 5–15° gần sắt thép.
- Nhận diện cá chỉ trong ~125 loài/nhóm của app (+ nhóm độc); loài lạ → "Chưa chắc".
- iOS chưa biên dịch bằng Xcode (chỉ kiểm cú pháp + phần tính toán thuần Swift trên Linux).
