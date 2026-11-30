# PRODUCT STRATEGY – Con Nước

> 30/11/2026 · dựa trên `REPOSITORY_AUDIT.md` (mã & production thực tế) và nghiên cứu công khai về Fishmap / Fishbrain.

## 1. Định vị

**Con Nước = Fishing Intelligence + Water Intelligence + Community Intelligence**, với lợi thế đặc thù không ai ở Việt Nam có:
hiểu *vùng nước* (dòng chảy, triều, mặn, ô nhiễm, an toàn ăn cá) chứ không chỉ *điểm câu*.

Một câu: **"Trước khi đi câu, biết nước ở đó thế nào, cá gì đang có, giờ nào nên đi – và vì sao."**

### Sự thật bất tiện cần đối diện trước

1. **Bánh đà dữ liệu đang đứng.** Mọi lợi thế "dự báo ngày càng tốt hơn" cần kết quả câu mới. Nhật ký đã bị gỡ để giữ cam kết
   "không lưu dữ liệu cá nhân" → từ 11/11/2026 không có dữ liệu kết quả nào mới. Đây là vấn đề chiến lược số 1.
2. **Dự báo chưa được kiểm chứng như cách nó được trình bày.** Baseline: phần heuristic theo giờ không thêm thông tin so với
   "thói quen đi câu"; solunar/trăng không có tín hiệu đo được. Phần có ích đến từ dữ liệu thật (calib). Bán "xác suất 75%" là
   rủi ro niềm tin lớn hơn bất kỳ tính năng thiếu nào. (Đã đổi thành "chỉ số" ở M1.)
3. **Water Intelligence mạnh nhưng phân mảnh.** Người dùng phải chạm, bấm giữ, bật lớp mới thấy; chưa có một "hồ sơ vùng nước".

### Lời giải đề xuất cho mâu thuẫn quyền riêng tư ↔ bánh đà dữ liệu

Không quay lại mạng xã hội. Thay bằng **"Chuyến câu" riêng tư trên máy + đóng góp kết quả ẩn danh (tự chọn)**:
- Mặc định mọi thứ chỉ ở trên máy (giữ cam kết hiện tại).
- Người dùng *tự chọn* gửi **kết quả** chuyến câu (được/không được, loài, giờ, ô lưới ≥ 3 km) – **kể cả chuyến trượt**.
  Chuyến trượt là thứ cả Fishmap lẫn Fishbrain không thu: nó biến dự báo từ "chỉ số" thành **xác suất đo được**
  (Brier, calibration) – lợi thế khoa học thật sự.
- Hạ tầng đã có sẵn trên production: `shared_catches` + RLS + ẩn danh + làm mờ ô lưới + giới hạn 20 bài/24 h + báo cáo.

Đây là **quyết định của chủ sản phẩm** (đảo ngược một quyết định trước đó, đổi `privacy.html` và test `d1`). Xem mục 6.

## 2. Đối thủ

### Fishmap (Việt Nam) – nguồn: App Store (đọc trực tiếp 30/11/2026); fishmap.vn và Google Play không đọc được

| Hạng mục | Bằng chứng |
|---|---|
| Trạng thái | **fishmap.vn trả trang "Account Suspended"** (30/11/2026). iOS: v1.1.1 ngày **18/09/2025**, không có bản mới hơn; 4,2★ / **46 lượt** đánh giá; #31 Thể thao (ảnh chụp bộ đệm). Google Play: không đọc được |
| Tính năng (tự mô tả) | Bản đồ + bộ lọc; "hàng ngàn vùng nước"; thông tin vùng nước (ảnh, pha bắt gần đây, thống kê tự cập nhật); đánh giá vùng nước (1.0.18); dự báo (thời tiết, bảng triều, áp suất); loài đang được câu gần bạn; nhật ký (loài, giờ, cỡ, vị trí, đồ, thời tiết, video); chia sẻ hoặc riêng tư; điểm đánh dấu cá nhân; like/bình luận, nhắn tin; hộp đồ nghề + gợi ý mồi "dựa trên thống kê pha bắt cộng đồng"; huy hiệu (theo 1 đánh giá) |
| Không thấy bằng chứng | Chất lượng nước, ô nhiễm, mặn, dòng chảy, an toàn ăn cá, triều KTTV hiệu chỉnh, nhận diện cá AI, khảo sát khoa học, cơ chế kiếm tiền |
| Phàn nàn công khai | "Thuỷ triều không hoạt động" (31/10/2025) – chỉ 5 đánh giá đọc được, mang tính giai thoại |

Mọi tính năng trên là **lời nhà phát triển**, chưa kiểm chứng bằng sử dụng.

### Fishbrain (tham chiếu quốc tế) – nguồn: fishbrain.com, /pro
Bản đồ + 25 triệu pha bắt, BiteTime (điểm cắn câu theo giờ), feed cộng đồng, logbook, FishID, bản đồ độ sâu, quy định địa phương,
bảng xếp hạng. **Pro** (trả phí, giá không hiển thị): vị trí pha bắt chính xác, dự báo, gợi ý mồi, dự đoán điểm, waypoint riêng.
Bài học: tiền nằm ở **vị trí chính xác + dự báo + gợi ý mồi**, tất cả đều dựa trên dữ liệu pha bắt của cộng đồng.

## 3. Phân tích khoảng cách

### Feature-level

| Module | Con Nước | Fishmap (tự mô tả) | Tốt hơn | Cơ hội |
|---|---|---|---|---|
| Bản đồ điểm câu | ~6.500 điểm, gom cụm, vệ tinh | "hàng ngàn vùng nước", bộ lọc | Ngang | Lọc theo loài/mùa/loại nước rõ hơn |
| Vùng nước | Mọi sông/kênh/hồ OSM, có hướng chảy, loài suy luận theo loại nước | Trang vùng nước + ảnh + pha bắt + đánh giá | Con Nước (chiều sâu) · Fishmap (đóng gói) | **Water Body Profile** |
| Dự báo | Theo giờ, theo loài, lý do, tầng nước, triều KTTV, calib từ 21k pha bắt | Thời tiết + triều + áp suất | Con Nước (mức chi tiết) – nhưng cả hai chưa kiểm chứng công khai | Dự báo *có thước đo* |
| Loài | 70+ loài, ảnh có ghi công, tập tính, nguồn độc lập, nhãn ≤ 6 tháng | Loài đang được câu gần bạn | Con Nước | |
| Nhật ký | **Không có** (đã gỡ) | Có, có video, riêng tư/chia sẻ | **Fishmap** | Chuyến câu riêng tư + kết quả ẩn danh |
| Cộng đồng | Không | Like, bình luận, nhắn tin | Fishmap | Không sao chép mạng xã hội; làm "báo cáo vùng nước" |
| Đánh giá điểm | Không | Có | Fishmap | Đánh giá có cấu trúc (đường vào, phí, độ đông) |
| Mồi / đồ nghề | Mồi tĩnh theo loài, lure biển theo điều kiện | Hộp đồ + gợi ý mồi theo thống kê | Fishmap (cá nhân hoá) | Sau khi có dữ liệu kết quả |
| Nhận diện cá AI | Top-1 79,6%, cảnh báo cá độc | Không thấy | **Con Nước** | |
| Chất lượng nước / ô nhiễm / an toàn ăn | Có, nhiều tầng | Không thấy | **Con Nước** | Đưa lên tầng 1 của hồ sơ vùng nước |
| Mặn, trạm quan trắc | Có (20.617 trạm, ở app Hồ Sơ) | Không thấy | **Con Nước** | Hiện trạm gần nhất trong Con Nước |
| Gamification | Không | Huy hiệu (1 đánh giá) | Fishmap | P2 – sau dữ liệu |

### Experience-level
- **Fishmap**: hành trình "xem điểm → xem pha bắt người khác → tự đăng" khép kín, dễ hiểu.
- **Con Nước**: hành trình "mở app → dự báo ở chỗ tôi" tốt; nhưng **"chọn một vùng nước → hiểu nó"** bị chia cắt
  (chạm = loài + chất lượng; bấm giữ = dòng chảy; nút riêng = dự báo tại đây; app khác = trạm). Và **không có bước "ghi lại"** →
  người dùng không có lý do quay lại sau chuyến câu.

### Strategy-level
| Lợi thế | Bền vững? | Vì sao |
|---|---|---|
| Đồ thị thuỷ văn + mô hình ô nhiễm + an toàn ăn | **Rất cao** | Nhiều tháng công sức kỹ thuật, dữ liệu VN đặc thù (KTTV, QCVN 08:2023, cổng tỉnh), khó sao chép |
| Engine dùng chung web/iOS/máy chủ | Cao | Tốc độ phát hành tính năng gấp đôi đối thủ 2 codebase |
| Dự báo có thước đo (khi có kết quả + chuyến trượt) | Cao, tích luỹ | Mỗi chuyến làm mô hình tốt hơn – bánh đà |
| Số lượng điểm câu / pha bắt | Thấp | Ai cũng thu được; nguồn gốc gói hiện tại cần làm rõ (T10) |
| Mạng xã hội | Thấp | Hiệu ứng mạng thuộc về người đến trước, chi phí kiểm duyệt cao |

### Trả lời 6 câu hỏi
1. **Fishmap có mà Con Nước chưa có**: nhật ký, chia sẻ, đánh giá vùng nước, like/bình luận/nhắn tin, hộp đồ nghề, điểm đánh dấu cá nhân, huy hiệu.
2. **Con Nước có mà Fishmap chưa có bằng chứng tương đương**: chất lượng nước, ô nhiễm theo dòng chảy, "có nên ăn", mặn, trạm quan trắc, triều KTTV hiệu chỉnh, nhận diện cá AI + cảnh báo cá độc, nguồn loài độc lập có độ mới, câu lure bờ biển có an toàn ghềnh, hiệu chỉnh dự báo từ dữ liệu.
3. **Nên học**: thông tin vùng nước gói gọn một trang; nhật ký nhanh; riêng tư/chia sẻ do người dùng chọn; điểm đánh dấu cá nhân.
4. **Không nên sao chép**: nhắn tin, feed kiểu mạng xã hội, huy hiệu trước khi có dữ liệu đáng thưởng, "thống kê tự động" không ghi nguồn.
5. **Cải tiến vượt trội**: hồ sơ vùng nước có nguồn + độ mới + độ tin cậy; nhật ký thành "chuyến câu" ghi được cả chuyến trượt; đánh giá điểm có cấu trúc thay vì sao.
6. **Lợi thế bền vững**: Water Intelligence + dự báo có thước đo + engine dùng chung.

## 4. Đọc thị trường (giả thuyết, cần kiểm chứng)
- Fishmap có dấu hiệu chững (web bị treo, 14 tháng không phát hành iOS, 46 đánh giá). Có thể là cửa sổ cơ hội – **nhưng chưa
  kiểm chứng được** lượng người dùng Android; không nên đặt chiến lược trên giả định đối thủ chết.
- Người câu kênh rạch ĐBSCL/TP.HCM là phân khúc mà Water Intelligence trả lời đúng câu hỏi gốc ("cá ở đây ăn được không").

## 5. Nguyên tắc ra quyết định
1. Mọi tính năng phục vụ hành trình: **mở bản đồ → chọn vùng nước → hiểu → quyết định → ghi lại → quay lại vì dữ liệu tốt hơn**.
2. Không có thước đo thì không đổi thuật toán (đã có `tools/forecast_eval.js`).
3. Mọi con số trên giao diện mang nhãn: **đo / mô hình / ước tính / nhập tay** + thời điểm.
4. Riêng tư mặc định; đóng góp là lựa chọn có chủ ý, có giá trị đổi lại rõ ràng ("dự báo ở vùng nước của bạn tốt hơn").

## 6. Quyết định cần chủ sản phẩm
| # | Quyết định | Khuyến nghị |
|---|---|---|
| Q1 | Có đảo ngược "không lưu dữ liệu cá nhân" để làm Catch Log 2.0? | **Có, theo dạng "chuyến câu" lưu trên máy + gửi kết quả ẩn danh tuỳ chọn**; sửa `privacy.html`, thay test `d1` bằng test quyền riêng tư mới (không xoá test cũ mà viết lại khẳng định mới) |
| Q2 | Nguồn & giấy phép của gói `congdong` | Ghi rõ trước khi dùng tiếp cho thương mại / B2B |
| Q3 | Bảo vệ nhánh `main` (auto-deploy) | Bật CI bắt buộc trước merge |
| Q4 | Thêm số liệu sử dụng ẩn danh cho iOS | Có – đếm sự kiện, không toạ độ (đúng mức GA4 trên web hiện tại) |
