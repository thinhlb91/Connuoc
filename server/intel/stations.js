// ================= Trạm đo / cảm biến + tình trạng trạm (học SITECH, NAWAPI) =================
// Không làm phần cứng. Người dùng / đối tác khai báo trạm, đẩy số đo (JSON hoặc CSV) → measurements (chờ duyệt, gắn station_id).
// Tình trạng: lần cuối gửi, trễ so với chu kỳ, mất kết nối, khoảng thiếu dữ liệu 7 ngày, hạn hiệu chuẩn, pin/sóng (nếu nguồn có gửi).
'use strict';
const {audit}=require('./keys');
const M=require('./measure');
const DAY=864e5,MIN=60e3;
const KINDS=['cam_bien','tram_tay','lab','khac'];
function cleanStation(q){const lat=+q.lat,lon=+q.lon;if(!(lat>=6&&lat<=24&&lon>=102&&lon<=118))throw new Error('toạ độ ngoài Việt Nam');
  const name=String(q.name||'').trim();if(!name||name.length>80)throw new Error('tên trạm 1–80 ký tự');
  const interval=Math.round(+q.interval_min||60);if(!(interval>=1&&interval<=10080))throw new Error('chu kỳ gửi 1–10080 phút');
  const due=q.calibration_due?String(q.calibration_due).slice(0,10):null;if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))throw new Error('ngày hiệu chuẩn dạng YYYY-MM-DD');
  return{name,lat,lon,kind:KINDS.includes(q.kind)?q.kind:'cam_bien',params:(Array.isArray(q.params)?q.params:[]).map(p=>M.paramCode(p)||String(p)).filter(Boolean).slice(0,20),
    interval_min:interval,calibration_due:due,notes:q.notes?String(q.notes).slice(0,300):null}}
async function addStation(db,owner,q){const row=(await db.insert('stations',{...cleanStation(q),owner,active:true}))[0];
  await audit(db,{actor:owner,action:'station.add',entity:'stations',entity_id:row.id,detail:{name:row.name}});return row}
// tình trạng 1 trạm từ các lần gửi gần đây (readings: [{at}], mới → cũ hay cũ → mới đều được)
function health(st,readings=[],now=Date.now()){const iv=(st.interval_min||60)*MIN;const ts=[...new Set(readings.map(r=>Date.parse(r.at)).filter(isFinite))].sort((a,b)=>a-b);
  const last=Math.max(st.last_seen?Date.parse(st.last_seen):0,ts.length?ts[ts.length-1]:0)||null;const late=last?now-last:null;
  let status='chua_co_du_lieu';if(last)status=late>Math.max(6*iv,DAY)?'mat_ket_noi':late>2*iv?'tre':'binh_thuong';
  const from=now-7*DAY;const w=ts.filter(t=>t>=from);let gaps=0,longest=0;const seq=[from,...w,now];
  for(let i=1;i<seq.length;i++){const g=seq[i]-seq[i-1];if(g>2*iv){gaps++;longest=Math.max(longest,g)}}
  const expected=Math.floor(7*DAY/iv),got=w.length;const cover=expected?Math.min(1,got/expected):null;
  let calib=null;if(st.calibration_due){const d=(Date.parse(st.calibration_due+'T00:00:00+07:00')-now)/DAY;calib=d<0?'qua_han':d<=14?'sap_den_han':'con_han'}
  const warn=[];if(status==='mat_ket_noi')warn.push('Trạm không gửi dữ liệu quá lâu – kiểm tra nguồn điện / kết nối.');else if(status==='tre')warn.push('Trạm gửi trễ so với chu kỳ.');
  if(calib==='qua_han')warn.push('Quá hạn hiệu chuẩn – số đo kém tin cậy.');else if(calib==='sap_den_han')warn.push('Sắp đến hạn hiệu chuẩn.');
  if(st.battery!=null&&st.battery<20)warn.push(`Pin yếu (${st.battery}%).`);if(gaps)warn.push(`${gaps} khoảng thiếu dữ liệu trong 7 ngày (dài nhất ${(longest/3600e3).toFixed(1)} giờ).`);
  return{status,status_text:{chua_co_du_lieu:'Chưa có dữ liệu',binh_thuong:'Bình thường',tre:'Gửi trễ',mat_ket_noi:'Mất kết nối'}[status],
    last_seen:last?new Date(last).toISOString():null,late_min:late==null?null:Math.round(late/MIN),gaps_week:gaps,longest_gap_h:+(longest/3600e3).toFixed(1),
    coverage_week:cover==null?null:+cover.toFixed(2),readings_week:got,calibration:calib,battery:st.battery??null,signal:st.signal??null,warnings:warn}}
// số đo đẩy lên từ trạm: JSON {readings:[{at,param,value,unit}], battery?, signal?} hoặc CSV "at,param,value,unit"
function parseReadings(input){let list=[],meta={};
  if(typeof input==='string'){const t=input.trim();if(t.startsWith('{')||t.startsWith('[')){try{input=JSON.parse(t)}catch(e){throw new Error('JSON lỗi')}}
    else{const lines=t.split(/\r?\n/).filter(Boolean);const sep=lines[0].includes(';')?';':',';const h=lines[0].split(sep).map(x=>x.trim().toLowerCase());
      for(const l of lines.slice(1)){const c=l.split(sep);const o=Object.fromEntries(h.map((k,i)=>[k,(c[i]||'').trim()]));list.push(o)}}}
  if(input&&typeof input==='object'){if(Array.isArray(input))list=input;else{list=input.readings||[];meta={battery:input.battery,signal:input.signal}}}
  const rows=[],errors=[];list.slice(0,2000).forEach((r,i)=>{const code=M.paramCode(r.param);if(!code){errors.push(`mục ${i+1}: thông số "${r.param}" không nhận ra`);return}
    const v=+String(r.value).replace(',','.');if(!isFinite(v)){errors.push(`mục ${i+1}: giá trị không phải số`);return}
    const at=Date.parse(r.at);if(!isFinite(at)||at>Date.now()+3600e3){errors.push(`mục ${i+1}: thời điểm không hợp lệ`);return}
    const sv=M.toStdUnit(code,v,r.unit||'');if(sv==null){errors.push(`mục ${i+1}: đơn vị "${r.unit}" chưa hỗ trợ`);return}
    rows.push({param:code,value:sv,at:new Date(at).toISOString(),unit:r.unit||''})});
  return{rows,errors,meta}}
async function pushReadings(db,st,input,{owner}){const {rows,errors,meta}=parseReadings(input);
  const recs=rows.map(r=>({param:r.param,value:r.value,unit:M.stdUnit(r.param),at:r.at,lat:st.lat,lon:st.lon,water:'song',method:'Cảm biến / trạm – '+st.name,
    lab:st.name,sample_id:`st${st.id}-${r.at}`,submitted_by:owner,dataset_id:'partner-csv',status:'pending',station_id:st.id}));
  let added=0;for(let i=0;i<recs.length;i+=500)added+=(await db.insert('measurements',recs.slice(i,i+500),{onConflict:'sample_id,param'})).length;
  const patch={};if(rows.length)patch.last_seen=rows.map(r=>r.at).sort().pop();if(isFinite(+meta.battery))patch.battery=+meta.battery;if(isFinite(+meta.signal))patch.signal=+meta.signal;
  if(Object.keys(patch).length&&(!st.last_seen||!patch.last_seen||patch.last_seen>st.last_seen||patch.battery!=null))await db.update('stations',{id:st.id},patch);
  await audit(db,{actor:owner,action:'station.readings',entity:'stations',entity_id:st.id,detail:{added,errors:errors.length}});
  return{added,errors:errors.slice(0,20),status:'pending',note:'Số đo vào trạng thái chờ duyệt; cảnh báo của chính chủ trạm vẫn dùng ngay.'}}
module.exports={addStation,cleanStation,health,parseReadings,pushReadings,KINDS};
