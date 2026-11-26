// M2 – Định vị & nhận dạng thực thể (25/11/2026). Lỗi gốc: tin "200 tấn cá chết … hồ thuỷ điện lớn nhất TP.Đồng Nai" gán cho sông Đồng Nai;
// chỉ 15% tin có toạ độ. Kiểm: quy tắc tên vùng nước ↔ đơn vị hành chính (cả trong engine app), ứng viên + điểm tin cậy,
// tự nhận / chờ duyệt, duyệt tay có nhật ký, đưa toạ độ về bảng tin app.
const {load,check,summary}=require('./harness');
const E=require('../src/entity.js'),G=require('../server/intel/geocode'),{memDb}=require('../server/intel/db');
(async()=>{
  console.log('— quy tắc tên: vùng nước hay đơn vị hành chính');
  const DN='Sau mưa lớn, 200 tấn cá chết trắng bụng trên hồ thủy điện lớn nhất TP.Đồng Nai, người nuôi thiệt hại nặng';
  check('"TP.Đồng Nai" KHÔNG khớp sông Đồng Nai (lỗi 24/11/2026)',!E.entMatchWater(DN,'Sông Đồng Nai').ok,E.entMatchWater(DN,'Sông Đồng Nai').why);
  check('"sông Đồng Nai đoạn qua Biên Hòa" khớp',E.entMatchWater('Cá chết nổi trắng sông Đồng Nai đoạn qua Biên Hòa','Sông Đồng Nai').ok);
  check('tên tỉnh đứng trơ ("ô nhiễm ở Đồng Nai", "Cần Thơ: …") là hành chính',!E.entMatchWater('Ô nhiễm ở Đồng Nai','Sông Đồng Nai').ok&&!E.entMatchWater('Cần Thơ: cá chết hàng loạt','Sông Cần Thơ').ok);
  check('"sông Cần Thơ" vẫn khớp; khác loại (hồ X ≠ sông X) không khớp',E.entMatchWater('Ô nhiễm sông Cần Thơ','Sông Cần Thơ').ok&&!E.entMatchWater('Cá chết hồ Tây','Sông Tây').ok);
  check('tên không phải tỉnh, không có loại nước đứng trước → vẫn khớp (như cũ)',E.entMatchWater('Tham Lương - Bến Cát bốc mùi','Kênh Tham Lương').ok);
  check('kênh ↔ rạch coi là cùng nhóm (OSM hay gắn lẫn)',E.entMatchWater('rạch Chín Tế đen kịt','Kênh Chín Tế').ok);
  const ms=E.entWaterMentions('78 nguồn xả thải ra sông Cầu Bây và kênh Bắc Hưng Hải, TP Hồ Chí Minh');
  check('trích vùng nước được nhắc (loại + tên viết hoa); "TP Hồ Chí Minh" không thành "hồ Chí Minh"',ms.map(x=>x.type+':'+x.core).join()==='song:cau bay,kenh:bac hung hai',JSON.stringify(ms));
  check('điểm tin cậy minh bạch: trùng tên + đúng loại + đúng tỉnh + duy nhất ≥ 0,85',E.entScore({nameExact:true,typeOk:true,provOk:true,unique:true}).score>=.85&&E.entScore({nameExact:true,typeOk:true,provOk:false}).score<.4);
  check('2 ứng viên sát nút → chờ duyệt (không tự chọn)',E.entDecide([{score:.95},{score:.9}]).status==='review'&&E.entDecide([{score:.95},{score:.5}]).status==='auto'&&E.entDecide([{score:.2}]).status==='none');
  console.log('— engine app: tin trùng tên hành chính không vào "Có nên ăn"');
  const X=load();
  const pn=(t,n)=>X.js(`polName(${JSON.stringify({title:t,place_text:''})},polQ(${JSON.stringify(n)}))`);
  check('polName: tin TP.Đồng Nai ≠ sông Đồng Nai; tin sông Đồng Nai = sông Đồng Nai',pn(DN,'Sông Đồng Nai')===false&&pn('Cá chết trên sông Đồng Nai','Sông Đồng Nai')===true);
  check('engine có mô-đun entity (dùng chung app – máy chủ)',X.js("typeof entMatchWater")==='function');
  console.log('— ứng viên vị trí (Nominatim giả lập)');
  const fake={
    'kênh Chín Tế, Hồ Chí Minh':[{category:'waterway',type:'canal',name:'Kênh Chín Tế',lat:'10.7381',lon:'106.6453',osm_type:'way',osm_id:1,display_name:'Kênh Chín Tế, Phường X, Thành phố Hồ Chí Minh, Việt Nam'},
      {category:'highway',type:'residential',name:'Đường Chín Tế',lat:'10.74',lon:'106.64',osm_type:'way',osm_id:2,display_name:'Đường Chín Tế, Thành phố Hồ Chí Minh'}],
    'rạch Ông, Hồ Chí Minh':[{category:'waterway',type:'stream',name:'Rạch Ông',lat:'10.73',lon:'106.70',osm_type:'way',osm_id:3,display_name:'Rạch Ông, Quận 8, Thành phố Hồ Chí Minh'},
      {category:'waterway',type:'stream',name:'Rạch Ông',lat:'10.70',lon:'106.75',osm_type:'way',osm_id:4,display_name:'Rạch Ông, Nhà Bè, Thành phố Hồ Chí Minh'}],
    'sông Công, Thái Nguyên':[{category:'waterway',type:'river',name:'Sông Công',lat:'21.55',lon:'105.80',osm_type:'relation',osm_id:5,display_name:'Sông Công, Tỉnh Thái Nguyên, Việt Nam'}]};
  const calls=[];const nominatim=async url=>{const q=decodeURIComponent(url.split('&q=')[1]);calls.push(q);return fake[q]||[]};
  const evs=[{id:'a',title:'Chi hơn 125 tỉ đồng cải tạo, kênh Chín Tế vẫn đen kịt, bốc mùi hôi',province:'TP.HCM',place_text:'kênh Chín Tế',occurred_on:'2026-11-21',loc_status:'none'},
    {id:'b',title:'Rạch Ông ô nhiễm nặng',province:'TP.HCM',occurred_on:'2026-11-10',loc_status:'none'},
    {id:'c',title:DN,province:'Đồng Nai',occurred_on:'2026-05-31',loc_status:'none'},
    {id:'d',title:'Lo lắng: Cá chết nổi trắng sông Công',province:'Thái Nguyên',occurred_on:'2026-11-17',loc_status:'none'},
    {id:'e',title:'Đã có toạ độ',lat:10.8,lon:106.7,province:'TP.HCM',occurred_on:'2026-11-01',loc_status:'approved'}];
  const a=await G.candidatesFor(evs[0],{nominatim});
  check('hỏi Nominatim "<loại> <tên>, <tỉnh>"; TP.HCM → "Hồ Chí Minh"',calls[0]==='kênh Chín Tế, Hồ Chí Minh',calls[0]);
  check('chỉ nhận đối tượng NƯỚC (bỏ "Đường Chín Tế")',a.cands.length===1&&a.cands[0].water_type==='kenh');
  check('kênh Chín Tế, đúng tỉnh, duy nhất → tự nhận',a.decision.status==='auto'&&a.decision.best.score>=.85,JSON.stringify(a.decision.best&&a.decision.best.why));
  const b=await G.candidatesFor(evs[1],{nominatim});check('2 rạch Ông cùng tỉnh → chờ người duyệt',b.decision.status==='review'&&b.cands.length===2);
  const c=await G.candidatesFor(evs[2],{nominatim});check('tin TP.Đồng Nai không có vùng nước được nhắc → không đoán bừa',c.decision.status==='none'&&!c.mentions.length);
  console.log('— chạy định vị + duyệt (CSDL bộ nhớ)');
  const db=memDb({events:evs.map(e=>({...e})),pollution_news:evs.map(e=>({id:e.id,title:e.title,lat:e.lat??null,lon:e.lon??null}))});
  const st=await G.geocodeEvents(db,await db.get('events',{}),{nominatim,sleepMs:0,propagate:true});
  check('thống kê lượt: 4 tin cần định vị (bỏ tin đã có toạ độ): 2 tự nhận, 1 chờ duyệt, 1 không có',st.n===4&&st.auto===2&&st.review===1&&st.none===1,JSON.stringify(st));
  const ea=(await db.get('events',{id:'a'}))[0];check('tự nhận: gắn toạ độ, trạng thái "suy luận", lưu độ tin cậy',ea.lat===10.7381&&ea.status==='inferred'&&ea.loc_status==='auto'&&ea.loc_confidence>=.85);
  check('tự nhận được ghi nhật ký kèm lý do',(await db.get('audit_log',{action:'geocode.auto'})).length===2);
  check('toạ độ tự nhận đưa về bảng tin app (pollution_news) kèm nguồn + độ tin cậy',(p=>p.lat===10.7381&&/M2 tự định vị/.test(p.geo_via)&&/tin cậy/.test(p.geo_via))((await db.get('pollution_news',{id:'a'}))[0]));
  const pend=await G.pendingReview(db);check('hàng chờ duyệt có tin rạch Ông + 2 ứng viên xếp theo điểm',pend.length===1&&pend[0].id==='b'&&pend[0].candidates.length===2);
  let err='';try{await G.review(db,'b',{pick:pend[0].candidates[0].id})}catch(e){err=e.message}check('duyệt bắt buộc có người duyệt',/người duyệt/.test(err));
  const rv=await G.review(db,'b',{pick:pend[0].candidates[1].id,reviewer:'thinh'},{propagate:true});
  const eb=(await db.get('events',{id:'b'}))[0];const locs=await db.get('event_locations',{event_id:'b'});
  check('chọn ứng viên → sự kiện có toạ độ đã duyệt; ứng viên kia bị loại',rv.status==='approved'&&eb.lat===10.70&&eb.loc_status==='approved'&&locs.filter(l=>l.status==='approved').length===1&&locs.filter(l=>l.status==='rejected').length===1);
  check('duyệt ghi nhật ký (ai, chọn gì)',(l=>l&&l.actor==='thinh'&&l.detail.lat===10.70)((await db.get('audit_log',{action:'geocode.approve'}))[0]));
  err='';try{await G.review(db,'c',{lat:40,lon:106,reviewer:'thinh'})}catch(e){err=e.message}check('toạ độ nhập tay ngoài Việt Nam bị từ chối',/Việt Nam/.test(err));
  await G.review(db,'c',{lat:11.12,lon:107.05,reviewer:'thinh',note:'hồ Trị An'});check('nhập toạ độ tay → ứng viên "nhập tay" đã duyệt',(await db.get('events',{id:'c'}))[0].lat===11.12);
  await G.review(db,'d',{reject:true,reviewer:'thinh',note:'không chắc đoạn nào'});check('"không xác định được" → rejected, không gán toạ độ',(await db.get('events',{id:'d'}))[0].loc_status==='rejected');
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
