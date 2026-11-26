// ================= /v2 – API CÓ KHOÁ cho lớp bằng chứng (M0–M7) =================
// Khoá: header "x-api-key: <khoá>" hoặc "Authorization: Bearer <khoá>". Mỗi đường dẫn yêu cầu 1 phạm vi (scope).
// Không khoá: /v2/health, /v2/datasets, /v2/standards, /v2/review/ui (trang tự hỏi khoá), POST /v2/observations (đóng góp ẩn danh có đồng ý).
// Mọi thao tác GHI được ghi audit_log. /v1 (app hiện tại) giữ nguyên, không cần khoá.
'use strict';
const {keyStore,rateLimiter,audit,hashKey}=require('./keys');
const DEVICE_SCOPES=['read','case','watch','measure'];
const {DATASETS}=require('./licenses');
const M=require('./measure'),A=require('./assess'),G=require('./geocode'),H=require('./hydro'),D=require('./dossier'),W=require('./watch');
const VERSION='2.0.0';

function makeRouter({db,call,nominatim,overpass,env=process.env,now=()=>Date.now()}={}){
  const keys=keyStore({db,env,now}),rl=rateLimiter({perMin:+(env.INTEL_PER_MIN||120),now}),rlAnon=rateLimiter({perMin:20,now});
  // nén gzip khi máy khách nhận (URLSession, trình duyệt luôn gửi) – bản đồ ô nhiễm 0,5–2 MB JSON → ~5 lần nhỏ hơn
  const send=(res,code,obj,type,req)=>{let body=type?obj:JSON.stringify(obj);const gz=!!(req&&/gzip/.test((req.headers&&req.headers['accept-encoding'])||''))&&typeof body==='string'&&body.length>2048;
    if(gz)body=require('zlib').gzipSync(body);
    res.writeHead(code,{'Content-Type':type||'application/json; charset=utf-8','Access-Control-Allow-Origin':'*',
    'Access-Control-Allow-Headers':'content-type, x-api-key, authorization, x-device-id','Cache-Control':'no-store','X-Con-Nuoc-API':VERSION,...(gz?{'Content-Encoding':'gzip','Vary':'Accept-Encoding'}:{})});res.end(body)};
  const fail=(code,msg)=>Object.assign(new Error(msg),{code});
  // ≤ 600 KB (tệp đính kèm 380 KB ở dạng base64 ~510 KB); quá thì đọc bỏ phần còn lại rồi trả 413 (không cắt kết nối – người gửi nhận được lỗi)
  const body=req=>new Promise((ok,no)=>{const parts=[];let n=0,over=false;req.on('data',d=>{n+=d.length;if(n>600e3){over=true;return}parts.push(d)});
    req.on('end',()=>over?no(fail(413,'dữ liệu quá lớn (tối đa 600 KB)')):ok(Buffer.concat(parts).toString('utf8')));req.on('error',no)});
  const json=async req=>{const b=await body(req);if(!b)return{};try{return JSON.parse(b)}catch(e){throw fail(400,'JSON lỗi')}};
  const needDb=()=>{if(!db)throw fail(503,'Kho bằng chứng chưa cấu hình trên máy chủ')};
  // bản công khai chưa đăng nhập (app Hồ Sơ Con Nước): header "x-device-id" (mã ngẫu nhiên của máy, 16–64 ký tự) → quyền read/case/watch/measure,
  // dữ liệu riêng gắn chủ "dev:<băm>". Duyệt (review) và admin luôn cần khoá API. Tắt: INTEL_PUBLIC_APP=0.
  const pubApp=env.INTEL_PUBLIC_APP!=='0',rlDev=rateLimiter({perMin:+(env.INTEL_DEV_PER_MIN||90),now});
  async function auth(req,scope,ip=''){const h=req.headers||{};const raw=h['x-api-key']||String(h.authorization||'').replace(/^Bearer\s+/i,'');
    if(!raw&&pubApp&&h['x-device-id']){const id=String(h['x-device-id']);if(!/^[A-Za-z0-9-]{16,64}$/.test(id))throw fail(401,'Mã thiết bị không hợp lệ');
      if(!DEVICE_SCOPES.includes(scope))throw fail(403,`Cần khoá người duyệt cho quyền "${scope}" (Cài đặt → Khoá người duyệt)`);
      const hash=hashKey('dev|'+id);const a=rlDev(hash,+(env.INTEL_DEV_PER_DAY||3000));if(!a.ok)throw Object.assign(fail(429,a.why),{retry:a.retry});
      const b=rlDev('ip|'+ip,+(env.INTEL_IP_PER_DAY||20000));if(!b.ok)throw Object.assign(fail(429,b.why),{retry:b.retry});
      return{owner:'dev:'+hash.slice(0,12),scopes:DEVICE_SCOPES,dayLimit:3000,hash,device:true}}
    const k=await keys.verify(raw);if(!k)throw fail(401,'Thiếu hoặc sai khoá API');
    if(!k.scopes.includes(scope)&&!k.scopes.includes('admin'))throw fail(403,`Khoá không có quyền "${scope}"`);
    const r=rl(k.hash,k.dayLimit);if(!r.ok)throw Object.assign(fail(429,r.why),{retry:r.retry});return k}
  const num=(v,lo,hi)=>{v=+v;if(!isFinite(v)||v<lo||v>hi)throw fail(400,'toạ độ không hợp lệ');return v};
  const bbox=(lat,lon,km)=>{const d=km/110.5,e=km/(111.3*Math.cos(lat*Math.PI/180));return{lat:[['gte',lat-d],['lte',lat+d]],lon:[['gte',lon-e],['lte',lon+e]]}};
  // khung bao lọc ngay trên CSDL (cả 2 đầu), rồi lọc đúng bán kính
  async function near(table,lat,lon,km,extra={}){const rows=await db.get(table,{...bbox(lat,lon,km),...extra},{limit:1000});
    return rows.filter(r=>W.kmBetween(lat,lon,r.lat,r.lon)<=km)}

  // tài liệu đính kèm – bảng case_items cần migration 20261126000000; chưa áp thì hồ sơ vẫn xem được (không có đính kèm)
  const fetchImpl=env.__fetch||globalThis.fetch;
  async function caseItems(id){try{return await db.get('case_items',{case_id:id},{order:'at.asc'})}catch(e){return[]}}
  const noTable=e=>/case_items|relation|does not exist|PGRST20|cases_state_check|check constraint/i.test(e.message||'')?fail(503,'CSDL chưa áp migration 20261126000000_ho_so_sang_loc_dinh_kem.sql'):e;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  // ---- đánh giá v2 tại 1 điểm (M4): mô hình engine + sự kiện + quan sát + số đo ----
  async function point(lat,lon,name,water){let wr=null;try{wr=await call('waterRisk',[lat,lon,water==='ho'?'ho':'kenh',name||'',null,true],{})}catch(e){}
    const model=A.modelFromWaterRisk(wr);let events=[],obs=[],meas=[];
    if(db){let ms=[];[events,obs,meas,ms]=await Promise.all([near('events',lat,lon,3).catch(()=>[]),near('observations',lat,lon,1).catch(()=>[]),near('measurements',lat,lon,2).catch(()=>[]),
        near('monitoring_stations',lat,lon,1).catch(()=>[])]);
      events=events.map(e=>({...e,date:e.occurred_on,distance_km:W.kmBetween(lat,lon,e.lat,e.lon)}));
      // số đo THỰC ĐO của trạm quan trắc công khai ≤ 1 km (không trạm xả thải / nước ngầm / chưa kiểm chứng) → chiều "số đo" của đánh giá v2
      for(const s of ms){if(['xa_thai','nuoc_duoi_dat'].includes(s.kind)||!s.latest)continue;
        for(const [k,v] of Object.entries(s.latest))if(v&&v.kind==='thuc_do'&&v.at&&isFinite(+v.value)&&k!=='wqi')
          meas.push({param:k,value:+v.value,unit:v.unit,at:v.at,lat:s.lat,lon:s.lon,status:'published',sample_id:s.id+'|'+v.at,lab:s.name})}}
    // tin trùng tên vùng nước chưa có toạ độ (engine đã lọc theo M2) cũng tính vào chiều "sự kiện" nhưng ghi "chưa định vị"
    for(const n of (wr&&wr.news)||[])if(!events.some(e=>e.title===n.title))events.push({date:new Date(n.date).toISOString().slice(0,10),kinds:n.kinds,title:n.title,url:n.url,
      located:!/chưa rõ đoạn/.test(n.where||''),distance_km:null});
    const as=A.assessV2({model,events,observations:obs,measurements:meas,water,now:now()});
    if(db){const key=`${lat.toFixed(4)},${lon.toFixed(4)}`;const last=(await db.get('assessments',{subject_type:'point',subject_key:key},{order:'valid_from.desc',limit:1}).catch(()=>[]))[0];
      if(!last||last.hash!==as.id)await db.insert('assessments',{subject_type:'point',subject_key:key,level:as.level,label:as.label,state:as.state,dims:as.dims,
        inputs:{name:name||null,water},model_version:as.version,lat,lon,hash:as.id}).catch(()=>{})}
    return{...as,eat:wr&&wr.eat?wr.eat:null}}

  async function dbFeatures(bb){const w={lat:[['gte',bb[0]],['lte',bb[2]]],lon:[['gte',bb[1]],['lte',bb[3]]]};
    const [st,rc]=await Promise.all([db.get('structures',w,{limit:500}),db.get('receptors',w,{limit:500})]);
    return[...st.map(x=>({cat:'structure',kind:x.kind,name:x.name,lat:x.lat,lon:x.lon,osm_id:x.osm_id})),...rc.map(x=>({cat:'receptor',kind:x.kind,name:x.name,lat:x.lat,lon:x.lon,osm_id:x.osm_id}))]}
  // ---- gom dữ liệu cho hồ sơ (M5) ----
  async function gather(ev){const related=(await db.get('events',{province:ev.province||'__'},{order:'occurred_on.desc',limit:200}).catch(()=>[]))
      .filter(e=>e.id!==ev.id&&(e.lat!=null&&ev.lat!=null?W.kmBetween(ev.lat,ev.lon,e.lat,e.lon)<=5:sameWater(ev,e))).slice(0,15);
    const candidates=await db.get('event_locations',{event_id:ev.id},{order:'score.desc'}).catch(()=>[]);
    let flow=null,annot=null,meas=[],assessment=null;
    if(ev.lat!=null){try{flow=await call('flowAt',[ev.lat,ev.lon,true],{})}catch(e){}
      if(flow&&(flow.up||flow.down)){let feats=[];const bb=H.bboxOf([...H.segsOf(flow.up),...H.segsOf(flow.down)]);
        // M3: công trình + đối tượng đã nạp sẵn trong CSDL (tools/intel_load.js); CSDL chưa có thì hỏi Overpass trực tiếp
        feats=await dbFeatures(bb).catch(()=>[]);
        if(!feats.length)try{if(overpass)feats=await H.fetchFeatures(bb,{overpass})}catch(e){}
        const watches=await db.get('watches',{active:true}).catch(()=>[]);feats=feats.concat(watches.map(w=>({cat:'receptor',kind:'theo_doi',name:w.label,lat:w.lat,lon:w.lon})));
        annot=H.annotateFlow(flow,feats)}
      meas=await near('measurements',ev.lat,ev.lon,5,{status:['in',['approved','published']]}).catch(()=>[]);
      assessment=await point(ev.lat,ev.lon,ev.place_text||'',/^(ho|hồ)/i.test(ev.place_text||'')?'ho':'song').catch(()=>null)}
    return{event:ev,related,candidates,flow,annot,measurements:meas,assessment}}
  const sameWater=(a,b)=>{const E=require('../../src/entity.js');const m=E.entWaterMentions([a.title,a.place_text].join(' | '))[0];
    return!!m&&E.entMatchWater([b.title,b.place_text].join(' | '),m.text).ok};

  // hồ sơ của thiết bị chỉ chủ thiết bị thấy (404 – không lộ là có tồn tại); khoá API (người duyệt / nội bộ) thấy tất cả
  async function caseFor(id,k){const c=(await db.get('cases',{id}))[0];if(!c||(k&&k.device&&c.owner!==k.owner))throw fail(404,'không có hồ sơ');return c}
  const noExtra=e=>/extra|column/i.test(e.message||'')?fail(503,'CSDL chưa áp migration 20261126120000_app_ho_so.sql – giả thuyết / việc chưa lưu được'):e;
// trạng thái trích nơi (nguồn gốc tin): noi_cu_the (có tên sông/kênh/hồ) · chi_tinh (chỉ tỉnh) · khong_noi
const extractOf=e=>e.place_text?'noi_cu_the':e.province?'chi_tinh':'khong_noi';
  const routes=[
    ['GET',/^\/v2\/health$/,null,async()=>({ok:true,version:VERSION,db:!!db})],
    ['GET',/^\/v2\/datasets$/,null,async()=>({datasets:DATASETS})],
    ['GET',/^\/v2\/standards$/,null,async()=>({ref:'QCVN 08:2023/BTNMT',bang1:M.T1,bang2_song:M.T2,bang3_ho:M.T3})],
    ['GET',/^\/v2\/review\/ui$/,null,async()=>({__html:REVIEW_UI})],
    ['POST',/^\/v2\/point$/,'read',async(req)=>{const q=await json(req);return point(num(q.lat,6,24),num(q.lon,102,118),String(q.name||'').slice(0,80),q.water==='ho'?'ho':'song')}],
    // B9 – thay đổi theo thời gian (lịch sử assessments, bỏ mốc đầu): đoạn đổi mức + chuỗi thống kê toàn quốc
    ['GET',/^\/v2\/changes$/,'read',async(req,u)=>{needDb();const p=u.searchParams;const since=p.get('since')||new Date(now()-30*864e5).toISOString().slice(0,10);
      const nat=await db.get('assessments',{subject_type:'national'},{order:'valid_from.asc',limit:500,select:'valid_from,dims,model_version'});
      const base=nat.length?nat[0].valid_from:null;   // lượt đầu = mốc (ghi toàn bộ) – không phải "thay đổi"
      const w={subject_type:'segment',valid_from:['gt',base&&base>since?base:since]};let seg;
      if(p.get('lat')&&p.get('lon')){const la=num(p.get('lat'),6,24),lo=num(p.get('lon'),102,118),km=Math.min(50,Math.max(1,+p.get('km')||10));seg=await near('assessments',la,lo,km,w)}
      else seg=await db.get('assessments',w,{order:'valid_from.desc',limit:300});
      const LB=['Thấp','Trung bình','Cao'];
      return{since,baseline:base,national:nat.map(n=>({at:n.valid_from,...n.dims})),
        changes:seg.map(r=>({at:r.valid_from,name:(r.inputs&&r.inputs.name)||'',cls:r.inputs&&r.inputs.cls,lat:r.lat,lon:r.lon,
          from:r.inputs&&r.inputs.from!=null?LB[r.inputs.from]:null,to:r.level==null?'không còn trong vùng ô nhiễm':LB[r.level],up:r.level!=null&&r.inputs&&r.inputs.from!=null?r.level>r.inputs.from:null}))}}],
    ['GET',/^\/v2\/cases$/,'case',async(req,u,m,k)=>{needDb();return{cases:(await db.get('cases',k.device?{owner:k.owner}:{},{order:'updated_at.desc',limit:200,select:'id,event_id,title,state,owner,created_at,updated_at'}))}}],
    ['GET',/^\/v2\/ui$/,null,async()=>({__html:require('./ui').UI})],
    ['GET',/^\/v2\/review$/,'review',async()=>{needDb();return{pending:await G.pendingReview(db)}}],
    ['POST',/^\/v2\/review\/([\w-]+)$/,'review',async(req,u,m,k)=>{needDb();const q=await json(req);
      return G.review(db,m[1],{pick:q.pick,lat:q.lat,lon:q.lon,reject:!!q.reject,reviewer:k.owner,note:q.note},{propagate:env.INTEL_PROPAGATE==='1'})}],
    ['POST',/^\/v2\/cases$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);const ev=(await db.get('events',{id:String(q.event_id||'')}))[0];if(!ev)throw fail(404,'không có sự kiện');
      const g=await gather(ev);const dossier=D.buildDossier({...g,now:now()});return{case:await D.createCase(db,ev,{actor:k.owner,dossier}),dossier}}],
    ['GET',/^\/v2\/cases\/([\w-]+)(\.html|\.csv|\.pdf)?$/,'case',async(req,u,m,k)=>{needDb();const c=await caseFor(m[1],k);
      if(m[2]==='.csv')return{__csv:D.toCSV(c.dossier)};const act=await db.get('case_activity',{case_id:c.id},{order:'at.asc'});const items=await caseItems(c.id);
      const view=D.caseView(c.dossier,c.extra);
      if(m[2]==='.html')return{__html:D.renderHTML(c.dossier,{state:c.state,activity:act,items,view})};
      if(m[2]==='.pdf')return{__pdf:D.toPDF(c.dossier,{state:c.state,activity:act,items}),name:'ho-so-'+c.id+'.pdf'};
      return{case:c,activity:act,items,view,next:(D.NEXT[c.state]||[]).map(s=>({state:s,text:D.STATE_TXT[s]})),state_text:D.STATE_TXT[c.state]}}],
    ['POST',/^\/v2\/cases\/([\w-]+)\/hypotheses$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);const c=await caseFor(m[1],k);
      try{return{view:await D.updateHypothesis(db,c,q,{actor:k.owner})}}catch(e){throw noExtra(e)}}],
    ['POST',/^\/v2\/cases\/([\w-]+)\/tasks$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);const c=await caseFor(m[1],k);
      try{return{view:await D.updateTask(db,c,q,{actor:k.owner})}}catch(e){throw noExtra(e)}}],
    // tài liệu đính kèm: {kind:'url',url,title?,note?} (máy chủ tải & băm, ≤ 10 MB) · {kind:'file',name,data_base64,mime?} (≤ 380 KB, chỉ lưu mã băm) · {kind:'note',note}
    ['POST',/^\/v2\/cases\/([\w-]+)\/items$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);await caseFor(m[1],k);
      try{return{item:await D.addItem(db,m[1],q,{actor:k.owner,fetchFn:fetchImpl})}}catch(e){throw noTable(e)}}],
    // link chia sẻ có thời hạn (1–30 ngày, mặc định 7): người nhận xem HTML / PDF KHÔNG cần khoá; không kèm nhật ký nội bộ
    ['POST',/^\/v2\/cases\/([\w-]+)\/share$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);const c=await caseFor(m[1],k);
      const t=D.shareToken(c.id,{days:q.days,now:now(),env});await audit(db,{actor:k.owner,action:'case.share',entity:'cases',entity_id:c.id,detail:{expires:t.expires}});
      return{...t,url:'/v2/share/'+t.token,pdf:'/v2/share/'+t.token+'.pdf'}}],
    ['GET',/^\/v2\/share\/([\w.-]+?)(\.pdf)?$/,null,async(req,u,m)=>{needDb();const v=D.verifyShare(m[1],{now:now(),env});
      if(!v)throw fail(404,'link chia sẻ không hợp lệ');if(v.expired)throw fail(410,'link chia sẻ đã hết hạn – xin người gửi link mới');
      const c=(await db.get('cases',{id:v.caseId}))[0];if(!c||c.state==='luu_tru'&&!c.dossier)throw fail(404,'không có hồ sơ');const items=await caseItems(c.id);
      if(m[2])return{__pdf:D.toPDF(c.dossier,{state:c.state,items}),name:'ho-so-'+c.id+'.pdf'};
      return{__html:D.renderHTML(c.dossier,{state:c.state,items}).replace('<body>',`<body><p class="m">Link chia sẻ – hết hạn ${esc(v.expires.slice(0,16).replace('T',' '))} UTC · <a href="${esc(m[1])}.pdf">Tải PDF</a></p>`)}}],
    ['POST',/^\/v2\/cases\/([\w-]+)\/state$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);await caseFor(m[1],k);try{return await D.transition(db,m[1],String(q.to||''),{actor:k.owner,note:q.note})}catch(e){throw noTable(e)}}],
    ['POST',/^\/v2\/cases\/([\w-]+)\/refresh$/,'case',async(req,u,m,k)=>{needDb();const c=await caseFor(m[1],k);
      const ev=(await db.get('events',{id:c.event_id}))[0];const dossier=D.buildDossier({...(await gather(ev)),now:now()});
      await db.update('cases',{id:c.id},{dossier,updated_at:new Date(now()).toISOString()});await audit(db,{actor:k.owner,action:'case.refresh',entity:'cases',entity_id:c.id});return{dossier}}],
    ['POST',/^\/v2\/measurements$/,'measure',async(req,u,m,k)=>{needDb();const b=await body(req);let csv=b;try{const j=JSON.parse(b);if(j&&j.csv)csv=j.csv}catch(e){}
      const r=await M.importMeasurements(db,csv,{submitter:k.owner});await audit(db,{actor:k.owner,action:'measure.import',entity:'measurements',detail:{added:r.added,errors:r.errors.length}});return r}],
    ['POST',/^\/v2\/measurements\/(\d+)\/review$/,'review',async(req,u,m,k)=>{needDb();const q=await json(req);
      const r=await M.reviewMeasurement(db,+m[1],{status:q.status,reviewer:k.owner,note:q.note});await audit(db,{actor:k.owner,action:'measure.'+q.status,entity:'measurements',entity_id:m[1],detail:{note:q.note||null}});return r}],
    ['POST',/^\/v2\/watches$/,'watch',async(req,u,m,k)=>{needDb();const q=await json(req);return W.addWatch(db,{...q,owner:k.owner})}],
    ['GET',/^\/v2\/watches$/,'watch',async(req,u,m,k)=>{needDb();return{watches:await db.get('watches',{owner:k.owner,active:true})}}],
    ['GET',/^\/v2\/watches\/(\d+)\/digest(\.txt)?$/,'watch',async(req,u,m,k)=>{needDb();const w=(await db.get('watches',{id:+m[1],owner:k.owner}))[0];if(!w)throw fail(404,'không có điểm theo dõi');
      const since=u.searchParams.get('since')||w.last_digest||null;
      const [events,meas,sal]=await Promise.all([near('events',w.lat,w.lon,w.radius_km).catch(()=>[]),near('measurements',w.lat,w.lon,w.radius_km).catch(()=>[]),
        db.get('app_data',{key:'salinity'}).then(r=>r[0]&&r[0].data).catch(()=>null)]);
      const d=W.digest(w,{events,measurements:meas,salinity:sal,since,now:now()});await db.update('watches',{id:w.id},{last_digest:new Date(now()).toISOString()});
      return m[2]?{__text:W.digestText(d)}:d}],
    ['POST',/^\/v2\/observations$/,null,async(req,u,m,k,ip)=>{needDb();const r=rlAnon('obs|'+ip,50);if(!r.ok)throw fail(429,r.why);const q=await json(req);
      const o=W.toObservation(q.result,{lat:q.lat,lon:q.lon,consent:q.consent});if(!o)throw fail(400,'cần đồng ý đóng góp (consent: true), toạ độ hợp lệ và kết quả cuối');
      const row=(await db.insert('observations',o))[0];return{ok:true,id:row.id,stored:{lat:o.lat,lon:o.lon,level:o.level}}}],
  ];

  // API cho app Hồ Sơ Con Nước (server/intel/app.js) – xếp TRƯỚC để /v2/events mới (lọc, tài liệu gốc) thay bản cũ
  routes.unshift(...require('./app').appRoutes({db,call,json,body,num,near,fail,needDb,point,audit,now,rl:rateLimiter({perMin:30,now})}));
  return async function route(req,res,ip=''){const u=new URL(req.url,'http://x');
    if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'content-type, x-api-key, authorization, x-device-id','Access-Control-Max-Age':'86400'});return res.end()}
    for(const [method,re,scope,fn] of routes){const m=u.pathname.match(re);if(!m||method!==req.method)continue;
      try{let k=null;if(scope)k=await auth(req,scope,ip);else{const r=rlAnon('anon|'+ip,600);if(!r.ok)throw fail(429,r.why)}
        const out=await fn(req,u,m,k,ip);
        if(out&&out.__html)return send(res,200,out.__html,'text/html; charset=utf-8');if(out&&out.__csv)return send(res,200,out.__csv,'text/csv; charset=utf-8',req);
        if(out&&out.__text)return send(res,200,out.__text,'text/plain; charset=utf-8');
        if(out&&out.__pdf){if(out.name&&res.setHeader)res.setHeader('Content-Disposition',`inline; filename="${out.name}"`);return send(res,200,out.__pdf,'application/pdf')}
        return send(res,200,out,undefined,req)}
      catch(e){const code=e.code&&e.code>=400&&e.code<600?e.code:/không|cần|tối đa|ngoài|phải|không hợp lệ/.test(e.message)?400:500;
        if(e.retry)res.setHeader&&res.setHeader('Retry-After',String(e.retry));return send(res,code,{error:e.message})}}
    return send(res,404,{error:'không có đường dẫn này trong /v2'})}}

// trang duyệt vị trí trên điện thoại: nhập khoá (lưu trong máy), xem ứng viên, chọn 1 chạm
const REVIEW_UI=`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Duyệt vị trí sự cố</title>
<style>:root{--bg:#fff;--fg:#1b1f24;--m:#5b6570;--ln:#d9e0e4;--ac:#0b6e63}@media(prefers-color-scheme:dark){:root{--bg:#0f1418;--fg:#e8edf0;--m:#9aa6af;--ln:#26313a;--ac:#4fd1b5}}
body{background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif;margin:0 auto;max-width:640px;padding:16px}.c{border:1px solid var(--ln);border-radius:12px;padding:12px;margin:12px 0}
button{font:inherit;padding:8px 12px;border-radius:10px;border:1px solid var(--ac);background:none;color:var(--fg);margin:4px 4px 0 0}button.p{background:var(--ac);color:var(--bg)}.m{color:var(--m);font-size:13px}input{font:inherit;padding:8px;width:100%;box-sizing:border-box;border:1px solid var(--ln);border-radius:8px;background:none;color:var(--fg)}</style></head>
<body><h2 style="margin:0">Duyệt vị trí sự cố</h2><p class="m">Chọn vị trí đúng cho mỗi tin. Khoá API chỉ lưu trong trình duyệt này.</p>
<input id="k" placeholder="Khoá API (quyền review)"><div id="L"><p class="m">Nhập khoá để tải danh sách…</p></div>
<script>const K=document.getElementById('k');try{K.value=localStorage.getItem('cn_key')||''}catch(e){}
const H=()=>({'x-api-key':K.value,'Content-Type':'application/json'});const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function load(){try{localStorage.setItem('cn_key',K.value)}catch(e){}const r=await fetch('/v2/review',{headers:H()});const j=await r.json();const L=document.getElementById('L');
if(!r.ok){L.innerHTML='<p class="m">'+esc(j.error)+'</p>';return}if(!j.pending.length){L.innerHTML='<p class="m">Không còn tin chờ duyệt.</p>';return}
L.innerHTML=j.pending.map(e=>'<div class="c" id="e'+esc(e.id)+'"><b>'+esc(e.title)+'</b><div class="m">'+esc(e.occurred_on)+' · '+esc(e.province||'')+'</div>'+
e.candidates.map(c=>'<div style="margin-top:8px">'+esc(c.label)+' <span class="m">· '+c.score+' · '+esc((c.why||[]).join(', '))+'</span><br><a target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat='+c.lat+'&mlon='+c.lon+'#map=15/'+c.lat+'/'+c.lon+'">xem bản đồ</a> <button class="p" onclick="act(\\''+esc(e.id)+'\\',{pick:'+c.id+'})">Chọn</button></div>').join('')+
'<div style="margin-top:8px"><button onclick="man(\\''+esc(e.id)+'\\')">Nhập toạ độ</button><button onclick="act(\\''+esc(e.id)+'\\',{reject:true,note:\\'không xác định được\\'})">Không xác định được</button></div></div>').join('')}
async function act(id,b){const r=await fetch('/v2/review/'+encodeURIComponent(id),{method:'POST',headers:H(),body:JSON.stringify(b)});const j=await r.json();if(!r.ok){alert(j.error);return}document.getElementById('e'+id).remove()}
function man(id){const s=prompt('Toạ độ "vĩ độ, kinh độ" (vd 10.8264, 106.6292)');if(!s)return;const [a,b]=s.split(/[ ,;]+/).map(Number);act(id,{lat:a,lon:b})}
K.addEventListener('change',load);if(K.value)load();</script></body></html>`;
module.exports={makeRouter,VERSION,REVIEW_UI};
