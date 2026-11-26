"use strict";
// ================= DỮ LIỆU VIỆT NAM =================
const WATERS={
  ngot:{name:'Nước ngọt',desc:'Sông, hồ, ao, kênh',ic:'🏞️',col:'#5fb3ff'},
  lo:{name:'Nước lợ',desc:'Cửa sông, đầm, rừng ngập mặn',ic:'🌿',col:'#7be495'},
  man:{name:'Nước mặn',desc:'Biển, đảo, rạn, ghềnh đá',ic:'🌊',col:'#3dd6c3'}
};
const METHODS={
  phao:{n:'Câu phao / câu đài',w:['ngot','lo'],gear:'Cần tay 3,6–5,4 m hoặc cần đài, phao nhạy, dây 0,14–0,25 mm, lưỡi nhỏ.',how:'Đo đáy, chỉnh phao chạm đáy hoặc cách đáy 5–10 cm. Xả ổ (thính) trước, ném mồi đúng ổ, giật khi phao chìm hẳn hoặc nhấc phao.'},
  lanxe:{n:'Câu lăng xê (ném đáy)',w:['ngot','lo','man'],gear:'Cần máy 2,1–3,6 m, máy 3000–5000, dây 0,3–0,4 mm (hoặc PE 1.5–3), chì 20–80 g, lục lạc báo cá.',how:'Ném xa ra lòng sông/biển, để mồi nằm đáy, căng nhẹ dây, theo dõi lục lạc hoặc đọt cần. Mồi tanh hoặc mồi sống.'},
  lure:{n:'Câu lure (mồi giả)',w:['ngot','lo','man'],gear:'Cần lure 1,8–2,4 m (spinning/casting), PE 0,8–2 + thẻo fluoro 15–40 lb, mồi minnow, popper, soft, spoon.',how:'Ném dọc bờ, chướng ngại, cửa cống. Thay đổi tốc độ kéo, độ sâu, màu mồi. Bình minh & hoàng hôn dùng mồi mặt (popper), trưa dùng mồi lặn sâu.'},
  nhap:{n:'Câu nhấp / rê mặt',w:['ngot','lo'],gear:'Cần tre/cần nhấp 4–6 m, dây to 0,4–0,6 mm, lưỡi chuyên cá lóc, mồi nhái hoặc ếch giả.',how:'Thả mồi sát rìa cỏ, nhấp nhẹ mô phỏng nhái nhảy. Cá đớp thì chờ 1–2 giây cho cá ngậm sâu rồi giật dứt khoát.'},
  tho:{n:'Câu cắm / câu giăng',w:['ngot','lo'],gear:'Cần tre ngắn cắm bờ hoặc giăng dây nhiều lưỡi, mồi sống.',how:'Cắm cần dọc bờ chiều tối, thăm cần sáng sớm. Chỉ dùng số lưỡi hợp lý, tôn trọng quy định địa phương.'},
  tay:{n:'Câu tay / câu thẻ',w:['lo','man'],gear:'Cuộn dây tay, dây 0,4–1,0 mm, chì phù hợp dòng chảy, lưỡi chùm hoặc lưỡi đơn.',how:'Thả thẳng đáy từ cầu cảng, ghe, bè; cảm nhận rung qua ngón tay, giật nhanh. Sabiki cho cá sòng, nục.'},
  day:{n:'Câu đáy (rạn, ghềnh)',w:['lo','man'],gear:'Cần đứng 1,8–2,4 m, máy 5000–8000, dây PE 3–5, thẻo 40–80 lb, chì 60–200 g.',how:'Thả chạm đáy rồi thu lên 0,5–1 m để tránh mắc rạn. Cá mú cắn thì giật và bơm cá lên ngay, không cho chui hang.'},
  jig:{n:'Câu jig',w:['man'],gear:'Cần jig, máy 4000–8000, PE 1.5–4, metal jig 20–200 g hoặc slow jig.',how:'Thả jig chạm đáy, giật – thu theo nhịp (1 giật 1 vòng). Slow jig cho cá mú, hồng; speed jig cho ngừ, thu, bè.'},
  re:{n:'Câu rê (kéo tàu)',w:['man'],gear:'Cần trolling, máy trống hoặc máy lớn, mồi thìa, mồi lặn sâu, cá chuồn.',how:'Kéo 5–7 hải lý/giờ quanh đảo, rạn, nơi có chim biển và đàn cá mồi. Thả 2–4 cần ở khoảng cách khác nhau.'},
  muc:{n:'Câu mực',w:['man'],gear:'Cần egi 2,4–2,7 m, PE 0.6–1, mồi egi 2.5–3.5; hoặc câu tay mực + đèn trên ghe.',how:'Ném egi, để chìm tới gần đáy, giật 2–3 nhịp rồi để mồi lơ lửng. Đêm trăng tối câu đèn hiệu quả nhất.'}
};
// t: dd = bình minh/hoàng hôn, night, day, all
const FISH={
  loc:{n:'Cá lóc',w:['ngot','lo'],m:['nhap','lure','phao','tho'],bait:'Nhái/ếch sống, cá rô con, ếch hơi, spinner, mồi nhái giả',temp:[24,32],t:'dd',where:'Rìa cỏ, đám lục bình, gốc cây, mép bờ có bóng râm.',rain:1,season:'Quanh năm; đầu mùa mưa (tháng 5–7) cá lóc bắt cặp, ăn mồi dữ.',size:'Phổ biến 0,5–2 kg'},
  rophi:{n:'Cá rô phi',w:['ngot','lo'],m:['phao','lanxe'],bait:'Cám tanh trộn bột, trùn chỉ, giun, cơm nhão',temp:[25,32],t:'day',where:'Tầng giữa–đáy gần bờ, chỗ có xả ổ.',season:'Quanh năm, mạnh nhất mùa nóng.',size:'0,2–1 kg'},
  chep:{n:'Cá chép',w:['ngot'],m:['phao','lanxe'],bait:'Cám chép (bắp, khoai, thính), giun đỏ, ốc',temp:[20,28],t:'dd',where:'Đáy bùn, nước sâu 1,5–3 m. Xả ổ trước 30–60 phút.',season:'Miền Bắc mạnh mùa xuân & thu; miền Nam quanh năm, hồ cao nguyên rất tốt.',size:'0,5–5 kg'},
  tram:{n:'Cá trắm cỏ',w:['ngot'],m:['phao','lanxe'],bait:'Lá sắn, cỏ non, ngô hạt, cám trắm',temp:[22,30],t:'day',where:'Gần bờ có cỏ, nước tĩnh. Dùng dây ≥0,3 mm.',season:'Tháng 4–10.',size:'1–10 kg'},
  me:{n:'Cá mè',w:['ngot'],m:['phao'],bait:'Mồi bông (mồi xốp tan) trộn cám chua, bột mì',temp:[22,31],t:'day',where:'Tầng mặt – tầng giữa giữa hồ lớn; câu chùm mồi bông.',season:'Mùa nóng.',size:'1–8 kg'},
  thatlat:{n:'Cá thát lát',w:['ngot'],m:['phao','tho'],bait:'Tép sống, trùn',temp:[24,31],t:'dd',where:'Hồ, kênh có cây chìm, rễ cây ven bờ.',season:'Quanh năm (miền Nam).',size:'0,2–1 kg'},
  tre:{n:'Cá trê',w:['ngot','lo'],m:['lanxe','tho','phao'],bait:'Giun, lòng gà, tôm, cám tanh',temp:[24,32],t:'night',where:'Đáy bùn, cống thoát nước. Ăn mạnh sau mưa khi nước đục.',rain:1,season:'Mùa mưa.',size:'0,2–2 kg'},
  rodong:{n:'Cá rô đồng',w:['ngot'],m:['phao','tho'],bait:'Giun, trứng kiến vàng, tép',temp:[25,32],t:'dd',where:'Ruộng, mương, rìa cỏ.',rain:1,season:'Đầu mùa mưa cá rô "lên" mạnh.',size:'50–200 g'},
  diec:{n:'Cá diếc',w:['ngot'],m:['phao'],bait:'Giun đỏ, trùn chỉ, cám thơm',temp:[18,28],t:'day',where:'Ao hồ nước tĩnh, tầng đáy, lưỡi nhỏ.',season:'Miền Bắc mùa thu–đông rất tốt.',size:'100–500 g'},
  lang:{n:'Cá lăng',w:['ngot'],m:['lanxe','tho'],bait:'Tép sống, cá con, giun',temp:[22,30],t:'night',where:'Sông lớn, hồ thuỷ điện, đáy đá/cát, chỗ nước xoáy.',season:'Mùa khô nước trong; hồ Trị An, sông Đà nổi tiếng.',size:'1–10 kg'},
  chien:{n:'Cá chiên',w:['ngot'],m:['lanxe','tho'],bait:'Cá con sống, giun',temp:[20,28],t:'night',where:'Sông suối miền núi phía Bắc, ghềnh đá nước chảy.',season:'Mùa khô.',size:'1–20 kg'},
  tra:{n:'Cá tra / basa',w:['ngot','lo'],m:['lanxe','phao'],bait:'Cám tanh, tôm, lòng gà, chuối chín',temp:[25,32],t:'all',where:'Sông Tiền, sông Hậu, hồ dịch vụ.',season:'Quanh năm.',size:'1–15 kg'},
  bongtuong:{n:'Cá bống tượng',w:['ngot','lo'],m:['phao','tho'],bait:'Tép sống, cá con',temp:[24,31],t:'night',where:'Kè đá, gốc cây chìm, đáy cứng.',season:'Quanh năm.',size:'0,2–1,5 kg'},
  chem:{n:'Cá chẽm (vược)',w:['lo','man'],m:['lure','lanxe','tay'],bait:'Tôm sống, cá đối con; minnow, popper, mồi mềm',temp:[24,32],t:'dd',tide:'Đầu nước lên và lúc nước rút mạnh ở cửa cống, cửa sông.',where:'Cửa cống, chân cầu, mép đước có dòng chảy.',season:'Quanh năm; đẹp nhất các con nước rong.',size:'0,5–10 kg'},
  doi:{n:'Cá đối',w:['lo','man'],m:['phao','lanxe'],bait:'Rêu, bánh mì, cám, trùn biển',temp:[22,30],t:'day',tide:'Nước lớn tràn vào bãi.',where:'Cửa sông, bãi bùn cát, cầu cảng.',season:'Quanh năm.',size:'0,2–1 kg'},
  dia:{n:'Cá dìa',w:['lo','man'],m:['phao','tay'],bait:'Rong, rêu đá, cám rong',temp:[23,30],t:'day',tide:'Nước đứng đầu con lớn.',where:'Kè đá, quanh bè nuôi, rạn rong.',season:'Mùa rong (đầu năm) cá dìa vào bờ nhiều.',size:'0,2–1 kg'},
  keo:{n:'Cá kèo',w:['lo'],m:['phao','tho'],bait:'Trùn, tép',temp:[25,32],t:'day',tide:'Nước ròng – cá ra mép bãi.',where:'Bãi bùn, mương rừng ngập mặn (Bạc Liêu, Cà Mau).',season:'Quanh năm.',size:'20–60 g'},
  hong_lo:{n:'Cá hồng (rừng ngập mặn)',w:['lo','man'],m:['lure','tay','day'],bait:'Tôm sống, cá con; mồi lặn sâu',temp:[25,31],t:'dd',tide:'Nước lên 2 giờ đầu.',where:'Gốc đước, rễ cây chìm, kè đá. Kéo cá ra nhanh.',season:'Quanh năm.',size:'0,3–3 kg'},
  cang:{n:'Cá căng',w:['lo','man'],m:['phao','lanxe'],bait:'Tôm, trùn biển',temp:[24,31],t:'dd',where:'Cửa sông, bãi cát pha bùn.',season:'Quanh năm.',size:'0,1–0,5 kg'},
  du:{n:'Cá đù',w:['lo','man'],m:['lanxe','day','tay'],bait:'Tôm, trùn biển, mực cắt',temp:[22,30],t:'night',tide:'Nước lớn về đêm.',where:'Bãi cát, cầu cảng, đáy bùn cát.',season:'Quanh năm.',size:'0,1–1 kg'},
  mu:{n:'Cá mú (song)',w:['man','lo'],m:['day','jig','tay','lure'],bait:'Cá sống, mực, tôm sống; slow jig',temp:[24,30],t:'dd',tide:'Nước chảy vừa – tránh giờ con nước quá mạnh.',where:'Rạn đá, xác tàu, chân đảo. Không để cá chui hang.',season:'Theo mùa biển êm của từng vùng.',size:'0,5–10 kg'},
  hong:{n:'Cá hồng biển',w:['man'],m:['day','jig','tay'],bait:'Mực, cá sòng cắt khúc',temp:[22,29],t:'night',where:'Rạn sâu 20–60 m, gò đáy.',season:'Theo mùa biển êm.',size:'0,5–8 kg'},
  thu:{n:'Cá thu',w:['man'],m:['re','jig','lure'],bait:'Thìa, mồi lặn, cá chuồn/cá trích',temp:[24,29],t:'dd',tide:'Nước chảy, có đàn cá mồi nổi.',where:'Quanh đảo, rạn, bãi cá mồi.',season:'Ven biển miền Trung – Nam: đẹp khoảng tháng 3–8.',size:'2–15 kg'},
  ngu:{n:'Cá ngừ',w:['man'],m:['re','jig','lure'],bait:'Jig kim loại, popper, thìa',temp:[23,29],t:'dd',where:'Tìm chim biển lặn, đàn cá mồi sủi mặt.',season:'Mùa biển êm.',size:'1–30 kg'},
  be:{n:'Cá bè (GT)',w:['man'],m:['lure','jig','re'],bait:'Popper, stickbait, metal jig, cá sống',temp:[24,30],t:'dd',tide:'Nước chảy mạnh qua mũi đá.',where:'Ghềnh đá, mũi đảo có sóng vỗ, dòng chảy mạnh.',season:'Mùa biển êm.',size:'1–30 kg'},
  nhong:{n:'Cá nhồng',w:['man'],m:['re','lure'],bait:'Mồi giả dài, thìa, cá sống',temp:[24,30],t:'day',where:'Ven rạn, nước trong. Dùng thẻo cước to hoặc thép.',season:'Mùa biển êm.',size:'1–10 kg'},
  song:{n:'Cá sòng / cá nục',w:['man'],m:['tay'],bait:'Lưỡi chùm sabiki',temp:[23,29],t:'night',where:'Cầu cảng, tàu có đèn. Trăng tối ăn mạnh.',dark:1,season:'Quanh năm.',size:'50–300 g'},
  muc:{n:'Mực',w:['man'],m:['muc','jig'],bait:'Mồi egi (mồi tôm giả), câu đèn',temp:[24,29],t:'night',where:'Rạn, cỏ biển, cảng có đèn. Kéo egi chậm.',dark:1,season:'Miền Bắc & Trung khoảng tháng 3–9; Phú Quốc, Nam Du mùa khô (tháng 11–4).',size:'0,1–2 kg'}
};
// [tên, tỉnh, lat, lon, nước, [loài], ghi chú, mùa đẹp, MPA?]
const SPOTS=[
  // ---- Nước mặn ----
  ['Mũi Nghinh Phong','TP.HCM (Vũng Tàu cũ)',10.3170,107.0830,'man',['mu','dia','hong_lo','chem','be'],'Câu ghềnh đá, câu lure buổi sớm. Đá trơn, sóng lớn khi gió mạnh.','Tháng 3–9 (gió chướng tháng 11–2 sóng to)'],
  ['Hòn Bà – Bãi Sau','TP.HCM (Vũng Tàu cũ)',10.3270,107.1030,'man',['dia','mu','doi','chem'],'Chỉ ra Hòn Bà khi nước ròng; xem giờ triều để quay về kịp.','Tháng 3–9'],
  ['Dinh Cô – Long Hải','TP.HCM (Vũng Tàu cũ)',10.3790,107.2380,'man',['dia','mu','du','doi'],'Ghềnh đá ven biển, câu phao cá dìa, câu đáy.','Tháng 3–9'],
  ['Mũi Kê Gà','Lâm Đồng (Bình Thuận cũ)',10.6980,107.9950,'man',['mu','hong','be','nhong'],'Ghềnh đá quanh hải đăng, câu đá & lure.','Tháng 3–8'],
  ['Hòn Rơm – Mũi Né','Lâm Đồng (Bình Thuận cũ)',10.9600,108.3800,'man',['mu','dia','muc','song'],'Ghềnh đá, câu mực đêm từ bờ.','Tháng 3–8'],
  ['Đảo Phú Quý','Lâm Đồng (Bình Thuận cũ)',10.5200,108.9400,'man',['mu','hong','ngu','thu','be'],'Câu đáy, jig và câu rê quanh đảo – thuê ghe ngư dân.','Tháng 3–8'],
  ['Mũi Dinh','Khánh Hoà (Ninh Thuận cũ)',11.3600,109.0100,'man',['be','mu','nhong','thu'],'Ghềnh đá sóng mạnh, câu GT bằng popper. Cực kỳ cẩn thận sóng.','Tháng 3–8'],
  ['Vịnh Vĩnh Hy','Khánh Hoà (Ninh Thuận cũ)',11.7200,109.2000,'man',['muc','mu','hong','song'],'Câu mực đêm, câu đáy. Một phần vịnh thuộc VQG Núi Chúa – kiểm tra vùng cấm.','Tháng 3–9',1],
  ['Bình Ba – Cam Ranh','Khánh Hoà',11.8400,109.2300,'man',['muc','mu','hong'],'Câu mực, câu đáy quanh đảo.','Tháng 2–8'],
  ['Cầu Đá – Nha Trang','Khánh Hoà',12.2100,109.2150,'man',['muc','song','du','dia'],'Câu cảng, câu mực đêm. Khu Hòn Mun là khu bảo tồn biển – cấm khai thác vùng lõi.','Tháng 2–8',1],
  ['Vịnh Vân Phong – Đầm Môn','Khánh Hoà',12.6200,109.3900,'man',['mu','hong','muc','be'],'Câu đáy quanh đảo, rạn.','Tháng 2–8'],
  ['Eo Gió – Nhơn Lý','Gia Lai (Bình Định cũ)',13.8700,109.3000,'man',['mu','dia','be'],'Ghềnh đá, câu đá & lure.','Tháng 3–8 (tránh tháng 9–12 mưa bão)'],
  ['Đảo Lý Sơn','Quảng Ngãi',15.3800,109.1200,'man',['muc','mu','hong','ngu'],'Câu mực, câu đáy quanh đảo.','Tháng 3–8'],
  ['Bán đảo Sơn Trà','Đà Nẵng',16.1200,108.2900,'man',['mu','muc','dia','nhong','be'],'Ghềnh đá, câu mực đêm. Một số khu thuộc khu bảo tồn – tuân thủ biển báo.','Tháng 3–8',1],
  ['Cù Lao Chàm','Đà Nẵng (Quảng Nam cũ)',15.9500,108.5200,'man',['muc','mu'],'Khu bảo tồn biển: nhiều vùng cấm câu – chỉ câu ở khu được phép.','Tháng 3–8',1],
  ['Cửa Lò','Nghệ An',18.8000,105.7300,'man',['muc','du','doi'],'Câu bờ, câu mực mùa hè.','Tháng 4–8'],
  ['Đảo Cô Tô','Quảng Ninh',20.9800,107.7700,'man',['muc','mu','hong'],'Câu mực, câu đáy cá song.','Tháng 4–9 (theo dõi bão)'],
  ['Cát Bà','Hải Phòng',20.7300,107.0500,'man',['muc','mu','du'],'Câu đáy, câu mực. Có khu bảo tồn biển – kiểm tra vùng cấm.','Tháng 4–9',1],
  ['An Thới – Phú Quốc','An Giang (Kiên Giang cũ)',9.9500,104.0200,'man',['muc','mu','hong','song'],'Tour câu mực đêm nổi tiếng, câu đáy quanh quần đảo An Thới.','Tháng 11–4 (mùa khô, biển êm)'],
  ['Quần đảo Nam Du','An Giang (Kiên Giang cũ)',9.6700,104.3500,'man',['muc','mu','hong'],'Câu đáy, câu mực.','Tháng 11–4'],
  ['Mũi Nai – Hà Tiên','An Giang (Kiên Giang cũ)',10.3700,104.4500,'man',['du','doi','mu'],'Câu bờ, kè đá.','Tháng 11–4'],
  ['Côn Đảo','TP.HCM (Vũng Tàu cũ)',8.6800,106.6100,'man',['be','mu','ngu','hong'],'Phần lớn vùng biển thuộc VQG Côn Đảo – chỉ câu ở khu được phép, có hướng dẫn.','Tháng 3–9',1],
  ['Hồ Tràm','TP.HCM (Vũng Tàu cũ)',10.4800,107.4300,'man',['du','doi','cang'],'Câu bãi cát (surf casting) lăng xê.','Tháng 3–9'],
  // ---- Nước lợ ----
  ['Cần Giờ – Cần Thạnh','TP.HCM',10.4110,106.9550,'lo',['chem','hong_lo','du','doi','cang'],'Cửa biển, kè đá, cầu cảng – câu lure & lăng xê.','Quanh năm, đẹp con nước rong'],
  ['Rừng đước Cần Giờ','TP.HCM',10.5000,106.8800,'lo',['chem','hong_lo','keo','tre'],'Rạch rừng ngập mặn, câu lure cá chẽm, cá hồng. Khu dự trữ sinh quyển – tôn trọng quy định.','Quanh năm',1],
  ['Cửa Soài Rạp – Gò Công','Đồng Tháp (Tiền Giang cũ)',10.3300,106.7500,'lo',['chem','du','doi','cang'],'Cửa sông lớn, câu lăng xê và lure.','Quanh năm'],
  ['Bạc Liêu – Nhà Mát','Cà Mau (Bạc Liêu cũ)',9.2200,105.7700,'lo',['keo','doi','chem'],'Bãi bùn, mương rừng ngập mặn – câu cá kèo.','Quanh năm'],
  ['Năm Căn – Đất Mũi','Cà Mau',8.6200,104.7200,'lo',['chem','hong_lo','keo','tre'],'Rừng đước, kênh rạch – câu lure, câu tay.','Quanh năm'],
  ['Đầm Thị Nại','Gia Lai (Bình Định cũ)',13.8200,109.2200,'lo',['chem','doi','dia','cang'],'Đầm lợ lớn, câu quanh cầu Thị Nại & bãi.','Tháng 2–8'],
  ['Đầm Ô Loan','Đắk Lắk (Phú Yên cũ)',13.2800,109.2700,'lo',['chem','doi','dia'],'Đầm lợ, câu phao, câu lure.','Tháng 2–8'],
  ['Đầm Lập An – Lăng Cô','Huế',16.2300,108.0600,'lo',['chem','dia','doi','du'],'Đầm lợ, kè đá ven đầm.','Tháng 3–8'],
  ['Phá Tam Giang','Huế',16.5800,107.5500,'lo',['chem','doi','cang','du'],'Hệ đầm phá lớn nhất ĐNA – câu từ bờ & thuyền.','Tháng 3–8'],
  ['Cửa Đại – Hội An','Đà Nẵng (Quảng Nam cũ)',15.8800,108.3900,'lo',['chem','du','doi'],'Cửa sông Thu Bồn, câu lăng xê và lure.','Tháng 3–8'],
  // ---- Nước ngọt ----
  ['Hồ Trị An','Đồng Nai',11.1200,107.0500,'ngot',['lang','chep','rophi','me','loc'],'Hồ thuỷ điện lớn – nổi tiếng cá lăng. Câu bờ hoặc thuê thuyền.','Mùa khô (tháng 12–5) nước trong'],
  ['Hồ Dầu Tiếng','Tây Ninh',11.3600,106.3300,'ngot',['loc','rophi','lang','thatlat','me'],'Hồ lớn, nhiều bãi bờ cỏ – câu lure cá lóc.','Tháng 11–6'],
  ['Hồ Thác Mơ','Đồng Nai (Bình Phước cũ)',11.8500,107.0000,'ngot',['lang','chep','rophi','loc'],'Hồ thuỷ điện, câu lăng xê.','Mùa khô'],
  ['Hồ Tuyền Lâm','Lâm Đồng',11.8900,108.4300,'ngot',['chep','rophi','tram','diec'],'Hồ cao nguyên nước mát – câu đài cá chép.','Quanh năm; mùa khô đẹp'],
  ['Hồ Lắk','Đắk Lắk',12.4100,108.1700,'ngot',['chep','rophi','loc','me'],'Hồ tự nhiên lớn Tây Nguyên.','Mùa khô (tháng 11–4)'],
  ['Biển Hồ','Gia Lai',14.0500,108.0000,'ngot',['chep','rophi','diec'],'Hồ núi lửa – kiểm tra khu được phép câu.','Mùa khô'],
  ['Hồ Phú Ninh','Đà Nẵng (Quảng Nam cũ)',15.5000,108.5000,'ngot',['lang','chep','loc','rophi'],'Hồ thuỷ lợi lớn nhiều đảo nhỏ.','Tháng 3–8'],
  ['Hồ Kẻ Gỗ','Hà Tĩnh',18.2500,105.9800,'ngot',['chep','me','rophi','lang'],'Hồ thuỷ lợi lớn.','Tháng 4–9'],
  ['Hồ Hoà Bình (sông Đà)','Phú Thọ (Hoà Bình cũ)',20.8000,105.3200,'ngot',['lang','chien','chep','me'],'Lòng hồ sông Đà – cá lăng, cá chiên.','Mùa khô nước trong'],
  ['Hồ Thác Bà','Lào Cai (Yên Bái cũ)',21.8000,104.9500,'ngot',['chep','me','lang','rophi'],'Hồ nhân tạo lớn, nhiều đảo.','Tháng 4–10'],
  ['Hồ Núi Cốc','Thái Nguyên',21.6000,105.7300,'ngot',['chep','me','rophi','tram'],'Hồ du lịch – câu theo khu cho phép.','Tháng 4–10'],
  ['Hồ Đại Lải','Phú Thọ (Vĩnh Phúc cũ)',21.3200,105.7200,'ngot',['chep','rophi','me','diec'],'Gần Hà Nội, câu cuối tuần.','Tháng 4–10'],
  ['Hồ Suối Hai','Hà Nội',21.1000,105.4000,'ngot',['chep','me','rophi','tram'],'Hồ lớn chân núi Ba Vì.','Tháng 4–10'],
  ['Hồ Tây','Hà Nội',21.0550,105.8200,'ngot',['chep','rophi','diec'],'Chỉ câu tại khu vực/câu dịch vụ được phép.','Quanh năm'],
  ['Sông Sài Gòn – Bình Quới','TP.HCM',10.8200,106.7300,'ngot',['loc','rophi','tre','bongtuong','chem'],'Sông chịu ảnh hưởng thuỷ triều – câu theo con nước.','Quanh năm'],
  ['Sông Tiền – Mỹ Tho','Đồng Tháp',10.3500,106.3600,'ngot',['tra','bongtuong','rophi','tre'],'Sông lớn, câu lăng xê cá tra, cá basa.','Quanh năm'],
  ['Sông Hậu – Cần Thơ','Cần Thơ',10.0340,105.7880,'ngot',['tra','bongtuong','rophi','tre','loc'],'Sông lớn, kênh rạch – mùa nước nổi tháng 8–11.','Quanh năm']
];
const RULES=[
  ['🚫 Cấm tuyệt đối','Dùng xung điện, dòng điện, chất nổ, chất độc, hoá chất, thực vật có độc tố để khai thác thuỷ sản là hành vi bị cấm (Luật Thuỷ sản 2017) và bị xử phạt nặng theo Nghị định 38/2024/NĐ-CP; có thể bị truy cứu hình sự.'],
  ['🐢 Loài nguy cấp, quý hiếm','Không câu/giữ các loài thuộc Danh mục loài thuỷ sản nguy cấp, quý, hiếm (rùa biển, cá heo, cá mập voi, một số loài cá tầm, cá anh vũ, cá chình mun…). Lỡ dính câu: cắt dây sát lưỡi, thả ngay.'],
  ['🏝️ Khu bảo tồn biển','Hòn Mun (Nha Trang), Cù Lao Chàm, Côn Đảo, Phú Quốc, Lý Sơn, Núi Chúa, Cát Bà, Bạch Long Vĩ… có vùng lõi cấm khai thác. Luôn hỏi ban quản lý hoặc xem biển báo trước khi câu.'],
  ['📏 Kích thước & mùa cấm','Kích thước tối thiểu theo Phụ lục V Nghị định 37/2024/NĐ-CP đang được ngưng hiệu lực theo Nghị định 309/2025/NĐ-CP (chờ sửa đổi). Một số tỉnh có khu vực & thời gian cấm khai thác riêng – xem quy định UBND tỉnh/Sở Nông nghiệp & Môi trường nơi câu. Nên thả cá nhỏ, cá mang trứng.'],
  ['🎣 Câu giải trí','Câu cần, câu tay không phải xin giấy phép như khai thác thương mại, nhưng phải tuân thủ khu vực cấm, giờ cấm của hồ thuỷ điện/thuỷ lợi, khu dân cư, khu quân sự, cầu cảng hạn chế.'],
  ['⚠️ An toàn','Theo dõi bản tin Trung tâm Dự báo KTTV Quốc gia (nchmf.gov.vn) khi đi biển. Không câu ghềnh đá khi gió cấp 6 trở lên hoặc sóng >1,5 m. Mặc áo phao khi lên ghe/đứng ghềnh. Rời bãi khi có dông, sét.']
];
// ================= TẬP TÍNH ĂN =================
// L: tầng gốc 0=mặt 1=giữa 2=đáy; d: độ sâu từng tầng; up: lên tầng nông khi ánh sáng yếu
// pres: độ nhạy áp suất 1–3; light: 'low' (ưa ánh sáng yếu) | 'any' | 'bright'
// rain/wind: +1 thích, 0, -1 ghét; tide: 'move' (nước chảy) | 'slack' | 'flood' (nước lên) | 'ebb' (nước rút) | 'none'
// moon: 'dark' | 'full' | 'any'; prey: săn mồi chủ động?
const BEHAV={
  loc:{diet:'Cá nhỏ, nhái, ếch, tôm tép, côn trùng rơi xuống nước.',feed:'Săn rình mồi: nằm im dưới tán cỏ, lục bình rồi lao ra đớp. Ăn mạnh lúc chạng vạng, trời âm u, mưa nhẹ khi nước mát và có mồi trôi. Trưa nắng gắt rút vào bóng râm sâu. Mùa sinh sản cá bố mẹ canh bầy con và tấn công mọi thứ đến gần.',L:0,d:['0–0,5 m (mặt, rìa cỏ)','0,5–1,5 m (dưới tán cỏ)','1,5–3 m (hố sâu, gốc cây)'],up:1,pres:2,light:'low',rain:1,wind:0,tide:'none',moon:'any',prey:1},
  rophi:{diet:'Tạp ăn: rong tảo, mùn bã, động vật đáy, côn trùng, thức ăn rơi.',feed:'Đi theo đàn, ăn rỉa nhiều lần. Hoạt động ban ngày, mạnh khi nước ấm 25–32 °C. Khi nước lạnh hoặc sau mưa lớn ăn rất kém. Thính thơm/tanh gom đàn hiệu quả.',L:1,d:['0–0,5 m','0,5–1,5 m (tầng giữa)','1,5–3 m (sát đáy)'],up:0,pres:1,light:'bright',rain:-1,wind:0,tide:'none',moon:'any'},
  chep:{diet:'Động vật đáy (giun, ốc, ấu trùng), hạt, mùn bã.',feed:'Sục bùn kiếm ăn sát đáy, thận trọng, đánh hơi mồi. Ăn mạnh sáng sớm, chiều tối và đêm khi nước ổn định 20–28 °C. Rất nhạy với áp suất tăng nhanh và nước lạnh đột ngột – lúc đó gần như bỏ ăn.',L:2,d:['0–0,5 m','0,5–1,5 m','sát đáy 1,5–4 m'],up:0,pres:3,light:'low',rain:0,wind:1,tide:'none',moon:'any'},
  tram:{diet:'Thực vật thuỷ sinh, cỏ, lá non, hạt ngô.',feed:'Ăn thực vật cả ngày, nhiều nhất khi nước ấm 22–30 °C. Hay đi dọc bờ có cỏ, gặm lá sát mặt nước. Gió thổi đẩy cỏ, lá trôi về bờ cuối gió, cá theo về.',L:1,d:['0–0,5 m (sát mặt, gần cỏ)','0,5–1,5 m','1,5–3 m'],up:1,pres:2,light:'bright',rain:0,wind:1,tide:'none',moon:'any'},
  me:{diet:'Sinh vật phù du (tảo, động vật phù du).',feed:'Lọc thức ăn ở tầng mặt – tầng giữa, đi đàn lớn giữa hồ. Ăn mạnh ngày nắng ấm khi tảo phát triển. Câu bằng mồi bông tan dần tạo đám mây thức ăn.',L:1,d:['0–1 m (tầng mặt)','1–2 m (tầng giữa)','2–4 m'],up:0,pres:1,light:'bright',rain:-1,wind:0,tide:'none',moon:'any'},
  thatlat:{diet:'Tôm tép, cá con, côn trùng.',feed:'Ẩn trong rễ cây, cây chìm; săn mồi lúc chạng vạng và đêm. Ngày nắng nằm sâu trong chỗ tối.',L:1,d:['0–0,5 m','0,5–1,5 m (quanh rễ cây)','1,5–3 m'],up:1,pres:2,light:'low',rain:0,wind:0,tide:'none',moon:'dark',prey:1},
  tre:{diet:'Giun, ốc, tôm tép, xác động vật, côn trùng.',feed:'Kiếm ăn đêm bằng râu khứu giác, ưa mồi tanh. Sau mưa, nước đục và có mồi trôi xuống là lúc ăn mạnh nhất. Ban ngày nằm hang, đáy bùn.',L:2,d:['0–0,5 m','0,5–1,5 m','sát đáy bùn'],up:0,pres:1,light:'low',rain:1,wind:0,tide:'none',moon:'dark'},
  rodong:{diet:'Côn trùng, giun, tép, trứng kiến.',feed:'Ăn mạnh khi mưa đầu mùa, nước mới tràn ruộng, sáng sớm và chiều tối. Đi kiếm ăn ven bờ cỏ, mương nông.',L:1,d:['0–0,3 m','0,3–1 m (ven cỏ)','1–2 m'],up:1,pres:2,light:'low',rain:1,wind:0,tide:'none',moon:'any'},
  diec:{diet:'Giun, trùn chỉ, ấu trùng, mùn bã.',feed:'Đi đàn, rỉa mồi nhẹ tầng đáy. Chịu được nước mát nên miền Bắc mùa thu–đông vẫn câu tốt. Ngày nắng ấm ăn đều.',L:2,d:['0–0,5 m','0,5–1 m','sát đáy 1–3 m'],up:0,pres:2,light:'any',rain:0,wind:0,tide:'none',moon:'any'},
  lang:{diet:'Cá nhỏ, tôm tép, động vật đáy.',feed:'Cá da trơn săn đêm, dựa vào râu và đường bên. Nằm hố sâu, ghềnh đá, đáy cát chỗ nước xoáy. Ăn mạnh khi trời tối, trăng tối, nước trong mùa khô.',L:2,d:['1–2 m','2–5 m','sát đáy 5–15 m'],up:1,pres:2,light:'low',rain:0,wind:0,tide:'none',moon:'dark',prey:1},
  chien:{diet:'Cá con, tôm, côn trùng thuỷ sinh.',feed:'Ở ghềnh đá nước chảy sông suối phía Bắc; săn đêm, rình sau tảng đá đón mồi trôi.',L:2,d:['0,5–1 m','1–3 m','sát đáy ghềnh'],up:1,pres:2,light:'low',rain:0,wind:0,tide:'none',moon:'dark',prey:1},
  tra:{diet:'Tạp ăn: cá nhỏ, giáp xác, trái cây, mùn bã.',feed:'Ăn khoẻ gần như cả ngày đêm, ưa mồi tanh, mồi có mùi. Sông lớn hay theo dòng chảy và con nước.',L:2,d:['0–1 m','1–3 m','sát đáy 3–8 m'],up:1,pres:1,light:'any',rain:0,wind:0,tide:'move',moon:'any'},
  bongtuong:{diet:'Tôm tép, cá con, động vật đáy.',feed:'Rình mồi bất động trên đáy cứng, kè đá; săn đêm. Không đuổi xa – mồi phải sát miệng.',L:2,d:['0–0,5 m','0,5–1,5 m','sát đáy kè đá'],up:0,pres:2,light:'low',rain:0,wind:0,tide:'move',moon:'dark',prey:1},
  chem:{diet:'Cá nhỏ (cá đối, cá cơm), tôm, cua.',feed:'Săn phục kích ở chỗ dòng chảy đổi hướng: cửa cống, chân cầu, mép đước. Chờ nước chảy cuốn mồi qua rồi lao ra. Ăn mạnh lúc chạng vạng, đêm và đầu con nước lên/rút mạnh; nước đứng thì lặng. Áp suất giảm nhẹ trước khi đổi trời cá rất hăng.',L:1,d:['0–0,5 m (mặt – popper)','0,5–2 m (minnow lặn)','sát đáy 2–5 m (jig, mồi sống)'],up:1,pres:2,light:'low',rain:1,wind:1,tide:'move',moon:'any',prey:1},
  doi:{diet:'Tảo, mùn bã hữu cơ, rêu.',feed:'Đi đàn, gặm rêu tảo trên bãi bùn, kè. Nước lớn tràn bãi là lúc vào ăn; cá rất nhát, cần phao nhạy, lưỡi nhỏ.',L:1,d:['0–0,5 m','0,5–1,5 m','1,5–3 m'],up:0,pres:1,light:'bright',rain:0,wind:0,tide:'flood',moon:'any'},
  dia:{diet:'Rong, rêu đá, tảo bám.',feed:'Gặm rong rêu quanh kè đá, bè nuôi. Ăn ban ngày, nhất là khi nước đứng đầu con lớn. Có gai độc ở vây – cầm cẩn thận.',L:1,d:['0–0,5 m','0,5–2 m (quanh đá)','2–4 m'],up:0,pres:1,light:'bright',rain:0,wind:-1,tide:'slack',moon:'any'},
  keo:{diet:'Tảo, mùn bã, động vật nhỏ trên bãi bùn.',feed:'Sống trong hang bãi bùn; khi nước ròng ra mép bãi kiếm ăn. Câu ban ngày, nước nông.',L:2,d:['0–0,3 m','0,3–0,8 m','sát đáy bùn'],up:0,pres:1,light:'any',rain:0,wind:0,tide:'ebb',moon:'any'},
  hong_lo:{diet:'Cá nhỏ, tôm, cua.',feed:'Ẩn sát rễ đước, kè đá; lao ra cực nhanh rồi kéo mồi về hang. Ăn mạnh chạng vạng, nước lên 2 giờ đầu.',L:2,d:['0–0,5 m','0,5–1,5 m','sát đáy cạnh chướng ngại'],up:1,pres:2,light:'low',rain:0,wind:0,tide:'flood',moon:'any',prey:1},
  cang:{diet:'Giáp xác nhỏ, giun, cá con.',feed:'Đi đàn ở cửa sông, bãi cát bùn; ăn khi nước chảy vừa, sáng sớm và chiều.',L:2,d:['0–0,5 m','0,5–1,5 m','sát đáy'],up:0,pres:1,light:'low',rain:0,wind:0,tide:'move',moon:'any'},
  du:{diet:'Tôm, giun biển, cá nhỏ.',feed:'Kiếm ăn sát đáy cát bùn ban đêm, phát ra tiếng "ụt ụt". Nước lớn về đêm vào gần bờ.',L:2,d:['0–1 m','1–2 m','sát đáy 2–6 m'],up:0,pres:1,light:'low',rain:0,wind:0,tide:'flood',moon:'dark'},
  mu:{diet:'Cá nhỏ, mực, tôm, cua.',feed:'Rình mồi ở hang đá, xác tàu; nuốt mồi rồi chui ngay vào hang. Ăn mạnh khi nước chảy vừa, lúc chạng vạng. Nước quá xiết hoặc quá đứng đều kém.',L:2,d:['1–3 m','3–10 m','sát đáy rạn 10–40 m'],up:0,pres:2,light:'low',rain:0,wind:0,tide:'move',moon:'any',prey:1},
  hong:{diet:'Cá nhỏ, mực, giáp xác.',feed:'Đi đàn quanh gò rạn sâu, lên ăn mạnh ban đêm và lúc chạng vạng.',L:2,d:['5–15 m','15–30 m','sát đáy 30–60 m'],up:1,pres:1,light:'low',rain:0,wind:0,tide:'move',moon:'dark',prey:1},
  thu:{diet:'Cá cơm, cá trích, cá chuồn, mực.',feed:'Săn đàn tốc độ cao ở tầng mặt – tầng giữa, bám theo đàn cá mồi. Mạnh nhất bình minh, hoàng hôn, nước chảy.',L:1,d:['0–3 m (mặt)','3–15 m','15–40 m'],up:1,pres:1,light:'low',rain:0,wind:1,tide:'move',moon:'any',prey:1},
  ngu:{diet:'Cá cơm, cá trích, mực.',feed:'Săn đàn, sủi tăm đuổi cá mồi trên mặt – dấu hiệu là chim biển lặn. Ăn mạnh sáng sớm, chiều.',L:0,d:['0–3 m (sủi mặt)','3–20 m','20–60 m'],up:1,pres:1,light:'low',rain:0,wind:0,tide:'move',moon:'any',prey:1},
  be:{diet:'Cá nhỏ, mực, cua.',feed:'Thợ săn hung dữ ở mũi đá, nơi sóng vỗ, dòng chảy mạnh tạo bọt. Ăn mạnh khi nước chảy mạnh, bình minh – hoàng hôn; tấn công mồi mặt (popper) rất mãnh liệt.',L:0,d:['0–1 m (mặt – popper)','1–10 m','10–30 m'],up:1,pres:1,light:'low',rain:0,wind:1,tide:'move',moon:'any',prey:1},
  nhong:{diet:'Cá nhỏ.',feed:'Rình mồi ven rạn nước trong, lao ra bằng tốc độ cao. Ăn ban ngày, ưa mồi bóng sáng chạy nhanh.',L:0,d:['0–2 m','2–8 m','8–20 m'],up:0,pres:1,light:'bright',rain:-1,wind:0,tide:'move',moon:'any',prey:1},
  song:{diet:'Sinh vật phù du, tép nhỏ.',feed:'Đi đàn, bị ánh đèn hút vào ban đêm. Trăng tối, đèn càng hiệu quả.',L:1,d:['0–2 m (dưới đèn)','2–8 m','8–20 m'],up:1,pres:1,light:'low',rain:0,wind:-1,tide:'any',moon:'dark'},
  muc:{diet:'Tôm, cá nhỏ.',feed:'Săn đêm, bị ánh sáng thu hút; ôm mồi bằng xúc tu. Trăng tối câu đèn tốt nhất; trăng sáng mực tản rộng. Nước trong, sóng êm, nước chảy nhẹ là lý tưởng.',L:1,d:['0–3 m (dưới đèn)','3–10 m','gần đáy 10–30 m'],up:1,pres:1,light:'low',rain:-1,wind:-1,tide:'move',moon:'dark',prey:1}
};
