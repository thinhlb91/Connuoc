// ================= ỐNG KÍNH: DỮ LIỆU DÙNG CHUNG (web, máy chủ, test) =================
// Dữ liệu riêng của tính năng camera (không nằm trong app_data.ref để khỏi phải cập nhật CSDL khi đổi):
//  • LENS_SAFE  – cá độc / gai độc / loài bảo tồn: quy tắc cảnh báo CỐ ĐỊNH, không để AI quyết
//  • LENS_FEATS – vật thể nhìn thấy trên ảnh mặt nước (máy chủ dò bằng Florence-2) → kiểu sinh cảnh, loài hợp, cách câu
//  • LENS_SHAPE – dáng thân để ước cân nặng từ chiều dài (W = a·L^b, hệ số trung bình kiểu FishBase, sai số ±30%)
//  • LENS_REF   – vật so cỡ khi đo cá
//  • LENS_RIG   – tốc độ nước → khối lượng chì / phao
// @engine (không dùng DOM)

// level: 'deadly' (không ăn – có thể chết người) · 'venom' (gai/ngòi độc – cầm cẩn thận, ăn được nếu làm đúng) · 'protected' (loài quý hiếm – thả lại)
// key: khoá FISH (nếu có); sci: tiền tố tên khoa học (giống/họ) để khớp kết quả AI trả về
const LENS_SAFE=[
  {key:'noc',level:'deadly',n:'Cá nóc',sci:['Tetraodontidae','Tetraodon','Takifugu','Lagocephalus','Arothron','Canthigaster','Pao','Dichotomyctere','Chelonodontops','Auriglobus','Chelonodon','Diodontidae','Diodon'],
    msg:'Có thể là cá nóc. Độc tố tetrodotoxin không mất khi nấu chín và có thể gây tử vong.',
    todo:['Thả lại hoặc bỏ đi, không cho người khác.','Cầm bằng khăn, tránh gai và đừng làm vỡ nội tạng.','Nếu đã ăn và thấy tê môi, tê lưỡi, khó thở: gọi 115 ngay.']},
  {key:'maoech',level:'venom',n:'Cá mao ếch',sci:['Allenbatrachus','Batrachomoeus','Halophryne','Batrachoididae'],msg:'Gai vây lưng và nắp mang có độc, đâm vào rất đau và sưng.',todo:['Dùng kìm gỡ lưỡi, không cầm tay không.','Bị đâm: ngâm vết thương nước nóng (~45 °C) 30–90 phút rồi đi khám.']},
  {key:'ngat',level:'venom',n:'Cá ngát',sci:['Plotosus','Plotosidae'],msg:'Ngạnh vây lưng và vây ngực có độc, gây đau buốt kéo dài.',todo:['Dùng khăn giữ đầu cá, cắt bỏ ngạnh trước khi làm cá.','Bị đâm: ngâm nước nóng ~45 °C, đi khám nếu sưng lan.']},
  {key:'dia',level:'venom',n:'Cá dìa',sci:['Siganus','Siganidae'],msg:'Các gai vây có độc nhẹ, đâm vào đau nhức vài giờ.',todo:['Cầm bằng khăn, cắt gai trước khi làm cá.']},
  {key:'nau',level:'venom',n:'Cá nâu',sci:['Scatophagus','Scatophagidae'],msg:'Gai vây lưng và vây hậu môn có độc nhẹ.',todo:['Cầm bằng khăn, cắt gai trước khi làm cá.']},
  {key:'duoi',level:'venom',n:'Cá đuối',sci:['Dasyatidae','Hemitrygon','Pateobatis','Himantura','Neotrygon','Dasyatis','Maculabatis','Telatrygon','Myliobatidae'],msg:'Ngòi ở đuôi có độc, có thể gây vết thương sâu.',todo:['Tránh xa đuôi, cắt ngòi bằng kìm dài.','Bị đâm: ngâm nước nóng, đến cơ sở y tế ngay.']},
  {key:'uc',level:'venom',n:'Cá úc',sci:['Ariidae','Arius','Netuma','Osteogeneiosus','Plicofollis'],msg:'Ngạnh vây lưng và vây ngực sắc, có độc nhẹ.',todo:['Giữ cá bằng khăn, tránh ngạnh.']},
  {key:null,level:'deadly',n:'Cá mặt quỷ',sci:['Synanceia','Synanceiidae','Inimicus'],msg:'Một trong những loài cá có gai độc mạnh nhất, có thể nguy hiểm tính mạng.',todo:['Không chạm tay. Bị đâm: ngâm nước nóng, gọi 115.']},
  {key:null,level:'venom',n:'Cá mao tiên (sư tử)',sci:['Pterois','Dendrochirus'],msg:'Các gai vây dài có độc.',todo:['Không cầm tay không, cắt gai bằng kéo.']},
  // nhận diện mở rộng (mọi loài cá) báo được theo HỌ → cảnh báo theo họ, không cần đoán đúng loài
  {key:null,level:'venom',n:'Cá mù làn (cá bọ cạp)',sci:['Scorpaenidae','Tetrarogidae','Apistidae','Scorpaena','Scorpaenopsis','Sebastapistes'],msg:'Gai vây lưng, vây bụng và vây hậu môn có độc, đâm vào rất đau, sưng.',todo:['Không cầm tay không, dùng kìm và khăn.','Bị đâm: ngâm vết thương nước nóng (~45 °C) 30–90 phút, đến cơ sở y tế nếu đau nhiều.']},
  {key:null,level:'venom',n:'Cá sao',sci:['Uranoscopidae','Trachinidae'],msg:'Gai sau nắp mang và vây lưng có độc.',todo:['Cầm bằng khăn, tránh vùng nắp mang.']},
  {key:null,level:'venom',n:'Cá đuối có ngòi',sci:['Potamotrygonidae','Urotrygonidae','Urolophidae','Gymnuridae','Aetobatidae','Rhinopteridae'],msg:'Ngòi ở đuôi có độc, có thể gây vết thương sâu.',todo:['Tránh xa đuôi, cắt ngòi bằng kéo dài.','Bị đâm: ngâm nước nóng, đến cơ sở y tế.']},
  {key:null,level:'venom',n:'Cá thỏ biển (chimaera)',sci:['Chimaeridae','Callorhinchidae','Rhinochimaeridae'],msg:'Gai vây lưng có độc.',todo:['Cầm bằng khăn, tránh gai vây lưng.']},
  {key:'hosiam',level:'protected',n:'Cá hô',sci:['Catlocarpio'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam (cá tự nhiên). Nên thả lại nếu câu ở sông tự nhiên.',todo:['Chụp ảnh rồi thả nhẹ nhàng.']},
  {key:null,level:'protected',n:'Cá tra dầu',sci:['Pangasianodon gigas'],msg:'Loài cực kỳ nguy cấp, thuộc danh mục cấm khai thác.',todo:['Thả lại ngay.']},
  {key:null,level:'protected',n:'Cá trà sóc',sci:['Probarbus'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam.',todo:['Thả lại ngay.']},
  {key:null,level:'protected',n:'Cá mơn (cá rồng)',sci:['Scleropages'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam.',todo:['Thả lại ngay.']},
  {key:null,level:'protected',n:'Cá anh vũ',sci:['Semilabeo'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam.',todo:['Thả lại ngay.']},
];
// Tên tiếng Việt theo HỌ cá – nhận diện mở rộng (mọi loài cá, tầng 2) chắc nhất ở bậc họ. Họ không có ở đây → tên tiếng Anh + tên khoa học.
const LENS_FAM_VI={
  Pomacanthidae:'cá bướm gai (cá thiên thần biển)',Chaetodontidae:'cá bướm',Acanthuridae:'cá đuôi gai',Zanclidae:'cá thù lù',Pomacentridae:'cá thia (cá hề)',
  Labridae:'cá bàng chài, cá mó',Serranidae:'cá mú',Epinephelidae:'cá mú',Lutjanidae:'cá hồng',Carangidae:'cá khế, cá bè, cá nục',
  Scombridae:'cá thu, cá ngừ',Mugilidae:'cá đối',Sciaenidae:'cá đù',Haemulidae:'cá kẽm',Lethrinidae:'cá hè',Sparidae:'cá tráp',Nemipteridae:'cá lượng',
  Siganidae:'cá dìa',Gerreidae:'cá móm',Leiognathidae:'cá liệt',Terapontidae:'cá căng',Latidae:'cá chẽm',Ambassidae:'cá sơn',Sphyraenidae:'cá nhồng',
  Belonidae:'cá nhái',Hemiramphidae:'cá lìm kìm',Zenarchopteridae:'cá lìm kìm',Exocoetidae:'cá chuồn',Clupeidae:'cá trích',Engraulidae:'cá cơm',
  Chanidae:'cá măng sữa',Elopidae:'cá cháo',Megalopidae:'cá cháo lớn',Muraenidae:'cá lịch biển (cá chình moray)',Anguillidae:'cá chình',Ophichthidae:'cá nhệch',
  Synodontidae:'cá mối',Platycephalidae:'cá chai',Scorpaenidae:'cá mù làn (cá bọ cạp)',Synanceiidae:'cá mặt quỷ',Tetraodontidae:'cá nóc',Diodontidae:'cá nóc nhím',
  Ostraciidae:'cá nóc hòm',Balistidae:'cá bò gai',Monacanthidae:'cá bò da',Holocentridae:'cá sơn đá',Apogonidae:'cá sơn biển',Ephippidae:'cá chim dơi',
  Scatophagidae:'cá nâu',Stromateidae:'cá chim',Trichiuridae:'cá hố',Polynemidae:'cá chét',Mullidae:'cá phèn',Priacanthidae:'cá trác',Echeneidae:'cá ép',
  Coryphaenidae:'cá nục heo',Istiophoridae:'cá cờ',Xiphiidae:'cá kiếm',Rachycentridae:'cá bớp',Molidae:'cá mặt trăng',Antennariidae:'cá ếch',
  Batrachoididae:'cá mao ếch',Uranoscopidae:'cá sao',Fistulariidae:'cá lao',Syngnathidae:'cá ngựa, cá chìa vôi',
  Gobiidae:'cá bống',Oxudercidae:'cá bống, cá thòi lòi',Eleotridae:'cá bống',Butidae:'cá bống (cá bống tượng)',
  Cichlidae:'cá rô phi, cá hoàng đế',Anabantidae:'cá rô đồng',Osphronemidae:'cá sặc, cá tai tượng, cá xiêm',Channidae:'cá lóc',Pristolepididae:'cá rô biển',
  Toxotidae:'cá mang rổ',Cyprinidae:'cá chép',Xenocyprididae:'cá trắm, cá mè',Danionidae:'cá lòng tong',Cobitidae:'cá chạch',Nemacheilidae:'cá chạch suối',
  Siluridae:'cá nheo, cá leo',Clariidae:'cá trê',Pangasiidae:'cá tra, cá basa',Bagridae:'cá lăng',Sisoridae:'cá chiên',Ariidae:'cá úc',Plotosidae:'cá ngát',
  Loricariidae:'cá lau kiếng',Callichthyidae:'cá chuột',Characidae:'cá tetra',Serrasalmidae:'cá chim trắng nước ngọt, cá piranha',Poeciliidae:'cá bảy màu, cá kiếm',
  Adrianichthyidae:'cá sóc',Notopteridae:'cá thát lát',Osteoglossidae:'cá rồng',Arapaimidae:'cá hải tượng',Mastacembelidae:'cá chạch sông',Synbranchidae:'cá lươn',
  Centrarchidae:'cá thái dương, cá vược Mỹ',Salmonidae:'cá hồi',Lepisosteidae:'cá láng',Polypteridae:'cá nhiều vây (cá khủng long)',Ictaluridae:'cá nheo Mỹ',
  Dasyatidae:'cá đuối bồng',Myliobatidae:'cá đuối ó',Aetobatidae:'cá đuối ó',Potamotrygonidae:'cá đuối nước ngọt',Torpedinidae:'cá đuối điện',Narcinidae:'cá đuối điện',
  Pristidae:'cá đao',Carcharhinidae:'cá mập',Sphyrnidae:'cá mập đầu búa',Hemiscylliidae:'cá nhám tre',Scyliorhinidae:'cá nhám mèo',Triakidae:'cá nhám',Squalidae:'cá nhám gai',
  Soleidae:'cá bơn (cá lưỡi bò)',Cynoglossidae:'cá lưỡi trâu',Paralichthyidae:'cá bơn',Bothidae:'cá bơn',Pleuronectidae:'cá bơn',Callionymidae:'cá đàn lia',Congridae:'cá chình biển',Dorosomatidae:'cá mòi',Triglidae:'cá chào mào',Rajidae:'cá đuối',Blenniidae:'cá mào gà',Acheilognathidae:'cá thè be',Pimelodidae:'cá da trơn Nam Mỹ (cá hồng vĩ)',Nandidae:'cá rô biển'};
const LENS_SAFE_NOTE='Danh sách loài quý hiếm theo Sách Đỏ Việt Nam và Nghị định 26/2019/NĐ-CP – kết quả tham khảo, hãy kiểm tra quy định hiện hành.';

// Vật thể máy chủ dò trên ảnh (q = từ khoá tiếng Anh gửi Florence-2). w: độ hợp làm chỗ thả mồi (0–1).
// sp: loài hay ở sinh cảnh này (khoá FISH) – app chỉ giữ loài có trong danh sách tại chỗ (engine) khi có.
// risk: vật thể nguy cơ (không làm chỗ thả mồi, chỉ cảnh báo); float: vật NỔI trên mặt nước (che mất mặt nước nên không xét "chạm nước")
const LENS_FEATS={
  luc_binh:{n:'Mép lục bình',float:1,q:'water hyacinth',syn:['hyacinth'],w:1,lay:0,sp:['loc','bong','rodong','sacran','tre','rophi','luon','chach'],why:'thảm lục bình tạo bóng râm, cá săn mồi rình dưới mép',tip:'Thả sát mép bèo, mồi nhái giả hoặc nhái sống, giật nhẹ.'},
  beo:{n:'Mép bèo, cỏ nước',float:1,q:'floating aquatic plants',syn:['floating leaves','leaves floating','floating plant','aquatic plant','water plant','duckweed','lily','lotus','algae mat','weeds'],w:.9,lay:0,sp:['loc','rodong','sacran','rophi','diec','tre','luon'],why:'cây cỏ trên mặt nước che nắng và có nhiều mồi nhỏ',tip:'Câu phao sát mép cỏ, mồi trùn hoặc cám tanh.'},
  co_bo:{n:'Cỏ, sậy sát bờ',q:'reeds',syn:['reed','tall grass','grass','rushes','cattail'],w:.8,lay:1,sp:['loc','rodong','sacran','diec','rophi','keo','bongtuong'],why:'bờ cỏ sậy là nơi cá nhỏ trú, kéo theo cá săn mồi',tip:'Thả dọc bờ cỏ, đổi chỗ sau 15 phút nếu không có cá.'},
  cay_nga:{n:'Cây ngã xuống nước',q:'fallen tree in water',syn:['fallen tree','log','fallen branch','branch in the water','dead tree','trunk'],w:1,lay:2,sp:['tre','bongtuong','lang','loc','chem','hong_lo','chot','caho'],why:'cành cây ngập nước là nơi cá trú ẩn và rình mồi',tip:'Câu đáy sát gốc, dùng thẻo cứng, chấp nhận mất lưỡi.'},
  goc_cay:{n:'Gốc cây, cọc ngập',q:'tree stump',syn:['stump','wooden post','pole','stake'],w:.9,lay:2,sp:['tre','bongtuong','lang','chot','hong_lo','mu','caho'],why:'gốc cọc ngập nước giữ cá ở lại',tip:'Câu đáy hoặc câu tay sát gốc.'},
  re_ban:{n:'Rễ bần, rễ đước',q:'mangrove roots',syn:['mangrove','roots','aerial root'],w:1,lay:1,sp:['chem','hong_lo','keo','mu','cang','ngat','thoiloi','mangro'],why:'rễ cây ngập mặn là nơi cá lợ ẩn nấp và kiếm ăn khi nước lên',tip:'Câu khi nước lớn đầu con, thả mồi tôm sống sát rễ.'},
  cay_ven:{n:'Cây rủ bóng mặt nước',q:'tree branches over water',syn:['overhanging','trees along','tree branches','bushes'],w:.7,lay:0,sp:['mangro','loc','he','mevinh','rophi'],why:'tán cây che nắng, côn trùng rơi xuống làm mồi',tip:'Câu phao tầng mặt dưới tán cây.'},
  tru_cau:{n:'Trụ cầu',q:'bridge pillar',syn:['bridge','pillar','pier column'],w:.9,lay:2,sp:['chem','tra','lang','chot','mu','hong_lo','du','tre'],why:'nước xoáy quanh trụ cầu gom mồi, cá lớn hay đứng sau trụ',tip:'Thả phía khuất dòng sau trụ, câu đáy chì nặng hơn bình thường.'},
  ben:{n:'Bến, cầu tàu',q:'pier',syn:['pier','dock','jetty','wharf','platform'],w:.7,lay:1,sp:['rophi','tra','chem','doi','du','cang','dia'],why:'bóng râm dưới bến và thức ăn thừa thu hút cá',tip:'Câu tay hoặc câu phao sát chân bến.'},
  ke_da:{n:'Kè đá',q:'rock embankment',syn:['embankment','retaining wall','concrete wall','stone wall','seawall'],w:.8,lay:2,sp:['mu','chem','hong_lo','dia','cang','tre','bongtuong'],why:'khe đá là nơi cá ăn rong rêu và cá săn mồi trú',tip:'Câu đáy sát chân kè, mồi tôm hoặc sò.'},
  da:{n:'Đá lớn ven nước',q:'rocks',syn:['rock','stone','boulder'],w:.6,lay:2,sp:['mu','dia','tre','bongtuong','romo'],why:'đá tạo khe trú cho cá',tip:'Câu sát chân đá.'},
  be_ca:{n:'Bè cá, lồng nuôi',float:1,q:'fish cage',syn:['cage','floating house','raft','fish farm'],w:.8,lay:1,sp:['rophi','dieuhong','tra','chem','me','he'],why:'thức ăn rơi từ bè nuôi gom cá tự nhiên',tip:'Câu cách bè vài mét (không câu trong khu nuôi của người khác).'},
  thuyen:{n:'Ghe, thuyền neo',float:1,q:'boat',syn:['boat','canoe','ship','sampan'],w:.4,lay:1,sp:['rophi','tra','he','doi'],why:'bóng ghe neo tạo chỗ râm',tip:'Câu phao cạnh mạn ghe neo (xin phép chủ ghe).'},
  // rác nổi: DẤU HIỆU Ô NHIỄM, không phải chỗ câu (trước 24/11/2026 xếp "Hợp – gom mồi" → khuyên câu ngay trong kênh đen đầy rác)
  rac_noi:{n:'Rác nổi gom thành mảng',float:1,q:'floating debris',syn:['trash','garbage','debris','plastic','litter','foam'],risk:1,w:0,sp:[],why:'rác gom lại là dấu hiệu nước tù, ô nhiễm',tip:'Tránh câu sát mảng rác; cá câu ở khúc nhiều rác nên thả, không giữ ăn.'},
  // nguy cơ (không thả mồi)
  cong:{n:'Cống, ống xả',q:'drain pipe outlet',syn:['pipe','drain','sewer','outlet','culvert','sluice'],risk:1,w:0,sp:['rophi','tre','tra'],why:'cống có thể xả nước thải',tip:'Cá quanh cống có thể nhiễm bẩn – không nên giữ cá ăn, sau mưa lớn nên câu xa cống.'},
  vang_dau:{n:'Váng dầu, bọt bẩn',float:1,q:'oil slick',syn:['oil slick','oil sheen','oily','scum','slick'],risk:1,w:0,sp:[],why:'dấu hiệu ô nhiễm mặt nước',tip:'Nước có dấu hiệu ô nhiễm, nên đổi chỗ.'},
};
// nhãn gửi máy chủ: q = cụm từ dò vật thể; syn = từ khoá trong câu mô tả ảnh – máy chủ chỉ dò vật thể khi câu mô tả có nhắc tới
// (Florence-2 dò theo cụm từ hay "thấy" cả vật không có – kiểm tra chéo bằng câu mô tả để tránh bịa)
// ---- GIÁM KHẢO Qwen3-VL (/judge, server/vision/service.py JUDGE_*): khoá dấu hiệu ô nhiễm → tên, trọng số, độ "hôi" ----
// w: điểm cộng vào mức ô nhiễm (≥ 6 rất nặng, ≥ 4 nặng, ≥ 2 vừa, ≥ 1 nhẹ – lensPollution); smell: dấu hiệu phân huỷ yếm khí (mùi hôi)
const LENS_JUDGE_SIGNS={
  black_water:{n:'Nước sát bờ đen sẫm, không thấy đáy',w:2,smell:2},
  sludge:{n:'Váng bùn xám/đen nổi thành mảng',w:2,smell:2},
  trash_dense:{n:'Rác (nhựa, xốp, túi) rải khắp mặt nước',w:2,smell:0},
  trash_some:{n:'Có rác nổi rải rác',w:1,smell:0},
  foam:{n:'Bọt bẩn trên mặt nước',w:1,smell:1},
  oil:{n:'Váng dầu óng ánh',w:2,smell:1},
  dead_fish:{n:'Có cá chết nổi',w:3,smell:2},
  algae_bloom:{n:'Tảo nở hoa (nước xanh đặc như sơn)',w:1,smell:1},
  outfall:{n:'Cống / ống xả đổ thẳng vào',w:1,smell:1},
  bank_trash:{n:'Rác đổ dọc bờ',w:1,smell:0},
  clip:{n:'Ảnh rất giống kênh ô nhiễm (so ảnh mẫu)',w:1,smell:0},
  site:{n:'Dữ liệu nơi này: có tin xả thải / ô nhiễm',w:2,smell:0}};
// chỗ câu mô hình được phép khoanh (phải là khoá LENS_FEATS)
const LENS_JUDGE_SPOTS=['luc_binh','beo','co_bo','cay_nga','goc_cay','re_ban','cay_ven','tru_cau','ben','ke_da','da','be_ca','thuyen','cong'];
// màu nước sát bờ do mô hình nhìn (bỏ qua phản chiếu) → thẻ màu nước
const LENS_JUDGE_COLOR={
  black:{k:'den',n:'Nước đen sẫm',warn:2,d:'Nước sát bờ đen, không thấy đáy – dấu hiệu nước thải / thiếu ôxy, thường bốc mùi hôi.'},
  dark_grey:{k:'den',n:'Nước xám đen',warn:2,d:'Nước sát bờ xám đen, đục – thường là nước thải sinh hoạt pha loãng.'},
  grey:{k:'xam',n:'Nước xám đục',warn:1,d:'Nước đục xám – bùn lơ lửng sau mưa hoặc nước thải pha loãng.'},
  brown:{k:'phusa',n:'Nước đục phù sa',d:'Nước phù sa – cá ăn theo mùi nhiều hơn nhìn, nên dùng mồi tanh, mồi có mùi.'},
  green:{k:'xanh',n:'Nước xanh',d:'Nước xanh – nếu xanh đặc như sơn là tảo nở hoa, sáng sớm cá dễ thiếu ôxy.'},
  clear:{k:'trong',n:'Nước trong',d:'Nước trong – nên câu chỗ có bóng râm, dây nhỏ.'}};
// 5 mức ô nhiễm nhìn thấy (gộp ảnh + mô hình + dữ liệu nơi câu + người dùng báo) → lời khuyên CỤ THỂ
const LENS_POL_LV=[
  {n:'Không thấy dấu hiệu ô nhiễm',ic:'🟢',d:'Trên ảnh không thấy nước đen, váng bùn hay rác.',todo:['Ảnh không ngửi được mùi – nếu nước hôi, bấm "Nước đen, hôi" bên dưới.']},
  {n:'Ô nhiễm nhẹ',ic:'🟡',d:'Có ít dấu hiệu bẩn – có thể có nguồn thải gần đây.',todo:['Câu bình thường; nếu giữ cá ăn nên làm sạch kỹ, bỏ nội tạng.']},
  {n:'Ô nhiễm vừa',ic:'🟠',d:'Nước bẩn thấy rõ bằng mắt.',todo:['Hạn chế ăn cá câu ở đây: bỏ đầu, da, nội tạng; không ăn thường xuyên.','Rửa tay bằng xà phòng sau khi câu.']},
  {n:'Ô nhiễm nặng',ic:'🔴',d:'Nước ô nhiễm nặng – cá sống lâu trong nước này dễ tích vi khuẩn, kim loại nặng.',todo:['Không nên ăn cá câu ở đây – câu giải trí rồi thả.','Hạn chế chạm nước; rửa tay xà phòng ngay sau khi câu.']},
  {n:'Ô nhiễm rất nặng',ic:'🔴',d:'Như cống hở: nước đen, váng bùn và rác – mức tệ nhất app phân loại.',todo:['KHÔNG ăn cá ở đây, kể cả nấu thật kỹ.','Đeo găng khi gỡ cá, không để nước dính vết xước; rửa tay xà phòng ngay.','Cá ở đây thường lờ đờ, ăn kém, hay nổi đầu lúc sáng sớm vì thiếu ôxy – nên tìm chỗ khác.']}];
const LENS_QUERIES=Object.entries(LENS_FEATS).map(([k,f])=>({k,q:f.q,syn:f.syn||[]}));

// a (g/cm^b), b – trung bình theo dáng thân; loài không có thì dùng 'thuong'
const LENS_SHAPE_AB={dai:[0.004,3.0],thuong:[0.012,3.0],cao:[0.025,3.0],luon:[0.0012,3.1],det:[0.013,3.0]};
const LENS_SHAPE={loc:'thuong',bong:'thuong',rophi:'cao',dieuhong:'cao',chep:'cao',diec:'cao',rodong:'cao',sacran:'cao',taituong:'cao',chimtrang:'cao',he:'cao',mevinh:'cao',nau:'cao',dia:'cao',chimdoi:'cao',chim:'cao',be:'cao',khe:'cao',trap:'cao',
  luon:'luon',chinh:'luon',lich:'luon',lac:'luon',chach:'luon',ho:'dai',nhoi:'dai',nhong:'dai',keo:'dai',thatlat:'det',thonbon:'det',duoi:'det',chai:'det',tre:'thuong',tra:'thuong',lang:'thuong',chem:'thuong',noc:'cao'};
// vật so cỡ: chiều dài thật (cm) giữa 2 chấm người dùng đặt
const LENS_REF={none:{n:'Không có',cm:0},lon:{n:'Lon 330 ml (chiều cao)',cm:12.2},the:{n:'Thẻ ATM (cạnh dài)',cm:8.56},batlua:{n:'Bật lửa (chiều dài)',cm:8.0},tay:{n:'Bàn tay người lớn (cổ tay → đầu ngón giữa)',cm:18.5},dien:{n:'Điện thoại cỡ 6,1" (cạnh dài)',cm:14.7}};

// tốc độ nước mặt (m/s) → mức + khối lượng chì câu đáy/lăng xê (g) + phao (g)
const LENS_RIG=[
  {max:.1,n:'Nước lặng',bottom:[5,10],float:[1,2],note:'Hợp câu phao, câu đài.'},
  {max:.3,n:'Chảy chậm',bottom:[10,20],float:[2,3],note:'Câu phao vẫn được, chỉnh phao chìm sâu hơn.'},
  {max:.6,n:'Chảy vừa',bottom:[20,40],float:[3,5],note:'Câu đáy chì dẹt bám tốt hơn chì tròn; câu phao thả trôi theo dòng.'},
  {max:1,n:'Chảy mạnh',bottom:[40,80],float:[5,8],note:'Nên câu đáy sát bờ, chỗ khuất dòng sau mỏm, trụ.'},
  {max:99,n:'Nước xiết',bottom:[80,150],float:null,note:'Khó câu. Chờ nước đứng con hoặc tìm chỗ nước quẩn.'},
];
// loài thích nước chảy / nước đứng (1: chảy, -1: lặng)
const LENS_CURRENT={tra:1,dua:1,lang:1,chot:1,chem:1,doi:1,linh:1,he:1,mevinh:1,chinh:1,hong_lo:1,du:1,cang:1,muonghoa:1,nguaxam:1,chay:1,ngao:1,
  rophi:-1,dieuhong:-1,loc:-1,bong:-1,rodong:-1,sacran:-1,diec:-1,chep:-1,tre:-1,taituong:-1,luon:-1,bongtuong:-1,chimtrang:-1};

// độ phổ biến (nhân vào xác suất trước khi chuẩn hoá) – theo kiểm định ảnh thật (tests/l7.test.js): loài câu phổ biến ngoài tự nhiên
// bị nhầm sang loài hiếm dáng giống (cá lóc → cá rồng, rô phi → cá hoàng đế). Không áp cho loài độc.
// Nhóm loài hay nhầm (giống nhau trên ảnh; l7: lăng→úc, hồng↔hồng lỗ, diêu hồng→rô phi, chình→lươn, sạo→căng, chép↔trắm…).
// Phân vân trong nhóm → app báo "nhóm – nhiều khả năng loài X" thay vì gọi đích danh một loài khác hẳn. safe: lời dặn chung cho cả nhóm.
const LENS_GROUPS={
  datron:{n:'Cá da trơn có râu',k:['tre','ngat','uc','lang','tra','chien','nganh','leo','chot'],
    safe:{level:'venom',n:'Cá da trơn có ngạnh',msg:'Cá trê, cá lăng, cá ngát, cá úc… đều có ngạnh vây lưng và vây ngực sắc; cá ngát, cá úc có nọc. Bị đâm rất đau, dễ nhiễm trùng.',
      todo:['Giữ cá bằng khăn, nắm sau ngạnh vây ngực.','Bị đâm: rửa sạch, ngâm nước nóng ~45 °C, sưng đỏ lan thì đi khám.']}},
  hochep:{n:'Cá họ chép',k:['chep','tram','tramden','troi','me','mevinh','he','ven']},
  lochuoi:{n:'Cá lóc',k:['loc','bong']},
  rophi:{n:'Cá rô phi / diêu hồng',k:['rophi','dieuhong']},
  hong:{n:'Cá hồng',k:['hong','hong_lo']},
  thandai:{n:'Lươn, chình',k:['luon','chinh']},
  sao:{n:'Cá sạo, cá căng',k:['sao','cang']}};
const LENS_GROUP_OF={};for(const [g,v] of Object.entries(LENS_GROUPS))for(const k of v.k)LENS_GROUP_OF[k]=g;
const LENS_PRIOR={loc:1.4,rophi:1.4,tre:1.4,rodong:1.3,chep:1.3,me:1.2,tram:1.2,sacran:1.2,tra:1.3,lang:1.2,bongtuong:1.2,diec:1.2,mevinh:1.2,he:1.1,thatlat:1.1,
  hoangde:.5,hongvi:.4,tam:.4,hoivan:.5,chimtrang:.8,hosiam:.4,'Scleropages':.3,'Probarbus':.3,'Semilabeo':.3,'Pangasianodon gigas':.3};
