// DAWACO (Cấp nước Đà Nẵng) – quan trắc trực tuyến NƯỚC THÔ tại nhà máy nước Cầu Đỏ (sông Cẩm Lệ / Túy Loan): cập nhật ~30 phút.
// Trang chất lượng nước của công ty nhúng khung online.ccdawaco.com.vn/chatluongnuoc/frame/listview.php – JSON công khai (không đăng nhập, robots 404).
// Chỉ lấy thông số của SÔNG (nước thô): độ mặn cửa thu nước (mg/L – công ty đo theo Cl⁻, cảnh báo 250 mg/L), pH + độ đục nước thô, mực nước sông
// tại cửa thu và trạm bơm An Trạch. Bỏ số đo nước đã xử lý (bể phản ứng, sau lọc, nước sạch).
// Lần đầu (CSDL chưa có chuỗi) nạp lùi 30 ngày, mỗi 6 giờ 1 lượt (?from=YYYY-MM-DDTHH:mm trả lượt gần thời điểm đó). Ghi nguồn DAWACO.
'use strict';
const URL0='https://online.ccdawaco.com.vn/chatluongnuoc/frame/listview.php?isMobile=0&station=caudo&key=history_Json';
const MAP={'SE-SA-CO-01':'cl','SE-PH-WA-03':'ph','SE-TU-WA-04':'turbidity','Level_Cuathu':'water_level_m','Level_AnTrach':'water_level_antrach_m'};
const UNIT={cl:'mg/L',ph:'-',turbidity:'NTU',water_level_m:'m',water_level_antrach_m:'m'};
// "26/11/2026 18:54:00" (giờ VN) → ISO
const atOf=s=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/.exec(String(s||''));if(!m)return null;
  return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}T${m[4].padStart(2,'0')}:${m[5]}:00+07:00`};
function reading(j){if(!j||typeof j!=='object')return null;const at=atOf(j.update);if(!at)return null;const v={};
  for(const [k,c] of Object.entries(MAP)){const x=j[k]&&parseFloat(String(j[k].val));if(isFinite(x)&&j[k].con!=='0')v[c]=x}
  return Object.keys(v).length?{at,v}:null}
function convert(rows,now=Date.now()){const ok=rows.filter(Boolean).filter(r=>Date.parse(r.at)<=now+36e5).sort((a,b)=>a.at.localeCompare(b.at));const last=ok[ok.length-1];
  const latest={};if(last)for(const [c,x] of Object.entries(last.v))latest[c]={value:x,unit:UNIT[c],at:last.at,kind:'thuc_do'};
  const history=[];for(const r of ok)for(const [c,x] of Object.entries(r.v))history.push({code:'caudo',param:c,value:x,at:r.at,kind:'thuc_do'});
  return{stations:[{code:'caudo',name:'Trạm quan trắc nước thô nhà máy nước Cầu Đỏ (sông Cẩm Lệ)',kind:'chat_luong_tu_dong',operator:'Công ty CP Cấp nước Đà Nẵng (DAWACO)',
    province:'Đà Nẵng',water_body:'Sông Cẩm Lệ (Túy Loan)',lat:16.0137,lon:108.1810,loc_quality:'xap_xi',params:Object.keys(latest),url:'https://dawaco.com.vn',
    status:last&&now-Date.parse(last.at)<2*864e5?'hoat_dong':'ngung',last_seen:last?last.at:null,latest:Object.keys(latest).length?latest:null,
    meta:{note:'Độ mặn (mg/L) theo Cl⁻ – ngưỡng cảnh báo cấp nước 250 mg/L; chỉ số nước thô (chưa xử lý)'}}],readings:[],history}}
async function load(ctx){const get=async from=>{try{return reading(await ctx.fetchJSON(URL0+'&from='+encodeURIComponent(from)+'&to=',{timeout:30e3}))}catch(e){return null}};
  const rows=[await get('')];
  // nạp lùi 1 lần: chưa có chuỗi của trạm
  let back=!ctx.db;if(ctx.db){const r=await ctx.db.get('mstation_readings',{station_id:'dawaco:caudo'},{limit:1,select:'at'}).catch(()=>null);back=Array.isArray(r)&&!r.length}
  if(back&&ctx.backfill!==false){const VN=7*3600e3;for(let h=6;h<=30*24;h+=6){const t=new Date(Date.now()-h*3600e3+VN).toISOString().slice(0,16);rows.push(await get(t));await new Promise(x=>setTimeout(x,400))}}
  return convert(rows)}
module.exports={minHours:1,id:'dawaco',name:'DAWACO – nước thô nhà máy nước Cầu Đỏ, Đà Nẵng (mặn, pH, độ đục, mực nước)',dataset:'dawaco',atOf,reading,convert,load};
