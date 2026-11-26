// M2 – ĐỊNH VỊ TIN đo trên 100 tin gắn nhãn tay (tests/fixtures/geo_labels.json), Nominatim đã lưu (tests/fixtures/geo_nominatim.json) – không cần mạng.
// Đo lại với Nominatim thật: GEO_NET=1 node tools/geo_eval.js. Mốc 26/11/2026: trước sửa 13,2% → sau 76,3%, tự nhận sai 0, báo động giả 0.
const {check,summary}=require('./harness');const E=require('../src/entity.js'),G=require('../server/intel/geocode'),{evaluate}=require('../tools/geo_eval.js'),{memDb}=require('../server/intel/db');
(async()=>{
  console.log('— trích tên nơi (src/entity.js)');
  const W=t=>E.entWaterMentions(t).map(x=>x.text),A=t=>E.entAreaMentions(t).map(x=>x.text);
  check('"Vĩnh Long" không phải "vịnh Long"; "vùng biển" không phải "vũng"; "TP Hồ Chí Minh" không phải hồ',
    !W('Vĩnh Long: Ô nhiễm nặng').length&&W('Vĩnh Long: Ô nhiễm nặng kênh Chín Tế').join()==='kênh Chín Tế'&&!W('vùng biển Quảng Trị').length&&!W('TP Hồ Chí Minh quyết liệt').length);
  check('hồ (điều hoà) công viên X → hồ trong công viên X',W('Cá chết nổi trắng hồ điều hòa công viên Kỳ Bá, Hưng Yên').join()==='hồ công viên Kỳ Bá'&&W('Hồ Công viên Nghĩa Đô: Cá chết').join()==='hồ công viên Nghĩa Đô');
  check('hồ chứa Nhà máy Thủy điện X → hồ thủy điện X',W('cá chết tại hồ chứa Nhà máy Thủy điện Cẩm Thủy 1').join()==='hồ thủy điện Cẩm Thủy 1');
  check('vẫn giữ: sông Công (tên 1 âm tiết), Kênh Bắc, hồ điều hòa Hồ Sơn',W('Cá chết nổi trắng sông Công').join()==='sông Công'&&W('ngầm hóa Kênh Bắc sau').join()==='Kênh Bắc'&&W('tại hồ điều hòa Hồ Sơn')[0]==='hồ điều hòa Hồ Sơn');
  check('khu vực: xã / phường / vùng biển X; bỏ "biển Quảng Trị" (cả tỉnh – quá rộng)',A('UBND xã Đông Trạch, tỉnh Quảng Trị').join()==='xã Đông Trạch'&&A('cá chết tại vùng biển phường Vũng Áng, Thiên Cầm').join()==='vùng biển Vũng Áng'&&!A('dạt vào bờ biển Quảng Trị').length);
  console.log('— quy trình định vị (server/intel/geocode.js)');
  const fake=map=>async u=>{const q=decodeURIComponent(u.split('q=')[1]);return map[q]||[]};
  const r1=await G.candidatesFor({title:'Cá chết bờ biển xã Đông Trạch',province:'Quảng Trị'},{nominatim:fake({'xã Đông Trạch, Quảng Trị':[{name:'Xã Đông Trạch',display_name:'Xã Đông Trạch, Tỉnh Quảng Trị, Việt Nam',lat:'17.6',lon:'106.5',category:'boundary',type:'administrative',osm_type:'relation',osm_id:1}]})});
  check('chỉ có khu vực → ứng viên điểm ≤ 0,6, LUÔN chờ duyệt, ghi "chưa rõ vùng nước"',r1.decision.status==='review'&&r1.cands[0].score<=.6&&/chưa rõ vùng nước/.test(r1.cands[0].label),JSON.stringify(r1.decision));
  const r2=await G.candidatesFor({title:'Kênh Chín Tế đen kịt',province:'Vĩnh Long'},{nominatim:fake({'kênh Chín Tế, Vĩnh Long':[{name:'Kênh Chín Tế',display_name:'Kênh Chín Tế, Phường Sơn Đông, Tỉnh Vĩnh Long',lat:'10.2',lon:'106.3',category:'highway',type:'residential',osm_type:'way',osm_id:2}]})});
  check('OSM chỉ có đường phố cùng tên kênh → ứng viên "đường ven kênh", chờ duyệt',r2.decision.status==='review'&&/đường ven kênh/.test(r2.cands[0].label));
  const r3=await G.candidatesFor({title:'Cá chết ở hồ Kỳ Bá',province:'Hưng Yên'},{nominatim:fake({'hồ Kỳ Bá, Hưng Yên':[{name:'Hồ Kỳ Bá',display_name:'Hồ Kỳ Bá, Phường Trần Lãm, Tỉnh Thái Bình',lat:'20.4',lon:'106.3',category:'natural',type:'water',osm_type:'way',osm_id:3}]})});
  check('Nominatim còn ghi tỉnh CŨ (Thái Bình) → vẫn tính đúng tỉnh mới (Hưng Yên)',r3.cands[0].why.includes('đúng tỉnh'),JSON.stringify(r3.cands[0].why));
  let calls=0;const flaky=G.politeNominatim(async()=>{if(++calls<3)throw new Error('Nominatim 429');return[{ok:1}]},{minMs:1,retries:3});
  check('Nominatim bị giới hạn lượt → thử lại có giãn cách, không coi là "không có"',(await flaky('u')).length===1&&calls===3);
  const db=memDb({event_documents:[{event_id:'e1',document_id:'d1'}],documents:[{id:'d1',excerpt:'… cá chết nổi trắng trên sông Trà Khúc đoạn qua phường …'}]});
  const r4=await G.candidatesFor({title:'Cá chết hàng loạt, dân lo lắng',province:'Quảng Ngãi',excerpt:await G.excerptOf(db,'e1')},{nominatim:fake({})});
  check('tiêu đề không có tên nơi → tìm trong đoạn trích thân bài (documents.excerpt)',r4.mentions.length===1&&r4.mentions[0].core==='tra khuc');
  const edb=memDb({events:[{id:'a',title:'x',loc_status:'none',loc_confidence:null}]});await G.geocodeEvents(edb,(await edb.get('events',{})),{nominatim:fake({}),sleepMs:0});
  check('tin đã thử mà không ra → đánh dấu loc_confidence 0 (lượt sau ưu tiên tin chưa thử)',(await edb.get('events',{id:'a'}))[0].loc_confidence===0);
  const bdb=memDb({events:[{id:'b',title:'Cá chết trên sông Trà Khúc',province:'Quảng Ngãi',loc_status:'none',loc_confidence:null}]});
  const bst=await G.geocodeEvents(bdb,(await bdb.get('events',{})),{nominatim:async()=>{throw new Error('Nominatim 403')},sleepMs:0});
  check('Nominatim chặn / lỗi → đếm riêng "loi_nominatim", KHÔNG đánh dấu đã thử (lượt sau thử lại)',bst.loi_nominatim===1&&(await bdb.get('events',{id:'b'}))[0].loc_confidence===null,JSON.stringify(bst));
  check('khu vực: bỏ "biển Quảng Trị Cơ…", "xã Đông Trạch. Theo" → "xã Đông Trạch"',!A('bờ biển Quảng Trị Cơ quan').length&&A('xã Đông Trạch. Theo UBND').join()==='xã Đông Trạch');
  const rdb=memDb({events:[{id:'r1',title:'Cá chết trên sông Hiếu ở Quảng Trị',province:'Quảng Trị',loc_status:'review'},{id:'r2',title:'Tin chung chung',province:'Quảng Trị',loc_status:'review'}],
    event_locations:[{id:1,event_id:'r1',lat:1,lon:1,label:'cũ',status:'candidate'},{id:2,event_id:'r2',lat:2,lon:2,label:'cũ 2',status:'candidate'}]});
  const hieu={'sông Hiếu, Quảng Trị':[{name:'Sông Hiếu',display_name:'Sông Hiếu, Tỉnh Quảng Trị, Việt Nam',lat:'16.8',lon:'107',category:'waterway',type:'river',osm_type:'way',osm_id:9}]};
  const rst=await G.geocodeEvents(rdb,(await rdb.get('events',{})),{nominatim:fake(hieu),sleepMs:0});
  const e1=(await rdb.get('events',{id:'r1'}))[0],l1=await rdb.get('event_locations',{event_id:'r1'}),l2=await rdb.get('event_locations',{event_id:'r2'});
  check('tin CHỜ DUYỆT tính lại bằng quy tắc mới: ra kết quả → thay ứng viên cũ (tự nhận); không ra → giữ ứng viên cũ',
    e1.loc_status==='auto'&&!l1.some(x=>x.label==='cũ')&&l2.length===1&&l2[0].label==='cũ 2'&&rst.tinh_lai===1&&rst.giu_cu===1,JSON.stringify(rst));
  const job=require('fs').readFileSync(require('path').join(__dirname,'..','tools','intel_sync.js'),'utf8');
  check('job: --retry lấy cả tin chờ duyệt chưa ai duyệt',/\{loc_status:'review'\},\{loc_status:'none',loc_confidence:0\}/.test(job));
  console.log('— bộ 100 tin gắn nhãn tay');
  const {m}=await evaluate({net:false});
  check('định vị được ≥ 70% tin có tên nơi (tự nhận đúng + chờ duyệt có ứng viên đúng)',m.ti_le_dinh_vi>=.7,`${(m.ti_le_dinh_vi*100).toFixed(1)}% (${m.tu_nhan_dung} tự nhận + ${m.cho_duyet_co_ung_vien_dung} chờ duyệt / ${m.dinh_vi_duoc}); không ra ${m.khong_ra}`);
  check('tự nhận nhầm < 5%',m.ti_le_nham<.05,`${m.tu_nhan_sai}/${m.tu_nhan_dung+m.tu_nhan_sai}`);
  check('không tự gán vị trí cho tin không có nơi cụ thể (báo động giả = 0)',m.bao_dong_gia===0);
  summary()})().catch(e=>{console.error(e);process.exit(1)});
