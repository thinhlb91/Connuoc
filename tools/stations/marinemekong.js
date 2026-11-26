// MarineMekong (Viện Kỹ thuật Biển – ICOE): quan trắc chất lượng nước các HỆ THỐNG THUỶ LỢI – 66 điểm có toạ độ:
//   QL Quản Lộ–Phụng Hiệp (Cà Mau, Bạc Liêu, Hậu Giang, Sóc Trăng cũ: QL09 Ngã Năm, QL13 Nhu Gia) · CL Cái Lớn–Cái Bé · LX Tứ giác Long Xuyên · DT Dầu Tiếng.
// Số đo lab định kỳ mùa khô (~2 lần/tháng, tháng 2–7) từ 2020: pH, mặn, TSS, DO, BOD5, COD, NH4, NO2, NO3, PO4, Fe, TN, TP, Coliform.
// Chỉ dùng API JSON mà trang bản đồ tự gọi: /admin/api/water/station (danh sách + toạ độ) và /admin/api/waterdat/<id>/<thông số> (mỗi dòng có MỌI thông số
// của lượt đo). KHÔNG dùng khoá bản đồ (vietmap) nhúng trong trang. Chạy 1 lần/tuần, ~130 yêu cầu nhỏ cách nhau 0,3 s.
'use strict';
const BASE='https://marinemekong.com/admin/api';
const MAP={pH:'ph',Sal:'salinity',TSS:'tss',DO:'do',BOD5:'bod5',COD:'cod','PO43-':'po4','NH4+':'nh4','NO2-':'no2','NO3-':'no3',Fe:'fe',TN:'tn',TP:'tp',Coliform:'coliform'};
const UNIT={ph:'-',salinity:'‰',coliform:'MPN/100mL',po4:'mg/L'};
const GROUP={QL:'Quản Lộ – Phụng Hiệp',CL:'Cái Lớn – Cái Bé',LX:'Tứ giác Long Xuyên',DT:'Dầu Tiếng'};
const dayAt=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))?d+'T08:00:00+07:00':null;   // nguồn chỉ ghi ngày lấy mẫu
// stations: danh sách /water/station · series: Map id → [dòng {datetime, properties}] (gộp mọi lần gọi theo thông số)
function convert(stations,series=new Map(),now=Date.now()){const st=[],history=[];
  for(const s of stations||[]){const lat=+s.lat,lon=+s.lon;if(!isFinite(lat)||!isFinite(lon)||!s.code)continue;
    const rows=new Map();for(const r of series.get(s.id)||[]){const at=dayAt(r&&r.datetime);if(!at||Date.parse(at)>now+864e5)continue;
      const v=rows.get(at)||{};for(const [k,x] of Object.entries(r.properties||{})){const c=MAP[k];if(c&&x!=null&&isFinite(+x))v[c]=+x}rows.set(at,v)}
    const dates=[...rows.keys()].sort();const last=dates[dates.length-1];const latest={};
    if(last)for(const [c,x] of Object.entries(rows.get(last)))latest[c]={value:x,unit:UNIT[c]||'mg/L',at:last,kind:'thuc_do'};
    for(const at of dates)for(const [c,x] of Object.entries(rows.get(at)))history.push({code:s.code,param:c,value:x,at,kind:'thuc_do'});
    const g=GROUP[String(s.code).replace(/\d+$/,'')]||null;
    st.push({code:s.code,name:'Điểm đo nước thuỷ lợi '+s.name,kind:'chat_luong_dinh_ky',operator:'Viện Kỹ thuật Biển (MarineMekong)'+(g?' – hệ thống '+g:''),
      water_body:s.description||null,lat,lon,params:Object.keys(latest),url:'https://marinemekong.com',status:last&&now-Date.parse(last)<400*864e5?'hoat_dong':'khong_ro',
      last_seen:last||null,latest:Object.keys(latest).length?latest:null,meta:{he_thong:g,so_dot_do:dates.length,dot_dau:dates[0]||null,dot_cuoi:last||null,
        note:'Số đo lab định kỳ mùa khô (~2 lần/tháng, tháng 2–7)'}})}
  return{stations:st,readings:[],history}}
async function load(ctx){const list=await ctx.fetchJSON(BASE+'/water/station',{timeout:90e3});const series=new Map();
  for(const s of Array.isArray(list)?list:[]){const rows=[];
    for(const p of ['DO','Sal']){try{const r=await ctx.fetchJSON(`${BASE}/waterdat/${encodeURIComponent(s.id)}/${encodeURIComponent(p)}`,{timeout:60e3});if(Array.isArray(r))rows.push(...r)}
      catch(e){ctx.log&&ctx.log('marinemekong',s.code,p,e.message)}
      await new Promise(x=>setTimeout(x,300))}
    series.set(s.id,rows)}
  return convert(list,series)}
module.exports={minHours:168,id:'marinemekong',name:'MarineMekong – chất lượng nước hệ thống thuỷ lợi ĐBSCL + Dầu Tiếng',dataset:'marinemekong',convert,load};
