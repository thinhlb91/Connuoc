// ================= M4 – ĐÁNH GIÁ V2: tách chiều, có "không đủ dữ liệu", chống "đỏ hoá", có phiên bản =================
// 4 chiều độc lập, mỗi chiều có trạng thái riêng:
//   pressure  – áp lực nguồn thải theo mô hình lan truyền (suy luận)            → state 'inferred'
//   events    – sự kiện đã ghi nhận (tin cá chết, xả thải…) gần/đúng vùng nước → 'observed' (báo chí nêu), chưa xác minh
//   observed  – quan sát hiện trường (Ống kính có đồng ý, người báo) ≤ 30 ngày  → 'observed'
//   measured  – số đo đã duyệt ≤ 365 ngày, phân loại QCVN 08:2023               → 'verified'
// Kết luận chung: có số đo → theo số đo ('verified'; mâu thuẫn mạnh với suy luận → 'disputed').
// Không số đo → mức cao nhất của các chiều CÓ BẰNG CHỨNG; áp lực mô hình CHỈ do khu dân cư thì tối đa "Trung bình – cần xác minh"
// (chống đỏ hoá: 19.349 km "Cao" toàn quốc chủ yếu do khu dân cư). Không chiều nào có dữ liệu → 'unknown' (KHÔNG tô màu).
'use strict';
const crypto=require('crypto');
const {classifySample,pollutionExceed,NATURAL_HEALTH}=require('./measure');
const VERSION='assess-2.0';
const LBL=['Thấp','Trung bình','Cao'];
const CLS2LV={A:0,B:0,C:1,D:2};
const day=864e5;

function dimPressure(model){if(!model||model.level==null)return{state:'unknown',level:null,why:['chưa có mô hình cho điểm này']};
  const parts=model.parts||[];const nonRes=parts.filter(p=>p.kind&&p.kind!=='residential');const resOnly=parts.length>0&&!nonRes.length;
  return{state:'inferred',level:model.level,resOnly,why:parts.slice(0,3).map(p=>`${p.name||p.kind}${p.dir?' · '+p.dir:''}${p.pct!=null?' ('+p.pct+'%)':''}`),q:model.qsrc||null}}
function dimEvents(events,now){const ev=(events||[]).filter(e=>e&&now-Date.parse(e.date||e.occurred_on)<=365*day);
  if(!ev.length)return{state:'unknown',level:null,n:0,why:[]};
  const located=ev.filter(e=>e.located!==false&&(e.distance_km==null||e.distance_km<=3));
  const serious=located.filter(e=>(e.kinds||[]).some(k=>/xả thải|nước đen|cá chết/.test(k)));
  // cá chết ở hồ/sông lớn thường do thiếu ôxy – chỉ tính "vừa" trừ khi kèm xả thải / nước đen
  const strong=serious.filter(e=>(e.kinds||[]).some(k=>/xả thải|nước đen/.test(k)));
  const lv=strong.length>=1?2:serious.length?1:located.length?1:0;
  return{state:'observed',level:lv,n:ev.length,located:located.length,why:ev.slice(0,3).map(e=>`${String(e.date||e.occurred_on).slice(0,10)} · ${(e.kinds||[]).join(', ')} – ${String(e.title).slice(0,80)}`)}}
function dimObserved(obs,now){const o=(obs||[]).filter(x=>now-Date.parse(x.at)<=30*day&&x.level!=null);if(!o.length)return{state:'unknown',level:null,n:0,why:[]};
  const mx=Math.max(...o.map(x=>x.level));return{state:'observed',level:mx>=3?2:mx>=2?1:0,n:o.length,why:[`${o.length} quan sát ≤ 30 ngày, mức cao nhất ${mx}/4`]}}
function dimMeasured(meas,now,water){const m=(meas||[]).filter(x=>['approved','published'].includes(x.status)&&now-Date.parse(x.at)<=365*day);
  if(!m.length)return{state:'unknown',level:null,n:0,why:[]};
  const vals={};for(const x of m.slice().sort((a,b)=>String(a.at).localeCompare(String(b.at))))vals[x.param]=x.value;   // giá trị MỚI NHẤT của mỗi thông số
  const c=classifySample(vals,water);const lv=c.class?CLS2LV[c.class]:null;const lv2=pollutionExceed(c.health).length?2:lv;
  return{state:'verified',level:lv2,cls:c.class,health:c.health,n:m.length,why:[c.class?`QCVN 08:2023 ${c.class}`:'chưa đủ thông số để phân loại',...c.health.exceed.map(x=>`${x.name} ${x.value} > ${x.limit} ${x.unit}${NATURAL_HEALTH.includes(x.code)?' (có thể do tự nhiên)':''}`)]}}

function assessV2({model,events,observations,measurements,water='song',now=Date.now()}={}){
  const dims={pressure:dimPressure(model),events:dimEvents(events,now),observed:dimObserved(observations,now),measured:dimMeasured(measurements,now,water)};
  let level=null,state='unknown',needsEvidence=false;const notes=[];
  if(dims.measured.level!=null){level=dims.measured.level;state='verified';
    const inf=[dims.pressure.level,dims.events.level,dims.observed.level].filter(x=>x!=null);
    if(inf.length&&Math.abs(Math.max(...inf)-level)>=2){state='disputed';notes.push('số đo và suy luận lệch nhau 2 mức – cần đo lại / xem lại mô hình')}}
  else{const ev=[dims.events.level,dims.observed.level].filter(x=>x!=null);let p=dims.pressure.level;
    if(p===2&&dims.pressure.resOnly&&!ev.some(x=>x>=1)){p=1;needsEvidence=true;notes.push('áp lực cao chỉ do mật độ dân cư (nước thải sinh hoạt), chưa có tin / quan sát / số đo – hạ còn "Trung bình", cần xác minh')}
    const all=[p,...ev].filter(x=>x!=null);if(all.length){level=Math.max(...all);state=ev.length?'observed':'inferred'}}
  const out={version:VERSION,level,label:level==null?'Không đủ dữ liệu':LBL[level],state,needsEvidence,dims,notes,
    caveat:'Ước tính sàng lọc từ mô hình, tin báo và quan sát – không phải kết quả quan trắc, trừ chiều "số đo".'};
  out.id=crypto.createHash('sha256').update(JSON.stringify([VERSION,level,state,dims])).digest('hex').slice(0,16);
  return out}

// chuyển kết quả engine (CN.waterRisk) sang đầu vào "model" của assessV2
function modelFromWaterRisk(wr){const r=wr&&wr.risk;if(!r)return null;const lv=LBL.indexOf(r.label);
  return{level:lv<0?null:lv,parts:((r.model&&r.model.parts)||[]).map(p=>({name:p.name,kind:p.kind,dir:p.dir,pct:p.pct})),qsrc:r.model&&r.model.qsrc,flow:!!r.flow}}
module.exports={assessV2,modelFromWaterRisk,VERSION,LBL};
