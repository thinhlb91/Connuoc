#!/usr/bin/env node
// Đồng bộ dữ liệu giữa CSDL Supabase và tệp tạm trong máy chạy job (GitHub chỉ giữ code, không giữ dữ liệu).
//   node tools/db_sync.js pull kttv salinity geocache      → tải trạng thái mới nhất từ CSDL ra data/…, tides/… (để job đọc)
//   node tools/db_sync.js push kttv salinity geocache      → ghi kết quả job vào CSDL
//   node tools/db_sync.js push all                         → đưa toàn bộ tệp hiện có lên CSDL (lần đầu chuyển dữ liệu)
// Cần SUPABASE_SERVICE_ROLE_KEY (GitHub Secrets). SUPABASE_URL mặc định là project Con Nước.
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const BASE=require('../server/config').load().db,KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
// Supabase chặn khoá bí mật nếu User-Agent giống trình duyệt → tên máy chủ; khoá sb_secret_ chỉ đi qua apikey
const H={apikey:KEY,'Content-Type':'application/json','User-Agent':'connuoc-db-sync/1.0 (GitHub Actions)'};if(KEY&&!KEY.startsWith('sb_'))H.Authorization='Bearer '+KEY;
const SNAP={kttv:'tides/kttv.json',salinity:'data/salinity.json',fresh:'data/fresh.json',occ_vn:'data/occ_vn.json',basins:'data/basins.json',water_species:'data/water_species.json',congdong:'data/congdong.json'};
const STATE={geocache:'data/geocache.json',places_vn:'data/places_vn.json'};
const NEWS={stocking:{table:'stocking_news',file:'data/stocking.json',seen:'stocking_seen',src:'Google News RSS (tin báo chí Việt Nam), đọc bài gốc'},
            pollution:{table:'pollution_news',file:'data/pollution.json',seen:'onhiem_seen',src:'Google News RSS + RSS báo Việt Nam – tin cá chết, ô nhiễm kênh rạch'}};
const ALL=[...Object.keys(SNAP),...Object.keys(STATE),...Object.keys(NEWS)];
const fold=s=>String(s||'').normalize('NFC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');
const coreKey=n=>fold(n).replace(/^(ho dieu hoa|ho|song|kenh|kinh|rach|muong|lach|suoi|dam|vinh|pha|cua song)\s+/,'').trim();
// khoá tên vùng nước của tin: tên lõi ("lam", "tri an") + tên kèm loại ("song lam") – app hỏi bằng tên kèm loại khi tên lõi ngắn
const typedKey=n=>fold(n).replace(/^ho dieu hoa\s+/,'ho ').trim();
const waterKeys=e=>{const ns=(e.places||[e.place_text]).filter(Boolean);return[...new Set([...ns.map(coreKey),...ns.map(typedKey)].filter(k=>k.length>=2))]};
const rd=f=>{try{return JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'))}catch(e){return null}};
const wr=(f,o)=>{fs.mkdirSync(path.dirname(path.join(ROOT,f)),{recursive:true});fs.writeFileSync(path.join(ROOT,f),JSON.stringify(o))};
async function api(p,opt={}){const r=await fetch(BASE+'/rest/v1/'+p,{...opt,headers:{...H,...(opt.headers||{})}});
  if(!r.ok)throw new Error(`${opt.method||'GET'} ${p.split('?')[0]} → ${r.status} ${(await r.text()).slice(0,300)}`);return r.status===204?null:r.json().catch(()=>null)}
const upsert=(t,rows,conflict)=>api(`${t}?on_conflict=${conflict}`,{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows)});
async function getState(k){const j=await api(`job_state?key=eq.${k}&select=data`);return j&&j[0]?j[0].data:null}
const putState=(k,data)=>upsert('job_state',[{key:k,data,updated_at:new Date().toISOString()}],'key');

// ---- tin: bản ghi job ↔ hàng CSDL ----
function stockRow(e){return{id:e.id,date:e.date,title:e.title,url:e.url,source:e.source||null,province:e.province||null,place_text:e.place_text||null,
  lat:e.place?e.place.lat:null,lon:e.place?e.place.lon:null,species:e.species||[],raw:e,updated_at:new Date().toISOString()}}
function polRow(e){const g=e.geom||null;return{id:e.id,date:e.date,title:e.title,url:e.url,source:e.source||null,kinds:e.kind||[],province:e.province||null,place_text:e.place_text||null,
  water_keys:waterKeys(e),title_fold:fold(e.title),
  lat:e.place?e.place.lat:null,lon:e.place?e.place.lon:null,geo_via:e.place?e.place.via:null,species:e.species||[],sources:e.sources||[],read_body:!!e.read_body,
  geom:g,min_lat:g?Math.min(...g.map(p=>p[0])):null,max_lat:g?Math.max(...g.map(p=>p[0])):null,min_lon:g?Math.min(...g.map(p=>p[1])):null,max_lon:g?Math.max(...g.map(p=>p[1])):null,
  raw:e,updated_at:new Date().toISOString()}}
// hàng cũ chưa có raw (ghi trước khi chuyển) → dựng lại bản ghi
// M2: toạ độ do lớp bằng chứng định vị / người duyệt ghi thẳng vào cột lat/lon (raw chưa có) → giữ lại, không để lượt push sau xoá mất
function polFromRow(r){if(r.raw&&!r.raw.place&&r.lat!=null)return{...r.raw,place:{name:r.place_text||'',lat:r.lat,lon:r.lon,via:r.geo_via||'định vị bổ sung'}};
  return r.raw||{id:r.id,kind:r.kinds||[],date:r.date,title:r.title,source:r.source,url:r.url,province:r.province||'',
  place:r.lat!=null?{name:r.place_text,lat:r.lat,lon:r.lon,via:r.geo_via}:null,place_text:r.place_text||'',species:r.species||[],read_body:r.read_body,sources:r.sources||[],geom:r.geom||undefined}}

async function pull(k){
  if(SNAP[k]){const j=await api(`app_data?key=eq.${k}&select=data`);if(!j||!j[0])return console.log(`· ${k}: CSDL chưa có – giữ tệp hiện có`);wr(SNAP[k],j[0].data);return console.log(`↓ ${k}`)}
  if(STATE[k]){const d=await getState(k);if(d==null)return console.log(`· ${k}: CSDL chưa có`);wr(STATE[k],d);return console.log(`↓ ${k}`)}
  const N=NEWS[k];const rows=await api(`${N.table}?select=*&order=date.desc&limit=5000`);const seen=await getState(N.seen);
  if(!rows.length&&!seen)return console.log(`· ${k}: CSDL chưa có – giữ tệp hiện có`);
  const events=rows.map(r=>k==='pollution'?polFromRow(r):r.raw);wr(N.file,{updated:new Date().toISOString(),source:N.src,events,seen:seen||[]});console.log(`↓ ${k}: ${events.length} tin`)}

async function push(k){
  if(SNAP[k]){const d=rd(SNAP[k]);if(!d)return console.log(`· ${k}: không có tệp ${SNAP[k]} – bỏ qua`);
    await upsert('app_data',[{key:k,data:d,source:d.source||d.sources&&JSON.stringify(d.sources).slice(0,300)||null,updated_at:new Date().toISOString()}],'key');return console.log(`↑ ${k}`)}
  if(STATE[k]){let d=rd(STATE[k]);if(d==null)return console.log(`· ${k}: không có tệp`);
    // nhiều job cùng dùng cache toạ độ → gộp với bản trong CSDL thay vì ghi đè
    if(d&&typeof d==='object'&&!Array.isArray(d)){const cur=await getState(k).catch(()=>null);if(cur&&typeof cur==='object')d={...cur,...d}}
    await putState(k,d);return console.log(`↑ ${k}`)}
  const N=NEWS[k];const d=rd(N.file);if(!d)return console.log(`· ${k}: không có tệp ${N.file}`);
  const rows=d.events.map(k==='pollution'?polRow:stockRow);
  // tin KHÔNG có toạ độ trong tệp job: bỏ hẳn cột lat/lon/geo_via khỏi lệnh ghi → toạ độ lớp bằng chứng (M2) / người duyệt ghi thẳng vào
  // CSDL trong lúc job đang chạy KHÔNG bị ghi đè thành rỗng (trước 26/11/2026: job tin chạy lâu, ghi lại toàn bộ → mất toạ độ M2)
  const noLoc=r=>{const {lat,lon,geo_via,...rest}=r;return rest};
  const withLoc=rows.filter(r=>r.lat!=null),without=rows.filter(r=>r.lat==null).map(noLoc);
  for(const set of [withLoc,without])for(let i=0;i<set.length;i+=200)await upsert(N.table,set.slice(i,i+200),'id');
  // job giữ 2 năm → xoá tin cũ hơn trong CSDL
  const cut=new Date(Date.now()-730*864e5).toISOString().slice(0,10);await api(`${N.table}?date=lt.${cut}`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
  if(d.seen)await putState(N.seen,d.seen);console.log(`↑ ${k}: ${rows.length} tin`)}

(async()=>{const [cmd,...ks0]=process.argv.slice(2);const ks=ks0.includes('all')?ALL:ks0;
  if(!['pull','push'].includes(cmd)||!ks.length||ks.some(k=>!ALL.includes(k))){console.error('Dùng: node tools/db_sync.js pull|push <'+ALL.join('|')+'|all> …');process.exit(2)}
  if(!KEY){console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY');process.exit(cmd==='pull'?0:1)}
  let bad=0;for(const k of ks){try{await (cmd==='pull'?pull:push)(k)}catch(e){bad++;console.error(`✗ ${k}: ${e.message}`)}}
  if(bad&&cmd==='push')process.exit(1)})();
