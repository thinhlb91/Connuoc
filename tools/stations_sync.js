#!/usr/bin/env node
// ================= ĐỒNG BỘ TRẠM QUAN TRẮC CÔNG KHAI → monitoring_stations + CHUỖI số đo mstation_readings =================
// Chạy MỖI GIỜ (Oracle: crontab "stations"; GitHub: stations.yml cho nguồn chặn Oracle). Mỗi nguồn có nhịp riêng (minHours) –
// lượt chưa tới hạn thì bỏ nguồn đó. Mọi số liệu THỰC ĐO / BẢN TIN lấy về được lưu vào mstation_readings (trừ nguồn giấy phép không cho –
// server/intel/licenses.js SERIES_BLOCKED) → biểu đồ diễn biến đọc CSDL riêng, không phụ thuộc nguồn bên thứ 3.
//   node tools/stations_sync.js                 mọi nguồn
//   node tools/stations_sync.js kttv_tide osm   chỉ vài nguồn
//   node tools/stations_sync.js --skip cantho,osm   mọi nguồn trừ vài nguồn (máy Oracle bị Cần Thơ chặn → GitHub Actions chạy: workflow stations.yml)
//   node tools/stations_sync.js --dry           tải + chuẩn hoá, in thống kê, không ghi CSDL
//   node tools/stations_sync.js --list          liệt kê nguồn
//   node tools/stations_sync.js --force         bỏ qua nhịp minHours (chạy mọi nguồn ngay)
//   node tools/stations_sync.js --thin [ngày]   thưa chuỗi trạm tự động cũ hơn N ngày (mặc định 180) còn 1 lượt / 6 giờ (RPC mstation_thin)
// Nạp lùi lịch sử MKDC: MKDC_FROM=2010 node tools/stations_sync.js mkdc_wq --force
// Mỗi nguồn = 1 bộ chuyển đổi: {dataset, storeReadings?, load(ctx) → {stations, readings}}. Nguồn mạng nằm ở tools/stations/*.js.
// Lỗi 1 nguồn không làm hỏng nguồn khác. Cần SUPABASE_SERVICE_ROLE_KEY (trừ --dry).
'use strict';
const path=require('path'),fs=require('fs');const I=p=>require(path.join(__dirname,'..','server','intel',p));
const M=I('mstations');const {DATASETS,seriesAllowed}=I('licenses');const {fromEnv,restDb,getAll}=I('db');
const UA={'User-Agent':process.env.CN_UA||'ConNuoc-data-job/1.0'};
const log=(...a)=>console.log(new Date().toISOString().slice(11,19),...a);
const pub=restDb({url:require('../server/config').load().db,key:require('../server/config').load().key});
const ctx={UA,log,
  async appData(key){const r=(await pub.get('app_data',{key}))[0];return r?r.data:null},
  async fetchJSON(url,opt={}){const r=await fetch(url,{...opt,headers:{...UA,...(opt.headers||{})},signal:AbortSignal.timeout(opt.timeout||60e3)});
    if(!r.ok)throw new Error(`${url} → HTTP ${r.status}`);return r.json()},
  async fetchText(url,opt={}){const r=await fetch(url,{...opt,headers:{...UA,...(opt.headers||{})},signal:AbortSignal.timeout(opt.timeout||60e3)});
    if(!r.ok)throw new Error(`${url} → HTTP ${r.status}`);return r.text()},
  async overpass(q){for(const u of ['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.kumi.systems/api/interpreter']){
      try{const r=await fetch(u,{method:'POST',headers:{...UA,'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q),signal:AbortSignal.timeout(180e3)});
        if(r.ok)return r.json()}catch(e){}}throw new Error('Overpass không trả lời')}};
// nguồn có sẵn trong CSDL / OSM + mọi tệp tools/stations/*.js
const ADAPTERS={
  kttv_tide:{minHours:12,name:'KTTV – trạm dự báo thuỷ triều',dataset:'kttv',load:async c=>M.fromKttvTide(await c.appData('kttv'))},
  kttv_salinity:{minHours:6,name:'KTTV – trạm đo mặn (bản tin xâm nhập mặn)',dataset:'kttv',load:async c=>M.fromKttvSalinity(await c.appData('salinity'))},
  osm:{minHours:168,name:'OpenStreetMap – trạm đo nước (man_made=monitoring_station)',dataset:'osm',load:async c=>M.fromOsm(await c.overpass(M.OSM_QL))}};
for(const f of fs.readdirSync(path.join(__dirname,'stations')).filter(f=>f.endsWith('.js'))){const a=require(path.join(__dirname,'stations',f));ADAPTERS[a.id||f.replace(/\.js$/,'')]=a}

// nhịp lưu chuỗi theo loại trạm (giờ): trạm tự động làm tròn thời điểm về đầu khung → mỗi khung 1 dòng (lượt đầu tiên trong khung được giữ)
const SAMPLE_H={chat_luong_tu_dong:1,man:1,muc_nuoc:1,trieu:1,khi_tuong_thuy_van:1,nuoc_duoi_dat:6,xa_thai:24,khac:6,chat_luong_dinh_ky:0};
const SERIES_KINDS=new Set(['thuc_do','ban_tin']);
// gom số đo của 1 lượt → dòng chuỗi {station_id, at, v:{thông số: giá trị}, kind, source}
//   nguồn: raw.readings (chuỗi nguồn trả), raw.history (lịch sử nạp lùi, vd. MKDC), và giá trị MỚI NHẤT của từng trạm (latest)
function seriesRows(id,rows,raw,{now=Date.now()}={}){const byCode=new Map(rows.map(r=>[r.code,r]));const g=new Map();
  const add=(s,at,param,value,kind)=>{if(!s||!at||!param)return;const val=+value;if(!isFinite(val))return;if(kind&&!SERIES_KINDS.has(kind))return;
    const t=Date.parse(at);if(!isFinite(t)||t>now+36e5||t<Date.UTC(1990,0,1))return;
    const h=SAMPLE_H[s.kind]??6;const tt=h?Math.floor(t/(h*36e5))*h*36e5:t;const k=s.id+'|'+tt;
    if(!g.has(k))g.set(k,{station_id:s.id,at:new Date(tt).toISOString(),v:{},kind:kind==='ban_tin'?'ban_tin':'thuc_do',source:id});
    const o=g.get(k);if(o.v[param]==null)o.v[param]=+val.toPrecision(7)};
  for(const r of raw.readings||[])add(byCode.get(r.code),r.at,r.param,r.value,r.kind);
  for(const r of raw.history||[])add(byCode.get(r.code),r.at,r.param,r.value,r.kind);
  for(const s of rows)for(const [p,x] of Object.entries(s.latest||{}))if(x)add(s,x.at,p,x.value,x.kind);
  return[...g.values()]}

// bộ chuyển đổi GẮN chuỗi vào trạm của nguồn khác (a.attach, vd. hcm_wqi → trạm hcm:<mã>): không tạo / sửa trạm, chỉ thêm chuỗi.
// Nhịp minHours theo lần chạy trước ghi ở job_state "stations_run:<mã nguồn>".
async function syncAttach(db,id,a,{dry,force,env=process.env}={}){const t0=Date.now();const sk='stations_run:'+id;
  if(a.minHours&&db&&!dry&&!force){const st=(await db.get('job_state',{key:sk}).catch(()=>[]))[0];
    if(st&&Date.now()-Date.parse(st.updated_at)<a.minHours*3600e3-10*60e3)return{source:id,skipped:`chạy ${((Date.now()-Date.parse(st.updated_at))/3600e3).toFixed(1)} giờ trước (nhịp ${a.minHours} giờ)`}}
  const raw=await a.load({...ctx,db:dry?null:db});
  const codes=new Set([...(raw.history||[]),...(raw.readings||[])].map(r=>r.code));
  const rows=db&&!dry?(await getAll(db,'monitoring_stations',{source:a.attach},{order:'id.asc',select:'id,code,kind'},50000)).filter(r=>codes.has(r.code)).map(r=>({id:r.id,code:r.code,kind:r.kind}))   // chỉ chuỗi của nguồn này (không lấy lại latest của trạm)
    :[...codes].map(c=>({id:a.attach+':'+c,code:c,kind:a.attachKind||'chat_luong_dinh_ky'}));
  const series=seriesAllowed(a.attach,env)&&seriesAllowed(id,env)?seriesRows(id,rows,raw):[];let added=0;
  if(!dry){for(let i=0;i<series.length;i+=1000)added+=(await db.insert('mstation_readings',series.slice(i,i+1000),{onConflict:'station_id,at'})).length;
    await db.insert('job_state',{key:sk,data:{at:new Date().toISOString(),series:series.length,added},updated_at:new Date().toISOString()},{onConflict:'key',upsert:true})}
  return{source:id,attach:a.attach,stations_matched:rows.length,codes:codes.size,series:series.length,series_new:dry?null:added,ms:Date.now()-t0}}

async function syncOne(db,id,a,{dry,force,env=process.env}={}){if(a.attach)return syncAttach(db,id,a,{dry,force,env});const t0=Date.now();
  // nhịp riêng mỗi nguồn: bỏ lượt nếu lần nạp trước chưa quá a.minHours giờ (trừ 10 phút để lịch mỗi giờ không trượt lượt)
  if(a.minHours&&db&&!dry&&!force){const last=(await db.get('monitoring_stations',{source:id},{order:'updated_at.desc',limit:1,select:'updated_at'}).catch(()=>[]))[0];
    if(last&&Date.now()-Date.parse(last.updated_at)<a.minHours*3600e3-10*60e3)return{source:id,skipped:`nạp ${((Date.now()-Date.parse(last.updated_at))/3600e3).toFixed(1)} giờ trước (nhịp ${a.minHours} giờ)`}}
  const raw=await a.load({...ctx,db:dry?null:db});
  const rows=[];const seen=new Set();for(const s of raw.stations||[]){const n=M.normalize(id,s,{dataset:a.dataset});if(!n||seen.has(n.id))continue;seen.add(n.id);rows.push(n)}
  // CHUỖI số đo → mstation_readings (theo giấy phép nguồn)
  const allowed=seriesAllowed(id,env);const series=allowed?seriesRows(id,rows,raw):[];
  // bảng measurements chỉ còn nhận ĐỘ MẶN của trạm (bản tin mặn theo điểm, cảnh báo mặn đọc ở đó); chuỗi đầy đủ nằm ở mstation_readings
  const byCode=new Map(rows.map(r=>[r.code,r]));const meas=[];
  if(a.storeReadings)for(const r of raw.readings||[]){if(r.param!=='salinity'||!r.at||!isFinite(+r.value))continue;const s=byCode.get(r.code);if(!s)continue;
    meas.push({param:r.param,value:+r.value,unit:r.unit||'-',at:r.at,lat:s.lat,lon:s.lon,water:'song',method:'Trạm quan trắc công khai – '+(a.name||id),
      lab:s.operator||s.name,sample_id:`${s.id}|${r.at}`,submitted_by:'job stations',dataset_id:a.dataset,status:'published',mstation_id:s.id})}
  let added=0;
  if(!dry){for(let i=0;i<rows.length;i+=500)await db.insert('monitoring_stations',rows.slice(i,i+500),{onConflict:'id',upsert:true});
    for(let i=0;i<meas.length;i+=500)await db.insert('measurements',meas.slice(i,i+500),{onConflict:'sample_id,param'});
    // trùng (trạm, thời điểm) → bỏ qua: chuỗi đã lưu không bị ghi đè
    try{for(let i=0;i<series.length;i+=1000)added+=(await db.insert('mstation_readings',series.slice(i,i+1000),{onConflict:'station_id,at'})).length}
    catch(e){if(/mstation_readings/.test(e.message)&&/does not exist|42P01|PGRST205/.test(e.message))throw new Error('chưa áp migration 20261127090000_chuoi_so_do_tram.sql');throw e}}
  const kinds={};for(const r of rows)kinds[r.kind]=(kinds[r.kind]||0)+1;
  return{source:id,stations:rows.length,dropped:(raw.stations||[]).length-rows.length,series:series.length,series_new:dry?null:added,
    series_note:allowed?undefined:'không lưu chuỗi (giấy phép)',salinity_meas:meas.length,kinds,ms:Date.now()-t0}}

async function main(){const args=process.argv.slice(2);const dry=args.includes('--dry');
  if(args.includes('--list')){for(const [id,a] of Object.entries(ADAPTERS))console.log(id.padEnd(18),a.dataset.padEnd(14),String(a.minHours||1).padStart(4)+' giờ',seriesAllowed(id)?'chuỗi ✓':'chuỗi ✗',a.name);return}
  if(args.includes('--thin')){const db=fromEnv();if(!db){console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY');process.exit(1)}
    const d=+(args[args.indexOf('--thin')+1])||180;log('thưa chuỗi cũ hơn',d,'ngày → đã xoá',await db.rpc('mstation_thin',{p_days:d}),'dòng');return}
  const si=args.indexOf('--skip');const skip=new Set(si>=0?String(args[si+1]||'').split(','):[]);
  const want=args.filter((a,i)=>!a.startsWith('--')&&!(si>=0&&i===si+1));const ids=(want.length?want:Object.keys(ADAPTERS)).filter(id=>!skip.has(id));
  const db=dry?null:fromEnv();if(!dry&&!db){console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY / INTEL_DB_KEY');process.exit(1)}
  // bảng kê giấy phép phải có trước (khoá ngoại dataset_id)
  if(db){const keys=[...new Set(DATASETS.flatMap(Object.keys))];await db.insert('datasets',DATASETS.map(d=>Object.fromEntries(keys.map(k=>[k,d[k]??null]))),{onConflict:'id',upsert:true})}
  let bad=0;for(const id of ids){const a=ADAPTERS[id];if(!a){log('không có nguồn',id);bad++;continue}
    try{log(JSON.stringify(await syncOne(db,id,a,{dry,force:args.includes('--force')})))}catch(e){bad++;log(`nguồn ${id} lỗi: ${e.message}`)}}
  if(bad===ids.length)process.exit(1)}
if(require.main===module)main().catch(e=>{console.error(e);process.exit(1)});
module.exports={ADAPTERS,syncOne,seriesRows,SAMPLE_H,ctx};
