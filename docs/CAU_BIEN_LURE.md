# Câu lure bờ biển – rà soát, so sánh và cải tiến dự báo (11/2026)

## 1. Hiện trạng trước khi cải tiến

App đã có sẵn loại nước **Nước lợ / Nước mặn**, khoảng 40 loài biển và nước lợ (cá chẽm, cá bè GT, cá nhồng, cá mú, cá chim vây vàng, cá bè xước, mực…), cách câu `lure`, `jig`, `muc` và các môi trường sống **Bãi biển cát, Ghềnh đá/kè, Cửa sông, Đảo/rạn** (nhận ra từ OSM). Mô hình dự báo (`evalFish`, `src/app.js`) với nước mặn dùng:

| Yếu tố | Cách dùng | Thiếu gì khi câu lure từ bờ |
|---|---|---|
| Thuỷ triều | tốc độ nước lên/rút (Open-Meteo, dời giờ theo KTTV), con nước theo âm lịch | chưa có **hệ số triều** theo biên độ thật, chưa biết đang ở **giờ thứ mấy** của con nước |
| Gió | chỉ xét **tốc độ** | không biết gió **thổi vào bờ hay ra khơi** – yếu tố quan trọng nhất khi câu bờ |
| Sóng | chỉ cảnh báo khi sóng ≥ 1,5 m, **không đưa vào điểm cá ăn** | không có sóng lừng, hướng sóng; sóng ngoài khơi ≠ sóng tại bờ (bờ khuất, vịnh) |
| Nhiệt độ biển | so với khoảng ưa thích của loài | không xét **giảm đột ngột** (nước trồi, gió mùa Đông Bắc) |
| Độ trong nước | không có | quyết định màu và kiểu mồi giả |
| An toàn | dông, gió giật, sóng lớn (12 giờ tới) | không có mức an toàn theo giờ cho ghềnh đá, sóng lừng chu kỳ dài |
| Gợi ý mồi | mồi chung của loài (`FISH.bait`) | không gợi ý loại lure, độ nặng, màu, cách kéo theo điều kiện từng giờ |

## 2. So sánh với các app câu biển

Đối chiếu theo mô tả tính năng công khai của các app (App Store, 11/2026) – chỉ xét phần **dự báo**, không xét mạng xã hội, bản đồ đáy biển.

| Tính năng | Fishing Points | Saltwater Tides & Forecast | SandBar (surf fishing) | BoomCast | Marine Weather Forecast Pro | Con Nước (trước) | Con Nước (sau) |
|---|---|---|---|---|---|---|---|
| Giờ cá ăn solunar | ✔ | ✔ | – | ✔ | – | ✔ | ✔ |
| Đồ thị triều theo giờ | ✔ | ✔ (NOAA) | ✔ | ✔ | ✔ | ✔ (+ hiệu chỉnh KTTV) | ✔ |
| Hệ số / mức triều cường–kém | một phần | – | – | – | – | theo âm lịch | ✔ theo biên độ thật |
| Sóng, sóng lừng, chu kỳ theo giờ | ✔ | ✔ | ✔ | – | ✔ (chi tiết hướng) | chỉ độ cao | ✔ + hướng |
| Gió vào bờ / ra khơi / dọc bờ | – | – | – | ✔ | – | ✘ | ✔ (hướng bờ từ OSM) |
| Sóng tại bờ theo hướng bờ | – | – | ✔ (theo bãi) | – | – | ✘ | ✔ |
| Nhiệt độ biển | ✔ | ✔ | ✔ | – | ✔ | ✔ | ✔ + biến động 24 giờ |
| Chấm điểm theo **loài** | – | – | ✔ | – | – | ✔ (~40 loài biển, lý do từng điểm) | ✔ |
| Gợi ý mồi giả theo điều kiện | – | – | một phần | ✔ | – | ✘ | ✔ |
| Mức an toàn theo giờ | – | – | – | – | – | cảnh báo chung | ✔ (ghềnh/bãi) |
| Dữ liệu triều chính thức VN | ✘ | ✘ | ✘ | ✘ | ✘ | ✔ KTTV | ✔ |
| Học hệ số từ pha bắt thực tế | – | – | – | – | – | ✔ (calib) | ✔ |

Điểm mạnh riêng của Con Nước: dữ liệu triều và mặn chính thức của KTTV, loài cá Việt Nam, lý do cho từng điểm cộng/trừ, hiệu chỉnh từ ~22.000 pha bắt. Khoảng trống lớn nhất so với các app câu bờ (SandBar, BoomCast) là **quan hệ giữa gió/sóng và hướng bờ**, **gợi ý mồi**, và **an toàn đứng bờ** – đợt này bổ sung ba phần đó.

## 3. Đã làm (`src/shore.js`)

- **Hướng bờ**: tải đường bờ biển OSM (`natural=coastline`, đất bên trái – biển bên phải hướng vẽ) trong 3 km qua Overpass, tính hướng nhìn ra biển bằng trung bình véc-tơ pháp tuyến có trọng số khoảng cách; lưu trên máy 60 ngày theo ô ~1 km; lỗi mạng thì thử lại sau 10 phút. Mũi đá / bờ cong nhiều hướng (độ tập trung < 0,35) thì không kết luận gió vào/ra bờ.
- **Dữ liệu biển thêm** (Open-Meteo Marine): hướng sóng, sóng lừng (cao, chu kỳ, hướng), sóng gió, dòng chảy biển.
- **Sóng tại bờ**: sóng lừng và sóng gió nhân hệ số theo góc tới bờ (trực diện 1 → bờ khuất 0,2), nhân mức hở của môi trường (cửa sông 0,6; rừng ngập mặn 0).
- **Điểm cá ăn** (mục 6b trong `evalFish`, mỗi mục có lý do hiện ra trong app):
  - sóng ≥ 2 m −25; 1,4–2 m −12; sóng vừa 0,4–1,4 m tạo bọt trắng: cá săn mồi +5/+8; biển phẳng nắng trong −4; sóng lừng chu kỳ ≥ 11 s −5;
  - gió 10–28 km/h thổi vào bờ: cá săn mồi +4/+7; gió vào bờ quá mạnh −4; gió ra khơi ±2;
  - nhiệt độ biển giảm ≥ 1 °C/24 giờ: tới −10; ấm lên vào khoảng ưa thích +3;
  - độ trong (mưa 48 giờ, sóng khuấy, cửa sông): nước đục −6 với loài câu lure; hơi đục ban ngày +2; rất trong + nắng + lặng −3;
  - dòng chảy ven bờ ≥ 1,5 km/h +3 (mô hình thô, cộng nhẹ).
- **An toàn đứng bờ theo giờ** (xanh/vàng/đỏ): dông, gió giật, sóng tại bờ (ngưỡng thấp hơn cho ghềnh đá), sóng lừng chu kỳ dài, nước lên nhanh ở ghềnh. Cảnh báo ⛔ ở đầu tab Dự báo khi có giờ nguy hiểm trong 12 giờ tới.
- **Hệ số triều** 20–120 (biên độ ngày / trung bình các ngày có dữ liệu × 70) và **giai đoạn con nước** (giờ thứ mấy của nước lên/rút).
- **Gợi ý mồi lure** cho từng loài săn mồi đang chọn (hoặc 3 loài phổ biến): loại mồi (popper, minnow, metal jig, mồi mềm, egi cho mực), độ nặng theo gió/sóng, màu theo độ trong và ánh sáng, cách kéo, chỗ ném theo môi trường (ghềnh, bãi cát, cửa sông…), thẻo.
- **Khung câu lure đẹp** trong ngày, đã bỏ các giờ nguy hiểm.
- Giao diện: thẻ **🎣 Câu lure bờ biển** trên web/Android (`src/shell.html`) và iOS (`ForecastView.swift`, JSON `shoreCard` từ `ios-engine.js`). Nước ngọt không đổi gì.
- Test: `tests/sh1.test.js` (hàm thuần, dữ liệu thật ở Hòn Chồng – Nha Trang, sóng giả lập lớn/vừa/bờ khuất, hợp đồng JSON với Swift, nước ngọt không bị ảnh hưởng).

## 4. Hạn chế & bước tiếp theo

- Mô hình sóng Open-Meteo ~5–25 km: trong vịnh kín, sau đảo vẫn có thể lệch; hệ số bờ khuất chỉ là ước lượng hình học.
- Độ trong là ước tính từ mưa/sóng; có thể thay bằng **chlorophyll/độ đục vệ tinh** (Copernicus Marine, NASA OceanColor) – cũng giúp tìm **ranh giới nước** (front) nơi cá săn mồi tụ lại.
- Chưa có **gió mùa Đông Bắc** như một chế độ riêng (miền Bắc – Trung, tháng 11–3): nên kết hợp bản tin gió mạnh trên biển của KTTV.
- Ngưỡng điểm đặt theo kinh nghiệm câu bờ; khi có thêm pha bắt câu lure biển (loài + giờ + nơi), có thể đưa vào `tools/calib_build.js` để học hệ số sóng/gió vào bờ như đã làm với giờ trong ngày.
- Nên cho người dùng tự chỉnh hướng bờ khi OSM sai (cầu cảng, kè nhô ra biển).
