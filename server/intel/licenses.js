// ================= M0 – BẢNG KÊ GIẤY PHÉP DỮ LIỆU (nạp vào bảng datasets; /v2/datasets) =================
// commercial: 'yes' được dùng thương mại · 'no' không · 'check' cần ý kiến pháp lý / tuỳ cách phân phối.
// redistribute: được phân phối lại dữ liệu (API, xuất CSV) hay chỉ hiển thị sản phẩm (bản đồ, báo cáo).
// Đây là ghi chú kỹ thuật để quản lý rủi ro, KHÔNG phải ý kiến pháp lý.
'use strict';
const DATASETS=[
  {id:'osm',name:'OpenStreetMap (Geofabrik Việt Nam, ô vector OpenFreeMap)',owner:'OpenStreetMap contributors',license:'ODbL 1.0',url:'https://www.openstreetmap.org/copyright',
    attribution:'© OpenStreetMap contributors',commercial:'check',redistribute:'share-alike',
    notes:'Sản phẩm hiển thị (bản đồ, báo cáo PDF) = Produced Work: ghi nguồn. Bán/phân phối CSDL phái sinh (đoạn sông + nguồn thải + mức rủi ro) phải theo ODbL – không xuất dữ liệu thô qua API thương mại trước khi có ý kiến pháp lý.'},
  {id:'hydrorivers',name:'HydroRIVERS (HydroSHEDS)',owner:'WWF / McGill',license:'HydroSHEDS licence (CC BY 4.0 cho v1)',url:'https://www.hydrosheds.org/products/hydrorivers',
    attribution:'Lehner & Grill 2013, HydroSHEDS',commercial:'yes',redistribute:'yes',notes:'Lưu lượng trung bình nhiều năm, không phải thời gian thực.'},
  {id:'open-meteo',name:'Open-Meteo (thời tiết, biển, GloFAS)',owner:'Open-Meteo',license:'Dữ liệu CC BY 4.0; API miễn phí CHỈ phi thương mại',url:'https://open-meteo.com/en/pricing',
    attribution:'Weather data by Open-Meteo.com',commercial:'no',redistribute:'yes',notes:'Thu tiền → mua gói thương mại hoặc dùng met-norway.'},
  {id:'met-norway',name:'MET Norway Locationforecast',owner:'Norwegian Meteorological Institute',license:'NLOD 2.0 / CC BY 4.0',url:'https://docs.api.met.no/doc/License',
    attribution:'Data from MET Norway',commercial:'yes',redistribute:'yes',notes:'Cho phép thương mại, cần User-Agent có liên hệ và ghi nguồn; không có SLA.'},
  {id:'kttv',name:'Bản tin triều, xâm nhập mặn – Trung tâm Dự báo KTTV Quốc gia',owner:'Tổng cục / Cục KTTV',license:'Thông tin công bố công khai',url:'https://kttv.gov.vn',
    attribution:'Nguồn: Trung tâm Dự báo KTTV Quốc gia',commercial:'check',redistribute:'check',notes:'Trích số liệu kèm nguồn; không tái phân phối nguyên bản PDF.'},
  {id:'news',name:'Tin báo chí (Google News RSS → bài gốc)',owner:'Các cơ quan báo chí',license:'Bản quyền tác giả',url:'https://news.google.com',
    attribution:'Tên báo + liên kết bài gốc',commercial:'check',redistribute:'no',notes:'Chỉ lưu tiêu đề, đoạn trích ngắn, liên kết, ngày – không lưu/phân phối toàn văn.'},
  {id:'inaturalist',name:'iNaturalist (ghi nhận, ảnh mẫu nhận diện cá)',owner:'iNaturalist users',license:'Theo từng ảnh: CC0 / CC BY / CC BY-NC',url:'https://www.inaturalist.org',
    attribution:'Tên người chụp + giấy phép từng ảnh',commercial:'check',redistribute:'check',notes:'Ảnh mẫu nhận diện cá: phần lớn ảnh cũ là CC BY-NC (KHÔNG dùng thương mại). Bản thu tiền: đặt LENS_COMMERCIAL=1 cho dịch vụ AI (server/vision/service.py) → chỉ nạp ảnh CC0 / CC BY + lớp phân loại head_commercial.npz học riêng trên các ảnh đó; ghi công từng ảnh theo protos.json (obs, user, license).'},
  {id:'gbif',name:'GBIF / OBIS',owner:'Các bộ dữ liệu thành viên',license:'CC0 / CC BY / CC BY-NC theo bộ',url:'https://www.gbif.org',attribution:'Theo DOI tải xuống',commercial:'check',redistribute:'check'},
  {id:'qcvn08',name:'QCVN 08:2023/BTNMT – chất lượng nước mặt',owner:'Bộ TN&MT',license:'Văn bản quy phạm pháp luật',url:'https://sonnmt.langson.gov.vn/upload/105376/20250319/01-btnmt-qc08_1c394.pdf',
    attribution:'QCVN 08:2023/BTNMT',commercial:'yes',redistribute:'yes'},
  {id:'user-obs',name:'Quan sát người dùng có đồng ý (Ống kính)',owner:'Người đóng góp',license:'Đồng ý trong app (không ảnh, toạ độ làm tròn ~100 m)',url:null,
    attribution:'Cộng đồng Con Nước',commercial:'check',redistribute:'no',notes:'Chỉ lưu khi người dùng bật "đóng góp"; không lưu ảnh.'},
  {id:'cewafo',name:'CEWAFO WebGIS – mạng quan trắc nước dưới đất quốc gia (910 công trình)',owner:'Trung tâm Cảnh báo và Dự báo tài nguyên nước (NAWAPI)',license:'Bảo lưu mọi quyền; robots: use=reference',
    url:'https://cewafo.gov.vn/webgis/',attribution:'Nguồn: CEWAFO – NAWAPI',commercial:'check',redistribute:'no',
    notes:'Chỉ hiển thị vị trí + mực nước mới nhất kèm nguồn (tham chiếu), tải 1–2 lần/ngày; KHÔNG lưu chuỗi, không xuất lại. Nên xin phép trước khi thương mại.'},
  {id:'envisoft',name:'Hệ thống quan trắc môi trường tự động quốc gia (Envisoft – quantracmoitruong.gov.vn)',owner:'Cục Kiểm soát ô nhiễm môi trường / CEM',license:'Không công bố; có tường lửa chống truy cập tự động',
    url:'https://quantracmoitruong.gov.vn',attribution:'Nguồn: quantracmoitruong.gov.vn',commercial:'check',redistribute:'no',
    notes:'Bản chụp 1 lần 26/11/2026 (refdata/stations/envisoft_*.json) – chỉ vị trí + chỉ số lúc chụp. KHÔNG tự động lấy (CAPTCHA). Xin phép CEM để cập nhật.'},
  {id:'songhuong',name:'WebGIS sông Hương (104 điểm quan trắc)',owner:'Sở Nông nghiệp và Môi trường TP Huế',license:'Không công bố',url:'https://songhuong.nawapi.gov.vn',
    attribution:'Nguồn: WebGIS sông Hương – Sở NN&MT TP Huế',commercial:'check',redistribute:'no',
    notes:'Giá trị có dấu hiệu mẫu / mô phỏng (pH 7,2, DO 6,0 lặp lại) – hiển thị là "chưa kiểm chứng", không dùng làm bằng chứng. Giới hạn 60 lượt/phút.'},
  {id:'hcm-qt',name:'Cổng thông tin quan trắc môi trường TP.HCM (trạm tự động + điểm định kỳ)',owner:'Sở Nông nghiệp và Môi trường TP.HCM – Trung tâm Quan trắc',license:'Không công bố (cổng công khai)',
    url:'https://thongtinquantrac.moitruonghcm.vn/vi',attribution:'Nguồn: Cổng thông tin quan trắc môi trường TP.HCM',commercial:'check',redistribute:'check',
    notes:'Chỉ dùng đường /api/* công khai mà trang tự gọi (KHÔNG dùng token lộ trong cấu hình trang). Tải 2 lần/ngày. Lưu chuỗi cho nước mặt/nước ngầm/nước biển; trạm xả thải chỉ giữ giá trị mới nhất.'},
  {id:'cantho-qt',name:'Dashboard quan trắc môi trường Cần Thơ (gồm trạm mặn Sóc Trăng, Hậu Giang cũ)',owner:'TP Cần Thơ (Sở KH&CN / Sở NN&MT)',license:'Không công bố (cổng công khai)',
    url:'https://quantrac.cantho.gov.vn/',attribution:'Nguồn: quantrac.cantho.gov.vn',commercial:'check',redistribute:'check',notes:'Trạm tự động: độ mặn, pH, nhiệt độ. Tải 2 lần/ngày.'},
  {id:'camau-ts',name:'Cà Mau – Thông báo kết quả quan trắc môi trường nước phục vụ nuôi trồng thuỷ sản (Chi cục Thuỷ sản)',owner:'Chi cục Thuỷ sản – Sở NN&MT Cà Mau (gồm Bạc Liêu cũ); đợt tôm nước lợ cùng Trung tâm môi trường & bệnh thuỷ sản miền Nam (RIA2)',license:'Thông báo công khai của cơ quan nhà nước (không ghi giấy phép)',url:'https://sonnmt.camau.gov.vn/tin-van',
    attribution:'Nguồn: Chi cục Thuỷ sản Cà Mau',commercial:'check',redistribute:'check',notes:'~77 điểm (nguồn nước cấp, vùng nuôi cá – tôm càng, tôm nước lợ), 1–3 tuần/đợt: DO, NH4, NO2, PO4, TSS, COD, Coliform, Vibrio, mặn… Đọc PDF công khai, 1 lần/ngày; toạ độ xấp xỉ (định vị theo tên sông + xã).'},
  {id:'dawaco',name:'DAWACO – quan trắc trực tuyến nước thô nhà máy nước Cầu Đỏ (Đà Nẵng)',owner:'Công ty CP Cấp nước Đà Nẵng (DAWACO)',license:'Không công bố (khung nhúng công khai trên trang công ty)',url:'https://online.ccdawaco.com.vn/chatluongnuoc/',
    attribution:'Nguồn: DAWACO – Cấp nước Đà Nẵng',commercial:'check',redistribute:'check',notes:'1 trạm, ~30 phút/lượt: độ mặn cửa thu (mg/L Cl⁻), pH, độ đục nước thô, mực nước sông. Đọc 1 lần/giờ.'},
  {id:'marinemekong',name:'MarineMekong – quan trắc chất lượng nước hệ thống thuỷ lợi (Quản Lộ–Phụng Hiệp, Cái Lớn–Cái Bé, Tứ giác Long Xuyên, Dầu Tiếng)',owner:'Viện Kỹ thuật Biển (ICOE) – Viện Khoa học Thuỷ lợi Việt Nam',license:'Không công bố',url:'https://marinemekong.com',
    attribution:'Nguồn: Viện Kỹ thuật Biển – MarineMekong',commercial:'check',redistribute:'check',notes:'66 điểm có toạ độ, số đo lab định kỳ mùa khô (~2 lần/tháng, tháng 2–7) từ 2020: pH, mặn, TSS, DO, BOD5, COD, N, P, Coliform. Đọc đúng API JSON trang bản đồ tự gọi, 1 lần/tuần; KHÔNG dùng khoá bản đồ nhúng trong trang.'},
  {id:'mkdc',name:'Trung tâm dữ liệu vùng ĐBSCL (MKDC) – điểm quan trắc nước toàn vùng (GeoServer WFS)',owner:'MKDC / các tỉnh ĐBSCL',license:'Không công bố',url:'https://gis.mkdc.vn/geoserver/ows',
    attribution:'Nguồn: MKDC – Trung tâm dữ liệu vùng ĐBSCL',commercial:'check',redistribute:'check',notes:'4.107 điểm quan trắc nước định kỳ + 99 trạm KTTV; số đo nước mặt 2021–2026: lấy LƯỢT MỚI NHẤT mỗi điểm (~570 điểm, phần lớn 2021–2022 = số đo cũ), tải tối đa 1 lần/tuần.'},
  {id:'mrc',name:'MRC Data Portal – Uỷ hội sông Mê Kông (trạm thuỷ văn tự động, trạm chất lượng nước)',owner:'Mekong River Commission Secretariat',license:'Không mở (bản cũ: giấy phép phi thương mại có ghi nguồn; thương mại cần giấy phép riêng)',
    url:'https://portal.mrcmekong.org',attribution:'Nguồn: MRC Data Portal (Mekong River Commission)',commercial:'no',redistribute:'no',
    notes:'Chỉ hiển thị vị trí + giá trị mới nhất kèm nguồn, không lưu chuỗi, tải 2 lần/ngày. Trước khi thu tiền: gửi email mrcs@mrcmekong.org xin giấy phép.'},
  {id:'partner-csv',name:'Số đo đối tác / phòng thí nghiệm (CSV)',owner:'Theo từng đợt nộp',license:'Theo thoả thuận',url:null,attribution:'Tên đơn vị đo',commercial:'check',redistribute:'check'},
];
const byId=id=>DATASETS.find(d=>d.id===id)||null;
// ---- Lưu CHUỖI số đo trạm công khai vào CSDL riêng (bảng mstation_readings – biểu đồ diễn biến, không phụ thuộc nguồn) ----
// Mặc định lưu mọi nguồn công bố công khai, TRỪ:
//   cewafo    – trang ghi "Bảo lưu mọi quyền", robots use=reference → chỉ hiển thị giá trị mới nhất. Có văn bản đồng ý của NAWAPI thì bật
//               bằng biến môi trường STORE_SERIES_ALSO=cewafo (máy Oracle: /etc/connuoc.env; GitHub: biến của workflow).
//   songhuong – giá trị có dấu hiệu mẫu/mô phỏng (chưa kiểm chứng) → không đưa vào chuỗi, tránh biểu đồ sai.
// MRC: giấy phép phi thương mại có ghi nguồn → được lưu cho app miễn phí; KHÔNG dùng khi thu phí (xin giấy phép riêng) – chuỗi ghi source 'mrc' để lọc được.
// Dự báo (thuỷ triều KTTV) và giá trị "chưa kiểm chứng" không bao giờ vào chuỗi (chỉ thực đo, bản tin).
const SERIES_BLOCKED={cewafo:'Bảo lưu mọi quyền (robots use=reference) – cần văn bản đồng ý của NAWAPI',songhuong:'giá trị chưa kiểm chứng (dấu hiệu mẫu/mô phỏng)'};
function seriesAllowed(source,env=process.env){if(!SERIES_BLOCKED[source])return true;
  return String(env.STORE_SERIES_ALSO||'').split(/[\s,]+/).includes(source)}
module.exports={DATASETS,byId,SERIES_BLOCKED,seriesAllowed};
