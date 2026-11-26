#!/usr/bin/env node
// ================= M1 – NẠP DỮ LIỆU NỀN TỪ OSM VÀO KHO BẰNG CHỨNG (chạy sau tools/pollution_zones_prep.sh, trên Oracle) =================
//   node tools/intel_load.js <thư mục prep>     (cần ways.opl, src.geojsonseq, fx.geojsonseq; thiếu tệp nào bỏ bảng đó)
//   → structures: đập, đập dâng, cống, âu thuyền, trạm bơm, thuỷ điện   (M3: đường nước qua công trình)
//   → receptors : nhà máy nước / điểm lấy nước, ao – vùng nuôi, bãi tắm   (M3/M5: đối tượng có thể chịu ảnh hưởng)
//   → sources   : khu công nghiệp, bãi rác, nhà máy XLNT, điểm xả (bỏ nhà máy điện; khu dân cư không nạp – quá nhiều, đã có trong ps_*)
//   → entities  : danh bạ tên sông, kênh, rạch, suối (M2: so tên khi Nominatim không trả lời), mỗi tên gộp theo cụm ≤ 15 km
// Upsert theo osm_id → chạy lại hằng tuần (OSM mới) không nhân đôi. Cần SUPABASE_SERVICE_ROLE_KEY. --dry: chỉ đếm.
'use strict';
const fs=require('fs'),path=require('path'),readline=require('readline');
const E=require('../src/entity.js');
const unesc=s=>s.replace(/%([0-9a-fA-F]+)%/g,(_,h)=>String.fromCodePoint(parseInt(h,16)));
function tagsOf(s){const o={};if(!s)return o;for(const kv of s.split(',')){const i=kv.indexOf('=');if(i>0)o[unesc(kv.slice(0,i))]=unesc(kv.slice(i+1))}return o}
const isPower=(t)=>t.power==='plant'||t.power==='generator'||/^(hydro|water)$/.test(t['plant:source']||'')||/\b(thuy dien|hydro ?power|nhiet dien)\b/.test(E.ENT_FOLD(t.name||''));
const isHydro=(t)=>/^(hydro|water)$/.test(t['plant:source']||'')||/\bthuy dien\b/.test(E.ENT_FOLD(t.name||''));
// tâm của hình GeoJSON (điểm / đường / mặt): trung bình đỉnh – đủ cho điểm tra cứu
function centerOf(g){if(!g)return null;let pts=[];const add=c=>{if(typeof c[0]==='number')pts.push(c);else c.forEach(add)};add(g.coordinates||[]);if(!pts.length)return null;
  const lo=pts.reduce((a,p)=>a+p[0],0)/pts.length,la=pts.reduce((a,p)=>a+p[1],0)/pts.length;return isFinite(la)&&isFinite(lo)?[+la.toFixed(6),+lo.toFixed(6)]:null}
const osmId=f=>{const p=f.properties||{};const t=p['@type']||(f.id&&String(f.id)[0]==='n'?'node':f.id&&String(f.id)[0]==='w'?'way':null);const id=p['@id']||(f.id?String(f.id).replace(/^[nwr]/,''):null);
  return id?`${t||'x'}/${id}`:null};
// 1 đối tượng GeoJSON (fx.geojsonseq / src.geojsonseq) → hàng của bảng nào
function classifyFeature(f){const t=f.properties||{};const c=centerOf(f.geometry);if(!c)return null;const base={name:t.name||null,osm_id:osmId(f),lat:c[0],lon:c[1],dataset_id:'osm'};
  if(/^(dam|weir|sluice_gate|lock_gate)$/.test(t.waterway||''))return{table:'structures',row:{...base,kind:t.waterway}};
  if(t.man_made==='pumping_station')return{table:'structures',row:{...base,kind:'pumping_station'}};
  if(t.power==='plant'&&isHydro(t))return{table:'structures',row:{...base,kind:'hydropower'}};
  if(/^(water_works|water_intake)$/.test(t.man_made||''))return{table:'receptors',row:{...base,kind:'water_intake'}};
  if(t.landuse==='aquaculture')return{table:'receptors',row:{...base,kind:'aquaculture'}};
  if(t.leisure==='swimming_area')return{table:'receptors',row:{...base,kind:'bathing'}};
  if(t.landuse==='industrial'){if(isPower(t))return null;return{table:'sources',row:{...base,kind:'industrial'}}}
  if(t.landuse==='landfill'||t.amenity==='waste_disposal')return{table:'sources',row:{...base,kind:'landfill'}};
  if(t.man_made==='wastewater_plant')return{table:'sources',row:{...base,kind:'wwtp'}};
  if(t.man_made==='outfall')return{table:'sources',row:{...base,kind:'outfall'}};
  return null}
// danh bạ tên đường nước: gộp các đoạn cùng tên + cùng loại cách nhau ≤ 15 km thành 1 thực thể (tâm = trung bình)
const WW={river:'song',canal:'kenh',tidal_channel:'rach',stream:'rach',drain:'muong',ditch:'muong'};
function gazetteer(ways){const groups=new Map();
  for(const w of ways){const k=WW[w.ww];if(!k||!w.name)continue;const key=k+'|'+E.ENT_FOLD(w.name);let L=groups.get(key);if(!L)groups.set(key,L=[]);
    let g=L.find(g=>Math.hypot((g.la/g.n-w.lat)*110.5,(g.lo/g.n-w.lon)*109)<=15);if(!g)L.push(g={la:0,lo:0,n:0,name:w.name,kind:k,osm:w.id});g.la+=w.lat;g.lo+=w.lon;g.n++}
  const out=[];for(const L of groups.values())for(const g of L)out.push({kind:g.kind,name:g.name,name_fold:E.ENT_FOLD(g.name),osm_id:'way/'+g.osm,lat:+(g.la/g.n).toFixed(5),lon:+(g.lo/g.n).toFixed(5),dataset_id:'osm'});
  return out}
async function readOplWays(file){const out=[];const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
  for await(const line of rl){if(line[0]!=='w')continue;let T='',N='',id=line.slice(1,line.indexOf(' '));for(const tok of line.split(' ')){if(tok[0]==='T')T=tok.slice(1);else if(tok[0]==='N')N=tok.slice(1)}
    const t=tagsOf(T);if(!t.name||!t.waterway||!N)continue;const r=N.split(',');const m=r[r.length>>1];const x=m.indexOf('x'),y=m.indexOf('y');
    const lo=parseFloat(m.slice(x+1,y)),la=parseFloat(m.slice(y+1));if(isFinite(la)&&isFinite(lo))out.push({id,name:t.name,ww:t.waterway,lat:la,lon:lo})}
  return out}
async function readSeq(file){const out=[];if(!fs.existsSync(file))return out;const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
  for await(let line of rl){line=line.replace(/^\x1e/,'').trim();if(!line)continue;try{const c=classifyFeature(JSON.parse(line));if(c)out.push(c)}catch(e){}}return out}
async function load(dir,{db,dry=false,log=console.log}={}){const T={structures:[],receptors:[],sources:[],entities:[]};
  for(const c of [...await readSeq(path.join(dir,'fx.geojsonseq')),...await readSeq(path.join(dir,'src.geojsonseq'))])T[c.table].push(c.row);
  if(fs.existsSync(path.join(dir,'ways.opl')))T.entities=gazetteer(await readOplWays(path.join(dir,'ways.opl')));
  // bỏ trùng osm_id trong cùng lượt
  for(const k of ['structures','receptors','sources']){const seen=new Set();T[k]=T[k].filter(r=>r.osm_id&&!seen.has(r.osm_id)&&seen.add(r.osm_id))}
  const st=Object.fromEntries(Object.entries(T).map(([k,v])=>[k,v.length]));log('intel_load:',JSON.stringify(st));if(dry||!db)return st;
  for(const k of ['structures','receptors','sources'])for(let i=0;i<T[k].length;i+=500)await db.insert(k,T[k].slice(i,i+500),{onConflict:'osm_id',upsert:true});
  // danh bạ: không có khoá duy nhất → làm lại toàn bộ mỗi lượt (bảng chỉ dùng tra cứu)
  if(T.entities.length){await db.remove('entities',{dataset_id:'osm'});for(let i=0;i<T.entities.length;i+=1000)await db.insert('entities',T.entities.slice(i,i+1000))}
  return st}
if(require.main===module){const [dir]=process.argv.slice(2);if(!dir){console.error('Dùng: node tools/intel_load.js <thư mục prep> [--dry]');process.exit(2)}
  const dry=process.argv.includes('--dry');const db=dry?null:require('../server/intel/db').fromEnv();if(!dry&&!db){console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY');process.exit(1)}
  load(dir,{db,dry}).catch(e=>{console.error(e.message||e);process.exit(1)})}
module.exports={classifyFeature,gazetteer,readOplWays,load,centerOf};
