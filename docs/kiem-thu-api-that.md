# Kiểm chứng API thật – 10/11/2026

Chạy app trong Chromium với mạng thật (máy chủ đám mây, qua proxy) tại Hồ Dầu Tiếng (11.38, 106.35, nước ngọt) và Cần Giờ (10.411, 106.953, nước lợ).

| Nguồn | Kết quả | Ghi chú |
|---|---|---|
| Open-Meteo thời tiết | Đạt | Đủ trường app dùng. Thỉnh thoảng 429 do IP đám mây dùng chung. |
| Open-Meteo biển (thuỷ triều) | Đạt | 216 giờ, có mực nước biển và nhiệt độ mặt nước; Cần Giờ dao động khoảng 2 m. |
| Wikipedia + Wikimedia Commons (ảnh) | **Lỗi, đã sửa** | Xem bên dưới. |
| iNaturalist | Đạt | Cần Giờ: cá đối, cá ngát, cá nâu… có ảnh. Dầu Tiếng: 0 loài trong 12 km (đúng dữ liệu). |
| GBIF | Đạt | Cần Giờ có bản ghi. Dầu Tiếng: 0 bản ghi cá trong ±0,25° (đúng dữ liệu). |
| OBIS | Đạt | Gộp vào mục GBIF/OBIS ở Cần Giờ. |
| BigDataCloud (tên vị trí theo GPS) | Đạt | Dầu Tiếng → "Dương Minh Châu". |
| Nền bản đồ OSM, vệ tinh Esri | Đạt | Ô bản đồ tải 200. |
| Overpass (nhận diện loại nơi câu) | **Chưa kiểm chứng được** | overpass-api.de cắt kết nối TLS từ IP máy chủ đám mây. App tự lùi về "Bạn đang câu ở đâu? – hãy chọn". Cần thử trên điện thoại. |

## Lỗi ảnh đã sửa (photos.js)

1. Wikipedia nay gắn `?utm_source=…` vào URL ảnh. Code cũ lấy tên file kèm cả phần này nên Commons trả "không tìm thấy", gần như mọi loài mất ảnh.
2. Ảnh thu nhỏ nay nằm ở `thumb.wikimedia.org` thay cho `upload.wikimedia.org`.
3. Khi gặp 429 hoặc lỗi mạng, app vẫn ghi nhớ "không có ảnh" 30 ngày. Nay chỉ nhớ khi chắc chắn không có ảnh (7 ngày), lỗi tạm thời thì lần sau thử lại. Bộ nhớ ảnh cũ bị xoá.
4. Giới hạn 3 yêu cầu ảnh cùng lúc, thử lại 2 lần khi 429/5xx.
5. Nhận thêm giấy phép "Attribution" của Commons (tự do, chỉ cần ghi tên tác giả), ví dụ ảnh cá tai tượng.
