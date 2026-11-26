#!/usr/bin/env node
// ================= ĐỒNG BỘ LỚP BẰNG CHỨNG (M1–M2) – chạy trên Oracle sau các job dữ liệu, hoặc chạy tay =================
//   node tools/intel_sync.js datasets              nạp bảng kê giấy phép (server/intel/licenses.js) → datasets
//   node tools/intel_sync.js events                pollution_news → events + documents (idempotent; tin mới thêm, tin cũ cập nhật)
//   node tools/intel_sync.js geocode [--limit 30] [--dry] [--propagate] [--retry]
//                                                   M2: định vị sự kiện chưa có toạ độ (Nominatim ≤ 1 yêu cầu/giây). --dry: chỉ đo, không ghi
//   node tools/intel_sync.js propagate             chép toạ độ đã chốt (events auto/approved) → pollution_news còn trống
//   node tools/intel_sync.js history               M1: ảnh chụp mức các đoạn pz_* → assessments (chỉ thay đổi) + thống kê toàn quốc
//   node tools/intel_sync.js salinity              M1: bản tin mặn app_data.salinity → measurements (chuỗi theo mùa)
//   node tools/intel_sync.js digests               M7: gửi bản tin điểm theo dõi (notify_url: ntfy / webhook) khi có điều cần chú ý
//   node tools/intel_sync.js key <chủ> <scope,scope> [hạn mức/ngày]   tạo khoá API (in khoá 1 lần, chỉ lưu mã băm)
// Cần SUPABASE_SERVICE_ROLE_KEY (hoặc INTEL_DB_KEY). Không bao giờ in khoá service role.
'use strict';
const path=require('path');const I=p=>require(path.join(__dirname,'..','server','intel',p));
const {fromEnv,memDb}=I('db');const {DATASETS}=I('licenses');const H=I('history');const G=I('geocode');const {hashKey,newKey,SCOPES}=I('keys');
const UA={'User-Agent':process.env.CN_UA||'ConNuoc-data-job/1.0'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);

// tin (pollution_news) → sự kiện. Mã sự kiện = mã tin (ổn định). Đoạn trích ≤ 300 ký tự (không lưu toàn văn).
function newsToEvent(n){return{id:n.id,kinds:n.kinds||[],title:n.title,occurred_on:n.date,province:n.province||null,place_text:n.place_text||null,
  status:'observed',lat:n.lat??null,lon:n.lon??null,loc_status:n.lat!=null?'approved':'none',loc_confidence:n.lat!=null?1:null,updated_at:new Date().toISOString()}}
function newsToDocs(n){const src=Array.isArray(n.sources)&&n.sources.length?n.sources:[{url:n.url,name:n.source,title:n.title}];
  return src.filter(s=>s&&s.url).map((s,i)=>({id:require('crypto').createHash('md5').update(s.url).digest('hex').slice(0,20)   /* = substr(md5(url),1,20) của bản nạp SQL */,dataset_id:'news',url:s.url,publisher:s.name||n.source||null,
    title:s.title||n.title,published_at:n.date,
    // đoạn trích + mã băm chỉ thuộc bài GỐC (nguồn đầu tiên) – job tin chỉ đọc bài đó; nguồn trùng khác để null
    excerpt:i===0?docExcerpt(n):null,sha256:i===0?(raw(n).body_sha||null):null}))}
const raw=n=>n.raw||n;
const docExcerpt=n=>{const e=raw(n).excerpt;return e?String(e).slice(0,500):null};
// trạng thái trích nơi của 1 tin: có nơi cụ thể / chỉ tỉnh / không có nơi / không đọc được bài (tin cũ chưa có trường extract → suy từ dữ liệu)
function extractStatus(n){const r=raw(n);if(r.extract)return r.extract;if(n.read_body===false||r.read_body===false)return'khong_doc_duoc';
  return n.place_text||r.place_text?'noi_cu_the':n.province||r.province?'chi_tinh':'khong_noi'}
async function syncEvents(db,news){const evs=news.map(newsToEvent);
  // giữ vị trí đã duyệt / tự định vị của M2: tin chưa có toạ độ thì KHÔNG ghi đè lat/lon, loc_status của sự kiện đã có
  const have=new Map((await db.get('events',{},{select:'id,lat,lon,loc_status',limit:100000})).map(e=>[e.id,e]));
  const rows=evs.map(e=>{const o=have.get(e.id);if(o&&e.lat==null){const {lat,lon,loc_status,loc_confidence,...rest}=e;return rest}return e});
  const fresh=rows.filter(r=>!have.has(r.id)),upd=rows.filter(r=>have.has(r.id));
  for(let i=0;i<fresh.length;i+=200)await db.insert('events',fresh.slice(i,i+200),{onConflict:'id',upsert:true});
  for(const r of upd)await db.update('events',{id:r.id},r);
  // nhiều tin trỏ cùng 1 bài (cùng mã tài liệu): Postgres không cho 1 lệnh upsert sửa 1 dòng 2 lần (lỗi 21000) → gộp, ưu tiên bản có đoạn trích
  const all=news.flatMap(n=>newsToDocs(n).map(d=>({d,ev:n.id})));const byId=new Map();
  for(const x of all){const o=byId.get(x.d.id);if(!o||(!o.excerpt&&x.d.excerpt))byId.set(x.d.id,x.d)}
  const docs=all.map(x=>({d:byId.get(x.d.id),ev:x.ev}));const uniqDocs=[...byId.values()];
  const links=[...new Map(all.map(x=>[x.ev+'|'+x.d.id,{event_id:x.ev,document_id:x.d.id}])).values()];
  // upsert: tài liệu cũ được điền đoạn trích / mã băm khi job tin có (REEXTRACT=1 đọc lại bài cũ); collected_at giữ nguyên
  for(let i=0;i<uniqDocs.length;i+=200)await db.insert('documents',uniqDocs.slice(i,i+200),{onConflict:'id',upsert:true});
  for(let i=0;i<links.length;i+=200)await db.insert('event_documents',links.slice(i,i+200),{onConflict:'event_id,document_id'});
  const st={};for(const n of news){const k=extractStatus(n);st[k]=(st[k]||0)+1}
  return{events:evs.length,new:fresh.length,docs:docs.length,excerpt:uniqDocs.filter(d=>d.excerpt).length,extract:st}}

async function main(){const [cmd,...args]=process.argv.slice(2);const flag=f=>args.includes(f);const opt=(f,d)=>{const i=args.indexOf(f);return i>=0?args[i+1]:d};
  const dry=flag('--dry');let db=fromEnv();
  if(!db&&!dry){console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY / INTEL_DB_KEY');process.exit(1)}
  const pub=require('../server/intel/db').restDb({url:require('../server/config').load().db,key:require('../server/config').load().key});   // đọc dữ liệu công khai
  if(cmd==='datasets'){// PostgREST nạp nhiều hàng: mọi hàng phải CÙNG tập khoá (PGRST102 "All object keys must match") → điền null cho khoá thiếu
    const now=new Date().toISOString(),keys=[...new Set(DATASETS.flatMap(d=>Object.keys(d)))];
    await db.insert('datasets',DATASETS.map(d=>{const r={};for(const k of keys)r[k]=d[k]===undefined?null:d[k];r.updated_at=now;return r}),{onConflict:'id',upsert:true});log('datasets:',DATASETS.length)}
  else if(cmd==='events'){const news=await (db||pub).get('pollution_news',{},{order:'date.desc',limit:5000});
    if(dry){log('tin:',news.length,'(dry – không ghi)');return}log('events:',await syncEvents(db,news))}
  // chép lại toạ độ đã chốt (M2 tự định vị / người duyệt) từ events → pollution_news còn trống (sửa 1 lần sau lỗi job tin ghi đè, 26/11/2026)
  else if(cmd==='propagate'){const evs=(await db.get('events',{loc_status:['in',['auto','approved']]},{limit:5000})).filter(e=>e.lat!=null);let n=0;
    for(const e of evs){const r=await db.update('pollution_news',{id:e.id,lat:['is',null]},{lat:e.lat,lon:e.lon,geo_via:(e.loc_status==='auto'?'M2 tự định vị':'Duyệt tay')+` (khôi phục; tin cậy ${e.loc_confidence??'duyệt tay'})`}).catch(()=>[]);n+=r.length}
    log('propagate:',JSON.stringify({su_kien_co_toa_do:evs.length,da_chep_lai:n}))}
  else if(cmd==='geocode'){const lim=+opt('--limit',30);let evs;
    if(dry){const news=await pub.get('pollution_news',{},{order:'date.desc',limit:5000});evs=news.map(newsToEvent);db=memDb({events:evs})}
    // tin CHƯA THỬ (loc_confidence null) trước; --retry: thử lại cả tin đã thử không ra (khi quy tắc định vị đổi)
    // --retry: + tin CHỜ DUYỆT chưa ai duyệt (tính lại ứng viên bằng quy tắc mới) + tin đã thử không ra
    else{const fresh=await db.get('events',{loc_status:'none',loc_confidence:['is',null]},{order:'occurred_on.desc',limit:lim});evs=fresh;
      if(flag('--retry')){for(const w of [{loc_status:'review'},{loc_status:'none',loc_confidence:0}]){if(evs.length>=lim)break;
        evs=evs.concat(await db.get('events',w,{order:'occurred_on.desc',limit:lim-evs.length}))}}}
    evs=evs.filter(e=>e.lat==null).slice(0,lim);
    // Nominatim: ≤ 1 yêu cầu/giây, thử lại khi bị giới hạn; trang lỗi (HTML) không bị coi là "không có kết quả"
    const nominatim=G.politeNominatim(async url=>{const r=await fetch(url,{headers:{...UA,'Accept-Language':'vi'}});if(!r.ok)throw new Error('Nominatim '+r.status);return JSON.parse(await r.text())});
    const st=await G.geocodeEvents(db,evs,{nominatim,sleepMs:1100,propagate:flag('--propagate')&&!dry});
    log('geocode:',JSON.stringify(st));
    if(dry){const locs=await db.get('event_locations',{});for(const e of await db.get('events',{}))if(e.loc_status&&e.loc_status!=='none'){const c=locs.filter(l=>l.event_id===e.id).sort((a,b)=>b.score-a.score)[0];
        log(`  [${e.loc_status}] ${e.title.slice(0,70)} → ${c?c.label+' ('+c.score+')':'-'}`)}}}
  else if(cmd==='history'){const meta=(await pub.get('app_data',{key:'pz_meta'}))[0];if(!meta){log('chưa có pz_meta');return}
    const keys=Object.keys(meta.data.tiles||{});const tiles=[];for(let i=0;i<keys.length;i+=50){const rows=await pub.get('app_data',{key:['in',keys.slice(i,i+50)]},{select:'key,data'});for(const r of rows)tiles.push(r.data)}
    const prevRow=(await db.get('job_state',{key:'pz_hist'}))[0];const prev=prevRow?H.unpackSnap(prevRow.data.snap):null;
    const version=`pz-${meta.data.v}@${String(meta.updated_at).slice(0,16)}`;
    if(dry){const snap=H.snapshot(tiles);log('history (dry):',JSON.stringify({...H.nationalStats(snap),diff:prev?(({added,changed,removed})=>({added:added.length,changed:changed.length,removed:removed.length}))(H.diffSnap(prev,snap)):'mốc đầu'}));return}
    const r=await H.recordPz(db,tiles,{version,prev});
    await db.insert('job_state',{key:'pz_hist',data:{snap:H.packSnap(r.snap),at:new Date().toISOString(),version},updated_at:new Date().toISOString()},{onConflict:'key',upsert:true});
    log('history:',JSON.stringify({written:r.written,diff:r.diff,stats:r.stats}))}
  else if(cmd==='salinity'){const s=(await pub.get('app_data',{key:'salinity'}))[0];if(!s){log('chưa có bản tin mặn');return}
    if(dry){log('salinity (dry):',H.salinityRows(s.data).length,'trạm');return}log('salinity: thêm',await H.recordSalinity(db,s.data),'số đo (bản tin',s.data.issued+')')}
  else if(cmd==='digests'){// M7: gửi bản tin cho điểm theo dõi có notify_url (chỉ khi có điều cần chú ý)
    const W=I('watch');const ws=(await db.get('watches',{active:true},{limit:1000})).filter(w=>w.notify_url);const sal=((await pub.get('app_data',{key:'salinity'}))[0]||{}).data||null;let n=0;
    for(const w of ws){const d0=w.radius_km/110.5,e0=w.radius_km/(111.3*Math.cos(w.lat*Math.PI/180));const box={lat:[['gte',w.lat-d0],['lte',w.lat+d0]],lon:[['gte',w.lon-e0],['lte',w.lon+e0]]};
      const [evs,ms]=await Promise.all([db.get('events',box,{limit:500}),db.get('measurements',box,{limit:500})]);
      const d=W.digest(w,{events:evs,measurements:ms,salinity:sal,since:w.last_digest||null});
      if(dry){log(`  [dry] ${w.label}: ${d.summary}, ${d.items.length} mục`);continue}
      const r=await W.sendDigest(w,d).catch(e=>({sent:false,why:e.message}));if(r.sent){n++;await db.update('watches',{id:w.id},{last_digest:new Date().toISOString()})}}
    log('digests: gửi',n,'/',ws.length,'điểm có đường dẫn nhận')}
  else if(cmd==='alerts'){// app Hồ Sơ: chạy mọi luật cảnh báo đang bật (ngưỡng kéo dài, thiếu dữ liệu, sự kiện mới, mặn) – chỉ báo khi CHUYỂN sang vi phạm
    if(dry){log('alerts (dry): bỏ qua');return}const r=await I('alerts').runAlerts(db,{});log('alerts:',JSON.stringify(r))}
  else if(cmd==='key'){const [owner,sc,lim]=args;if(!owner||!sc){console.error('Dùng: key <chủ> <scope,scope> [hạn mức/ngày]');process.exit(2)}
    const scopes=sc.split(',').filter(s=>SCOPES.includes(s));if(!scopes.length){console.error('scope hợp lệ: '+SCOPES.join(', '));process.exit(2)}
    const k=newKey();await db.insert('api_keys',{key_hash:hashKey(k),owner,scopes,day_limit:+lim||5000,active:true});
    console.log(`Khoá cho "${owner}" (${scopes.join(',')}) – CHỈ HIỆN 1 LẦN, lưu lại ngay:\n${k}`)}
  else{console.error('Lệnh: datasets | events | geocode | propagate | history | salinity | digests | key');process.exit(2)}}
if(require.main===module)main().catch(e=>{console.error(e.message||e);process.exit(1)});
module.exports={newsToEvent,newsToDocs,extractStatus,syncEvents};
