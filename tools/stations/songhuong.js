// WebGIS sông Hương (Sở NN&MT TP Huế) – 104 điểm quan trắc (nước mặt, hồ chứa, làng nghề, tiếp nhận nước thải) kèm WQI + pH, DO, BOD5, TSS.
// Giá trị có dấu hiệu MẪU / MÔ PHỎNG (nhiều trạm cùng pH 7,2 · DO 6,0 · TSS 25) → nhãn "chưa kiểm chứng", KHÔNG lưu vào measurements.
'use strict';
const BASE='https://songhuong.nawapi.gov.vn/proxy/data/api/v1/data';
function convert(list,locs){const L=new Map(((locs&&locs.data)||[]).map(x=>[x.id,x]));const st=[];
  for(const r of (list&&list.data)||[]){const v=L.get(r.id)||{};const at=r.created_at?null:null;const latest={};
    for(const [k,code,unit] of [['wqi','wqi','WQI'],['ph','ph','-'],['dissolved_oxygen','do','mg/L'],['bod5','bod5','mg/L'],['tss','tss','mg/L']])
      if(v[k]!=null)latest[code]={value:+v[k],unit,at,kind:'chua_kiem_chung'};
    const kind=/tự động/i.test(r.station_type||'')?'chat_luong_tu_dong':/tiếp nhận/i.test(r.station_type||'')?'xa_thai':'chat_luong_dinh_ky';
    st.push({code:r.station_code||String(r.id),name:r.station_name,kind,operator:'Sở NN&MT TP Huế (WebGIS sông Hương)',province:'Huế',water_body:r.river_name||null,lat:r.latitude,lon:r.longitude,
      params:Object.keys(latest),url:'https://songhuong.nawapi.gov.vn/ban-do',status:r.status==='active'?'hoat_dong':'khong_ro',last_seen:null,latest:Object.keys(latest).length?latest:null,
      meta:{loai:r.station_type||null,nhom:r.group_name||null,tan_suat:r.sampling_frequency||null,wqi_class:v.wqi_class||null,canh_bao:'Giá trị nguồn công bố có dấu hiệu mẫu/mô phỏng – chưa kiểm chứng'}})}
  return{stations:st,readings:[]}}
async function load(ctx){const list={data:[]};for(let p=1;p<=3;p++){const j=await ctx.fetchJSON(`${BASE}/stations?per_page=100&page=${p}`,{timeout:90e3});list.data.push(...(j.data||[]));
    if(!j.pagination||list.data.length>=(j.pagination.total||0))break}
  const locs=await ctx.fetchJSON(`${BASE}/dashboard/station-locations`,{timeout:90e3}).catch(()=>null);return convert(list,locs)}
module.exports={minHours:24,id:'songhuong',name:'WebGIS sông Hương (Huế)',dataset:'songhuong',storeReadings:false,convert,load};
