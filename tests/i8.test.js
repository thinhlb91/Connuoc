// /v2 – API có khoá, chạy đầu-cuối qua HTTP với CSDL bộ nhớ + engine giả lập: khoá & phạm vi (401/403), giới hạn lượt (429),
// đánh giá điểm (M4, ghi lịch sử chỉ khi đổi), duyệt vị trí (M2), hồ sơ sự cố (M5, HTML/CSV, vòng đời), số đo (M6), theo dõi (M7),
// quan sát có đồng ý, trang duyệt trên điện thoại, nhật ký mọi thao tác ghi, 503 khi chưa có CSDL.
const {check,summary}=require('./harness');const http=require('http');
const {makeRouter}=require('../server/intel/routes'),{memDb}=require('../server/intel/db');
const KEYS={read:'k_read_0000000000000001',caseK:'k_case_0000000000000001',rev:'k_review_00000000000001',meas:'k_measure_0000000000001',watch:'k_watch_000000000000001',watch2:'k_watch_000000000000002'};
const env={INTEL_KEYS:`doc:${KEYS.read}:read;nhabao:${KEYS.caseK}:case,read;duyet:${KEYS.rev}:review;lab:${KEYS.meas}:measure;htx:${KEYS.watch}:watch;htx2:${KEYS.watch2}:watch`,INTEL_PER_MIN:'200'};
const WR={flow:true,news:[{date:Date.parse('2026-08-08'),kinds:['xả thải','nước đen, hôi'],title:'Điểm đen kênh Tham Lương',where:'· chính kênh này'}],
  risk:{label:'Cao',model:{qsrc:'HydroRIVERS',parts:[{name:'KCN Tân Bình',kind:'industrial',dir:'cách 140 m ngược dòng',pct:36}]}},eat:{level:2,label:'Không nên ăn'}};
const FLOW={snap:[10.8264,106.6292],tidal:true,verdict:{label:'Cao'},up:[[[10.8264,106.6292],[10.8243,106.6277]],[[10.8243,106.6277],[10.81,106.61]]],down:[[[10.8264,106.6292],[10.835,106.64]]],
  sources:[{icon:'🏭',name:'KCN Tân Bình',side:'up',along:269,path:[[10.8243,106.6277],[10.8245,106.6278]]}]};
const calls=[];const call=async(fn,args)=>{calls.push(fn);return fn==='waterRisk'?WR:fn==='flowAt'?FLOW:null};
const overpass=async()=>({elements:[{type:'way',id:9,center:{lat:10.834,lon:106.6398},tags:{landuse:'aquaculture',name:'Ao nuôi Z'}}]});
(async()=>{
  const db=memDb({events:[{id:'ev1',title:'Kênh Tham Lương đen kịt',kinds:['nước đen, hôi'],occurred_on:'2026-08-08',province:'TP.HCM',place_text:'kênh Tham Lương',lat:10.8264,lon:106.6292,loc_status:'approved'},
    {id:'ev2',title:'Rạch Ông ô nhiễm',kinds:['rác, ô nhiễm'],occurred_on:'2026-11-10',province:'TP.HCM',loc_status:'review'}],
    event_locations:[{id:101,event_id:'ev2',lat:10.73,lon:106.70,label:'Rạch Ông, Quận 8',score:.6,why:['trùng tên'],status:'candidate'},{id:102,event_id:'ev2',lat:10.70,lon:106.75,label:'Rạch Ông, Nhà Bè',score:.6,why:['trùng tên'],status:'candidate'}],
    app_data:[{key:'salinity',data:{issued:'2026-11-20',stations:[{station:'Cát Lái',river:'Sài Gòn',smax_gl:1.5,loc:{lat:10.77,lon:106.78}}]}}]});
  const route=makeRouter({db,call,overpass,env});const srv=http.createServer((q,r)=>route(q,r,'1.2.3.4')).listen(0);await new Promise(r=>srv.once('listening',r));
  const B=`http://127.0.0.1:${srv.address().port}`;
  const req=async(method,p,key,body,raw)=>{const r=await fetch(B+p,{method,headers:{...(key?{'x-api-key':key}:{}),'content-type':'application/json'},body:body==null?undefined:raw?body:JSON.stringify(body)});
    const t=await r.text();let j=null;try{j=JSON.parse(t)}catch(e){}return{s:r.status,j,t,ct:r.headers.get('content-type')}};
  console.log('— công khai & khoá');
  check('health, datasets, standards: không cần khoá',(await req('GET','/v2/health')).j.db===true&&(await req('GET','/v2/datasets')).j.datasets.length>=10&&(await req('GET','/v2/standards')).j.bang1.nh4[2]===0.3);
  check('không khoá → 401',(await req('POST','/v2/point',null,{lat:10.8,lon:106.6})).s===401);
  check('khoá sai → 401; khoá thiếu quyền (read gọi review) → 403',(await req('GET','/v2/review','sai_khoa_00000000000000')).s===401&&(await req('GET','/v2/review',KEYS.read)).s===403);
  check('đường dẫn không có → 404',(await req('GET','/v2/khong-co',KEYS.read)).s===404);
  console.log('— M4: đánh giá điểm');
  const p1=await req('POST','/v2/point',KEYS.read,{lat:10.8264,lon:106.6292,name:'Kênh Tham Lương'});
  check('đánh giá v2: Cao, có chiều áp lực + sự kiện, kèm kết luận "có nên ăn" của app',p1.s===200&&p1.j.level===2&&p1.j.dims.pressure.level===2&&p1.j.dims.events.level===2&&p1.j.eat.level===2,JSON.stringify(p1.j&&p1.j.dims&&p1.j.dims.events));
  await req('POST','/v2/point',KEYS.read,{lat:10.8264,lon:106.6292,name:'Kênh Tham Lương'});
  check('gọi lại cùng kết quả → KHÔNG ghi thêm lịch sử',(await db.get('assessments',{subject_type:'point'})).length===1);
  check('toạ độ ngoài VN → 400',(await req('POST','/v2/point',KEYS.read,{lat:40,lon:106})).s===400);
  console.log('— M2: duyệt vị trí');
  const rv=await req('GET','/v2/review',KEYS.rev);check('danh sách chờ duyệt kèm ứng viên',rv.j.pending.length===1&&rv.j.pending[0].candidates.length===2);
  const ok=await req('POST','/v2/review/ev2',KEYS.rev,{pick:102});check('chọn ứng viên → đã duyệt, người duyệt = chủ khoá',ok.j.status==='approved'&&(await db.get('audit_log',{action:'geocode.approve'}))[0].actor==='duyet');
  const ui=await req('GET','/v2/review/ui');check('trang duyệt trên điện thoại (HTML, khoá chỉ lưu trong máy)',/text\/html/.test(ui.ct)&&/localStorage/.test(ui.t)&&/width=device-width/.test(ui.t));
  console.log('— M5: hồ sơ sự cố');
  const cs=await req('POST','/v2/cases',KEYS.caseK,{event_id:'ev1'});
  check('tạo hồ sơ: lần dòng chảy, đối tượng hạ lưu từ OSM (ao nuôi), đánh giá v2, điểm lấy mẫu',cs.s===200&&calls.includes('flowAt')&&cs.j.dossier.downstream.some(d=>d.name==='Ao nuôi Z')&&cs.j.dossier.assessment.level===2&&cs.j.dossier.sampling.length>=3,cs.t.slice(0,200));
  const id=cs.j.case.id;const h=await req('GET',`/v2/cases/${id}.html`,KEYS.caseK),c=await req('GET',`/v2/cases/${id}.csv`,KEYS.caseK);
  check('xuất HTML + CSV',/text\/html/.test(h.ct)&&/Kênh Tham Lương/.test(h.t)&&/text\/csv/.test(c.ct)&&/diem_lay_mau/.test(c.t));
  check('chuyển trạng thái hợp lệ / chặn không hợp lệ',(await req('POST',`/v2/cases/${id}/state`,KEYS.caseK,{to:'theo_doi'})).s===200&&(await req('POST',`/v2/cases/${id}/state`,KEYS.caseK,{to:'moi'})).s===400);
  check('khoá chỉ "read" không tạo được hồ sơ',(await req('POST','/v2/cases',KEYS.read,{event_id:'ev1'})).s===403);
  console.log('— M6: số đo');
  const csv='sample_id,at,lat,lon,param,value,unit\nX1,2026-11-20T08:00:00+07:00,10.8264,106.6292,bod5,12,mg/L\nX1,2026-11-20T08:00:00+07:00,10.8264,106.6292,do,3,mg/L';
  const im=await req('POST','/v2/measurements',KEYS.meas,csv,true);check('nộp CSV (thân thô) → 2 số đo chờ duyệt',im.j.added===2&&(await db.get('measurements',{status:'pending'})).length===2);
  check('phòng lab không tự duyệt được số đo của mình',(await req('POST',`/v2/measurements/${im.j.ids[0]}/review`,KEYS.meas,{status:'approved'})).s===403);
  for(const i of im.j.ids)await req('POST',`/v2/measurements/${i}/review`,KEYS.rev,{status:'approved'});
  const p2=await req('POST','/v2/point',KEYS.read,{lat:10.8264,lon:106.6292,name:'Kênh Tham Lương'});
  check('có số đo đã duyệt → đánh giá "đã xác minh" mức D, lịch sử thêm 1 bản ghi',p2.j.state==='verified'&&p2.j.dims.measured.cls==='D'&&(await db.get('assessments',{subject_type:'point'})).length===2);
  console.log('— M7: theo dõi theo điểm');
  const w=await req('POST','/v2/watches',KEYS.watch,{label:'Điểm lấy nước HTX',lat:10.83,lon:106.63,radius_km:5});
  const dg=await req('GET',`/v2/watches/${w.j.id}/digest?since=2026-01-01`,KEYS.watch);
  check('thêm điểm + bản tin (sự kiện gần, mặn trạm gần nhất)',w.s===200&&dg.j.items.some(i=>i.k==='su_kien')&&dg.j.items.some(i=>i.k==='man'),JSON.stringify(dg.j&&dg.j.items.map(i=>i.k)));
  check('bản tin dạng chữ',/Điểm lấy nước HTX/.test((await req('GET',`/v2/watches/${w.j.id}/digest.txt`,KEYS.watch)).t));
  check('chủ khác (cũng có quyền watch) KHÔNG xem được điểm của người khác → 404',(await req('GET',`/v2/watches/${w.j.id}/digest`,KEYS.watch2)).s===404);
  console.log('— quan sát có đồng ý');
  const res={pol:{lv:3,signs:[{k:'black_water'}]},water:{k:'den'}};
  check('không đồng ý → 400; đồng ý → lưu (toạ độ làm tròn)',(await req('POST','/v2/observations',null,{lat:10.82,lon:106.62,result:res})).s===400&&
    (await req('POST','/v2/observations',null,{lat:10.82641,lon:106.62921,result:res,consent:true})).j.stored.lat===10.826);
  console.log('— trang công cụ /v2/ui (app iOS mở trong WebView) + API phụ trợ');
  const ui2=await req('GET','/v2/ui?lat=10.8264&lon=106.6292&name=K');check('/v2/ui: HTML, 6 thẻ, khoá chỉ lưu trong máy, cỡ điện thoại, sáng/tối',/text\/html/.test(ui2.ct)&&['Điểm này','Sự kiện','Hồ sơ','Duyệt vị trí','Theo dõi','Nộp số đo'].every(t=>ui2.t.includes(t))&&/localStorage/.test(ui2.t)&&/width=device-width/.test(ui2.t)&&/prefers-color-scheme:dark/.test(ui2.t));
  const ne=await req('GET','/v2/events?lat=10.83&lon=106.63&km=5',KEYS.read);check('sự kiện quanh 1 điểm kèm khoảng cách (km)',ne.s===200&&ne.j.events.length>=1&&ne.j.events.every(e=>e.km<=5&&e.lat!=null));
  const cl=await req('GET','/v2/cases',KEYS.caseK);check('danh sách hồ sơ (quyền case)',cl.s===200&&cl.j.cases.some(c=>c.id===id)&&(await req('GET','/v2/cases',KEYS.read)).s===403);
  const api=require('fs').readFileSync(require('path').join(__dirname,'..','server','api.js'),'utf8'),cli=require('fs').readFileSync(require('path').join(__dirname,'..','src','client.js'),'utf8');
  const sw=require('fs').readFileSync(require('path').join(__dirname,'..','ios-native','ConNuoc','Views','LensView.swift'),'utf8');
  check('iOS: ô "Đóng góp kết quả" (mặc định tắt) gửi consent qua ctx; máy chủ nhận cả q.consent lẫn ctx.consent',/@AppStorage\("lens_consent"\) private var consent = false/.test(sw)&&/"lensVision", \[mode, b64, ref, ctx\]/.test(sw)&&/q\.ctx\.consent===true/.test(api)&&/apiBase\(\)\{return API\}/.test(cli));
  console.log('— nhật ký & giới hạn');
  const acts=(await db.get('audit_log',{})).map(a=>a.action);
  check('mọi thao tác ghi có nhật ký',['geocode.approve','case.create','case.state','measure.import','measure.approved','watch.add'].every(a=>acts.includes(a)),acts.join());
  const route2=makeRouter({db,call,env:{...env,INTEL_PER_MIN:'2'}});const s2=http.createServer((q,r)=>route2(q,r,'9.9.9.9')).listen(0);await new Promise(r=>s2.once('listening',r));
  const B2=`http://127.0.0.1:${s2.address().port}`;const st=[];for(let i=0;i<3;i++)st.push((await fetch(B2+'/v2/events',{headers:{'x-api-key':KEYS.read}})).status);
  check('vượt giới hạn/phút → 429 có Retry-After',st.join()==='200,200,429');s2.close();
  const route3=makeRouter({db:null,call,env});const s3=http.createServer((q,r)=>route3(q,r,'')).listen(0);await new Promise(r=>s3.once('listening',r));
  const r3=await fetch(`http://127.0.0.1:${s3.address().port}/v2/events`,{headers:{'x-api-key':KEYS.read}});check('máy chủ chưa cấu hình CSDL → 503 (không lỗi 500)',r3.status===503);s3.close();
  srv.close();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
