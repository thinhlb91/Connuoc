// ================= M1 – LỊCH SỬ: không ghi đè, chỉ thêm bản ghi khi THAY ĐỔI =================
// • Bản đồ ô nhiễm tính sẵn (app_data pz_* bị ghi đè 2 lần/ngày) → ảnh chụp mức từng đoạn → so với lần trước → assessments
//   (subject_type 'segment') chỉ cho đoạn mới / đổi mức / biến mất, + 1 bản ghi 'national' thống kê mỗi lượt.
// • Bản tin mặn KTTV (app_data salinity bị ghi đè) → measurements (param 'salinity', status 'published', sample_id theo kỳ + trạm)
//   → chuỗi mặn theo mùa tích luỹ dần, unique(sample_id,param) nên chạy lại không nhân đôi.
'use strict';
const crypto=require('crypto');
const KIND={i:'industrial',l:'landfill',w:'wwtp',o:'outfall',r:'residential',n:'news'};
const LBL=['Thấp','Trung bình','Cao'];
// 1 ô pz_* → các đoạn: khoá ổn định = loại|tên|điểm đầu (làm tròn ~10 m)
function segmentsFromTile(tile){const out=[];if(!tile||!Array.isArray(tile.z))return out;const src=tile.src||[];
  for(const z of tile.z){const [lv,,,q,,tid,name,cls,enc,cont]=z;if(!Array.isArray(enc)||enc.length<2)continue;
    const lat=enc[0]/1e5,lon=enc[1]/1e5;const kinds=(cont||[]).map(c=>src[c[0]]&&KIND[src[c[0]][0]]).filter(Boolean);
    out.push({key:`${cls}|${name||''}|${lat.toFixed(4)},${lon.toFixed(4)}`,level:lv,name:name||'',cls,lat,lon,q,tidal:!!tid,kinds,resOnly:kinds.length>0&&kinds.every(k=>k==='residential')})}
  return out}
function snapshot(tiles){const m=new Map();for(const t of tiles)for(const s of segmentsFromTile(t))m.set(s.key,s);return m}
function diffSnap(prev,next){const added=[],changed=[],removed=[];
  for(const [k,s] of next){const p=prev&&prev.get(k);if(!p)added.push(s);else if(p.level!==s.level)changed.push({...s,from:p.level})}
  if(prev)for(const [k,p] of prev)if(!next.has(k))removed.push(p);return{added,changed,removed}}
function nationalStats(snap){let high=0,mid=0,highResOnly=0;for(const s of snap.values()){if(s.level===2){high++;if(s.resOnly)highResOnly++}else if(s.level===1)mid++}
  return{segments:snap.size,high,mid,highResOnly,highResOnlyPct:high?+(highResOnly/high*100).toFixed(1):0}}
function segmentRows(diff,{version,at=new Date().toISOString()}){const row=(s,level)=>({subject_type:'segment',subject_key:s.key,level,label:level==null?'Không còn trong vùng ô nhiễm':LBL[level],
    state:'inferred',dims:{pressure:{level,kinds:s.kinds,resOnly:s.resOnly,q:s.q,tidal:s.tidal}},inputs:{name:s.name,cls:s.cls,from:s.from??null},model_version:version,lat:s.lat,lon:s.lon,valid_from:at,
    hash:crypto.createHash('sha1').update(s.key+'|'+level).digest('hex').slice(0,16)});
  return[...diff.added.map(s=>row(s,s.level)),...diff.changed.map(s=>row(s,s.level)),...diff.removed.map(s=>row(s,null))]}
function nationalRow(stats,{version,at=new Date().toISOString()}){return{subject_type:'national',subject_key:'VN',level:null,label:'Thống kê toàn quốc',state:'inferred',dims:stats,inputs:null,model_version:version,valid_from:at}}
// ghi: lần đầu (chưa có ảnh chụp trước) ghi TOÀN BỘ làm mốc; sau đó chỉ ghi thay đổi
async function recordPz(db,tiles,{version='pz-1',prev=null,at}={}){const snap=snapshot(tiles);const diff=diffSnap(prev,snap);const rows=segmentRows(diff,{version,at});
  for(let i=0;i<rows.length;i+=500)await db.insert('assessments',rows.slice(i,i+500));
  const stats=nationalStats(snap);await db.insert('assessments',nationalRow(stats,{version,at}));
  return{snap,stats,written:rows.length,diff:{added:diff.added.length,changed:diff.changed.length,removed:diff.removed.length}}}
// ảnh chụp gọn để lưu giữa 2 lượt (job_state): key → level
const packSnap=snap=>Object.fromEntries([...snap].map(([k,s])=>[k,s.level]));
const unpackSnap=o=>new Map(Object.entries(o||{}).map(([k,l])=>[k,{key:k,level:l,kinds:[],resOnly:false}]));

function salinityRows(sal){if(!sal||!Array.isArray(sal.stations)||!sal.issued)return[];const at=new Date(sal.issued+'T15:00:00+07:00').toISOString();
  return sal.stations.filter(s=>s.loc&&isFinite(s.smax_gl)).map(s=>({param:'salinity',value:+s.smax_gl,unit:'g/L',at,lat:s.loc.lat,lon:s.loc.lon,water:'song',
    method:'Smax kỳ bản tin – '+(sal.table||'Tin dự báo xâm nhập mặn'),lab:'Trung tâm Dự báo KTTV Quốc gia',sample_id:`kttv-${sal.issued}-${s.station}`,status:'published',dataset_id:'kttv',submitted_by:'job salinity'}))}
async function recordSalinity(db,sal){const rows=salinityRows(sal);if(!rows.length)return 0;return(await db.insert('measurements',rows,{onConflict:'sample_id,param'})).length}
module.exports={segmentsFromTile,snapshot,diffSnap,nationalStats,segmentRows,recordPz,packSnap,unpackSnap,salinityRows,recordSalinity};
