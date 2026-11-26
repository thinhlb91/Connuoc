// ================= TRẠM QUAN TRẮC CÔNG KHAI – chuẩn hoá + bộ chuyển đổi thuần (không gọi mạng, test được) =================
// Mỗi nguồn (KTTV, OSM, MRC, cổng tỉnh…) có 1 bộ chuyển đổi trả về {stations:[…], readings:[…]} theo cùng 1 dạng;
// tools/stations_sync.js tải dữ liệu nguồn rồi gọi các hàm ở đây và ghi bảng monitoring_stations (+ measurements nếu nguồn cho phép).
// Nguyên tắc: ghi rõ nguồn, giấy phép, toạ độ chính xác hay xấp xỉ, số liệu là THỰC ĐO / BẢN TIN / DỰ BÁO; không nội suy.
'use strict';
const KINDS={chat_luong_tu_dong:'Chất lượng nước – tự động',chat_luong_dinh_ky:'Chất lượng nước – định kỳ',muc_nuoc:'Mực nước / lưu lượng',trieu:'Thuỷ triều',
  man:'Độ mặn',nuoc_duoi_dat:'Nước dưới đất',xa_thai:'Giám sát xả thải',khi_tuong_thuy_van:'Khí tượng thuỷ văn',khac:'Khác'};
const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const inVN=(lat,lon)=>lat>=6&&lat<=24&&lon>=102&&lon<=118;
// chuẩn hoá 1 trạm của nguồn `source` → hàng monitoring_stations (null nếu thiếu toạ độ hợp lệ / tên)
function normalize(source,s,{dataset=null}={}){const lat=+s.lat,lon=+s.lon;const name=String(s.name||'').trim();
  if(!name||!isFinite(lat)||!isFinite(lon)||!inVN(lat,lon))return null;const code=String(s.code||fold(name)).slice(0,80);
  return{id:`${source}:${code}`,source,dataset_id:s.dataset||dataset,code,name:name.slice(0,160),kind:KINDS[s.kind]?s.kind:'khac',operator:s.operator||null,province:s.province||null,
    water_body:s.water_body||null,lat:+lat.toFixed(6),lon:+lon.toFixed(6),loc_quality:s.loc_quality||'chinh_xac',params:[...new Set(s.params||[])].slice(0,40),url:s.url||null,
    status:['hoat_dong','ngung','khong_ro'].includes(s.status)?s.status:'khong_ro',last_seen:s.last_seen||null,latest:s.latest||null,meta:s.meta||null,updated_at:new Date().toISOString()}}

// ---- KTTV: trạm dự báo thuỷ triều (app_data.kttv – bản tin 10 ngày): mực nước DỰ BÁO, không phải thực đo ----
function fromKttvTide(d){if(!d||!Array.isArray(d.stations))return{stations:[],readings:[]};
  const st=d.stations.map(s=>{const today=(s.days||[])[0];const latest=today&&today.hi?{trieu_cao:{value:today.hi.h,unit:'cm',at:`${today.d}T${today.hi.t}:00+07:00`,kind:'du_bao'},
    ...(today.lo?{trieu_thap:{value:today.lo.h,unit:'cm',at:`${today.d}T${today.lo.t}:00+07:00`,kind:'du_bao'}}:{})}:null;
    return{code:fold(s.name),name:'Trạm triều '+s.name,kind:'trieu',operator:'Trung tâm Dự báo KTTV Quốc gia',lat:s.lat,lon:s.lon,loc_quality:'xap_xi',params:['muc_nuoc_trieu'],
      url:d.url||'https://kttv.gov.vn',status:'hoat_dong',last_seen:d.issued||null,latest,meta:{note:'Mực nước triều DỰ BÁO (bản tin 10 ngày), số 0 trạm',issued:d.issued||null}}});
  return{stations:st,readings:[]}}
// ---- KTTV: trạm đo mặn trong bản tin xâm nhập mặn (app_data.salinity): Smax kỳ bản tin (số liệu bản tin, đã có chuỗi trong measurements) ----
function fromKttvSalinity(d){if(!d||!Array.isArray(d.stations))return{stations:[],readings:[]};
  const at=d.issued?`${d.issued}T15:00:00+07:00`:null;
  const st=d.stations.filter(s=>s.loc).map(s=>({code:fold(s.station+'-'+(s.river||'')),name:'Trạm mặn '+s.station,kind:'man',operator:'Trung tâm Dự báo KTTV Quốc gia',
    province:s.province||null,water_body:s.river?'Sông '+s.river:null,lat:s.loc.lat,lon:s.loc.lon,loc_quality:/wikipedia|nominatim|xap/i.test(s.loc.via||'')?'xap_xi':'chinh_xac',
    params:['salinity'],url:d.url||'https://kttv.gov.vn',status:'hoat_dong',last_seen:at,
    latest:isFinite(s.smax_gl)?{salinity:{value:+s.smax_gl,unit:'g/L',at,kind:'ban_tin'}}:null,
    meta:{km_to_mouth:s.km_to_mouth||null,compare:s.compare||null,loc_via:s.loc.via||null,note:'Smax kỳ bản tin xâm nhập mặn'}}));
  return{stations:st,readings:[]}}
// ---- OpenStreetMap: man_made=monitoring_station (đo nước), trạm thuỷ văn ----
const OSM_BB='8.3,102.1,23.4,109.5';
const OSM_QL=`[out:json][timeout:120];(
  nwr["man_made"="monitoring_station"]["monitoring:water_level"="yes"](${OSM_BB});nwr["man_made"="monitoring_station"]["monitoring:water_quality"="yes"](${OSM_BB});
  nwr["man_made"="monitoring_station"]["monitoring:salinity"="yes"](${OSM_BB});nwr["man_made"="monitoring_station"]["monitoring:flow_rate"="yes"](${OSM_BB});
  nwr["man_made"="monitoring_station"]["monitoring:tide_gauge"="yes"](${OSM_BB});nwr["man_made"="monitoring_station"]["monitoring:groundwater"="yes"](${OSM_BB});
  nwr["man_made"="monitoring_station"]["monitoring:hydrology"="yes"](${OSM_BB});
);out tags center;`;
function fromOsm(j){const st=[];for(const el of (j&&j.elements)||[]){const t=el.tags||{};const c=el.center?[el.center.lat,el.center.lon]:[el.lat,el.lon];if(c[0]==null)continue;
    const kind=t['monitoring:water_quality']==='yes'?'chat_luong_tu_dong':t['monitoring:salinity']==='yes'?'man':t['monitoring:tide_gauge']==='yes'?'trieu':
      t['monitoring:groundwater']==='yes'?'nuoc_duoi_dat':'muc_nuoc';
    const params=Object.keys(t).filter(k=>k.startsWith('monitoring:')&&t[k]==='yes').map(k=>k.slice(11));
    st.push({code:`${el.type}${el.id}`,name:t.name||t['name:vi']||t.operator||KINDS[kind],kind,operator:t.operator||null,lat:c[0],lon:c[1],params,
      url:`https://www.openstreetmap.org/${el.type}/${el.id}`,status:'khong_ro',meta:{osm:`${el.type}/${el.id}`,ref:t.ref||null}})}
  return{stations:st,readings:[]}}

// gộp trạm trùng giữa các nguồn (cùng trạm có ở KTTV và OSM / MRC…): cách ≤ 300 m và tên giống (bỏ chữ "trạm", loại trạm), hoặc ≤ 50 m.
// Giữ bản "tốt" hơn (có số liệu > toạ độ chính xác > nguồn chính thức), ghi các nguồn còn lại vào also_in.
const SRC_RANK=s=>s==='osm'?1:2;
const core=n=>fold(n).replace(/\b(tram|thuy-van|thuy-van|quan-trac|man|trieu|chat-luong-nuoc|khi-tuong|tu-dong)\b/g,'').replace(/-+/g,'-').replace(/^-|-$/g,'');
function better(a,b){const sa=(a.latest?4:0)+(a.loc_quality!=='xap_xi'?2:0)+SRC_RANK(a.source),sb=(b.latest?4:0)+(b.loc_quality!=='xap_xi'?2:0)+SRC_RANK(b.source);return sa>=sb?a:b}
function dedupe(rows){const out=[];for(const r of rows){const ca=core(r.name);
    const i=out.findIndex(o=>{const d=km(o.lat,o.lon,r.lat,r.lon)*1000;if(d<=50)return true;if(d>300)return false;const cb=core(o.name);return!!ca&&!!cb&&(ca===cb||ca.includes(cb)||cb.includes(ca))});
    if(i<0){out.push({...r,also_in:[]});continue}const o=out[i];const keep=better(o,r),drop=keep===o?r:o;
    out[i]={...keep,also_in:[...new Set([...(o.also_in||[]),drop.source].filter(x=>x!==keep.source))]}}
  return out}
// trạm gần 1 điểm, kèm khoảng cách + tuổi số liệu mới nhất (cho thẻ điểm / hồ sơ)
const R=6371,rad=Math.PI/180;const km=(a,b,c,d)=>{const x=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
function nearest(rows,lat,lon,{maxKm=30,limit=8,now=Date.now()}={}){return dedupe(rows).map(s=>({...s,geom:undefined,km:+km(lat,lon,s.lat,s.lon).toFixed(2)})).filter(s=>s.km<=maxKm)
  .sort((a,b)=>a.km-b.km).slice(0,limit).map(s=>({...s,kind_text:KINDS[s.kind]||s.kind,age_days:s.last_seen?+((now-Date.parse(s.last_seen))/864e5).toFixed(1):null}))}
module.exports={KINDS,fold,normalize,dedupe,fromKttvTide,fromKttvSalinity,fromOsm,OSM_QL,nearest,kmBetween:km};
