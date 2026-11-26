// ================= M7 – THEO DÕI THEO ĐIỂM (receptor watch) + M-Ống kính: quan sát có đồng ý =================
// Người dùng lưu 1–5 toạ độ (điểm lấy nước, ao, khu đất) → bản tin: sự kiện mới quanh/thượng lưu, mặn gần nhất (khoảng cách + tuổi
// dữ liệu), số đo mới, thay đổi đánh giá. KHÔNG kết luận "nước tại điểm của bạn bị ô nhiễm" – chỉ "điều cần chú ý" + "nên kiểm tra gì".
'use strict';
const {audit}=require('./keys');
const R=6371,rad=Math.PI/180;
const kmBetween=(a,b,c,d)=>{const x=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const MAX_WATCH=5;
// đường dẫn nhận bản tin: https (ntfy.sh/<chủ đề riêng>, webhook Zalo/Slack/Discord…) – không nhận http thường, không nhận địa chỉ nội bộ
const okNotify=u=>{if(!u)return null;try{const x=new URL(String(u));if(x.protocol!=='https:'||/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(x.hostname))return false;return x.href}catch(e){return false}};
async function addWatch(db,{owner,label,lat,lon,kind='other',radius_km=10,email=null,notify_url=null}){lat=+lat;lon=+lon;
  const nu=okNotify(notify_url);if(nu===false)throw new Error('đường dẫn nhận bản tin phải là https công khai');
  if(!owner)throw new Error('cần chủ sở hữu');if(!(lat>=6&&lat<=24&&lon>=102&&lon<=118))throw new Error('toạ độ ngoài Việt Nam');
  if(!label||String(label).length>80)throw new Error('tên điểm 1–80 ký tự');radius_km=Math.min(30,Math.max(1,+radius_km||10));
  const have=await db.get('watches',{owner,active:true});if(have.length>=MAX_WATCH)throw new Error(`tối đa ${MAX_WATCH} điểm theo dõi`);
  const w=(await db.insert('watches',{owner,label:String(label),lat,lon,kind,radius_km,email,notify_url:nu,active:true}))[0];
  await audit(db,{actor:owner,action:'watch.add',entity:'watches',entity_id:w.id,detail:{label}});return w}
// bản tin cho 1 điểm. inputs đã gom sẵn (test được không cần mạng): events, measurements (đã duyệt), salinity (bản tin KTTV), assessments trước/sau
function digest(w,{events=[],measurements=[],salinity=null,assessNow=null,assessPrev=null,upstreamIds=null,since=null,now=Date.now()}={}){
  const t0=since?Date.parse(since):now-7*864e5;const items=[];
  for(const e of events){const d=e.lat!=null?kmBetween(w.lat,w.lon,e.lat,e.lon):null;const at=Date.parse(e.occurred_on||e.date);if(!(at>=t0-864e5))continue;
    const up=upstreamIds&&upstreamIds.has(e.id);if(!(up||(d!=null&&d<=w.radius_km)))continue;
    items.push({k:'su_kien',pri:(e.kinds||[]).some(k=>/xả thải|nước đen|cá chết/.test(k))?2:1,t:`${String(e.occurred_on||e.date).slice(0,10)} · ${(e.kinds||[]).join(', ')} – ${e.title}`,
      where:up?'ở THƯỢNG LƯU theo dòng chảy':`cách ~${d.toFixed(1)} km`,check:'Đọc tin gốc; nếu đúng nguồn nước bạn lấy, đo pH/DO/NH4+ tại điểm lấy nước trước khi dùng.',url:e.url||null})}
  const ms=measurements.filter(m=>['approved','published'].includes(m.status)&&Date.parse(m.at)>=t0&&kmBetween(w.lat,w.lon,m.lat,m.lon)<=w.radius_km);
  if(ms.length)items.push({k:'so_do',pri:1,t:`${ms.length} số đo mới đã duyệt trong bán kính ${w.radius_km} km`,where:'',check:'Xem chi tiết số đo, so với QCVN 08:2023.'});
  if(salinity&&Array.isArray(salinity.stations)){let best=null;for(const s of salinity.stations){if(!s.loc||!isFinite(s.smax_gl))continue;const d=kmBetween(w.lat,w.lon,s.loc.lat,s.loc.lon);if(!best||d<best.d)best={...s,d}}
    if(best&&best.d<=60){const age=Math.round((now-Date.parse(salinity.issued))/864e5);
      items.push({k:'man',pri:best.smax_gl>=4?2:best.smax_gl>=1?1:0,t:`Mặn cao nhất kỳ tại trạm ${best.station} (${best.river}): ${best.smax_gl} g/L`,
        where:`trạm cách ~${best.d.toFixed(0)} km · bản tin ${age} ngày trước`,check:best.d>20||age>15?'Trạm xa hoặc bản tin cũ – đo độ mặn TẠI CHỖ trước khi lấy nước.':'Đo độ mặn tại chỗ khi lấy nước vào giờ triều lên.'})}
    else items.push({k:'man',pri:0,t:'Không có trạm mặn đủ gần (≤ 60 km) hoặc ngoài mùa bản tin',where:'',check:'Không đủ dữ liệu – nếu ở vùng ven biển, tự đo độ mặn.'})}
  if(assessNow&&assessPrev&&assessNow.level!==assessPrev.level)items.push({k:'danh_gia',pri:assessNow.level>assessPrev.level?2:0,
    t:`Đánh giá khu vực đổi: ${assessPrev.label} → ${assessNow.label}`,where:'',check:'Xem lý do trong đánh giá v2.'});
  items.sort((a,b)=>b.pri-a.pri);
  return{watch:{id:w.id,label:w.label,lat:w.lat,lon:w.lon,radius_km:w.radius_km},since:new Date(t0).toISOString(),items,
    summary:items.some(i=>i.pri>=2)?'Có điều cần chú ý':'Không có thay đổi đáng chú ý',
    note:'Bản tin tổng hợp nguồn mở – không phải kết quả đo tại điểm của bạn.'}}
function digestText(d){return[`Con Nước – bản tin điểm "${d.watch.label}" (từ ${d.since.slice(0,10)})`,d.summary,'',
  ...d.items.map(i=>`${i.pri>=2?'⚠️':'•'} ${i.t}${i.where?' ('+i.where+')':''}\n   → ${i.check}`),'',d.note].join('\n')}

// ---- Ống kính: quan sát có đồng ý → observations. Không ảnh, toạ độ làm tròn 3 chữ số (~100 m), không mã thiết bị ----
function toObservation(lensResult,{lat,lon,consent}){if(consent!==true)return null;lat=+lat;lon=+lon;if(!(lat>=6&&lat<=24&&lon>=102&&lon<=118))return null;
  const r=typeof lensResult==='string'?JSON.parse(lensResult):lensResult||{};const p=r.pol||{};
  if(p.pending)return null;   // chỉ lưu kết quả CUỐI (đã có giám khảo)
  return{at:new Date().toISOString(),lat:+lat.toFixed(3),lon:+lon.toFixed(3),level:p.lv??null,signs:(p.signs||[]).map(s=>s.k).filter(Boolean).slice(0,12),
    water_color:(r.water&&r.water.k)||null,trash_pct:r.trash&&r.trash.pct!=null?+r.trash.pct:null,smell:p.smell?String(p.smell).slice(0,120):null,source:'lens',consent:true,dataset_id:'user-obs'}}
// gửi bản tin tới notify_url (ntfy: thân là chữ, tiêu đề qua header). Chỉ gửi khi có mục cần chú ý (pri ≥ 1) – tránh làm phiền.
async function sendDigest(w,d,{fetchFn=fetch}={}){if(!w.notify_url)return{sent:false,why:'không có đường dẫn'};if(!d.items.some(i=>i.pri>=1))return{sent:false,why:'không có gì mới'};
  const r=await fetchFn(w.notify_url,{method:'POST',headers:{'Content-Type':'text/plain; charset=utf-8','Title':'Con Nuoc - '+String(w.label).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').slice(0,60),
    'Priority':d.items.some(i=>i.pri>=2)?'high':'default','Tags':'droplet'},body:digestText(d)});
  return{sent:r.ok,status:r.status}}
module.exports={addWatch,digest,digestText,sendDigest,okNotify,toObservation,kmBetween,MAX_WATCH};
