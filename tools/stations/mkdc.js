// MKDC – Trung tâm dữ liệu vùng ĐBSCL: GeoServer WFS công khai. Điểm quan trắc nước toàn vùng (~4.107, định kỳ) + trạm KTTV (99).
// Chỉ nạp vị trí; số liệu lịch sử (386 nghìn dòng nước mặt) chưa nạp – lấy theo điểm khi cần. Tải 1 lượt (GeoServer không cho phân trang).
'use strict';
const WFS='https://gis.mkdc.vn/geoserver/ows';
// mã tỉnh CŨ (trước sáp nhập 2025) → tên tỉnh cũ
const TINH={'70':'Bình Phước','72':'Tây Ninh','74':'Bình Dương','75':'Đồng Nai','77':'Bà Rịa – Vũng Tàu','79':'TP.HCM','80':'Long An','82':'Tiền Giang','83':'Bến Tre','84':'Trà Vinh',
  '86':'Vĩnh Long','87':'Đồng Tháp','89':'An Giang','91':'Kiên Giang','92':'Cần Thơ','93':'Hậu Giang','94':'Sóc Trăng','95':'Bạc Liêu','96':'Cà Mau'};
// GeoServer này từ chối startIndex (HTTP 400) → lấy 1 lượt, tối đa `count` đối tượng (lớp điểm hiện ~4.107)
const url=(layer,count)=>`${WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=${layer}&outputFormat=application/json&srsName=EPSG:4326&count=${count}`;
// VN-2000 (mét, Transverse Mercator múi 3°, k=0,9999, E0=500 km) → kinh/vĩ độ trên ellipsoid WGS84 (bỏ qua dịch chuyển datum ~ < 100 m → toạ độ "xấp xỉ")
const CM={'96':104.5,'91':104.5,'95':105,'94':105.5,'92':105,'93':105,'89':104.75,'87':105,'86':105.5,'84':105.5,'83':105.75,'82':105.75,'80':105.75};
function tmInverse(N,E,lon0){const a=6378137,f=1/298.257223563,k0=0.9999,e2=f*(2-f),ep2=e2/(1-e2),rad=Math.PI/180;
  const M=N/k0,mu=M/(a*(1-e2/4-3*e2*e2/64-5*e2**3/256));const e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2));
  const p1=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1*e1/16-55*e1**4/32)*Math.sin(4*mu)+(151*e1**3/96)*Math.sin(6*mu)+(1097*e1**4/512)*Math.sin(8*mu);
  const C1=ep2*Math.cos(p1)**2,T1=Math.tan(p1)**2,N1=a/Math.sqrt(1-e2*Math.sin(p1)**2),R1=a*(1-e2)/(1-e2*Math.sin(p1)**2)**1.5,D=(E-500000)/(N1*k0);
  const lat=p1-(N1*Math.tan(p1)/R1)*(D*D/2-(5+3*T1+10*C1-4*C1*C1-9*ep2)*D**4/24+(61+90*T1+298*C1+45*T1*T1-252*ep2-3*C1*C1)*D**6/720);
  const lon=(D-(1+2*T1+C1)*D**3/6+(5-2*C1+28*T1-3*C1*C1+8*ep2+24*T1*T1)*D**5/120)/Math.cos(p1);return[lat/rad,lon0+lon/rad]}
const xy=g=>{if(!g)return null;const c=g.type==='MultiPoint'?g.coordinates[0]:g.type==='Point'?g.coordinates:null;return c&&isFinite(c[0])&&isFinite(c[1])?[+c[1],+c[0]]:null};
function convertPoints(features){const out=[];for(const f of features||[]){const p=f.properties||{};let c=xy(f.geometry);if(!c)continue;let lq='chinh_xac';
    // vài tỉnh (Cà Mau) lưu toạ độ VN-2000 bằng mét (thứ tự [N, E] sau khi đảo) → đổi sang độ
    if(Math.abs(c[0])>1000&&CM[p.ma_tinh]){c=tmInverse(c[0],c[1],CM[p.ma_tinh]);lq='xap_xi'}else if(Math.abs(c[0])>1000)continue;
    out.push({code:'qt-'+String(f.id||p.id).replace(/^.*\.fid-/,''),name:'Điểm quan trắc nước '+(p.ten_diem_tram||p.ma_dinh_danh||''),kind:'chat_luong_dinh_ky',operator:'MKDC / Sở NN&MT các tỉnh ĐBSCL',
      province:TINH[p.ma_tinh]?TINH[p.ma_tinh]+' (tỉnh cũ)':null,lat:c[0],lon:c[1],loc_quality:lq,params:[],url:'https://mkdc.vn/vi',status:'khong_ro',
      meta:{ma_dinh_danh:p.ma_dinh_danh||null,loai:p.ten||null,nguon:p.thcd_osrc||null,ma_tinh_cu:p.ma_tinh||null}})}return out}
function convertKttv(features){const out=[];for(const f of features||[]){const p=f.properties||{};const c=xy(f.geometry);if(!c)continue;
    const water=/thủy văn|thuỷ văn|hải văn|mặn/i.test(p.ten_loai_tram||'');
    out.push({code:'kttv-'+String(p.ma_dinh_danh||f.id).replace(/^.*\.fid-/,''),name:'Trạm '+(p.ten_tram||p.ma_dinh_danh),kind:water?'muc_nuoc':'khi_tuong_thuy_van',operator:'Đài KTTV khu vực Nam Bộ (theo MKDC)',
      province:TINH[p.ma_tinh]?TINH[p.ma_tinh]+' (tỉnh cũ)':null,lat:c[0],lon:c[1],params:[],url:'https://mkdc.vn/vi',status:'khong_ro',meta:{loai:p.ten_loai_tram||null,ma:p.ma_dinh_danh||null}})}return out}
async function pages(ctx,layer,max=10000){const j=await ctx.fetchJSON(url(layer,max),{timeout:180e3});return j.features||[]}
async function load(ctx){const pts=await pages(ctx,'master_data:dmdc_mtrg_diem_quan_trac_nuoc_toan_vung');const kt=await pages(ctx,'master_data:dmdc_kttv_tram_quan_trac',2000).catch(()=>[]);
  return{stations:[...convertPoints(pts),...convertKttv(kt)],readings:[]}}
module.exports={minHours:168,tmInverse,id:'mkdc',name:'MKDC – điểm quan trắc nước ĐBSCL (WFS)',dataset:'mkdc',storeReadings:false,convertPoints,convertKttv,load};
