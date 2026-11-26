// MKDC – SỐ ĐO chất lượng nước mặt toàn vùng ĐBSCL (WFS, lớp dmdc_mtrg_du_lieu_quan_trac_nuoc_mat_toan_vung): ~91 nghìn dòng 2021–2026,
// phần lớn 2021–2022 → "số đo cũ" (không dùng làm hiện trạng; bản đồ chỉ tô khi không có số đo mới / mô hình).
// Trạm: lượt đo MỚI NHẤT của mỗi điểm. Chuỗi: MỌI lượt đo → mstation_readings (history) – biểu đồ diễn biến nhiều năm.
// Chỉ xin các cột cần, tải theo từng năm (≈ 5–15 MB / năm) – chạy 1 lần/tuần là đủ (dữ liệu ít đổi).
// Nạp lùi các năm trước 2021 (~386 nghìn số đo): MKDC_FROM=2010 node tools/stations_sync.js mkdc_wq --force
'use strict';
const M=require('../../server/intel/measure');
const WFS='https://gis.mkdc.vn/geoserver/ows';
const PROPS='ma_thong_so_moi_truong,ky_hieu_hoa_hoc,ten,gia_tri_quan_trac,diem_tram_qtmt_id,ten_diem_tram,nam_quan_trac,thang_quan_trac,ngay_quan_trac,thcd_osrc,geom';
const SRC={NM_CanTho:'Cần Thơ',SocTrang:'Sóc Trăng',AnGiang:'An Giang',LongAn:'Long An',BenTre:'Bến Tre',CaMau:'Cà Mau',VinhLong:'Vĩnh Long',DongThap:'Đồng Tháp',HauGiang:'Hậu Giang',KienGiang:'Kiên Giang',TienGiang:'Tiền Giang'};
const provinceOf=s=>{for(const [k,v] of Object.entries(SRC))if(String(s||'').includes(k))return v+' (tỉnh cũ)';return null};
function code(p){const raw=String(p.ky_hieu_hoa_hoc||p.ten||p.ma_thong_so_moi_truong||'');
  for(const c of [raw,raw.replace(/_/g,' '),raw.replace(/[+\-]+$/,''),raw.replace(/^Tong_?/i,'').replace(/_/g,' '),String(p.ten||'')]){const x=M.paramCode(c);if(x)return x}
  return null}
const ll=g=>{if(!g)return null;const c=g.type==='MultiPoint'?g.coordinates[0]:g.coordinates;return c&&isFinite(c[0])&&c[1]>=6&&c[1]<=24?[+c[1],+c[0]]:null};
function convert(features){const pts=new Map();
  for(const f of features||[]){const p=f.properties||{};const id=p.diem_tram_qtmt_id;const c=ll(f.geometry);if(!id||!c)continue;const y=+p.nam_quan_trac;
    if(!(y>=2000&&y<=new Date().getUTCFullYear()))continue;   // nguồn có năm gõ sai (3021)
    const d=`${y}-${String(p.thang_quan_trac||1).padStart(2,'0')}-${String(p.ngay_quan_trac||1).padStart(2,'0')}`;const k=code(p);const v=+p.gia_tri_quan_trac;if(!k||!isFinite(v))continue;
    if(!pts.has(id))pts.set(id,{id,name:p.ten_diem_tram||'',c,src:p.thcd_osrc,rounds:new Map()});const o=pts.get(id);
    if(!o.rounds.has(d))o.rounds.set(d,{});o.rounds.get(d)[k]=v}
  const stations=[],history=[];for(const o of pts.values()){
    for(const [d,vals] of o.rounds)for(const [k,v] of Object.entries(vals))history.push({code:o.id,param:k,value:v,at:d+'T08:00:00+07:00',kind:'thuc_do'});const dates=[...o.rounds.keys()].sort();const last=dates[dates.length-1];const at=last+'T08:00:00+07:00';const latest={};
    for(const [k,v] of Object.entries(o.rounds.get(last)))latest[k]={value:v,unit:M.stdUnit(k),at,kind:'thuc_do'};
    stations.push({code:o.id,name:'Điểm đo nước '+o.name,kind:'chat_luong_dinh_ky',operator:'Sở NN&MT '+(provinceOf(o.src)||'các tỉnh ĐBSCL')+' – qua MKDC',province:provinceOf(o.src),
      lat:o.c[0],lon:o.c[1],params:Object.keys(latest),url:'https://mkdc.vn/vi',status:'khong_ro',last_seen:at,latest,
      meta:{so_dot_do:dates.length,dot_dau:dates[0],dot_cuoi:last,note:'Số đo định kỳ do Sở NN&MT các tỉnh công bố qua MKDC – phần lớn 2021–2022 (số đo cũ)'}})}
  return{stations,readings:[],history}}
// tự nạp lùi 1 lần: CSDL chưa có lượt nào trước 2021 → tải từ 2000 (≈ 400 nghìn số đo, ~30 nghìn dòng chuỗi); các lượt sau chỉ tải từ 2021
async function load(ctx,{env=process.env}={}){const y1=new Date().getUTCFullYear();let from=+env.MKDC_FROM||0;
  if(!from&&ctx.db){const old=await ctx.db.get('mstation_readings',{source:'mkdc_wq',at:['lt','2021-01-01T00:00:00Z']},{limit:1,select:'at'}).catch(()=>null);
    from=Array.isArray(old)&&!old.length?2000:2021;if(from===2000)ctx.log&&ctx.log('mkdc_wq: chưa có lịch sử trước 2021 → nạp lùi từ 2000')}
  const y0=Math.max(1995,Math.min(y1,from||2021));const all=[];
  for(let y=y0;y<=y1;y++){const q=new URLSearchParams({service:'WFS',version:'2.0.0',request:'GetFeature',typeNames:'master_data:dmdc_mtrg_du_lieu_quan_trac_nuoc_mat_toan_vung',
      outputFormat:'application/json',srsName:'EPSG:4326',propertyName:PROPS,cql_filter:`nam_quan_trac=${y}`,count:'200000'});
    try{const j=await ctx.fetchJSON(`${WFS}?${q}`,{timeout:600e3});all.push(...(j.features||[]));ctx.log&&ctx.log(`mkdc_wq năm ${y}: ${(j.features||[]).length} số đo`)}
    catch(e){ctx.log&&ctx.log(`mkdc_wq năm ${y} lỗi: ${e.message}`);if(y>=2021)throw e}}
  return convert(all)}
module.exports={minHours:144,id:'mkdc_wq',name:'MKDC – số đo chất lượng nước mặt ĐBSCL (mọi lượt đo)',dataset:'mkdc',storeReadings:false,convert,code,load};
