// App "Hồ Sơ Con Nước" – API /v2 cho app (server/intel/app.js) đầu-cuối qua HTTP, CSDL bộ nhớ + engine giả lập:
// truy cập công khai theo mã thiết bị (riêng tư giữa các máy), tổng quan, sự kiện (lọc, tài liệu gốc, trùng lặp, nhập tay), bản đồ v2
// (Cao chỉ do dân cư → Trung bình cần xác minh), tra vùng/bán kính, thẻ điểm, mặn theo điểm (không nội suy), số đo + chuỗi + ngưỡng,
// trạm + tình trạng, luật cảnh báo (không báo vì 1 mẫu lẻ, không lặp), hồ sơ: giả thuyết cạnh tranh + việc + đập chặn nguồn, thẻ mô hình.
// Ghi JSON mẫu vào tests/fixtures/hoso/ cho test giải mã Swift (h2).
const {check,summary}=require('./harness');const http=require('http'),fs=require('fs'),path=require('path');
const {makeRouter}=require('../server/intel/routes'),{memDb}=require('../server/intel/db');
const B=require('../server/intel/brief'),S=require('../server/intel/stations'),AL=require('../server/intel/alerts'),HY=require('../server/intel/hydro'),D=require('../server/intel/dossier');
const FIX=path.join(__dirname,'fixtures','hoso');fs.mkdirSync(FIX,{recursive:true});const save=(n,j)=>fs.writeFileSync(path.join(FIX,n+'.json'),JSON.stringify(j,null,1));
const REV='k_review_00000000000001';const env={INTEL_KEYS:`duyet:${REV}:review,read,case,measure,watch`,INTEL_PER_MIN:'500',INTEL_DEV_PER_MIN:'500',INTEL_SHARE_SECRET:'bi-mat-test-0123456789'};
const DEV1='A1B2C3D4-0000-4000-8000-000000000001',DEV2='A1B2C3D4-0000-4000-8000-000000000002';
const NOW=Date.now(),day=864e5,iso=t=>new Date(t).toISOString(),dte=t=>iso(t).slice(0,10);
const WR={flow:true,news:[],risk:{label:'Cao',model:{qsrc:'HydroRIVERS',parts:[{name:'KCN Tân Bình',kind:'industrial',dir:'cách 140 m ngược dòng',pct:36}]}},eat:{level:2,label:'Không nên ăn'}};
const FLOW={snap:[10.8264,106.6292],tidal:false,upKm:12,name:'Kênh Tham Lương',kind:'Kênh',verdict:{label:'Cao'},
  up:[[[10.8264,106.6292],[10.8243,106.6277]],[[10.8243,106.6277],[10.81,106.61]]],down:[[[10.8264,106.6292],[10.835,106.64]]],
  sources:[{icon:'🏭',name:'KCN Tân Bình',side:'up',along:269,path:[[10.8243,106.6277],[10.8245,106.6278]]},{icon:'🏭',name:'KCN Xa',side:'up',along:2600,path:[[10.812,106.611],[10.811,106.61]]},
    {icon:'🏘️',name:'Khu dân cư A',side:'up',along:500}]};
const call=async(fn)=>fn==='waterRisk'?WR:fn==='flowAt'?FLOW:null;
const overpass=async()=>({elements:[{type:'way',id:9,center:{lat:10.834,lon:106.6398},tags:{landuse:'aquaculture',name:'Ao nuôi Z'}},
  {type:'node',id:11,lat:10.8150,lon:106.6150,tags:{waterway:'dam',name:'Đập Thử'}}]});
// ô tính sẵn pz_43_426: kênh có KCN (Cao thật) + rạch chỉ khu dân cư (Cao → Trung bình cần xác minh)
const TILE={src:[['i','KCN Tân Bình',10.8245,106.6278,{}],['r','Khu dân cư B',10.8105,106.6105,{}]],
  z:[[2,5,1,4.2,1,0,'Kênh Tham Lương','canal',[1082640,10662920,-21,-15,-143,-167],[[0,269,0,64,0.3]]],[2,3,1,1.1,1,0,'Rạch Thử','stream',[1081000,10661000,30,30,30,30],[[1,120,0,90,0.1]]]]};
(async()=>{
  const db=memDb({
    events:[{id:'ev1',title:'Kênh Tham Lương đen kịt, bốc mùi',kinds:['nước đen, hôi'],occurred_on:dte(NOW-3*day),province:'TP.HCM',place_text:'kênh Tham Lương',lat:10.8264,lon:106.6292,loc_status:'approved',status:'observed'},
      {id:'ev2',title:'Cá chết nổi trắng kênh Tham Lương',kinds:['cá chết'],occurred_on:dte(NOW-2*day),province:'TP.HCM',place_text:'kênh Tham Lương',lat:10.827,lon:106.63,loc_status:'auto',loc_confidence:.8,status:'observed'},
      {id:'ev3',title:'Sông Đồng Nai: cá lồng chết hàng loạt',kinds:['cá chết'],occurred_on:dte(NOW-40*day),province:'Đồng Nai',loc_status:'review',status:'observed'}],
    documents:[{id:'d1',url:'https://bao.vn/tham-luong-1',publisher:'Báo A',title:'Kênh Tham Lương đen kịt',excerpt:'…kênh Tham Lương đen kịt…',sha256:'a'.repeat(64)},
      {id:'d2',url:'https://bao.vn/tham-luong-2',publisher:'Báo B',title:'Cá chết',excerpt:'…cá chết…',sha256:'b'.repeat(64)}],
    event_documents:[{event_id:'ev1',document_id:'d1'},{event_id:'ev2',document_id:'d2'}],
    event_locations:[{id:101,event_id:'ev3',lat:10.95,lon:106.82,label:'Sông Đồng Nai, Biên Hòa',score:.6,why:['trùng tên'],status:'candidate'}],
    receptors:[{id:1,kind:'water_intake',name:'Nhà máy nước Thử',lat:10.836,lon:106.641}],structures:[{id:1,kind:'sluice_gate',name:'Cống Thử',lat:10.829,lon:106.633},{id:2,kind:'dam',name:'Đập Thử',lat:10.8150,lon:106.6162}],
    observations:[{id:1,at:iso(NOW-2*day),lat:10.826,lon:106.629,level:3,consent:true}],
    measurements:[{id:1,param:'bod5',value:14,unit:'mg/L',at:iso(NOW-20*day),lat:10.8262,lon:106.6290,status:'approved',sample_id:'L1',lab:'Lab A',water:'song'},
      {id:2,param:'nh4',value:1.2,unit:'mg/L',at:iso(NOW-20*day),lat:10.8262,lon:106.6290,status:'approved',sample_id:'L1',lab:'Lab A',water:'song'},
      {id:3,param:'bod5',value:9,unit:'mg/L',at:iso(NOW-5*day),lat:10.8263,lon:106.6291,status:'pending',sample_id:'L2',submitted_by:'someone-else'},
      ...[30,20,9,2].map((d,i)=>({id:10+i,param:'salinity',value:[0.4,0.6,1.2,2.1][i],unit:'g/L',at:iso(NOW-d*day),lat:10.70,lon:106.75,status:'published',dataset_id:'kttv',sample_id:`kttv-${dte(NOW-d*day)}-Nhà Bè`}))],
    assessments:[{id:1,subject_type:'national',subject_key:'VN',level:null,label:'x',state:'inferred',dims:{segments:16135,high:16135,mid:7000,highResOnly:10426,highResOnlyPct:64.6},model_version:'pz-1',valid_from:iso(NOW-day)}],
    app_data:[{key:'pz_meta',data:{v:1,updated:'2026-11-26T11:51:00Z',bbox:[8,102,24,110],tiles:{pz_43_426:1}}},{key:'pz_43_426',data:TILE},
      {key:'salinity',data:{issued:dte(NOW-2*day),stations:[{station:'Cát Lái',river:'Sài Gòn',smax_gl:1.5,loc:{lat:10.77,lon:106.78}}]}}]});
  const route=makeRouter({db,call,overpass,env});const srv=http.createServer((q,r)=>route(q,r,'1.2.3.4')).listen(0);await new Promise(r=>srv.once('listening',r));
  const BASE=`http://127.0.0.1:${srv.address().port}`;
  const req=async(method,p,who,body,raw)=>{const hd={'content-type':'application/json'};if(who==='rev')hd['x-api-key']=REV;else if(who)hd['x-device-id']=who;
    const r=await fetch(BASE+p,{method,headers:hd,body:body==null?undefined:raw?body:JSON.stringify(body)});const t=await r.text();let j=null;try{j=JSON.parse(t)}catch(e){}return{s:r.status,j,t,ct:r.headers.get('content-type')}};
  const allText=[];const keep=r=>{allText.push(r.t);return r};

  console.log('— truy cập công khai theo mã thiết bị');
  check('không khoá, không mã thiết bị → 401',(await req('GET','/v2/overview')).s===401);
  check('mã thiết bị quá ngắn → 401',(await req('GET','/v2/overview','abc')).s===401);
  check('thiết bị gọi đường cần quyền duyệt → 403 (cần khoá người duyệt)',(await req('GET','/v2/review',DEV1)).s===403&&(await req('GET','/v2/measurements/pending',DEV1)).s===403);
  const r0=makeRouter({db,call,env:{...env,INTEL_PUBLIC_APP:'0'}});const s0=http.createServer((q,r)=>r0(q,r,'1.1.1.1')).listen(0);await new Promise(r=>s0.once('listening',r));
  check('INTEL_PUBLIC_APP=0 → thiết bị bị từ chối',(await fetch(`http://127.0.0.1:${s0.address().port}/v2/overview`,{headers:{'x-device-id':DEV1}})).status===401);s0.close();
  check('CORS cho phép header x-device-id',/x-device-id/.test((await fetch(BASE+'/v2/overview',{method:'OPTIONS'})).headers.get('access-control-allow-headers')||''));

  console.log('— Hôm nay');
  const ov=keep(await req('GET','/v2/overview?lat=10.8264&lon=106.6292',DEV1));save('overview',ov.j);
  check('tổng quan: thống kê toàn quốc, sự kiện 7/30 ngày, quanh tôi, không có mục duyệt cho thiết bị',ov.s===200&&ov.j.national.highResOnlyPct===64.6&&ov.j.events.d7===2&&ov.j.near.length===2&&ov.j.review===null&&ov.j.device===true,ov.t.slice(0,160));
  const ovr=await req('GET','/v2/overview','rev');save('review',(await req('GET','/v2/review','rev')).j);save('datasets',(await req('GET','/v2/datasets')).j);check('người duyệt (khoá): có số việc chờ duyệt',ovr.j.review&&ovr.j.review.locations===1&&ovr.j.review.measurements===1);

  console.log('— Sự kiện');
  const el=keep(await req('GET','/v2/events?q=tham luong',DEV1));save('events',el.j);
  check('tìm không dấu "tham luong" → 2 tin, kèm link + nhà xuất bản bài gốc',el.j.total===2&&el.j.events[0].url&&el.j.events[0].publisher,JSON.stringify(el.j.events.map(e=>e.id)));
  check('lọc loc=review / loc=unlocated',(await req('GET','/v2/events?loc=review',DEV1)).j.total===1&&(await req('GET','/v2/events?loc=unlocated',DEV1)).j.events[0].id==='ev3');
  check('lọc quanh điểm (lat,lon,km) kèm khoảng cách',(await req('GET','/v2/events?lat=10.8264&lon=106.6292&km=2',DEV1)).j.events.every(e=>e.km!=null));
  const ed=keep(await req('GET','/v2/events/ev1',DEV1));save('event_detail',ed.j);
  check('chi tiết: tài liệu gốc (đoạn trích, SHA-256), nhãn nguồn gốc, tin "có thể cùng sự cố"',ed.j.documents[0].sha256.length===64&&ed.j.provenance.location_label==='Đã duyệt'&&ed.j.duplicates.some(d=>d.id==='ev2'&&d.level==='co_the'),JSON.stringify(ed.j.duplicates));
  check('chi tiết tin chờ duyệt có ứng viên vị trí',(await req('GET','/v2/events/ev3',DEV1)).j.candidates.length===1);
  const mk=keep(await req('POST','/v2/events',DEV1,{title:'Người dân phản ánh rạch Thử có mùi hôi',occurred_on:dte(NOW-day),kinds:['nước đen, hôi'],url:'https://bao.vn/moi',lat:10.811,lon:106.611,province:'TP.HCM'}));save('event_create',mk.j);
  check('nhập tay sự kiện: vị trí người nhập = "suy luận" + ứng viên chờ duyệt, có tài liệu gốc',mk.s===200&&mk.j.event.loc_status==='auto'&&(await db.get('event_locations',{event_id:mk.j.event.id})).length===1&&(await db.get('event_documents',{event_id:mk.j.event.id})).length===1,mk.t.slice(0,200));
  check('nhập trùng link bài gốc → 409',(await req('POST','/v2/events',DEV1,{title:'Kênh Tham Lương đen kịt (bản sao)',occurred_on:dte(NOW-3*day),url:'https://bao.vn/tham-luong-1'})).s===409);
  check('nhập thiếu/ sai → 400 (tiêu đề ngắn, ngày tương lai)',(await req('POST','/v2/events',DEV1,{title:'ngắn',occurred_on:'2026-01-01'})).s===400&&(await req('POST','/v2/events',DEV1,{title:'Tiêu đề đủ dài nhé',occurred_on:'2099-01-01'})).s===400);
  const csv=await req('GET','/v2/events.csv?q=tham',DEV1);check('xuất CSV sự kiện có ghi nguồn',/text\/csv/.test(csv.ct)&&/nguon_url/.test(csv.t)&&/Nguồn: tin báo chí/.test(csv.t));

  console.log('— Bản đồ v2');
  const mp=keep(await req('GET','/v2/map?s=10.68&w=106.58&n=10.86&e=106.80',DEV1));save('map',mp.j);
  const kt=mp.j.segments.find(s=>s.name==='Kênh Tham Lương'),rt=mp.j.segments.find(s=>s.name==='Rạch Thử');
  check('đoạn có KCN giữ "Cao"; đoạn CHỈ do khu dân cư "Cao" → "Trung bình", cần xác minh',kt&&kt.level===2&&!kt.res_only&&rt&&rt.raw_level===2&&rt.level===1&&rt.needs_evidence,JSON.stringify(mp.j.segments.map(s=>[s.name,s.raw_level,s.level])));
  check('lớp nguồn nghi ngờ không có khu dân cư; nhãn "nguồn có khả năng liên quan"',mp.j.sources.length===1&&mp.j.sources[0].kind==='industrial'&&/khả năng/.test(mp.j.sources[0].label));
  check('các lớp: sự kiện, đối tượng, công trình, số đo (phân loại), mặn, quan sát',mp.j.events.length>=2&&mp.j.receptors.length===1&&mp.j.structures.length===2&&mp.j.measurements[0].class==='D'&&mp.j.observations.length===1&&mp.j.salinity.length>=1);
  const wide=await req('GET','/v2/map?s=10&w=106&n=11.5&e=107.5',DEV1);check('khung > 0,8° → không trả đoạn sông, có ghi chú phóng to',wide.s===200&&wide.j.segments.length===0&&wide.j.notes.length>0);
  check('khung > 3° hoặc ngoài VN → 400',(await req('GET','/v2/map?s=8&w=100&n=14&e=110',DEV1)).s===400&&(await req('GET','/v2/map?s=30&w=120&n=31&e=121',DEV1)).s===400);

  console.log('— Tra theo vùng');
  const ar=keep(await req('POST','/v2/query/area',DEV1,{polygon:[[10.82,106.62],[10.83,106.62],[10.83,106.64],[10.82,106.64]]}));save('area',ar.j);
  check('vùng vẽ: đúng sự kiện/ đối tượng/ công trình trong đa giác, có diện tích, phương pháp, giới hạn',ar.s===200&&ar.j.events.length===2&&ar.j.structures.length===1&&ar.j.receptors.length===0&&ar.j.area_km2>1&&ar.j.limits.length>=3,JSON.stringify({e:ar.j.events.length,a:ar.j.area_km2}));
  const rr=await req('POST','/v2/query/area',DEV1,{lat:10.8264,lon:106.6292,km:2});check('bán kính 2 km: có nhà máy nước (1,5 km) và đoạn sông tóm tắt',rr.j.mode==='radius'&&rr.j.receptors.length===1&&rr.j.segments.n>=1);
  check('đa giác lỗi / quá rộng → 400',(await req('POST','/v2/query/area',DEV1,{polygon:[[1,2]]})).s===400&&(await req('POST','/v2/query/area',DEV1,{polygon:[[10,106],[12,106],[12,108]]})).s===400);

  console.log('— Thẻ điểm & mặn');
  const bf=keep(await req('POST','/v2/brief',DEV1,{lat:10.8264,lon:106.6292,name:'Kênh Tham Lương'}));save('brief',bf.j);
  check('thẻ điểm: đánh giá v2 có assessment_id, sự kiện, số đo gần nhất theo thông số, điều chưa biết, việc nên kiểm tra',bf.s===200&&bf.j.assessment_id&&bf.j.events.length>=2&&bf.j.measurements.some(m=>m.param==='bod5'&&m.value===14)&&bf.j.unknowns.length>=1&&bf.j.checks.length>=1,bf.t.slice(0,200));
  check('thẻ điểm không lấy số đo CHƯA duyệt',!bf.j.measurements.some(m=>m.value===9));
  const sb=B.salinityBrief(10.70,106.76,(await db.get('measurements',{param:'salinity'})),{now:NOW});
  check('mặn: trạm gần nhất, xu hướng tăng (1,2 → 2,1 trong 7 ngày), không nội suy',sb.available&&sb.km<2&&sb.trend&&sb.trend.dir==='tang'&&sb.interpolated===false&&sb.series.length===4,JSON.stringify(sb.trend));
  const sfar=B.salinityBrief(10.95,106.75,(await db.get('measurements',{param:'salinity'})),{now:NOW+20*day});check('mặn: trạm xa > 20 km + số liệu > 15 ngày → cảnh báo không đại diện',sfar.warnings.length>=2);
  check('mặn: không có trạm ≤ 60 km → "không đủ dữ liệu"',B.salinityBrief(21,105.8,[],{now:NOW}).available===false);
  const sal=keep(await req('GET','/v2/salinity?lat=10.70&lon=106.76',DEV1));save('salinity',sal.j);check('API mặn theo điểm',sal.j.available&&sal.j.station==='Nhà Bè');

  console.log('— Số đo');
  const ms=keep(await req('GET','/v2/measurements?lat=10.8264&lon=106.6292&km=2',DEV1));save('measurements',ms.j);
  check('danh sách số đo: KHÔNG lộ số đo chờ duyệt của người khác; có tóm tắt thông số',ms.j.measurements.every(m=>m.status!=='pending')&&ms.j.params.some(p=>p.code==='bod5'));
  const imp=await req('POST','/v2/measurements',DEV1,'sample_id,at,lat,lon,param,value,unit\nM9,'+iso(NOW-day)+',10.8264,106.6292,do,3.1,mg/L',true);
  check('thiết bị nộp CSV → chờ duyệt, tự thấy số đo của mình',imp.j.added===1&&(await req('GET','/v2/measurements?lat=10.8264&lon=106.6292&km=2',DEV1)).j.measurements.some(m=>m.param==='do'&&m.kind==='cho_duyet'));
  check('máy khác không thấy số đo chờ duyệt đó',!(await req('GET','/v2/measurements?lat=10.8264&lon=106.6292&km=2',DEV2)).j.measurements.some(m=>m.param==='do'));
  const se=keep(await req('GET','/v2/measurements/series?lat=10.70&lon=106.75&km=3&param=độ mặn',DEV1));save('series',se.j);
  check('chuỗi theo thời gian: điểm "bản tin", sắp tăng dần, có ngưỡng',se.j.points.length===4&&se.j.points[0].kind==='ban_tin'&&se.j.points[0].at<se.j.points[3].at&&se.j.unit==='g/L');
  const sb5=keep(await req('GET','/v2/measurements/series?lat=10.8264&lon=106.6292&km=2&param=BOD5',DEV1));save('series_bod',sb5.j);
  check('ngưỡng QCVN cho BOD5 (A ≤ 4, B ≤ 6, C ≤ 10) lấy từ bảng, không viết cứng ở app',sb5.j.thresholds.A.hi===4&&sb5.j.thresholds.C.hi===10&&sb5.j.thresholds.op==='le');
  const pend=keep(await req('GET','/v2/measurements/pending','rev'));save('pending',pend.j);check('người duyệt xem số đo chờ duyệt',pend.j.measurements.length===2);
  const stl=keep(await req('GET','/v2/standards/list'));save('standards',stl.j);check('danh mục chuẩn (không khoá): Bảng 1–3, ngày hiệu lực',stl.j.rows.length>=40&&stl.j.effective==='2023-06-15'&&stl.j.rows.some(r=>r.table==='bang1'));

  console.log('— Trạm & tình trạng trạm');
  const st=keep(await req('POST','/v2/stations',DEV1,{name:'Cảm biến cửa cống',lat:10.83,lon:106.635,interval_min:15,params:['DO','pH'],calibration_due:dte(NOW-day)}));
  check('khai báo trạm',st.s===200&&st.j.station.id,st.t.slice(0,150));const sid=st.j.station.id;
  const rd=await req('POST',`/v2/stations/${sid}/readings`,DEV1,{readings:[40,30,20].map(m=>({at:iso(NOW-m*60e3),param:'DO',value:2.5,unit:'mg/L'})),battery:15});
  check('đẩy số đo JSON → chờ duyệt, cập nhật lần cuối + pin',rd.j.added===3&&(await db.get('stations',{id:sid}))[0].battery===15);
  const rc=await req('POST',`/v2/stations/${sid}/readings`,DEV1,'at,param,value,unit\n'+iso(NOW-45*60e3)+',pH,7.1,-',true);check('đẩy số đo CSV',rc.j.added===1);
  const sl=keep(await req('GET','/v2/stations',DEV1));save('stations',sl.j);const hh=sl.j.stations[0].health;
  check('tình trạng: bình thường, quá hạn hiệu chuẩn, pin yếu, khoảng thiếu dữ liệu 7 ngày',hh.status==='binh_thuong'&&hh.calibration==='qua_han'&&hh.warnings.some(w=>/Pin yếu/.test(w))&&hh.gaps_week>=1,JSON.stringify(hh));
  check('trạm của máy khác: 404, không thấy trong danh sách',(await req('GET',`/v2/stations/${sid}`,DEV2)).s===404&&(await req('GET','/v2/stations',DEV2)).j.stations.length===0);
  const H=S.health({interval_min:60,last_seen:iso(NOW-3*3600e3)},[],NOW),H2=S.health({interval_min:60,last_seen:iso(NOW-30*3600e3)},[],NOW);
  check('trễ (3 giờ, chu kỳ 60 phút) / mất kết nối (> 24 giờ)',H.status==='tre'&&H2.status==='mat_ket_noi');
  const sd=keep(await req('GET',`/v2/stations/${sid}`,DEV1));save('station_detail',sd.j);

  console.log('— Theo dõi + cảnh báo');
  const w=await req('POST','/v2/watches',DEV1,{label:'Điểm lấy nước HTX',lat:10.83,lon:106.635,radius_km:5});check('thêm điểm theo dõi (thiết bị)',w.s===200);
  const wl=keep(await req('GET','/v2/watches',DEV1));save('watches',wl.j);
  const wb=keep(await req('GET',`/v2/watches/${w.j.id}/brief`,DEV1));save('watch_brief',wb.j);check('thẻ điểm của điểm theo dõi + bản tin',wb.j.brief&&wb.j.digest.items.length>=1);
  check('máy khác không xem được điểm theo dõi',(await req('GET',`/v2/watches/${w.j.id}/brief`,DEV2)).s===404);
  check('luật sai → 400 (ngưỡng không chọn trạm/điểm, thông số lạ, link http)',(await req('POST','/v2/alerts/rules',DEV1,{kind:'nguong',param:'DO',op:'lt',value:4})).s===400&&
    (await req('POST','/v2/alerts/rules',DEV1,{kind:'nguong',param:'xyz',op:'lt',value:4,station_id:sid})).s===400&&(await req('POST','/v2/alerts/rules',DEV1,{kind:'su_kien',watch_id:w.j.id,channel:'ntfy',target:'http://x.vn'})).s===400);
  const r1=await req('POST','/v2/alerts/rules',DEV1,{kind:'nguong',name:'DO thấp',station_id:sid,param:'DO',op:'lt',value:4,min_count:3,window_min:20});
  await req('POST','/v2/alerts/rules',DEV1,{kind:'thieu_du_lieu',station_id:sid,window_min:5});
  await req('POST','/v2/alerts/rules',DEV1,{kind:'su_kien',watch_id:w.j.id,radius_km:5});
  check('tạo 3 luật',r1.s===200&&(await db.get('alert_rules',{owner:r1.j.rule.owner})).length===3,r1.t.slice(0,150));
  const al=keep(await req('GET','/v2/alerts',DEV1));save('alerts',al.j);
  const kinds=al.j.alerts.map(a=>db.tables.get('alert_rules').find(r=>r.id===a.rule_id).kind).sort();
  check('kích hoạt: DO < 4 kéo dài 3 lần/30 phút, thiếu dữ liệu > 5 phút, sự kiện mới quanh điểm',JSON.stringify(kinds)==='["nguong","su_kien","thieu_du_lieu"]',JSON.stringify(kinds));
  const again=await AL.runAlerts(db,{now:NOW+120e3});check('chạy lại: KHÔNG lặp cảnh báo đang vi phạm',again.fired===0,JSON.stringify(again));
  const single=AL.evaluate({kind:'nguong',param:'do',op:'lt',value:4,min_count:2,window_min:0,name:'x'},{readings:[{param:'do',value:2,at:iso(NOW-60e3),status:'pending'},{param:'do',value:6,at:iso(NOW),status:'pending'}],now:NOW});
  check('1 mẫu lẻ vượt ngưỡng rồi trở lại bình thường → KHÔNG báo',single.firing===false);
  const ev=await AL.evaluate({kind:'man',value:1,name:'Mặn'},{salinity:sb,now:NOW});check('luật mặn: 2,1 g/L > 1 tại trạm ≤ 30 km, số liệu ≤ 15 ngày → báo',ev.firing===true);
  const rd2=await req('POST',`/v2/alerts/${al.j.alerts[0].id}/read`,DEV1);check('đánh dấu đã đọc',rd2.s===200&&(await db.get('alerts',{id:al.j.alerts[0].id}))[0].read===true);
  check('máy khác không thấy cảnh báo',(await req('GET','/v2/alerts?run=0',DEV2)).j.alerts.length===0);

  console.log('— Hồ sơ: riêng theo máy, giả thuyết, việc, đập chặn nguồn');
  const cs=keep(await req('POST','/v2/cases',DEV1,{event_id:'ev1'}));const cid=cs.j.case.id;
  check('thiết bị tạo hồ sơ',cs.s===200&&cs.j.case.owner.startsWith('dev:'));
  check('máy khác: không thấy trong danh sách, mở → 404, đổi trạng thái → 404',(await req('GET','/v2/cases',DEV2)).j.cases.length===0&&(await req('GET',`/v2/cases/${cid}`,DEV2)).s===404&&(await req('POST',`/v2/cases/${cid}/state`,DEV2,{to:'theo_doi'})).s===404);
  check('người duyệt (khoá) thấy mọi hồ sơ',(await req('GET','/v2/cases','rev')).j.cases.some(c=>c.id===cid));
  const dz=cs.j.dossier;const hyp=dz.hypotheses;
  check('giả thuyết cạnh tranh tự sinh ≥ 3: nguồn gần, dân cư, "nguồn khác chưa có trên bản đồ"',hyp.length>=3&&hyp.some(h=>/KCN Tân Bình/.test(h.text))&&hyp.some(h=>/khu dân cư/.test(h.text))&&hyp.some(h=>/chưa có trên bản đồ/.test(h.text)),JSON.stringify(hyp.map(h=>h.text)));
  check('M3: nguồn nằm SAU đập → "ít khả năng liên quan (sau đập)", cờ nguon_sau_cong_trinh',dz.upstream.some(u=>u.name==='KCN Xa'&&/sau đập/.test(u.label))&&dz.flow.flags.includes('nguon_sau_cong_trinh'),JSON.stringify(dz.upstream));
  check('M3: nguồn trước đập vẫn là "nguồn có khả năng liên quan"',dz.upstream.some(u=>u.name==='KCN Tân Bình'&&u.label==='nguồn có khả năng liên quan'));
  const hu=await req('POST',`/v2/cases/${cid}/hypotheses`,DEV1,{id:hyp[0].id,status:'ung_ho',note:'BOD5 14 mg/L sát hạ lưu',side:'ung_ho'});
  const hc=await req('POST',`/v2/cases/${cid}/hypotheses`,DEV1,{text:'Ghe chở rác đổ xuống kênh'});
  check('đánh giá giả thuyết (ủng hộ + ghi chú) và thêm giả thuyết riêng',hu.s===200&&hu.j.view.hypotheses[0].status==='ung_ho'&&hu.j.view.hypotheses[0].notes.length===1&&hc.j.view.hypotheses.some(h=>!h.auto),hu.t.slice(0,160));
  const tk=await req('POST',`/v2/cases/${cid}/tasks`,DEV1,{k:'nguon',done:true,note:'đã đọc 2 bài gốc'});const tc=await req('POST',`/v2/cases/${cid}/tasks`,DEV1,{text:'Gọi UBND phường hỏi lịch nạo vét',due:dte(NOW+3*day),assignee:'Thịnh'});
  check('đánh dấu xong việc + thêm việc riêng (người làm, hạn)',tk.j.view.tasks.find(t=>t.k==='nguon').done===true&&tc.j.view.tasks.some(t=>t.custom&&t.due),tc.t.slice(0,160));
  check('giả thuyết sai trạng thái / việc không có → 400',(await req('POST',`/v2/cases/${cid}/hypotheses`,DEV1,{id:hyp[0].id,status:'xyz'})).s===400&&(await req('POST',`/v2/cases/${cid}/tasks`,DEV1,{k:'khong_co',done:true})).s===400);
  const cd=keep(await req('GET',`/v2/cases/${cid}`,DEV1));save('case_detail',cd.j);
  check('chi tiết hồ sơ: view (giả thuyết + việc), bước kế tiếp, nhật ký có thao tác giả thuyết/việc',cd.j.view.hypotheses.length>=4&&cd.j.next.length>=1&&cd.j.state_text&&cd.j.activity.some(a=>a.action==='hypothesis')&&cd.j.activity.some(a=>a.action==='task'));
  const ch=await req('GET',`/v2/cases/${cid}.html`,DEV1);check('HTML hồ sơ có mục "Giả thuyết cạnh tranh" + trạng thái người dùng chọn',/Giả thuyết cạnh tranh/.test(ch.t)&&/Được ủng hộ/.test(ch.t));
  const pdf=await req('GET',`/v2/cases/${cid}.pdf`,DEV1);check('PDF hồ sơ cho thiết bị',/application\/pdf/.test(pdf.ct));
  const sh=await req('POST',`/v2/cases/${cid}/share`,DEV1,{days:3});check('link chia sẻ có hạn',sh.s===200&&/\/v2\/share\//.test(sh.j.url));
  const cl=keep(await req('GET','/v2/cases',DEV1));save('cases',cl.j);save('case_create',cs.j);
  save('share',sh.j);const it=await req('POST',`/v2/cases/${cid}/items`,DEV1,{kind:'note',note:'Đã gọi đường dây nóng'});if(it.s===200)save('case_item',it.j);
  save('import',imp.j);save('readings',rd.j);check('đính kèm ghi chú',it.s===200||it.s===503);

  console.log('— Minh bạch, nhật ký');
  const mc=keep(await req('GET','/v2/model-card'));save('model_card',mc.j);
  check('thẻ mô hình công khai: phần đã/chưa kiểm định, số liệu đỏ hoá thật, "không làm gì"',mc.j.cards.length>=4&&mc.j.cards.every(c=>c.not_validated)&&mc.j.live.high_res_only_pct===64.6&&mc.j.not_doing.length>=5);
  const au=keep(await req('GET','/v2/audit',DEV1));save('audit',au.j);const owner1=cs.j.case.owner;
  check('nhật ký: thiết bị chỉ thấy thao tác của chính mình',au.j.log.length>0&&au.j.log.every(l=>l.actor===owner1));
  const dl=await req('POST',`/v2/watches/${w.j.id}/delete`,DEV1);check('xoá điểm theo dõi',dl.s===200&&(await req('GET','/v2/watches',DEV1)).j.watches.length===0);
  check('không có từ cáo buộc ("thủ phạm", "gây ra ô nhiễm") trong mọi phản hồi',!allText.some(t=>/thủ phạm|gây ra ô nhiễm|xả trộm/i.test(t)));

  console.log('— hàm thuần');
  check('điểm trong đa giác / diện tích hình vuông ~1,1 km',B.inPoly(10.825,106.63,[[10.82,106.62],[10.83,106.62],[10.83,106.64],[10.82,106.64]])&&!B.inPoly(10.9,106.63,[[10.82,106.62],[10.83,106.62],[10.83,106.64]])&&Math.abs(B.polyAreaKm2([[10,106],[10.01,106],[10.01,106.01],[10,106.01]])-1.21)<0.05);
  check('v2Level: Cao chỉ dân cư → 1; có KCN → giữ 2; Trung bình giữ nguyên',B.v2Level(2,['residential']).level===1&&B.v2Level(2,['residential','industrial']).level===2&&B.v2Level(1,['residential']).level===1);
  const an=HY.annotateFlow({snap:[10,106],upKm:0.4,kind:'Sông',name:'Kênh Đôi',up:[[[10,106],[10.001,106.001]]],down:[],sources:[]},[]);
  check('cờ topology: đứt mạng (< 1 km) + nhãn OSM nghi sai (Kênh gắn sông) → tin cậy thấp',an.flags.includes('dut_mang')&&an.flags.includes('nhan_osm_nghi_sai')&&an.confidence==='thap');
  check('giả thuyết luôn có ≥ 2 (kể cả không có nguồn)',D.suggestHypotheses({kinds:['cá chết']},null,[],[],null).length>=2);
  console.log('— app câu cá dùng chung quy tắc v2 (engine)');
  try{const E=require('./harness').load();const z=JSON.parse(E.js(`JSON.stringify(pzDecode(${JSON.stringify(TILE)}).Z.map(z=>[z.name,z.lvl0,z.lvl,z.resOnly]))`));
    check('pzDecode: Kênh có KCN giữ Cao; Rạch chỉ dân cư Cao → Trung bình (bản đồ "An toàn ăn cá" + lớp ô nhiễm)',JSON.stringify(z)===JSON.stringify([['Kênh Tham Lương',2,2,false],['Rạch Thử',2,1,true]]),JSON.stringify(z));
    const fr=JSON.parse(E.js(`JSON.stringify(flowRisk({tidal:false,fa:{here:[],found:[],upKm:15,downKm:0,wq:{tidal:false,lvl:2,label:'Cao',color:'#E5534B',Id:1,Ip:1,Q:1,qsrc:'x',cls:'kênh',parts:[{s:{kind:'residential',n:'KDC',ic:'🏘️'},d:1,p:1,share:1,hours:1}]}}}))`));
    check('flowRisk lần trực tiếp: Cao chỉ dân cư → Trung bình, sc=1 (Có nên ăn: "Hạn chế", không "Không nên ăn")',fr.sc===1&&fr.lvl[0]==='Trung bình'&&fr.v2==='can_xac_minh',JSON.stringify(fr.lvl));
    const fv=JSON.parse(E.js(`JSON.stringify(flowVerdict({here:[],wq:{tidal:false,lvl:2,label:'Cao',color:'#E5534B',parts:[{s:{kind:'residential'}}]}},false))`));
    const fv2=JSON.parse(E.js(`JSON.stringify(flowVerdict({here:[],wq:{tidal:false,lvl:2,label:'Cao',color:'#E5534B',parts:[{s:{kind:'residential'}},{s:{kind:'industrial'}}]}},false))`));
    check('flowVerdict (bấm giữ / Kính câu / /v2): chỉ dân cư → Trung bình; có KCN → giữ Cao',fv[0]==='Trung bình'&&fv[2]===1&&fv2[0]==='Cao',JSON.stringify([fv,fv2]))}
  catch(e){check('engine app câu cá nạp được (cần mạng lấy ref)',false,e.message)}
  srv.close();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
