// Tin ô nhiễm & khớp vùng nước (23/11/2026 – đối chiếu dữ liệu ô nhiễm trên mạng với Con Nước):
// 1) job tin (tools/stocking_rss.js): trích nơi, tỉnh, lọc tin – không mạng
// 2) app: khoá tra tin theo tên (tên ngắn: sông Lam, kênh Bắc), khớp nguyên từ, khoảng cách hồ lớn
// 3) mô hình: kênh/rạch OSM gắn waterway=river được xét như kênh (không Q 40 của sông)
const fs=require('fs'),vm=require('vm'),path=require('path');const {load,check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..');
// ---- 1) job tin: chạy phần đầu tools/stocking_rss.js (tới phần toạ độ) trong ngữ cảnh riêng
const src=fs.readFileSync(ROOT+'/tools/stocking_rss.js','utf8');const J={require,process:{env:{TOPIC:'onhiem'}},console,__dirname:ROOT+'/tools'};vm.createContext(J);
vm.runInContext(src.slice(0,src.indexOf('// ---- toạ độ ----'))+';this.placesIn=placesIn;this.provIn=provIn;this.RELEVANT=RELEVANT;this.ent=ent;',J);
const names=t=>J.placesIn(t).map(p=>p.name);
check('giải mã thực thể HTML trong tiêu đề',J.ent('Nước đen ng&ograve;m đổ ra vịnh Nha Phu đến từ đ&acirc;u?')==='Nước đen ngòm đổ ra vịnh Nha Phu đến từ đâu?');
check('"rạch Xuy&ecirc;n Tâm" → rạch Xuyên Tâm',names('“hồi sinh” rạch Xuy&ecirc;n Tâm').join()==='rạch Xuyên Tâm',names('“hồi sinh” rạch Xuy&ecirc;n Tâm').join());
check('"TP Hồ Ch&iacute; Minh" không thành "hồ Ch"',!names('TP Hồ Ch&iacute; Minh cải tạo kênh rạch').length);
check('"phá" động từ không thành tên phá; phá Tam Giang vẫn nhận',!names('nhà ven kênh bị phá Dỡ, khám phá Món ngon').length&&names('ô nhiễm phá Tam Giang').join()==='phá Tam Giang');
check('hồ trong công viên → "hồ công viên Nghĩa Đô" (không thành "hồ Công")',names('Cá chết nổi trắng hồ Công viên Nghĩa Đô, Hà Nội').join()==='hồ công viên Nghĩa Đô');
check('bỏ chữ thừa cuối tên (TPHCM, Video) và tên bắt đầu bằng TPHCM',names('Rạch Cầu Cụt TPHCM Video').join()==='rạch Cầu Cụt'&&!names('rạch TPHCM Video').length);
check('hồ CV1 giữ chữ số; sông Hồng không dính "5 Trao Quyết"',names('cá chết tại hồ CV1 sau mưa').join()==='hồ CV1'&&names('sông Hồng 5 Trao Quyết').join()==='sông Hồng');
check('tỉnh: "TP HCM", "TPHCM" → TP.HCM',J.provIn('Rạch ô nhiễm ở trung tâm TP HCM sẽ thay đổi thế nào?','','')==='TP.HCM'&&J.provIn('Rạch Cầu Cụt TPHCM','','')==='TP.HCM');
check('tỉnh cũ / thành phố → tỉnh mới (Tuy Hòa → Đắk Lắk, Thái Bình → Hưng Yên, Cầu Giấy → Hà Nội)',J.provIn('Cá chết trắng hồ điều hòa ở Tuy Hòa','','')==='Đắk Lắk'&&J.provIn('Cá chết ở Thái Bình','','')==='Hưng Yên'&&J.provIn('Cá chết hồ điều hòa ở Cầu Giấy','','')==='Hà Nội');
check('tỉnh nhắc 1–2 lần ở menu/chân trang không được chọn',J.provIn('Cá chết hàng loạt ở hồ','tin mới Hà Nội … liên hệ tòa soạn Hà Nội','')==='');
check('lọc tin: "cá nuôi chết", "cá lồng bè chết" được nhận',J.RELEVANT('Đắk Lắk làm rõ nguyên nhân cá nuôi chết hàng loạt tại vịnh Vũng Rô')&&J.RELEVANT('Hơn 2,6 tấn cá lồng bè chết bất thường ở Nghệ An'));
check('lọc tin: tin nước ngoài bị bỏ',!J.RELEVANT('Cá chết hàng loạt tại Hàn Quốc do nhiệt độ nước biển tăng cao')&&J.RELEVANT('Cá chết hồ Mỹ Đình, Hà Nội'));
// ---- 2), 3) engine
(async()=>{const E=load();const js=E.js;
  const q=n=>js(`polQ(${JSON.stringify(n)})`);
  check('khoá tên ngắn kèm loại: Sông Lam → "song lam", Kênh Bắc → "kenh bac"',q('Sông Lam')==='song lam'&&q('Kênh Bắc')==='kenh bac',q('Sông Lam')+' / '+q('Kênh Bắc'));
  check('khoá tên dài giữ tên lõi; chỉ có loại → rỗng',q('Hồ Trị An')==='tri an'&&q('Sông')===''&&q('')==='');
  check('khớp nguyên từ: "song ma" không khớp "sông Mai", "song lam" không khớp "Lâm Đồng"',js(`polHas('Cá chết bất thường trên sông Lam','song lam')&&!polHas('Cá chết trên sông Mai','song ma')&&!polHas('Lâm Đồng','song lam')`));
  check('hồ/đầm/vịnh lớn: tin trùng tên cách tới 30 km; kênh: 8 km',js(`polFar('Hồ Trị An',{})===30&&polFar('Kênh Đôi',{place_text:'kênh Đôi'})===8`));
  js(`WQ.pol={events:[{id:'x1',kind:['cá chết'],date:'2026-06-01',title:'Nguyên nhân 250 tấn cá chết hàng loạt trên hồ Trị An',place_text:'hồ Trị An',place:{lat:11.12,lon:107.05}},
    {id:'x2',kind:['cá chết'],date:'2026-07-08',title:'Tìm nguyên nhân cá chết bất thường trên sông Lam',place_text:'sông Lam'},
    {id:'x3',kind:['xả thải'],date:'2026-08-11',title:'22 công trình xả nước ô nhiễm vào kênh Bắc Hưng Hải',place_text:'kênh Bắc Hưng Hải'}]}`);
  const ids=(la,lo,n)=>js(`polFor(${la},${lo},${JSON.stringify(n)}).map(e=>e.id).join()`);
  check('hồ Trị An: tin có toạ độ cách ~12 km vẫn hiện',ids(11.18,107.15,'Hồ Trị An')==='x1',ids(11.18,107.15,'Hồ Trị An'));
  check('sông Lam: tin trùng tên hiện (trước: tên < 4 ký tự bị bỏ)',ids(18.90,105.30,'Sông Lam')==='x2');
  check('kênh Bắc (Vinh) không khớp nhầm tin "kênh Bắc Hưng Hải"',ids(18.69,105.68,'Kênh Bắc')==='',ids(18.69,105.68,'Kênh Bắc'));
  // tin có toạ độ ngay đoạn kênh nhưng chưa có trong lượt tính sẵn → vẫn vào "có nên ăn"
  js(`WQ.pol.events.push({id:'x4',kind:['xả thải'],date:'2026-11-11',title:'Rạch Văn Thánh ô nhiễm',place_text:'rạch Văn Thánh',place:{lat:10.7970,lon:106.7133}})`);
  check('flowNews: tin có toạ độ ≤ 1 km được tính khi dùng kết quả tính sẵn',js(`flowNews({fa:{here:[],found:[]},tidal:true},10.7972,106.7130,'Rạch Văn Thánh').some(e=>e.id==='x4')`));
  const cls=t=>js(`wqCls(${JSON.stringify(t)}).n`);
  check('kênh/rạch gắn waterway=river → xét như kênh',cls({waterway:'river',name:'Rạch Xuyên Tâm'})!=='sông'&&cls({waterway:'river',name:'Kênh Chín Tế'})==='kênh'&&cls({waterway:'river',name:'Sông Sài Gòn'})==='sông',cls({waterway:'river',name:'Rạch Xuyên Tâm'}));
  check('job vùng ô nhiễm dùng cùng wqWw',/CLI\[wqWw\(tg\)\]/.test(fs.readFileSync(ROOT+'/tools/pollution_zones_build.js','utf8')));
  check('CSDL: hàm pollution_for khớp nguyên từ và loại vùng nước tên dài hơn',/title_fold ~ k\.re/.test(fs.readFileSync(ROOT+'/supabase/migrations/20261123100000_tin_o_nhiem_khop_ten.sql','utf8')));
  process.exit(summary()?1:0)})();
