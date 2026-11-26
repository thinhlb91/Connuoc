// M6 – Số đo thật (QCVN 08:2023/BTNMT, nhập CSV, duyệt) · M7 – Theo dõi theo điểm (bản tin) · Ống kính – quan sát có đồng ý.
// Ngưỡng QCVN trích nguyên văn Bảng 1–3 (PDF văn bản); i2 kiểm trùng khớp với CSDL.
const {check,summary}=require('./harness');const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..');
const M=require('../server/intel/measure'),W=require('../server/intel/watch'),{memDb}=require('../server/intel/db');
(async()=>{
  console.log('— phân loại QCVN 08:2023 (Bảng 2: sông, kênh, rạch)');
  const c=(k,v,w,ctx)=>M.classifyParam(k,v,w||'song',ctx);
  check('BOD5: 3 → A, 5 → B, 9 → C, 12 → D (ngưỡng 4 / 6 / 10)',c('bod5',3)==='A'&&c('bod5',5)==='B'&&c('bod5',9)==='C'&&c('bod5',12)==='D');
  check('đúng ngưỡng tính đạt (BOD5 = 4 → A; COD = 20 → C)',c('bod5',4)==='A'&&c('cod',20)==='C');
  check('DO (càng cao càng tốt): 6,5 → A; 4,5 → C; 3 → D',c('do',6.5)==='A'&&c('do',4.5)==='C'&&c('do',3)==='D');
  check('pH: 7 → A; 6,2 → B; 9 → D',c('ph',7)==='A'&&c('ph',6.2)==='B'&&c('ph',9)==='D');
  check('TSS > 100: không rác nổi → C, có rác nổi → D',c('tss',150)==='C'&&c('tss',150,'song',{floatingTrash:true})==='D');
  check('Bảng 3 (hồ): TSS 10 → B (sông thì A); Chlorophyll a chỉ có ở hồ',c('tss',10,'ho')==='B'&&c('tss',10)==='A'&&c('chla',40,'ho')==='C'&&c('chla',40)===null);
  check('Coliform 6.000 → C; Coliform chịu nhiệt 1.200 → C',c('coliform',6000)==='C'&&c('coliform_th',1200)==='C');
  const s=M.classifySample({bod5:3,do:6.2,nh4:0.5,as:0.005});
  check('mẫu: mức = thông số XẤU NHẤT; Bảng 1: NH4+ 0,5 > 0,3 → không đạt (As 0,005 đạt)',s.class==='A'&&!s.health.ok&&s.health.exceed.length===1&&s.health.exceed[0].code==='nh4');
  console.log('— nhập CSV');
  const csv='sample_id;at;lat;lon;water;param;value;unit;lab\nTL-01;2026-11-20T08:00:00+07:00;10,8264;106,6292;song;BOD5;12,5;mg/L;Lab A\nTL-01;2026-11-20T08:00:00+07:00;10,8264;106,6292;song;Amoni;1,2;mg/L;Lab A\n'+
    'TL-01;2026-11-20T08:00:00+07:00;10,8264;106,6292;song;Pb;35;µg/L;Lab A\nTL-02;2026-11-20;40;106;song;BOD5;3;mg/L;x\nTL-03;2026-11-20;10.8;106.6;song;Xyz;3;mg/L;x\nTL-04;ngày lỗi;10.8;106.6;song;DO;5;mg/L;x\nTL-05;2026-11-20;10.8;106.6;song;DO;-1;mg/L;x';
  const p=M.parseCSV(csv);
  check('dấu ";" + số thập phân dấu phẩy; tên thông số tiếng Việt ("Amoni") → mã chuẩn',p.rows.length===3&&p.rows[0].value===12.5&&p.rows[1].param==='nh4'&&p.rows[0].lat===10.8264);
  check('µg/L → mg/L (Pb 35 µg/L = 0,035 mg/L)',p.rows[2].param==='pb'&&Math.abs(p.rows[2].value-.035)<1e-9&&p.rows[2].unit==='mg/L');
  check('báo lỗi từng dòng: toạ độ ngoài VN, thông số lạ, ngày lỗi, giá trị âm',p.errors.length===4&&/ngoài Việt Nam/.test(p.errors[0])&&/không nhận ra/.test(p.errors[1])&&/thời điểm/.test(p.errors[2])&&/âm/.test(p.errors[3]),p.errors.join(' | '));
  check('thiếu cột bắt buộc → từ chối cả tệp',/thiếu cột/.test(M.parseCSV('a,b\n1,2').errors[0]));
  const db=memDb();const imp=await M.importMeasurements(db,csv,{submitter:'lab-a'});
  check('nhập vào CSDL ở trạng thái CHỜ DUYỆT, ghi người nộp',imp.added===3&&(await db.get('measurements',{})).every(r=>r.status==='pending'&&r.submitted_by==='lab-a'));
  await M.importMeasurements(db,csv,{submitter:'lab-a'});check('nộp lại cùng mẫu không nhân đôi (sample_id + thông số)',(await db.get('measurements',{})).length===3);
  let e='';try{await M.reviewMeasurement(db,imp.ids[0],{status:'approved'})}catch(x){e=x.message}check('duyệt phải có người duyệt',/người duyệt/.test(e));
  e='';try{await M.reviewMeasurement(db,imp.ids[0],{status:'rejected',reviewer:'r'})}catch(x){e=x.message}check('từ chối phải ghi lý do',/lý do/.test(e));
  await M.reviewMeasurement(db,imp.ids[0],{status:'approved',reviewer:'r'});await M.reviewMeasurement(db,imp.ids[1],{status:'approved',reviewer:'r'});
  const sum=M.summarize(await db.get('measurements',{}));
  check('gom theo mẫu, chỉ dùng số đo đã duyệt → TL-01: BOD5 12,5 (D), NH4+ vượt Bảng 1',sum.length===1&&sum[0].class==='D'&&!sum[0].health.ok&&sum[0].values.pb===undefined);
  console.log('— theo dõi theo điểm');
  const wdb=memDb();const w=await W.addWatch(wdb,{owner:'htx',label:'Cống lấy nước ao tôm',lat:9.6,lon:106.2,radius_km:10});
  check('thêm điểm theo dõi + nhật ký',w.id&&(await wdb.get('audit_log',{action:'watch.add'})).length===1);
  e='';try{await W.addWatch(wdb,{owner:'htx',label:'x',lat:30,lon:106})}catch(x){e=x.message}check('toạ độ ngoài VN bị từ chối',/ngoài Việt Nam/.test(e));
  for(let i=0;i<4;i++)await W.addWatch(wdb,{owner:'htx',label:'p'+i,lat:9.6,lon:106.2});
  e='';try{await W.addWatch(wdb,{owner:'htx',label:'thừa',lat:9.6,lon:106.2})}catch(x){e=x.message}check(`tối đa ${W.MAX_WATCH} điểm / chủ`,/tối đa 5/.test(e));
  const now=Date.parse('2026-11-25T00:00:00Z');
  const evs=[{id:'u',title:'Xả thải ra kênh X',kinds:['xả thải'],occurred_on:'2026-11-22',lat:9.9,lon:106.5},{id:'n',title:'Cá chết gần ao',kinds:['cá chết'],occurred_on:'2026-11-23',lat:9.62,lon:106.21},
    {id:'f',title:'Xa',kinds:['rác, ô nhiễm'],occurred_on:'2026-11-23',lat:10.5,lon:107},{id:'o',title:'Cũ',kinds:['xả thải'],occurred_on:'2026-10-01',lat:9.6,lon:106.2}];
  const sal={issued:'2026-11-20',stations:[{station:'Đại Ngãi',river:'Hậu',smax_gl:4.5,loc:{lat:9.73,lon:106.07}},{station:'Xa',river:'Y',smax_gl:9,loc:{lat:10.5,lon:106.9}}]};
  const dg=W.digest(w,{events:evs,salinity:sal,upstreamIds:new Set(['u']),assessNow:{level:2,label:'Cao'},assessPrev:{level:1,label:'Trung bình'},now});
  const ks=dg.items.map(i=>i.k);
  check('bản tin: sự kiện THƯỢNG LƯU (dù xa hơn bán kính) + sự kiện trong bán kính; bỏ tin xa và tin cũ hơn kỳ',dg.items.filter(i=>i.k==='su_kien').length===2&&dg.items.some(i=>/THƯỢNG LƯU/.test(i.where))&&!dg.items.some(i=>/Xa|Cũ/.test(i.t)));
  check('mặn: trạm gần nhất, ghi khoảng cách + tuổi bản tin, khuyên đo tại chỗ khi ≥ 4 g/L ưu tiên cao',(m=>m&&/Đại Ngãi/.test(m.t)&&/ngày trước/.test(m.where)&&m.pri===2)(dg.items.find(i=>i.k==='man')));
  check('đánh giá khu vực đổi Trung bình → Cao được báo',ks.includes('danh_gia'));
  check('không kết luận nước tại điểm bị ô nhiễm – có lưu ý nguồn mở',/không phải kết quả đo tại điểm/.test(dg.note)&&dg.summary==='Có điều cần chú ý');
  check('bản tin dạng chữ (gửi email / tin nhắn)',/Cống lấy nước ao tôm/.test(W.digestText(dg))&&/→/.test(W.digestText(dg)));
  const dg2=W.digest({...w,lat:16,lon:108},{events:[],salinity:sal,now});check('không có trạm mặn gần → "không đủ dữ liệu", tự đo',/Không có trạm mặn/.test(dg2.items[0].t)&&dg2.summary==='Không có thay đổi đáng chú ý');
  console.log('— Ống kính: quan sát có đồng ý');
  const res={pol:{lv:4,signs:[{k:'black_water'},{k:'sludge'}],smell:'hôi'},water:{k:'den'},trash:{pct:0}};
  check('KHÔNG đồng ý → không lưu gì',W.toObservation(res,{lat:10.8264,lon:106.6292,consent:false})===null&&W.toObservation(res,{lat:10.8264,lon:106.6292})===null);
  const ob=W.toObservation(res,{lat:10.826449,lon:106.629212,consent:true});
  check('đồng ý → lưu mức + dấu hiệu, toạ độ làm tròn ~100 m, KHÔNG ảnh / mã máy',ob.lat===10.826&&ob.lon===106.629&&ob.level===4&&ob.signs.join()==='black_water,sludge'&&!('img' in ob)&&!('dev' in ob));
  check('kết quả tạm (chưa có giám khảo) không lưu',W.toObservation({pol:{lv:1,pending:true}},{lat:10.8,lon:106.6,consent:true})===null);
  const api=fs.readFileSync(ROOT+'/server/api.js','utf8'),ui=fs.readFileSync(ROOT+'/src/lensui.js','utf8');
  check('máy chủ: chỉ lưu khi app gửi consent=true; app web: ô "Đóng góp kết quả – không gửi ảnh", mặc định TẮT',/consent:q\.consent===true/.test(api)&&/if\(j\.consent&&INTEL_DB&&j\.loc\)/.test(api)&&/lens_consent/.test(ui)&&/không gửi ảnh/.test(ui));
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
