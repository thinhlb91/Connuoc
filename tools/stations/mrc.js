// MRC (Uỷ hội sông Mê Kông) – trạm ở Việt Nam: (1) trạm tự động (mực nước m, mưa mm – 15 phút) từ API telemetry công khai;
// (2) danh mục chuỗi số liệu (Aquarius): ~110 trạm VN – mực nước thủ công, chất lượng nước lab hàng tháng (tới 2023), sinh thái.
// Giấy phép KHÔNG mở (phi thương mại, ghi nguồn) → lưu chuỗi giá trị mới nhất (mstation_readings, source "mrc") CHỈ cho app miễn phí; thu phí thì xin giấy phép / lọc bỏ.
'use strict';
const TEL='https://api.mrcmekong.org/api/v1/time-series/telemetry/recent/stations';
const INV='https://timeseries.api.mrcmekong.org/api/v1/ts/inventory/timeSeriesList';
const PNAME={'Water Level':'water_level_m','Rainfall':'rain','Dissolved Oxygen':'do','pH':'ph','COD':'cod','TSS':'tss','Conductivity':'ec','NH4':'nh4','TN':'tn','TP':'tp','Water Temperature':'temp','NO2+NO3':'no3'};
function convert(tel,inv){const st=new Map();
  for(const s of (Array.isArray(tel)?tel:[]).filter(x=>/viet/i.test(x.country||''))){const at=s.lastMeasurement?s.lastMeasurement.replace(/Z?$/,'')+'+07:00':null;const latest={};
    if(s.waterLevel!=null&&s.lastStatus!=='NODATA')latest.water_level_m={value:+s.waterLevel,unit:'m',at,kind:'thuc_do'};if(s.rainFall24H!=null&&s.lastStatus!=='NODATA')latest.rain_24h={value:+s.rainFall24H,unit:'mm',at,kind:'thuc_do'};
    st.set(String(s.stationId),{code:String(s.stationId),name:'Trạm MRC '+s.name,kind:'muc_nuoc',operator:'Uỷ hội sông Mê Kông (MRC) / KTTV',water_body:s.river?'Sông '+s.river:null,lat:s.latitude,lon:s.longitude,
      params:Object.keys(latest),url:'https://monitoring.mrcmekong.org',status:s.lastStatus==='NODATA'?'ngung':'hoat_dong',last_seen:at,latest:Object.keys(latest).length?latest:null,
      meta:{bao_dong:s.alarmStage??null,lu:s.floodStage??null,loai:s.stationType||null,trang_thai_nguon:s.lastStatus||null}})}
  for(const t of (Array.isArray(inv)?inv:[]).filter(x=>x.countryCode==='VN'&&x.latitude!=null)){const code=String(t.stationCode);const p=PNAME[t.parameter]||t.parameter;
    const wq=/water quality/i.test(t.label||'');const o=st.get(code)||{code,name:'Trạm MRC '+t.stationName,kind:wq?'chat_luong_dinh_ky':'muc_nuoc',operator:'Uỷ hội sông Mê Kông (MRC)',
      lat:t.latitude,lon:t.longitude,params:[],url:'https://portal.mrcmekong.org',status:'khong_ro',last_seen:null,latest:null,meta:{chuoi:[]}};
    if(wq&&o.kind==='muc_nuoc'&&!o.latest)o.kind='chat_luong_dinh_ky';if(!o.params.includes(p))o.params.push(p);
    o.meta=o.meta||{};o.meta.chuoi=[...(o.meta.chuoi||[]),{tham_so:t.parameter,loai:t.label,tu:String(t.correctedStartTime||'').slice(0,10),den:String(t.correctedEndTime||'').slice(0,10)}].slice(0,30);
    const end=t.correctedEndTime||null;if(end&&(!o.last_seen||end>o.last_seen)&&!o.latest)o.last_seen=end;st.set(code,o)}
  return{stations:[...st.values()],readings:[]}}
async function load(ctx){const tel=await ctx.fetchJSON(TEL,{timeout:90e3}).catch(e=>{ctx.log('mrc telemetry:',e.message);return[]});
  const inv=await ctx.fetchJSON(INV,{timeout:180e3}).catch(e=>{ctx.log('mrc inventory:',e.message);return[]});
  return convert(Array.isArray(tel)?tel:(tel.data||tel.stations||[]),Array.isArray(inv)?inv:(inv.data||inv.timeSeries||[]))}
module.exports={minHours:3,id:'mrc',name:'MRC – trạm Mê Kông ở Việt Nam (tự động + chuỗi)',dataset:'mrc',storeReadings:false,convert,load};
