// KTTV – trạm thuỷ văn (mực nước THỰC ĐO ~7 ngày). Danh sách + toạ độ: marker Leaflet trên trang chủ kttv.gov.vn;
// số liệu: biểu đồ Highcharts trong trang từng trạm (maphydroinfor.html). Đọc HTML 1–2 lần/ngày, nghỉ 1,5 s giữa 2 trang.
// API thật (Kisters KiWIS cdh.vnmha.gov.vn) không vào được từ ngoài VN – thử từ máy Oracle sau.
'use strict';
const BASE='https://kttv.gov.vn';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// trang chủ → [{station_id, lat, lon}] (marker có popup maphydroinfor)
function parseHome(html){const out=[];const re=/L\.marker\(\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\][^)]*\)\s*\.addTo\(mapHydro\)[\s\S]{0,600}?\/(\d{5,6})\/maphydroinfor\.html/g;let m;
  while((m=re.exec(html)))out.push({station_id:m[3],lat:+m[1],lon:+m[2]});
  // dự phòng: marker và link nằm xa nhau – ghép theo thứ tự xuất hiện
  if(!out.length){const ll=[...html.matchAll(/L\.marker\(\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\][^)]*\)\s*\.addTo\(mapHydro\)/g)];const ids=[...html.matchAll(/\/(\d{5,6})\/maphydroinfor\.html/g)].map(x=>x[1]);
    ll.forEach((x,i)=>{if(ids[i])out.push({station_id:ids[i],lat:+x[1],lon:+x[2]})})}
  return[...new Map(out.map(o=>[o.station_id,o])).values()]}
const txt=h=>String(h).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');
// trang trạm → {name, river, province, points:[{at,value}]} (nhãn "26/11(07h)" → giờ VN, năm theo ngày hiện tại)
function parseStation(html,now=new Date()){const t=txt(html);const g=re=>{const m=t.match(re);return m?m[1].trim():null};
  const name=g(/Tên trạm:\s*(.+?)\s+Mã trạm:/),river=g(/Sông:\s*(.+?)\s+Tỉnh\/ Thành phố:/),province=g(/Tỉnh\/ Thành phố:\s*([^\s].*?)\s+(?:window\.onload|Mực nước|Cấp báo động|$)/);
  const cats=((html.match(/categories\s*:\s*\[([^\]]*)\]/)||[])[1]||'').match(/'[^']*'/g)||[];const ys=[...(((html.match(/series\s*:\s*\[\{[\s\S]*?data\s*:\s*\[([\s\S]*?)\]\s*\}/)||[])[1])||'').matchAll(/y\s*:\s*(-?[\d.]+)/g)].map(m=>+m[1]);
  const Y=now.getUTCFullYear(),M=now.getUTCMonth()+1;const pts=[];
  cats.forEach((c,i)=>{const m=c.match(/(\d{1,2})\/(\d{1,2})\((\d{1,2})h\)/);if(!m||ys[i]==null)return;const mo=+m[2];const yr=mo>M+1?Y-1:Y;   // tháng 12 khi đang tháng 1 → năm trước
    pts.push({at:`${yr}-${String(mo).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}T${String(m[3]).padStart(2,'0')}:00:00+07:00`,value:ys[i]})});
  pts.sort((a,b)=>a.at.localeCompare(b.at));return{name,river,province:province&&province.length<40?province:null,points:pts}}
async function load(ctx){const home=await ctx.fetchText(BASE+'/');const list=parseHome(home);const stations=[],readings=[];
  for(const s of list){let p=null;try{p=parseStation(await ctx.fetchText(`${BASE}/kttv/vi-VN/${s.station_id}/maphydroinfor.html`))}catch(e){ctx.log('kttv_hydro: trạm',s.station_id,e.message)}
    const last=p&&p.points[p.points.length-1];
    stations.push({code:s.station_id,name:'Trạm thuỷ văn '+((p&&p.name)||s.station_id),kind:'muc_nuoc',operator:'Tổng cục / Cục Khí tượng Thuỷ văn',province:p&&p.province,
      water_body:p&&p.river,lat:s.lat,lon:s.lon,params:['water_level'],url:`${BASE}/kttv/vi-VN/${s.station_id}/maphydroinfor.html`,status:last?'hoat_dong':'khong_ro',last_seen:last?last.at:null,
      latest:last?{water_level:{value:last.value,unit:'cm',at:last.at,kind:'thuc_do'}}:null,meta:{note:'Mực nước thực đo (cm) theo biểu đồ trang trạm KTTV'}});
    for(const x of (p&&p.points)||[])readings.push({code:s.station_id,param:'water_level',value:x.value,unit:'cm',at:x.at});
    await sleep(1500)}
  return{stations,readings}}
module.exports={minHours:3,id:'kttv_hydro',name:'KTTV – trạm thuỷ văn (mực nước thực đo)',dataset:'kttv',storeReadings:true,load,parseHome,parseStation};
