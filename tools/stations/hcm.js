// TP.HCM (mới: + Bình Dương, Bà Rịa–Vũng Tàu) – Cổng thông tin quan trắc môi trường (Sở NN&MT, nền iLotusLand).
// Chỉ dùng 2 đường công khai mà trang tự gọi: /api/station-auto-logs (trạm tự động, giá trị mới nhất ~5 phút) và /api/station-fixed-logs
// (điểm định kỳ, đợt lấy mẫu gần nhất – gồm ~254 điểm kênh rạch TP.HCM cũ). KHÔNG dùng token/khoá lộ trong cấu hình trang.
'use strict';
const M=require('../../server/intel/measure');
const BASE='https://thongtinquantrac.moitruonghcm.vn';
// loại trạm nguồn → loại của Con Nước (null = bỏ: khí, ống khói, đất, trầm tích)
const AUTO={SURFACE_WATER:'chat_luong_tu_dong',UNDER_WATER:'nuoc_duoi_dat',NuocNgamNSNT:'nuoc_duoi_dat',NDDDoanhNghiep:'nuoc_duoi_dat',
  WASTE_WATER:'xa_thai',NUOC_THAI_DOANH_NGHIEP:'xa_thai',NuocThaiDNTrongKhu:'xa_thai'};
const FIXED={Nuoc_mat:'chat_luong_dinh_ky',Nuoc_ngam:'nuoc_duoi_dat',Nuoc_Bien:'chat_luong_dinh_ky'};
const inVN=(a,b)=>a>=6&&a<=24&&b>=102&&b<=118;
// giá trị 1 thông số → {code, value, unit} theo đơn vị chuẩn khi nhận ra thông số, không thì giữ mã nguồn
function param(k,x){const code=M.paramCode(x.name)||M.paramCode(k)||M.paramCode(String(k).replace(/_/g,' '))||String(k).toLowerCase();
  const v=x.value!=null?+x.value:(x.textValue!=null&&isFinite(+x.textValue)?+x.textValue:null);if(v==null||!isFinite(v))return null;
  const std=M.paramCode(code)?M.toStdUnit(code,v,x.unit||''):null;return{code,value:std!=null?std:v,unit:std!=null?M.stdUnit(code):(x.unit||'-'),limit:x.maxLimit??null,warn:x.warningLevel||null}}
function convert(rows,{fixed=false,now=Date.now()}={}){const stations=[],readings=[];
  for(const r of rows||[]){const t=r.stationType&&r.stationType.key;const kind=(fixed?FIXED:AUTO)[t];if(!kind)continue;
    const lat=r.mapLocation&&+r.mapLocation.lat,lon=r.mapLocation&&+(r.mapLocation.long??r.mapLocation.lng);if(!inVN(lat,lon))continue;
    let at=r.receivedAt||null;if(at&&Date.parse(at)>now+864e5)at=null;   // nguồn có mốc thời gian lỗi (năm 2426)
    const latest={};const exceed=[];
    for(const [k,x] of Object.entries(r.measuringLogs||{})){const p=param(k,x);if(!p)continue;latest[p.code]={value:p.value,unit:p.unit,at,kind:'thuc_do'};
      if(/EXCEED/i.test(p.warn||''))exceed.push(p.code);
      // lưu chuỗi: nước mặt / nước ngầm / nước biển (không lưu trạm xả thải & giếng khai thác của doanh nghiệp – quá dày, giữ giá trị mới nhất)
      if(at&&kind!=='xa_thai'&&t!=='NDDDoanhNghiep')readings.push({code:r.key,param:p.code,value:p.value,unit:p.unit,at})}
    stations.push({code:r.key,name:r.name,kind,operator:kind==='xa_thai'?'Cơ sở xả thải (truyền dữ liệu về Sở NN&MT TP.HCM)':'Sở NN&MT TP.HCM',province:'TP.HCM',
      lat,lon,params:Object.keys(latest),url:BASE+'/vi',status:at&&now-Date.parse(at)<(fixed?120:2)*864e5?'hoat_dong':at?'ngung':'khong_ro',last_seen:at,
      latest:Object.keys(latest).length?latest:null,meta:{loai_nguon:r.stationType.name||t,dia_chi:r.address||null,vuot_nguong_theo_nguon:exceed,dinh_ky:fixed}})}
  return{stations,readings}}
async function load(ctx){const H={headers:{Accept:'application/json'},timeout:120e3};
  const a=await ctx.fetchJSON(BASE+'/api/station-auto-logs',H),f=await ctx.fetchJSON(BASE+'/api/station-fixed-logs',H);
  const A=convert(a.data||a,{}),F=convert(f.data||f,{fixed:true});return{stations:[...A.stations,...F.stations],readings:[...A.readings,...F.readings]}}
module.exports={id:'hcm',name:'TP.HCM – cổng quan trắc môi trường (tự động + định kỳ)',dataset:'hcm-qt',storeReadings:true,convert,load};
