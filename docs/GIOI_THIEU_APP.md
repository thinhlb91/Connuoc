# Con Nước – Từ app câu cá đến "bộ não" về ô nhiễm nước mặt Việt Nam

> Tài liệu để đưa cho một trợ lý AI khác cùng brainstorm. Tình hình tính tới 24/11/2026.
> **Mục đích:** tôi làm một app câu cá. Trong lúc làm, tôi đã xây ra một bộ công cụ đánh giá ô nhiễm nước mặt (kênh, rạch, sông, hồ) khá đầy đủ cho Việt Nam. Tôi cảm thấy phần này có giá trị lớn hơn câu cá, nhưng chưa biết đó là gì. Nhờ bạn giúp tìm ra.
> Tôi không cần lời khen. Hãy phản biện, chỉ ra chỗ yếu, và gợi ý những hướng tôi chưa nghĩ tới.

---

## 1. Câu chuyện ngắn

- **Ý tưởng ban đầu:** app trợ lý câu cá cho người Việt (giờ cá ăn, thuỷ triều, chỗ câu, nhận diện cá).
- **Bước ngoặt:** người câu ở kênh rạch đô thị hay hỏi *"cá câu ở đây có ăn được không?"*. Để trả lời, tôi phải biết **đoạn kênh đó có ô nhiễm không**. Nhưng ở Việt Nam **không có số liệu quan trắc cho từng kênh rạch nhỏ**. Trạm quan trắc thì thưa, số liệu rời rạc, thường không công khai theo thời gian thực.
- **Kết quả:** tôi dần xây ra ba lớp công cụ để *suy luận* mức ô nhiễm khi không có trạm đo:
  1. **Mô hình lan truyền ô nhiễm trên mạng sông kênh toàn quốc**, dựa trên bản đồ, nguồn thải và lưu lượng.
  2. **Máy đọc tin tức tự động** về cá chết, xả thải, nước đen. Máy tự trích địa điểm và định vị.
  3. **Camera AI "Ống kính"**: ai cũng chụp được một tấm ảnh mặt nước, rồi nhận về mức ô nhiễm nhìn thấy từ 0 đến 4 kèm dấu hiệu cụ thể.
- Câu cá giờ chỉ là **ứng dụng đầu tiên** của ba lớp này. Nó cũng là **kênh tiếp cận** những người hay đứng cạnh mặt nước nhất.

## 2. Bài toán gốc (không chỉ của người câu cá)

> **"Nước ở chỗ này, lúc này, bẩn tới mức nào? Vì sao? Ô nhiễm từ đâu tới và sẽ chảy đi đâu?"**

Ở Việt Nam câu hỏi này rất khó trả lời vì mấy lý do sau:
- **Mạng kênh rạch dày đặc**, nhất là ĐBSCL và TP.HCM. Nhiều kênh **chịu triều** nên nước chảy hai chiều trong ngày: ô nhiễm từ hạ lưu có thể bị đẩy ngược lên.
- **Nguồn thải phân tán**: khu công nghiệp, bãi rác, nhà máy xử lý nước thải, ao nuôi, khu dân cư dày, cống xả.
- **Thông tin ô nhiễm nằm rải rác** trong báo chí và mạng xã hội, ở dạng văn bản, không có toạ độ.
- **Ô nhiễm "nhìn thấy được"** (nước đen, váng, rác, bọt, mùi) là thứ người dân cảm nhận trước tiên, nhưng chưa có cách ghi nhận có hệ thống.
- Biến đổi khí hậu làm tăng **xâm nhập mặn** ở ĐBSCL. Đây là một dạng "chất lượng nước" khác cũng đang được theo dõi.

## 3. Những gì đã xây được (các "khối Lego")

### Khối A – Bản đồ thuỷ văn Việt Nam đã số hoá
- Toàn bộ sông, kênh, rạch, mương, suối, hồ, ao của Việt Nam lấy từ OpenStreetMap, **nối thành mạng lưới có hướng chảy**.
- Ghép **lưu lượng nước** (m³/s) cho từng con sông từ bộ dữ liệu toàn cầu HydroRIVERS. Bước ghép có xử lý các lỗi thực tế: kênh đô thị bị gắn nhãn "sông", sông nhánh nằm sát sông lớn, kênh đổi tên giữa dòng.
- Nhận diện **vùng chịu triều**: ĐBSCL, TP.HCM, và khu vực trong vòng 40 km quanh trạm triều.
- Có **thuỷ triều** (17 trạm KTTV, tự đọc từ PDF, hiệu chỉnh lệch giờ so với mô hình quốc tế) và **độ mặn ĐBSCL** (bản tin xâm nhập mặn KTTV).

### Khối B – Mô hình lan truyền ô nhiễm (tính sẵn cho cả nước)
- Đầu vào là các nguồn thải lấy từ bản đồ (khu công nghiệp, bãi rác, nhà máy xử lý nước thải, điểm xả, khu dân cư dày, ao nuôi) và tin ô nhiễm của 2 năm gần nhất.
- Mô hình đi từ mỗi nguồn: **tải lượng → pha loãng theo lưu lượng → phân huỷ theo thời gian nước chảy → triều đẩy ngược**. Mỗi nguồn được theo xuôi dòng tối đa 15 km. Vùng triều được theo thêm ngược dòng tối đa 8 km. Các điểm tính cách nhau không quá 200 m. Ở ngã ba, mô hình tính pha trộn giữa hai dòng.
- Máy chủ chạy lại **2 lần/ngày** cho toàn Việt Nam. Kết quả là bản đồ màu theo từng đoạn sông kênh.
- Với một điểm bất kỳ, người dùng bấm giữ trên bản đồ. Hệ thống **lần dòng chảy** ~5 km ngược dòng và ~3 km xuôi dòng, rồi liệt kê các nguồn ô nhiễm có thể ảnh hưởng tới điểm đó, kèm quãng đường tính dọc theo dòng nước.
- Kết quả cuối là 3 mức rủi ro (Cao / Trung bình / Thấp), kèm lý do và nguồn góp chính. Nguyên tắc thận trọng: **thiếu dữ liệu thì không bao giờ báo "sạch"**.
- Đã đối chiếu với 49 điểm ô nhiễm được báo chí và quan trắc nêu trong năm 2026: **phần lớn khớp** (Tô Lịch, Kim Ngưu, sông Nhuệ, Tham Lương, Kênh Đôi, Cầu Bây…). Các chỗ lệch đã tìm ra nguyên nhân và sửa.

### Khối C – Máy đọc tin ô nhiễm tự động
- Hệ thống quét báo chí qua Google News RSS **2 lần/ngày**, đọc bài gốc và trích ra: loại sự cố (cá chết, xả thải, nước đen, cá nuôi chết…), tên kênh/sông/hồ, tỉnh (theo địa giới mới sau sáp nhập), rồi định vị qua bản đồ.
- Máy có xử lý tiếng Việt thực tế: tên địa danh viết tắt, tên tỉnh cũ và mới, bỏ tin nước ngoài, phân biệt "kênh Bắc" với "kênh Bắc Hưng Hải".
- Hiện có ~180 tin đã chuẩn hoá. Có **luồng RSS công khai** của các tin này.
- Một phiên bản tương tự đang theo dõi **tin thả cá tái tạo** (nơi thả, loài, số lượng).

### Khối D – Camera AI đánh giá ô nhiễm nhìn thấy ("Ống kính")
Người dùng chụp một tấm ảnh mặt nước bằng điện thoại. Kết quả nhanh có sau **khoảng 2 giây**. Kết luận đầy đủ có sau **khoảng 30–60 giây**.
- **Tách vùng mặt nước** khỏi bờ và trời (mô hình CLIPSeg). Đo **màu nước sát bờ**.
- **Khử phản chiếu**: ước lượng phần mặt nước đang soi trời hoặc bóng cây. Có chế độ chụp thông minh: chỉ chụp khi máy nghiêng đúng góc, ghép 5 khung hình để bỏ ánh loá.
- **% rác nổi** bằng mô hình tự huấn luyện. Trên tập test: báo đúng có rác ở 93% ảnh sông đục có rác, báo nhầm rác ở 1,1% ảnh sạch.
- **Mô hình ngôn ngữ–thị giác (Qwen3-VL) làm "giám khảo"**: chấm theo bảng gồm dấu hiệu ô nhiễm (nước đen, váng bùn, bọt, cá chết, rác…) và mức 0–4.
- **Quy tắc cố định gộp mọi nguồn lại**: ảnh, AI, dữ liệu bản đồ của điểm đó (Khối B, C) và người dùng tự báo ("đen, hôi" / "không mùi"). Đầu ra là **mức ô nhiễm 0–4 + lời khuyên cụ thể** (có nên ăn cá, có nên chạm nước, có cần đeo găng).
- Kiểm định ban đầu: 10/10 ảnh đúng mức (2 ảnh kênh đen thật + 8 ảnh sông kênh sạch). **Tập kiểm định còn rất nhỏ.**
- Toàn bộ AI là mô hình mã nguồn mở, **chạy trên máy chủ riêng, không thuê API** của OpenAI hay Google. Ảnh được xử lý trong RAM rồi xoá.
- **Phát hiện quan trọng:** **không có bộ dữ liệu công khai nào** gồm ảnh kênh rạch đen hoặc hôi được chụp từ mặt đất và có nhãn mức ô nhiễm. Bộ ảnh như vậy là khoảng trống của cả ngành.

### Khối E – Dữ liệu sinh học (có thể dùng làm chỉ thị môi trường)
- ~51.000 ghi nhận cá có toạ độ ở Việt Nam (iNaturalist, GBIF), 10 khảo sát thành phần loài cá đã công bố, 27 lưu vực, ~22.000 pha bắt của người câu, ~6.500 điểm câu.
- AI nhận diện cá bằng ảnh: với 125 loài phổ biến, đúng ngay ở lượt đầu ~79%. Với loài lạ, AI tra trong 12.400 loài cá thế giới và báo theo bậc loài, chi hoặc họ.
- Hệ thống đã gắn mốc thời gian cho từng ghi nhận ("loài này còn được thấy ở đây trong 6 tháng qua không"). Có thể hướng tới theo dõi **loài biến mất hoặc xuất hiện** theo thời gian, nhưng chưa làm.

### Khối F – Hạ tầng
- Máy chủ tính toán và máy chủ AI (CPU, không GPU) trên Oracle Cloud, CSDL Supabase. Các job tự chạy hằng ngày/tuần, có dự phòng chéo với GitHub Actions.
- **Chi phí gần như 0 đồng/tháng.** Một người phát triển, làm cùng trợ lý AI lập trình.
- Có bộ test tự động lớn, kể cả kiểm định độ chính xác AI trên tập ảnh cố định.

## 4. Những insight tôi rút ra trong lúc làm

1. **Khoảng trống dữ liệu là thật.** Cơ quan nhà nước có trạm quan trắc ở sông lớn, nhưng hàng nghìn kênh rạch nhỏ, nơi người dân sống, câu cá, tưới rau, nuôi cá, thì gần như mù thông tin.
2. **Có thể suy luận khá tốt khi không có trạm đo**, bằng cách ghép ba loại tín hiệu: *cấu trúc* (nguồn thải + dòng chảy), *sự kiện* (tin tức) và *quan sát* (ảnh). Mỗi tín hiệu riêng lẻ đều yếu, nhưng gộp lại thì khớp với thực tế báo chí ghi nhận.
3. **Điện thoại của người dân là một "trạm quan trắc" tiềm năng.** Ảnh + vị trí + thời gian + mô tả mùi cho ra một điểm dữ liệu. Nhiều người chụp thì có chuỗi thời gian. Hiện app **chưa lưu ảnh** vì lý do quyền riêng tư; muốn khai thác phải có đồng ý rõ ràng.
4. **Ô nhiễm có hướng và có đường đi.** Biết nguồn ở đâu, nước chảy chiều nào, triều đẩy ra sao thì trả lời được câu "ai gây ra" và "ai bị ảnh hưởng". Câu này có giá trị khác hẳn câu "chỗ này bẩn không".
5. **Người dùng tin vào kết luận cụ thể và có lý do**, không tin con số chung chung. Ví dụ: "Không nên ăn cá: cách 1,2 km ngược dòng có khu công nghiệp X; tháng 9 có tin cá chết".
6. **Câu cá chỉ là cửa vào.** Cùng câu hỏi "nước ở đây thế nào?" còn có nông dân lấy nước tưới, hộ nuôi tôm cá, người mua nhà ven kênh, phụ huynh cho con chơi gần nước, phóng viên, cán bộ môi trường phường xã, doanh nghiệp cần chứng minh mình không xả thải.

## 5. Giới hạn & điều chưa có (cần nói thẳng)

| Giới hạn | Chi tiết |
|---|---|
| **Không phải số đo** | Mô hình cho ra *rủi ro ước tính*, không phải chỉ số DO, BOD, COD, kim loại nặng hay coliform. **Chưa hiệu chỉnh với số liệu quan trắc chính thức.** |
| **Ảnh chỉ thấy ô nhiễm nhìn thấy được** | Kim loại nặng, thuốc trừ sâu, vi sinh thì không nhìn thấy. Nước trong chưa chắc đã sạch. |
| **Tập kiểm định nhỏ** | Thiếu ảnh kênh rạch Việt Nam có nhãn mức 1–3. Mới kiểm với 49 điểm báo chí. |
| **Phụ thuộc chất lượng OSM** | Kênh rạch bị gắn nhãn sai, nguồn thải trên bản đồ thiếu, nhiều điểm xả không có trên OSM. |
| **Giấy phép dữ liệu** | Gói miễn phí của Open-Meteo (thời tiết) chỉ cho dùng phi thương mại. Một phần ảnh mẫu nhận diện cá có giấy phép CC-BY-NC. OSM (ODbL) và các nguồn khác cần ghi nguồn. |
| **Nhạy cảm pháp lý/chính trị** | Nêu tên doanh nghiệp hoặc khu công nghiệp là "nguồn gây ô nhiễm" dựa trên mô hình có thể gây tranh chấp. |
| **Năng lực** | AI chạy CPU nên chậm, đang giới hạn 30 lượt soi/ngày/máy. Một người vận hành. Chưa có pháp nhân. |
| **Chưa có người dùng trả tiền** | App chưa phát hành chính thức, chưa có số liệu người dùng, chưa có doanh thu. |

## 6. Một vài "hạt giống" ý tưởng (chưa đánh giá, hãy phản biện)

- **Quan trắc cộng đồng (citizen science):** người dân chụp ảnh và báo mùi, hệ thống gom thành bản đồ ô nhiễm sống. Đối tác có thể là NGO môi trường, trường học, đoàn thanh niên.
- **Công cụ cho chính quyền địa phương (B2G):** cảnh báo sớm đoạn kênh xấu đi, gợi ý nơi nên đặt trạm đo, theo dõi phản ánh của dân.
- **Nuôi trồng thuỷ sản & nông nghiệp:** rủi ro nguồn nước cấp cho ao nuôi tôm cá, độ mặn khi lấy nước tưới ở ĐBSCL.
- **Doanh nghiệp / ESG:** chứng minh không gây ô nhiễm hạ lưu, giám sát chuỗi cung ứng thuỷ sản, báo cáo bền vững.
- **Bất động sản, bảo hiểm, ngân hàng:** chấm điểm môi trường nước quanh một địa chỉ.
- **Báo chí dữ liệu:** dữ liệu "tin ô nhiễm có toạ độ + dòng chảy" cho phóng viên điều tra.
- **Sức khoẻ cộng đồng:** an toàn ăn cá, rau, thuỷ sản đánh bắt tại chỗ; nơi bơi lội, vui chơi gần nước.
- **Bộ dữ liệu ảnh ô nhiễm nước có nhãn:** chính khoảng trống ở Khối D có thể là sản phẩm (cho nghiên cứu, cho các công ty AI).
- **Mở rộng Đông Nam Á:** Thái Lan, Campuchia, Indonesia, Philippines, Bangladesh có cùng kiểu kênh rạch triều và đô thị ven sông.
- **Giữ app câu cá làm kênh thu dữ liệu**: người câu là "cảm biến" miễn phí, có mặt hằng ngày bên mặt nước.

## 7. Điều tôi muốn bạn (AI) giúp

1. Với các khối A–F ở trên, **giá trị cốt lõi thật sự là gì**: mô hình, dữ liệu, camera, hay khả năng *gộp nhiều tín hiệu yếu thành kết luận có lý do*?
2. **Ai có "nỗi đau" lớn nhất** khi không biết chất lượng nước mặt, **ai có tiền và động lực trả**? Hãy xếp hạng các nhóm khách hàng.
3. Sản phẩm nên là gì: app cho người dân, dashboard/API cho tổ chức, bộ dữ liệu, hay dịch vụ tư vấn? Đâu là **"cái nêm" (wedge)** nhỏ nhất để vào thị trường?
4. Làm sao **có được số đo thật (ground truth)** rẻ để hiệu chỉnh và tăng uy tín? Ví dụ: hợp tác trường đại học, que thử nước giá rẻ, cảm biến IoT, dữ liệu quan trắc của Sở TN&MT.
5. Rủi ro pháp lý và chính trị khi công bố bản đồ ô nhiễm ở Việt Nam, và cách định vị để **được hợp tác thay vì bị coi là đối đầu**.
6. Có quỹ, chương trình tài trợ, cuộc thi hay tổ chức quốc tế nào phù hợp không? Ví dụ về nước, khí hậu, ĐBSCL, nhựa đại dương, đổi mới sáng tạo.
7. Nên giữ thương hiệu "Con Nước" và app câu cá, hay tách một thương hiệu riêng cho mảng ô nhiễm?
8. Những hướng tôi **chưa nghĩ tới** mà bạn thấy tiềm năng hơn tất cả các hạt giống ở mục 6.
