// CEWAFO WebGIS (NAWAPI) – 910 công trình quan trắc nước dưới đất quốc gia: vị trí, tầng chứa nước, mực nước thực đo mới nhất.
// Trang ghi "Bảo lưu mọi quyền", robots use=reference → chỉ hiển thị vị trí + giá trị mới nhất kèm nguồn, KHÔNG lưu chuỗi (storeReadings:false).
'use strict';
const URL='https://cewafo.gov.vn/api/webgis/stations/';
function convert(j){const st=[];for(const r of (j&&j.results)||[]){const at=r.latest_observed_at?String(r.latest_observed_at).replace(/T(\d{1,2})$/,(m,h)=>`T${h.padStart(2,'0')}:00:00+07:00`):null;
    st.push({code:String(r.id),name:`Giếng quan trắc ${r.well_code||r.ten_tram||r.ma_tram}`,kind:'nuoc_duoi_dat',operator:'NAWAPI – mạng quan trắc tài nguyên nước quốc gia',
      province:r.ten_tinh||null,water_body:[r.loai_nguon_nuoc,r.ma_nguon_nuoc?'tầng '+r.ma_nguon_nuoc:null,r.luu_vuc_song?'lưu vực '+r.luu_vuc_song:null].filter(Boolean).join(' · ')||null,
      lat:r.lat,lon:r.lng,params:['gw_level'],url:'https://cewafo.gov.vn/webgis/',status:r.latest_observed!=null?'hoat_dong':'khong_ro',last_seen:at,
      latest:r.latest_observed!=null&&at?{gw_level:{value:+(+r.latest_observed).toFixed(3),unit:'m',at,kind:'thuc_do'}}:null,
      meta:{cewafo_id:r.id,xa:r.ten_xa||null,do_cao_z:r.do_cao_z??null,vung:r.vung_quan_trac||null,du_bao:r.latest_forecast!=null?{value:+(+r.latest_forecast).toFixed(3),at:r.latest_forecast_at}:null}})}
  return{stations:st,readings:[]}}
module.exports={minHours:24,id:'cewafo',name:'CEWAFO – nước dưới đất (NAWAPI)',dataset:'cewafo',storeReadings:false,convert,load:async ctx=>convert(await ctx.fetchJSON(URL,{timeout:90e3}))};
