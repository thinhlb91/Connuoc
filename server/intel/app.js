// ================= /v2 – API cho app "Hồ Sơ Con Nước" (iOS trước, web/Android sau – dùng chung) =================
// Đăng ký trong routes.js. Quyền như các đường /v2 khác: khoá API, hoặc (bản công khai chưa đăng nhập) mã thiết bị "x-device-id"
// với quyền read/case/watch/measure – dữ liệu riêng (hồ sơ, điểm theo dõi, trạm, cảnh báo) gắn chủ "dev:<băm>".
'use strict';
const crypto=require('crypto');
const MS=require('./mstations'),PO=require('./pollution'),B=require('./brief'),M=require('./measure'),W=require('./watch'),S=require('./stations'),AL=require('./alerts'),MC=require('./modelcard');
const E=require('../../src/entity.js');const {getAll}=require('./db');const SR=require('./series');const {SERIES_BLOCKED,seriesAllowed}=require('./licenses');
const DAY=864e5;
const SERIOUS=/xả thải|nước đen|cá chết/;
const LAYERS=['events','segments','sources','receptors','structures','measurements','salinity','observations','watches','stations','mstations'];

function appRoutes(h){const {db,call,json,body,num,near,fail,needDb,point,audit,now,rl}=h;
  const MIGR='CSDL chưa áp migration 20261126120000_app_ho_so.sql (Supabase → SQL Editor) – phần này tạm chưa dùng được';
  const noTbl=e=>/stations|alert_rules|alerts|extra|station_id|relation|does not exist|PGRST20|column/i.test(e.message||'')?fail(503,MIGR):e;
  const own=(k)=>k.owner;
  const bboxQ=(p,maxSpan=3)=>{const s=+p.get('s'),w=+p.get('w'),n=+p.get('n'),e=+p.get('e');
    if(![s,w,n,e].every(isFinite)||s>=n||w>=e)throw fail(400,'khung bản đồ không hợp lệ (s,w,n,e)');if(n-s>maxSpan||e-w>maxSpan)throw fail(400,`khung quá rộng (tối đa ${maxSpan}°) – phóng to bản đồ`);
    if(n<6||s>24||e<102||w>118)throw fail(400,'khung ngoài Việt Nam');return[s,w,n,e]};
  const inBox=(bb)=>({lat:[['gte',bb[0]],['lte',bb[2]]],lon:[['gte',bb[1]],['lte',bb[3]]]});
  const evOut=e=>({id:e.id,title:e.title,date:String(e.occurred_on||'').slice(0,10),kinds:e.kinds||[],province:e.province||null,place_text:e.place_text||null,
    lat:e.lat??null,lon:e.lon??null,status:e.status||'observed',loc_status:e.loc_status||'none',loc_confidence:e.loc_confidence??null,
    extract:e.place_text?'noi_cu_the':e.province?'chi_tinh':'khong_noi'});
  // tài liệu gốc của các sự kiện (link, nhà xuất bản, đoạn trích, mã băm)
  async function docsFor(ids){if(!ids.length)return new Map();const links=await db.get('event_documents',{event_id:['in',ids]},{limit:2000}).catch(()=>[]);
    const dids=[...new Set(links.map(l=>l.document_id))];const docs=dids.length?await db.get('documents',{id:['in',dids]},{limit:2000}).catch(()=>[]):[];
    const dm=new Map(docs.map(d=>[d.id,d]));const out=new Map();for(const l of links){const d=dm.get(l.document_id);if(!d)continue;if(!out.has(l.event_id))out.set(l.event_id,[]);
      out.get(l.event_id).push({id:d.id,url:d.url,publisher:d.publisher||null,title:d.title||null,excerpt:d.excerpt||null,sha256:d.sha256||null,published_at:d.published_at||null,collected_at:d.collected_at||null,dataset_id:d.dataset_id||null})}
    return out}
  const waterOf=e=>{const m=E.entWaterMentions([e.title,e.place_text].filter(Boolean).join(' | '))[0];return m?m.text:null};
  async function listEvents(p){const w={};if(p.get('since'))w.occurred_on=['gte',p.get('since')];if(p.get('province'))w.province=p.get('province');
    const loc=p.get('loc');let rows;
    if(p.get('lat')&&p.get('lon')){const la=num(p.get('lat'),6,24),lo=num(p.get('lon'),102,118),km=Math.min(50,Math.max(1,+p.get('km')||10));
      rows=(await near('events',la,lo,km,w)).map(e=>({...e,km:+B.kmBetween(la,lo,e.lat,e.lon).toFixed(2)}))}
    else rows=await db.get('events',w,{order:'occurred_on.desc',limit:1000});
    const q=B.fold(p.get('q')||'').trim(),kind=p.get('kind');
    rows=rows.filter(e=>(!q||B.fold([e.title,e.place_text,e.province].join(' ')).includes(q))&&(!kind||(e.kinds||[]).some(k=>k.includes(kind)))&&
      (!loc||(loc==='located'?e.lat!=null:loc==='unlocated'?e.lat==null:loc==='review'?e.loc_status==='review':true)));
    rows.sort((a,b)=>String(b.occurred_on).localeCompare(String(a.occurred_on)));const total=rows.length;
    const off=Math.max(0,+p.get('offset')||0),lim=Math.min(200,+p.get('limit')||50);rows=rows.slice(off,off+lim);
    const docs=await docsFor(rows.map(e=>e.id));
    return{total,offset:off,events:rows.map(e=>{const d=(docs.get(e.id)||[])[0];return{...evOut(e),km:e.km??null,url:d?d.url:null,publisher:d?d.publisher:null}})}}

  // ---- đoạn sông tính sẵn (pz_*) – bộ đệm theo phiên bản pz_meta.updated ----
  const PZC={meta:null,at:0,tiles:new Map()};const PMC=new Map();   // bộ đệm bản đồ ô nhiễm theo khung (10 phút)
  async function pzMeta(){if(PZC.meta&&now()-PZC.at<10*60e3)return PZC.meta;const r=(await db.get('app_data',{key:'pz_meta'}).catch(()=>[]))[0];PZC.meta=r?r.data:null;PZC.at=now();return PZC.meta}
  async function pzLayer(bb,maxTiles=16){const m=await pzMeta();if(!m||!m.tiles)return{segments:[],sources:[],updated:null};
    const keys=B.pzKeysFor(...bb).filter(k=>m.tiles[k]);if(keys.length>maxTiles)return{segments:[],sources:[],updated:m.updated,note:'phóng to để xem đoạn sông'};
    const miss=keys.filter(k=>{const c=PZC.tiles.get(k);return!c||c.ver!==m.updated});
    if(miss.length){const rows=await db.get('app_data',{key:['in',miss]},{limit:miss.length}).catch(()=>[]);for(const r of rows)PZC.tiles.set(r.key,{ver:m.updated,data:r.data});
      while(PZC.tiles.size>80)PZC.tiles.delete(PZC.tiles.keys().next().value)}
    const segs=[],srcs=[];for(const k of keys){const c=PZC.tiles.get(k);if(!c)continue;const d=B.decodePz(c.data,{bbox:bb});segs.push(...d.segments);srcs.push(...d.sources)}
    const seen=new Set();return{segments:segs,sources:srcs.filter(s=>{const key=s.name+'|'+s.lat.toFixed(3);if(seen.has(key))return false;seen.add(key);return true}),updated:m.updated}}
  async function salinityRows(lat,lon,km=60){const d=km/110;const rows=await db.get('measurements',{param:'salinity',lat:[['gte',lat-d],['lte',lat+d]],lon:[['gte',lon-d*1.1],['lte',lon+d*1.1]]},{limit:3000}).catch(()=>[]);
    const bul=(await db.get('app_data',{key:'salinity'}).catch(()=>[]))[0];return{rows,bulletin:bul?bul.data:null}}
  async function salinityBriefAt(lat,lon){const {rows,bulletin}=await salinityRows(lat,lon);return B.salinityBrief(lat,lon,rows,{now:now(),bulletin})}
  async function features(lat,lon,km){const d=km/110,w={lat:[['gte',lat-d],['lte',lat+d]],lon:[['gte',lon-d*1.1],['lte',lon+d*1.1]]};
    const [st,rc]=await Promise.all([db.get('structures',w,{limit:300}).catch(()=>[]),db.get('receptors',w,{limit:300}).catch(()=>[])]);
    return[...st.map(x=>({cat:'structure',kind:x.kind,name:x.name||null,lat:x.lat,lon:x.lon})),...rc.map(x=>({cat:'receptor',kind:x.kind,name:x.name||null,lat:x.lat,lon:x.lon}))]
      .filter(f=>B.kmBetween(lat,lon,f.lat,f.lon)<=km)}
  async function brief(lat,lon,name,water){const [A,evs,meas,sal,feats,ms]=await Promise.all([point(lat,lon,name,water).catch(()=>null),near('events',lat,lon,10).catch(()=>[]),
    near('measurements',lat,lon,5).catch(()=>[]),salinityBriefAt(lat,lon).catch(()=>null),features(lat,lon,3).catch(()=>[]),mstationsNear(lat,lon,30,6).catch(()=>[])]);
    const b=B.pointBrief({lat,lon,name,assessment:A,events:evs,measurements:meas,salinity:sal,features:feats,now:now()});
    b.stations=ms.map(msOut);if(!ms.length)b.unknowns.push('Không có trạm quan trắc công khai trong 30 km.');return b}
  // trạm quan trắc CÔNG KHAI (monitoring_stations – tools/stations_sync.js); bảng chưa có (chưa áp migration) → []
  const msOut=s=>({id:s.id,source:s.source,name:s.name,kind:s.kind,kind_text:MS.KINDS[s.kind]||s.kind,operator:s.operator||null,province:s.province||null,water_body:s.water_body||null,
    lat:s.lat,lon:s.lon,loc_quality:s.loc_quality||null,params:s.params||[],url:s.url||null,status:s.status,also_in:s.also_in||[],last_seen:s.last_seen||null,latest:s.latest||null,dataset_id:s.dataset_id||null,
    km:s.km??null,age_days:s.age_days??(s.last_seen?+((now()-Date.parse(s.last_seen))/DAY).toFixed(1):null),quality:PO.classifyStation(s,now())});
  // chuỗi số đo trạm công khai (mstation_readings – job stations lưu) tăng dần theo thời gian
  async function mstationRows(id,fromIso,max=20000){const w={station_id:id};if(fromIso)w.at=['gte',fromIso];
    return getAll(db,'mstation_readings',w,{order:'at.asc',select:'at,v,kind'},max).catch(()=>[])}
  // dòng chuỗi → dạng "số đo" cũ (measOut, SeriesPoint) để API / app cũ đọc tiếp
  const readingsAsMeas=(s,rs)=>{const out=[];let i=0;for(const r of rs)for(const [k,v] of Object.entries(r.v||{}))if(isFinite(+v))
      out.push({id:-(++i),param:k,value:+v,unit:(M.stdUnit(k)!=='-'?M.stdUnit(k):(s.latest&&s.latest[k]&&s.latest[k].unit))||'-',at:r.at,lat:s.lat,lon:s.lon,water:'song',
        method:'Trạm quan trắc công khai (chuỗi Con Nước lưu)',lab:s.name,sample_id:s.id+'|'+r.at,status:'published',dataset_id:s.dataset_id,mstation_id:s.id,_kind:r.kind==='ban_tin'?'ban_tin':'thuc_do'});return out};
  async function mstationsBox(bb,extra={},max=3000){return getAll(db,'monitoring_stations',{...inBox(bb),...extra},{order:'id.asc'},max).catch(()=>[])}
  async function mstationsNear(lat,lon,km,limit=8){const d=km/110;return MS.nearest(await mstationsBox([lat-d,lon-d*1.1,lat+d,lon+d*1.1]),lat,lon,{maxKm:km,limit,now:now()})}
  async function myStations(owner){return db.get('stations',{owner,active:true},{limit:50})}
  async function stationHealth(st){const rs=await db.get('measurements',{station_id:st.id,at:['gte',new Date(now()-7*DAY).toISOString()]},{limit:5000,select:'at'}).catch(()=>[]);
    return{...st,geom:undefined,health:S.health(st,rs,now())}}
  async function watchDigest(w){const [events,meas,sal]=await Promise.all([near('events',w.lat,w.lon,w.radius_km).catch(()=>[]),near('measurements',w.lat,w.lon,w.radius_km).catch(()=>[]),
    db.get('app_data',{key:'salinity'}).then(r=>r[0]&&r[0].data).catch(()=>null)]);return W.digest(w,{events,measurements:meas,salinity:sal,since:null,now:now()})}
  const lastAlertRun=new Map();
  async function maybeRunAlerts(owner){if(now()-(lastAlertRun.get(owner)||0)<60e3)return null;lastAlertRun.set(owner,now());if(lastAlertRun.size>5000)lastAlertRun.clear();
    return AL.runAlerts(db,{owner,now:now()}).catch(()=>null)}
  const csvQ=v=>{const s=String(v==null?'':v);return/[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const toCSV=rows=>'﻿'+rows.map(r=>r.map(csvQ).join(',')).join('\n');
  const measOut=m=>({id:m.id,param:m.param,name:paramName(m.param),value:m.value,unit:m.unit,at:m.at,lat:m.lat,lon:m.lon,water:m.water||'song',method:m.method||null,lab:m.lab||null,
    sample_id:m.sample_id||null,status:m.status,station_id:m.station_id??null,dataset_id:m.dataset_id||null,kind:m._kind||(m.dataset_id==='kttv'?'ban_tin':m.status==='pending'?'cho_duyet':'thuc_do')});
  const paramName=c=>M.T1[c]?M.T1[c][0]:((M.T2.find(r=>r[0]===c)||M.T3.find(r=>r[0]===c)||[])[1])||(M.EXTRA[c]?M.EXTRA[c][0]:c);
  const visibleMeas=(m,k)=>['approved','published'].includes(m.status)||(m.status==='pending'&&m.submitted_by===k.owner)||(m.status!=='rejected'&&k.scopes.includes('review'));
  function thresholds(code,water){const T=(water==='ho'?M.T3:M.T2).find(r=>r[0]===code);const out={op:null,A:null,B:null,C:null,health:null,ref:'QCVN 08:2023/BTNMT'};
    if(T){out.op=T[3];const f=v=>Array.isArray(v)?{lo:v[0],hi:v[1]}:v==null?null:{lo:T[3]==='ge'?v:null,hi:T[3]==='le'?v:null};out.A=f(T[4]);out.B=f(T[5]);out.C=f(T[6])}
    if(M.T1[code])out.health=M.T1[code][2];return out}
  const fmtLim=(op,v)=>v==null?'—':Array.isArray(v)?`${v[0]}–${v[1]}`:op==='ge'?`≥ ${v}`:`≤ ${v}`;

  return[
    ['GET',/^\/v2\/model-card$/,null,async()=>{let nat=null;if(db)try{const r=(await db.get('assessments',{subject_type:'national'},{order:'valid_from.desc',limit:1}))[0];nat=r?r.dims:null}catch(e){}
      return MC.modelCard({national:nat})}],
    ['GET',/^\/v2\/standards\/list$/,null,async()=>{const rows=[];for(const [tab,T] of [['song',M.T2],['ho',M.T3]])for(const r of T)rows.push({code:r[0],name:r[1],unit:r[2],table:tab,
      table_text:tab==='song'?'Bảng 2 – sông, kênh, rạch':'Bảng 3 – hồ, ao, đầm',op:r[3],A:fmtLim(r[3],r[4]),B:fmtLim(r[3],r[5]),C:fmtLim(r[3],r[6]),health:null});
      for(const [c,v] of Object.entries(M.T1))rows.push({code:c,name:v[0],unit:v[1],table:'bang1',table_text:'Bảng 1 – giới hạn bảo vệ sức khoẻ',op:'le',A:null,B:null,C:null,health:`≤ ${v[2]}`});
      return{ref:'QCVN 08:2023/BTNMT',effective:'2023-06-15',rows,note:'Mức A tốt nhất … D rất xấu (vượt C). Bảng 1 xét riêng: vượt bất kỳ thông số nào → không đạt.'}}],
    // ---- Hôm nay ----
    ['GET',/^\/v2\/overview$/,'read',async(req,u,m,k)=>{needDb();const p=u.searchParams;const t=now();
      const [nat,evs,cases,watches,alerts]=await Promise.all([db.get('assessments',{subject_type:'national'},{order:'valid_from.desc',limit:1}).catch(()=>[]),
        db.get('events',{},{order:'occurred_on.desc',limit:1000}).catch(()=>[]),db.get('cases',k.device?{owner:own(k)}:{},{order:'updated_at.desc',limit:200,select:'id,title,state,updated_at,event_id'}).catch(()=>[]),
        db.get('watches',{owner:own(k),active:true}).catch(()=>[]),db.get('alerts',{owner:own(k)},{order:'at.desc',limit:50}).catch(()=>[])]);
      const d7=evs.filter(e=>t-Date.parse(e.occurred_on)<=7*DAY),d30=evs.filter(e=>t-Date.parse(e.occurred_on)<=30*DAY);
      let nearEv=null;if(p.get('lat')&&p.get('lon')){const la=num(p.get('lat'),6,24),lo=num(p.get('lon'),102,118);
        nearEv=evs.filter(e=>e.lat!=null&&B.kmBetween(la,lo,e.lat,e.lon)<=20).slice(0,10).map(e=>({...evOut(e),km:+B.kmBetween(la,lo,e.lat,e.lon).toFixed(1)}))}
      const byState={};for(const c of cases)byState[c.state]=(byState[c.state]||0)+1;
      const ws=[];for(const w of watches.slice(0,5)){const d=await watchDigest(w).catch(()=>null);ws.push({id:w.id,label:w.label,lat:w.lat,lon:w.lon,kind:w.kind,radius_km:w.radius_km,
        attention:!!(d&&d.items.some(i=>i.pri>=2)),summary:d?d.summary:'—',items:d?d.items.length:0})}
      let review=null;if(k.scopes.includes('review')||k.scopes.includes('admin')){const pend=await db.get('events',{loc_status:'review'},{limit:500,select:'id'}).catch(()=>[]);
        const pm=await db.get('measurements',{status:'pending'},{limit:1000,select:'id'}).catch(()=>[]);review={locations:pend.length,measurements:pm.length}}
      const sal=(await db.get('app_data',{key:'salinity'}).catch(()=>[]))[0];const meta=await pzMeta().catch(()=>null);
      return{generated:new Date(t).toISOString(),owner:own(k),device:!!k.device,
        national:nat[0]?{...nat[0].dims,at:nat[0].valid_from,model_version:nat[0].model_version}:null,
        events:{total:evs.length,d7:d7.length,d30:d30.length,serious_d30:d30.filter(e=>(e.kinds||[]).some(x=>SERIOUS.test(x))).length,
          located_pct:evs.length?+(evs.filter(e=>e.lat!=null).length/evs.length*100).toFixed(0):0,recent:evs.slice(0,8).map(evOut)},
        near:nearEv,cases:{total:cases.length,by_state:byState,open:cases.filter(c=>!['dong','luu_tru'].includes(c.state)).length,recent:cases.slice(0,5)},
        watches:ws,alerts:{unread:alerts.filter(a=>!a.read).length,recent:alerts.slice(0,3)},review,
        freshness:{events_last:evs[0]?String(evs[0].occurred_on).slice(0,10):null,salinity_issued:sal&&sal.data?sal.data.issued||null:null,map_updated:meta?meta.updated||null:null}}}],
    // ---- Sự kiện ----
    ['GET',/^\/v2\/events$/,'read',async(req,u)=>{needDb();return listEvents(u.searchParams)}],
    ['GET',/^\/v2\/events\.csv$/,'read',async(req,u)=>{needDb();const p=new URLSearchParams(u.searchParams);p.set('limit','200');const r=await listEvents(p);
      return{__csv:toCSV([['id','ngay','loai','tieu_de','tinh','noi','lat','lon','trang_thai_vi_tri','nguon_url','nha_xuat_ban'],
        ...r.events.map(e=>[e.id,e.date,e.kinds.join('; '),e.title,e.province||'',e.place_text||'',e.lat??'',e.lon??'',e.loc_status,e.url||'',e.publisher||'']),
        ['#','Nguồn: tin báo chí (liên kết bài gốc) – Con Nước chỉ lưu tiêu đề, đoạn trích ≤ 300 ký tự. Vị trí "auto" là suy luận.']])}}],
    ['GET',/^\/v2\/events\/([\w.-]+)$/,'read',async(req,u,m,k)=>{needDb();const e=(await db.get('events',{id:m[1]}))[0];if(!e)throw fail(404,'không có sự kiện');
      const [docs,cands,cases]=await Promise.all([docsFor([e.id]),db.get('event_locations',{event_id:e.id},{order:'score.desc'}).catch(()=>[]),
        db.get('cases',k.device?{event_id:e.id,owner:own(k)}:{event_id:e.id},{select:'id,title,state,updated_at'}).catch(()=>[])]);
      const d0=Date.parse(e.occurred_on);const win=await db.get('events',{occurred_on:[['gte',new Date(d0-12*DAY).toISOString().slice(0,10)],['lte',new Date(d0+12*DAY).toISOString().slice(0,10)]]},{limit:500}).catch(()=>[]);
      const myDocs=docs.get(e.id)||[];const wa=waterOf(e);const others=await docsFor(win.filter(x=>x.id!==e.id).map(x=>x.id));
      const dups=[];for(const x of win){if(x.id===e.id)continue;const xd=(others.get(x.id)||[])[0];const lv=B.dupLevel(e,x,{urlA:myDocs[0]&&myDocs[0].url,urlB:xd&&xd.url,waterA:wa,waterB:waterOf(x)});
        if(lv)dups.push({...evOut(x),level:lv,level_text:lv==='chac'?'cùng bài gốc':'có thể cùng sự cố'})}
      let related=[];if(e.lat!=null)related=(await near('events',e.lat,e.lon,5).catch(()=>[])).filter(x=>x.id!==e.id&&!dups.some(d=>d.id===x.id)).slice(0,10).map(x=>({...evOut(x),km:+B.kmBetween(e.lat,e.lon,x.lat,x.lon).toFixed(1)}));
      return{event:{...evOut(e),created_at:e.created_at||null},water:wa,documents:myDocs,
        candidates:cands.map(c=>({id:c.id,lat:c.lat,lon:c.lon,label:c.label||'',score:c.score,why:c.why||[],status:c.status,source:c.source||null})),
        duplicates:dups.slice(0,10),related,cases,
        provenance:{source_type:myDocs.length?'bao_chi':'khong_ro',evidence_label:e.status||'observed',
          location_label:e.loc_status==='approved'?'Đã duyệt':e.loc_status==='auto'?'Suy luận (tự định vị)':e.loc_status==='review'?'Chờ duyệt':'Chưa định vị'}}}],
    ['POST',/^\/v2\/events$/,'case',async(req,u,m,k)=>{needDb();const q=await json(req);const r=rl('ev|'+own(k),30);if(!r.ok)throw fail(429,'tối đa 30 sự kiện nhập tay mỗi ngày');
      const title=String(q.title||'').trim().slice(0,200);if(title.length<8)throw fail(400,'tiêu đề tối thiểu 8 ký tự');
      const date=String(q.occurred_on||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Date.parse(date)>now()+DAY)throw fail(400,'ngày xảy ra dạng YYYY-MM-DD, không ở tương lai');
      const kinds=(Array.isArray(q.kinds)?q.kinds:[]).map(x=>String(x).slice(0,40)).filter(Boolean).slice(0,6);let url=null;
      if(q.url){try{const x=new URL(String(q.url));if(!/^https?:$/.test(x.protocol))throw 0;url=x.href}catch(e){throw fail(400,'link nguồn không hợp lệ')}}
      let lat=null,lon=null;if(q.lat!=null&&q.lon!=null){lat=num(q.lat,6,24);lon=num(q.lon,102,118)}
      const ev={id:'nt_'+crypto.randomBytes(5).toString('hex'),title,kinds:kinds.length?kinds:['khác'],occurred_on:date,province:q.province?String(q.province).slice(0,60):null,
        place_text:q.place_text?String(q.place_text).slice(0,120):null,status:'observed',lat,lon,loc_status:lat!=null?'auto':'none',loc_confidence:lat!=null?0.5:null};
      // trùng: cùng link → 409 (đã có), cùng vùng nước ±7 ngày / tiêu đề giống → vẫn tạo nhưng báo
      const d0=Date.parse(date);const win=await db.get('events',{occurred_on:[['gte',new Date(d0-10*DAY).toISOString().slice(0,10)],['lte',new Date(d0+10*DAY).toISOString().slice(0,10)]]},{limit:500}).catch(()=>[]);
      const docs=await docsFor(win.map(x=>x.id));const wa=waterOf(ev);const dups=[];
      for(const x of win){const xd=(docs.get(x.id)||[])[0];const lv=B.dupLevel(ev,x,{urlA:url,urlB:xd&&xd.url,waterA:wa,waterB:waterOf(x)});if(lv)dups.push({...evOut(x),level:lv})}
      const strong=dups.find(d=>d.level==='chac');if(strong&&!q.force)throw Object.assign(fail(409,'Đã có sự kiện cùng bài gốc: '+strong.title),{});
      const row=(await db.insert('events',ev))[0];
      if(url){const did='doc_'+crypto.createHash('sha1').update(url).digest('hex').slice(0,16);
        await db.insert('documents',{id:did,url,title,publisher:q.publisher?String(q.publisher).slice(0,80):'Nhập tay',excerpt:q.note?String(q.note).slice(0,300):null,published_at:date,dataset_id:'news'},{onConflict:'id'}).catch(()=>{});
        await db.insert('event_documents',{event_id:row.id,document_id:did},{onConflict:'event_id,document_id'}).catch(()=>{})}
      if(lat!=null)await db.insert('event_locations',{event_id:row.id,lat,lon,label:'Toạ độ người nhập',score:0.5,why:['người dùng nhập tay – chờ duyệt'],source:'nhap_tay',status:'candidate'}).catch(()=>{});
      await audit(db,{actor:own(k),action:'event.manual',entity:'events',entity_id:row.id,detail:{url,dups:dups.length}});
      return{event:evOut(row),duplicates:dups,note:lat!=null?'Vị trí người nhập được đánh dấu "suy luận" cho tới khi người duyệt xác nhận.':'Chưa có vị trí – job định vị sẽ thử, hoặc nhập toạ độ.'}}],
    // ---- Bản đồ (lớp) ----
    ['GET',/^\/v2\/map$/,'read',async(req,u,m,k)=>{needDb();const p=u.searchParams;const bb=bboxQ(p);const want=new Set((p.get('layers')||LAYERS.join(',')).split(',').filter(x=>LAYERS.includes(x)));
      const small=(bb[2]-bb[0])<=0.8&&(bb[3]-bb[1])<=0.8;const out={bbox:bb,layers:[...want],generated:new Date(now()).toISOString(),notes:[]};const box=inBox(bb);const t=now();
      const jobs=[];
      if(want.has('events'))jobs.push(db.get('events',box,{limit:800}).then(r=>{out.events=r.map(evOut)}).catch(()=>{out.events=[]}));
      if(want.has('segments')||want.has('sources')){if(small)jobs.push(pzLayer(bb).then(r=>{if(want.has('segments'))out.segments=r.segments;if(want.has('sources'))out.sources=r.sources;out.segments_updated=r.updated;if(r.note)out.notes.push(r.note)}).catch(()=>{out.segments=[];out.sources=[]}));
        else{out.segments=[];out.sources=[];out.notes.push('Phóng to (khung ≤ 0,8°) để xem đoạn sông đánh giá v2 và nguồn nghi ngờ.')}}
      if(want.has('receptors'))jobs.push(db.get('receptors',box,{limit:800}).then(r=>{out.receptors=r.map(x=>({id:x.id,kind:x.kind,name:x.name||null,lat:x.lat,lon:x.lon}))}).catch(()=>{out.receptors=[]}));
      if(want.has('structures'))jobs.push(db.get('structures',box,{limit:800}).then(r=>{out.structures=r.map(x=>({id:x.id,kind:x.kind,name:x.name||null,lat:x.lat,lon:x.lon}))}).catch(()=>{out.structures=[]}));
      if(want.has('measurements'))jobs.push(db.get('measurements',{...box,at:['gte',new Date(t-365*DAY).toISOString()]},{limit:3000}).then(r=>{
        out.measurements=M.summarize(r.filter(x=>x.param!=='salinity')).slice(0,400).map(s=>({key:s.key,lat:s.lat,lon:s.lon,at:s.at,class:s.class||null,health_ok:s.health.ok,params:Object.keys(s.values).length,lab:s.lab||null}))}).catch(()=>{out.measurements=[]}));
      if(want.has('salinity'))jobs.push(db.get('measurements',{...box,param:'salinity'},{limit:3000}).then(async r=>{const bul=(await db.get('app_data',{key:'salinity'}).catch(()=>[]))[0];const g=new Map();
        for(const x of r){const key=`${(+x.lat).toFixed(3)},${(+x.lon).toFixed(3)}`;const o=g.get(key);if(!o||x.at>o.at)g.set(key,{name:B.stationOf(x),lat:x.lat,lon:x.lon,value:x.value,at:x.at})}
        if(bul&&bul.data&&Array.isArray(bul.data.stations))for(const s of bul.data.stations){if(!s.loc||!isFinite(s.smax_gl))continue;const key=`${(+s.loc.lat).toFixed(3)},${(+s.loc.lon).toFixed(3)}`;
          if(s.loc.lat<bb[0]||s.loc.lat>bb[2]||s.loc.lon<bb[1]||s.loc.lon>bb[3])continue;if(!g.has(key))g.set(key,{name:s.station,lat:s.loc.lat,lon:s.loc.lon,value:s.smax_gl,at:new Date(bul.data.issued+'T15:00:00+07:00').toISOString()})}
        out.salinity=[...g.values()].map(x=>({...x,age_days:+((t-Date.parse(x.at))/DAY).toFixed(0)}))}).catch(()=>{out.salinity=[]}));
      if(want.has('observations'))jobs.push(db.get('observations',{...box,at:['gte',new Date(t-30*DAY).toISOString()]},{limit:500}).then(r=>{out.observations=r.map(x=>({id:x.id,lat:x.lat,lon:x.lon,level:x.level,at:x.at}))}).catch(()=>{out.observations=[]}));
      if(want.has('watches'))jobs.push(db.get('watches',{owner:own(k),active:true}).then(r=>{out.watches=r.map(w=>({id:w.id,label:w.label,lat:w.lat,lon:w.lon,radius_km:w.radius_km,kind:w.kind}))}).catch(()=>{out.watches=[]}));
      if(want.has('mstations'))jobs.push(mstationsBox(bb).then(r=>{out.mstations=MS.dedupe(r).slice(0,1500).map(msOut)}));
      if(want.has('stations'))jobs.push(myStations(own(k)).then(async r=>{out.stations=await Promise.all(r.map(stationHealth))}).catch(()=>{out.stations=[]}));
      await Promise.all(jobs);out.legend={segments:'Đánh giá v2: Cao / Trung bình (vàng nhạt có viền = chỉ do khu dân cư, cần xác minh). Không có màu = không đủ dữ liệu, KHÔNG phải an toàn.',
        attribution:'© OpenStreetMap contributors (ODbL) · HydroRIVERS · KTTV · báo chí (liên kết bài gốc)'};return out}],
    // ---- Tra theo bán kính / vùng vẽ ----
    ['POST',/^\/v2\/query\/area$/,'read',async(req,u,m,k)=>{needDb();const q=await json(req);let poly,mode;
      if(Array.isArray(q.polygon)){poly=B.polyClean(q.polygon);if(!poly)throw fail(400,'vùng vẽ cần 3–200 đỉnh trong Việt Nam');mode='polygon'}
      else{const la=num(q.lat,6,24),lo=num(q.lon,102,118),km=Math.min(30,Math.max(0.2,+q.km||2));poly=B.circlePoly(la,lo,km);mode='radius'}
      const bb=B.polyBbox(poly);if(bb[2]-bb[0]>1||bb[3]-bb[1]>1)throw fail(400,'vùng quá rộng (tối đa ~1° × 1°) – vẽ vùng nhỏ hơn');const area=B.polyAreaKm2(poly);
      const box=inBox(bb),inside=x=>x.lat!=null&&B.inPoly(x.lat,x.lon,poly),t=now();
      const [evs,meas,rc,st,obs,ws,stn,pz]=await Promise.all([db.get('events',box,{limit:800}).catch(()=>[]),db.get('measurements',{...box,at:['gte',new Date(t-365*DAY).toISOString()]},{limit:3000}).catch(()=>[]),
        db.get('receptors',box,{limit:800}).catch(()=>[]),db.get('structures',box,{limit:800}).catch(()=>[]),db.get('observations',{...box,at:['gte',new Date(t-30*DAY).toISOString()]},{limit:500}).catch(()=>[]),
        db.get('watches',{owner:own(k),active:true}).catch(()=>[]),myStations(own(k)).catch(()=>[]),(bb[2]-bb[0]<=0.8&&bb[3]-bb[1]<=0.8)?pzLayer(bb).catch(()=>null):null]);
      const msIn=MS.dedupe((await mstationsBox(bb)).filter(inside)).map(msOut);
      const segs=pz?pz.segments.filter(s=>s.pts.some(pt=>B.inPoly(pt[0],pt[1],poly))):[];
      const sm={n:segs.length,high:segs.filter(s=>s.level===2).length,mid:segs.filter(s=>s.level===1).length,needs_evidence:segs.filter(s=>s.needs_evidence).length,
        names:[...new Set(segs.filter(s=>s.level>=1&&s.name).map(s=>s.name))].slice(0,12)};
      return{mode,polygon:poly,area_km2:+area.toFixed(2),
        events:evs.filter(inside).sort((a,b)=>String(b.occurred_on).localeCompare(String(a.occurred_on))).slice(0,100).map(evOut),
        measurements:M.summarize(meas.filter(inside).filter(x=>x.param!=='salinity')).slice(0,50).map(s=>({key:s.key,lat:s.lat,lon:s.lon,at:s.at,class:s.class||null,health_ok:s.health.ok,values:s.values,lab:s.lab||null})),
        receptors:rc.filter(inside).map(x=>({kind:x.kind,name:x.name||null,lat:x.lat,lon:x.lon})),structures:st.filter(inside).map(x=>({kind:x.kind,name:x.name||null,lat:x.lat,lon:x.lon})),
        observations:obs.filter(inside).map(x=>({lat:x.lat,lon:x.lon,level:x.level,at:x.at})),watches:ws.filter(inside).map(w=>({id:w.id,label:w.label,lat:w.lat,lon:w.lon})),
        stations:stn.filter(inside).map(s=>({id:s.id,name:s.name,lat:s.lat,lon:s.lon})),mstations:msIn,sources:pz?pz.sources.filter(inside):[],segments:sm,
        method:mode==='radius'?'Vòng tròn bán kính quanh điểm chọn (khoảng cách đường chim bay, không theo dòng chảy).':'Vùng vẽ tay: lấy mọi đối tượng có toạ độ nằm trong đa giác.',
        limits:['Chỉ gồm sự kiện ĐÃ có toạ độ – tin chỉ nêu tỉnh không xuất hiện.','Đoạn sông chỉ tính khi vùng ≤ 0,8° và có dữ liệu tính sẵn.','Gần nhau ≠ nhân quả: đối tượng trong vùng không có nghĩa là bị ảnh hưởng.']}}],
    // ---- Thẻ điểm + mặn ----
    ['POST',/^\/v2\/brief$/,'read',async(req)=>{const q=await json(req);needDb();return brief(num(q.lat,6,24),num(q.lon,102,118),String(q.name||'').slice(0,80),q.water==='ho'?'ho':'song')}],
    ['GET',/^\/v2\/salinity$/,'read',async(req,u)=>{needDb();const p=u.searchParams;return salinityBriefAt(num(p.get('lat'),6,24),num(p.get('lon'),102,118))}],
    // ---- Số đo ----
    ['GET',/^\/v2\/measurements$/,'read',async(req,u,m,k)=>{needDb();const p=u.searchParams;const w={};if(p.get('param'))w.param=M.paramCode(p.get('param'))||p.get('param');
      if(p.get('station_id'))w.station_id=+p.get('station_id');let rows;
      if(p.get('lat')&&p.get('lon')){const la=num(p.get('lat'),6,24),lo=num(p.get('lon'),102,118),km=Math.min(50,Math.max(0.5,+p.get('km')||5));
        rows=(await near('measurements',la,lo,km,w)).map(x=>({...x,km:+B.kmBetween(la,lo,x.lat,x.lon).toFixed(2)}))}
      else rows=await db.get('measurements',w,{order:'at.desc',limit:1000});
      rows=rows.filter(x=>visibleMeas(x,k)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
      const params={};for(const x of rows)params[x.param]=(params[x.param]||0)+1;
      return{total:rows.length,params:Object.entries(params).map(([code,n])=>({code,name:paramName(code),n})).sort((a,b)=>b.n-a.n),measurements:rows.slice(0,Math.min(500,+p.get('limit')||200)).map(x=>({...measOut(x),km:x.km??null}))}}],
    ['GET',/^\/v2\/measurements\/series$/,'read',async(req,u,m,k)=>{needDb();const p=u.searchParams;const code=M.paramCode(p.get('param')||'');if(!code)throw fail(400,'thông số không nhận ra');let rows,la=null,lo=null;
      if(p.get('station_id'))rows=await db.get('measurements',{station_id:+p.get('station_id'),param:code},{order:'at.asc',limit:5000});
      else if(p.get('mstation_id')){const s=(await db.get('monitoring_stations',{id:p.get('mstation_id')}).catch(()=>[]))[0];
        rows=s?readingsAsMeas(s,(await mstationRows(s.id,new Date(now()-730*DAY).toISOString(),20000)).filter(r=>r.v&&r.v[code]!=null)).filter(x=>x.param===code):[]}
      else{la=num(p.get('lat'),6,24);lo=num(p.get('lon'),102,118);rows=await near('measurements',la,lo,Math.min(30,Math.max(0.5,+p.get('km')||5)),{param:code})}
      rows=rows.filter(x=>visibleMeas(x,k)).sort((a,b)=>String(a.at).localeCompare(String(b.at)));const water=rows.some(x=>x.water==='ho')&&!rows.some(x=>x.water!=='ho')?'ho':'song';
      return{param:code,name:paramName(code),unit:M.stdUnit(code),water,thresholds:thresholds(code,water),
        points:rows.slice(-1000).map(x=>({at:x.at,value:x.value,status:x.status,kind:x._kind||(x.dataset_id==='kttv'?'ban_tin':x.status==='pending'?'cho_duyet':'thuc_do'),lab:x.lab||null,
          km:la!=null?+B.kmBetween(la,lo,x.lat,x.lon).toFixed(2):null,station_id:x.station_id??null})),
        last_updated:rows.length?rows[rows.length-1].at:null,note:'Nét liền = thực đo đã duyệt · chấm rỗng = chờ duyệt · vuông = bản tin (Smax kỳ). Không có dự báo hay mô phỏng.'}}],
    ['GET',/^\/v2\/measurements\/pending$/,'review',async()=>{needDb();const rows=await db.get('measurements',{status:'pending'},{order:'at.desc',limit:300});return{measurements:rows.map(measOut)}}],
    ['GET',/^\/v2\/measurements\.csv$/,'read',async(req,u,m,k)=>{needDb();const p=u.searchParams;const la=num(p.get('lat'),6,24),lo=num(p.get('lon'),102,118),km=Math.min(30,Math.max(0.5,+p.get('km')||5));
      const rows=(await near('measurements',la,lo,km)).filter(x=>visibleMeas(x,k)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
      return{__csv:toCSV([['thoi_diem','thong_so','gia_tri','don_vi','lat','lon','phuong_phap','don_vi_do','ma_mau','trang_thai','nguon'],
        ...rows.map(x=>[x.at,x.param,x.value,x.unit,x.lat,x.lon,x.method||'',x.lab||'',x.sample_id||'',x.status,x.dataset_id||'']),['#','Trạng thái pending = chưa duyệt. Phân loại theo QCVN 08:2023/BTNMT.']])}}],
    // ---- Bản đồ ô nhiễm: số đo trạm (QCVN 08:2023) + mô hình v2, tô theo từng đoạn sông/kênh (hình học của app câu cá) ----
    // như app câu cá: thu nhỏ tới zoom 9 (khung ≤ 1,2°) vẫn lấy sông kênh + tính; mức chi tiết hình theo z (z thấp: bớt đỉnh, bỏ ao nhỏ)
    ['GET',/^\/v2\/pollution-map$/,'read',async(req,u)=>{needDb();const p=u.searchParams;const bb=bboxQ(p,1.2);const z=Math.min(14,Math.max(9,Math.round(+p.get('z')||13)));
      const key=bb.map(x=>x.toFixed(3)).join(',')+'|'+z;const c=PMC.get(key);if(c&&now()-c.at<10*60e3)return c.v;
      let water=null;try{const r=await call('waterIn',[bb[0],bb[1],bb[2],bb[3],z],{});water=typeof r==='string'?JSON.parse(r):r}catch(e){}
      if(!water||!Array.isArray(water.lines))throw fail(503,'chưa tải được lớp sông kênh – thử lại');
      const pad=[bb[0]-0.03,bb[1]-0.03,bb[2]+0.03,bb[3]+0.03];   // trạm ngoài mép khung vẫn tô được đoạn trong khung (cùng dòng ≤ 3 km)
      const [ms,pz,um]=await Promise.all([mstationsBox(pad),pzLayer(bb,40).catch(()=>({segments:[]})),
        db.get('measurements',{...inBox(pad),status:['in',['approved','published']],mstation_id:['is',null]},{limit:3000}).catch(()=>[])]);
      // số đo người dùng / đối tác đã duyệt → "trạm" theo mẫu
      const own=M.summarize(um.filter(x=>x.param!=='salinity')).map(g=>{const latest={};for(const [k,v] of Object.entries(g.values))latest[k]={value:v,at:g.at,kind:'thuc_do'};
        return{id:'mau:'+g.key,name:'Mẫu '+(g.lab||'đã duyệt'),kind:'chat_luong_dinh_ky',lat:g.lat,lon:g.lon,latest,last_seen:g.at}});
      const st=[...ms,...own].map(s=>({id:s.id,name:s.name,lat:s.lat,lon:s.lon,quality:PO.classifyStation(s,now())}));
      // vùng mô hình đã tính (pz_meta.bbox): đoạn không có trong pz_* = Thấp như app câu cá
      const meta=await pzMeta().catch(()=>null);const mb=meta&&meta.bbox;const covered=q=>!!(mb&&q&&q[0]>=mb[0]&&q[0]<=mb[2]&&q[1]>=mb[1]&&q[1]<=mb[3]);   // theo từng đoạn: khung thu nhỏ vượt mép vùng mô hình vẫn tô phần bên trong
      const detail=z<=10?{line:30,ring:24,minPolyM:400,maxPoly:400}:z===11?{line:45,ring:36,minPolyM:200,maxPoly:600}:z===12?{line:60,ring:48,minPolyM:80,maxPoly:900}:{maxPoly:1500};
      const r=PO.colorWater({lines:water.lines,polys:water.polys||[],stations:st,pz:pz.segments||[],covered,detail});
      const v={bbox:bb,z:water.z,generated:new Date(now()).toISOString(),lines:r.lines,polys:r.polys,summary:r.summary,
        stations:st.filter(s=>s.quality&&s.lat>=bb[0]&&s.lat<=bb[2]&&s.lon>=bb[1]&&s.lon<=bb[3]).map(s=>({id:s.id,name:s.name,lat:s.lat,lon:s.lon,...s.quality})),
        legend:{order:['Đo trực tiếp (trạm trên đoạn, ≤ 12 tháng)','Ước lượng: mô hình hiệu chỉnh theo trạm gần','Theo mô hình (chưa có số đo gần)','Chủ yếu số đo cũ (> 12 tháng)','Không đủ dữ liệu – KHÔNG phải sạch'],
          method:'Mọi đoạn: mô hình nguồn thải v2 (như app Con Nước) hiệu chỉnh bằng phần dư "số đo − mô hình" tại các trạm, giảm dần theo khoảng cách (~1,5 km; cùng sông tới 6 km). Số đo phân loại theo QCVN 08:2023/BTNMT Bảng 2–3 (A, B → Thấp; C → Trung bình; D → Cao) + Bảng 1 (Amoni, Nitrit, E.coli, kim loại… vượt → Cao; Fe, Mn, Cl vượt có thể do tự nhiên → không nâng mức). Trạm xả thải đo ống xả – không dùng.',
          attribution:'Số đo: Sở NN&MT TP.HCM, MKDC (các Sở ĐBSCL), quantracmoitruong.gov.vn… · Sông kênh © OpenStreetMap contributors'}};
      PMC.set(key,{at:now(),v});if(PMC.size>200)PMC.delete(PMC.keys().next().value);return v}],
    // ---- Trạm quan trắc CÔNG KHAI (KTTV, OSM, MRC, cổng tỉnh…) ----
    ['GET',/^\/v2\/mstations$/,'read',async(req,u)=>{needDb();const p=u.searchParams;let rows;const w={};if(p.get('kind'))w.kind=p.get('kind');if(p.get('source'))w.source=p.get('source');
      if(p.get('lat')&&p.get('lon')){const la=num(p.get('lat'),6,24),lo=num(p.get('lon'),102,118),km=Math.min(100,Math.max(1,+p.get('km')||30));
        rows=(await mstationsNear(la,lo,km,Math.min(300,+p.get('limit')||50))).filter(s=>(!w.kind||s.kind===w.kind)&&(!w.source||s.source===w.source))}
      else rows=MS.dedupe(await getAll(db,'monitoring_stations',w,{order:'id.asc'},Math.min(20000,+p.get('limit')||2000)).catch(()=>[]));
      const q=B.fold(p.get('q')||'').trim();if(q)rows=rows.filter(s=>B.fold([s.name,s.province,s.water_body,s.operator].join(' ')).includes(q));
      const by={};for(const s of rows){const k=s.source;by[k]=(by[k]||0)+1}
      return{total:rows.length,by_source:by,kinds:MS.KINDS,stations:rows.map(msOut)}}],
    ['GET',/^\/v2\/mstations\/summary$/,'read',async()=>{needDb();const rows=await getAll(db,'monitoring_stations',{},{order:'id.asc',select:'id,source,kind,status,last_seen,dataset_id'},50000).catch(()=>[]);
      const src={},kind={};for(const s of rows){(src[s.source]=src[s.source]||{n:0,last_seen:null,dataset_id:s.dataset_id});src[s.source].n++;if(s.last_seen&&(!src[s.source].last_seen||s.last_seen>src[s.source].last_seen))src[s.source].last_seen=s.last_seen;kind[s.kind]=(kind[s.kind]||0)+1}
      return{total:rows.length,sources:Object.entries(src).map(([id,v])=>({id,...v})),kinds:Object.entries(kind).map(([id,n])=>({id,text:MS.KINDS[id]||id,n}))}}],
    // diễn biến theo giai đoạn: ?range=7d|30d|90d|1y|5y|all &param=do &bucket=hour|day|week|month|quarter|year (đọc chuỗi Con Nước đã lưu)
    ['GET',/^\/v2\/mstations\/([\w.:%-]+)\/history$/,'read',async(req,u,m)=>{needDb();const id=decodeURIComponent(m[1]);const s=(await db.get('monitoring_stations',{id}).catch(()=>[]))[0];if(!s)throw fail(404,'không có trạm');
      const p=u.searchParams;const range=SR.pickRange(p.get('range'),s.kind);const days=SR.RANGES[range][0];
      const [rows,first]=await Promise.all([mstationRows(id,days?new Date(now()-days*DAY).toISOString():null),
        db.get('mstation_readings',{station_id:id},{order:'at.asc',limit:1,select:'at'}).catch(()=>[])]);
      const h=SR.history({station:s,rows,range,param:p.get('param'),bucket:p.get('bucket'),now:now(),paramName,thresholds});
      const blocked=seriesAllowed(s.source)?null:SERIES_BLOCKED[s.source];
      return{station:msOut(s),...h,stored_since:first[0]?first[0].at:null,
        note:blocked?'Nguồn này không cho lưu chuỗi ('+blocked+') – chỉ có giá trị mới nhất.':
          'Số liệu do nguồn công bố, Con Nước lưu lại vào CSDL riêng (trạm tự động mỗi giờ; số đo cũ hơn 180 ngày giữ 1 lượt / 6 giờ). Biểu đồ: trung bình và khoảng nhỏ nhất – lớn nhất mỗi khung. Mức ô nhiễm: từng lượt đo theo QCVN 08:2023 (như bản đồ). Không nội suy.'}}],
    ['GET',/^\/v2\/mstations\/([\w.:%-]+)$/,'read',async(req,u,m)=>{needDb();const id=decodeURIComponent(m[1]);const s=(await db.get('monitoring_stations',{id}).catch(()=>[]))[0];if(!s)throw fail(404,'không có trạm');
      const rs=await db.get('mstation_readings',{station_id:id},{order:'at.desc',limit:1000,select:'at,v,kind'}).catch(()=>[]);
      const params={};for(const r of rs)for(const k of Object.keys(r.v||{}))params[k]=(params[k]||0)+1;
      return{station:msOut(s),meta:s.meta||null,measurements:readingsAsMeas(s,rs.slice(0,40)).slice(0,100).map(measOut),
        params:Object.entries(params).map(([code,n])=>({code,name:paramName(code),n})).sort((a,b)=>b.n-a.n),
        series_stored:rs.length,series_policy:seriesAllowed(s.source)?null:SERIES_BLOCKED[s.source],
        note:'Số liệu do nguồn công bố – Con Nước không đo, nhưng lưu lại mọi lượt vào CSDL riêng để xem diễn biến. Ghi rõ là thực đo, bản tin hay dự báo; không nội suy.'}}],
    // ---- Trạm & tình trạng trạm ----
    ['GET',/^\/v2\/stations$/,'read',async(req,u,m,k)=>{needDb();try{return{stations:await Promise.all((await myStations(own(k))).map(stationHealth))}}catch(e){throw noTbl(e)}}],
    ['POST',/^\/v2\/stations$/,'measure',async(req,u,m,k)=>{needDb();const q=await json(req);try{const have=await myStations(own(k));if(have.length>=20)throw fail(400,'tối đa 20 trạm');
      return{station:await S.addStation(db,own(k),q)}}catch(e){throw noTbl(e)}}],
    ['GET',/^\/v2\/stations\/(\d+)$/,'read',async(req,u,m,k)=>{needDb();try{const st=(await db.get('stations',{id:+m[1],owner:own(k)}))[0];if(!st)throw fail(404,'không có trạm');
      const last=await db.get('measurements',{station_id:st.id},{order:'at.desc',limit:100}).catch(()=>[]);return{station:await stationHealth(st),latest:last.map(measOut)}}catch(e){throw noTbl(e)}}],
    ['POST',/^\/v2\/stations\/(\d+)$/,'measure',async(req,u,m,k)=>{needDb();const q=await json(req);try{const st=(await db.get('stations',{id:+m[1],owner:own(k)}))[0];if(!st)throw fail(404,'không có trạm');
      if(q.active===false){await db.update('stations',{id:st.id},{active:false});await audit(db,{actor:own(k),action:'station.remove',entity:'stations',entity_id:st.id});return{ok:true}}
      const c=S.cleanStation({...st,...q});await db.update('stations',{id:st.id},{name:c.name,interval_min:c.interval_min,calibration_due:c.calibration_due,notes:c.notes,params:c.params});
      await audit(db,{actor:own(k),action:'station.update',entity:'stations',entity_id:st.id,detail:{calibration_due:c.calibration_due}});return{station:await stationHealth({...st,...c})}}catch(e){throw noTbl(e)}}],
    ['POST',/^\/v2\/stations\/(\d+)\/readings$/,'measure',async(req,u,m,k)=>{needDb();const b=await body(req);try{const st=(await db.get('stations',{id:+m[1],owner:own(k)}))[0];if(!st)throw fail(404,'không có trạm');
      return S.pushReadings(db,st,b,{owner:own(k)})}catch(e){throw noTbl(e)}}],
    // ---- Cảnh báo ----
    ['GET',/^\/v2\/alerts$/,'watch',async(req,u,m,k)=>{needDb();try{const run=u.searchParams.get('run')!=='0'?await maybeRunAlerts(own(k)):null;
      const [alerts,rules]=await Promise.all([db.get('alerts',{owner:own(k)},{order:'at.desc',limit:100}),db.get('alert_rules',{owner:own(k)},{order:'created_at.desc',limit:100})]);
      return{alerts,rules:rules.map(r=>({...r,kind_text:AL.KINDS[r.kind]})),run}}catch(e){throw noTbl(e)}}],
    ['POST',/^\/v2\/alerts\/rules$/,'watch',async(req,u,m,k)=>{needDb();const q=await json(req);try{const [stations,watches,have]=await Promise.all([myStations(own(k)),db.get('watches',{owner:own(k),active:true}),db.get('alert_rules',{owner:own(k),active:true})]);
      if(have.length>=30)throw fail(400,'tối đa 30 luật cảnh báo');let r;try{r=AL.cleanRule(q,{stations,watches})}catch(e){throw fail(400,e.message)}
      const row=(await db.insert('alert_rules',{...r,owner:own(k),active:true}))[0];await audit(db,{actor:own(k),action:'alert.rule.add',entity:'alert_rules',entity_id:row.id,detail:{kind:r.kind}});
      lastAlertRun.delete(own(k));return{rule:{...row,kind_text:AL.KINDS[row.kind]}}}catch(e){throw noTbl(e)}}],
    ['POST',/^\/v2\/alerts\/rules\/(\d+)$/,'watch',async(req,u,m,k)=>{needDb();const q=await json(req);try{const r=(await db.get('alert_rules',{id:+m[1],owner:own(k)}))[0];if(!r)throw fail(404,'không có luật');
      const patch={};if(q.active!=null)patch.active=!!q.active;await db.update('alert_rules',{id:r.id},patch);await audit(db,{actor:own(k),action:q.active===false?'alert.rule.off':'alert.rule.update',entity:'alert_rules',entity_id:r.id});
      return{ok:true}}catch(e){throw noTbl(e)}}],
    ['POST',/^\/v2\/alerts\/(\d+)\/read$/,'watch',async(req,u,m,k)=>{needDb();try{await db.update('alerts',{id:+m[1],owner:own(k)},{read:true});return{ok:true}}catch(e){throw noTbl(e)}}],
    // ---- Theo dõi: xoá, thẻ điểm ----
    ['POST',/^\/v2\/watches\/(\d+)\/delete$/,'watch',async(req,u,m,k)=>{needDb();const w=(await db.get('watches',{id:+m[1],owner:own(k)}))[0];if(!w)throw fail(404,'không có điểm theo dõi');
      await db.update('watches',{id:w.id},{active:false});await audit(db,{actor:own(k),action:'watch.remove',entity:'watches',entity_id:w.id});return{ok:true}}],
    ['GET',/^\/v2\/watches\/(\d+)\/brief$/,'watch',async(req,u,m,k)=>{needDb();const w=(await db.get('watches',{id:+m[1],owner:own(k)}))[0];if(!w)throw fail(404,'không có điểm theo dõi');
      const [b,d]=await Promise.all([brief(w.lat,w.lon,w.label,'song'),watchDigest(w)]);return{watch:w,brief:b,digest:d}}],
    // ---- Nhật ký thao tác ----
    ['GET',/^\/v2\/audit$/,'read',async(req,u,m,k)=>{needDb();const p=u.searchParams;const w={};if(p.get('entity_id'))w.entity_id=p.get('entity_id');
      if(!(k.scopes.includes('admin')||k.scopes.includes('review'))||k.device)w.actor=own(k);
      return{log:await db.get('audit_log',w,{order:'at.desc',limit:Math.min(300,+p.get('limit')||100)})}}],
  ]}
module.exports={appRoutes,LAYERS};
