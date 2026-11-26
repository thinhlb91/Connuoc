// Hệ thống quan trắc môi trường tự động quốc gia (Envisoft – quantracmoitruong.gov.vn, Cục Kiểm soát ô nhiễm / CEM):
// 144 trạm nước mặt, 17 nước biển, ~1.048 trạm nước thải (giám sát xả thải). Nguồn có tường lửa chống truy cập tự động (CAPTCHA)
// → dùng BẢN CHỤP 1 lần (refdata/stations/envisoft_*.json), không gọi mạng. Cập nhật: xin phép CEM rồi chụp lại.
'use strict';
const fs=require('fs'),path=require('path');
const KIND={nuoc_mat:'chat_luong_tu_dong',nuoc_bien:'chat_luong_tu_dong',nuoc_thai:'xa_thai'};
function convert(snap){const st=[];for(const s of (snap&&snap.stations)||[]){const ok=/tốt/i.test(s.status||'');
    st.push({code:s.id,name:(s.type==='nuoc_thai'?'Trạm xả thải ':s.type==='nuoc_bien'?'Trạm nước biển ':'Trạm nước mặt ')+s.name,kind:KIND[s.type]||'khac',
      operator:s.type==='nuoc_thai'?'Cơ sở xả thải (truyền dữ liệu về Sở/Cục)':'Mạng quan trắc tự động',province:s.province,lat:s.lat,lon:s.lon,
      params:s.type==='nuoc_thai'?['xa_thai']:['wqi'],url:'https://quantracmoitruong.gov.vn',status:ok?'hoat_dong':/mất kết nối/i.test(s.status||'')?'ngung':'khong_ro',
      last_seen:s.qi_time?s.qi_time.replace(' ','T')+'+07:00':null,
      latest:ok&&s.qi!=null&&s.type!=='nuoc_thai'?{wqi:{value:s.qi,unit:'WQI',at:s.qi_time.replace(' ','T')+'+07:00',kind:'thuc_do'}}:null,
      meta:{address:s.address||null,trang_thai_nguon:s.status||null,phan_loai:s.quality||null,ban_chup:snap.fetched,note:'Bản chụp – không tự động cập nhật'}})}
  return{stations:st,readings:[]}}
function latestSnapshot(){const d=path.join(__dirname,'..','..','refdata','stations');const f=fs.readdirSync(d).filter(x=>/^envisoft_.*\.json$/.test(x)).sort().pop();
  return f?JSON.parse(fs.readFileSync(path.join(d,f),'utf8')):null}
module.exports={minHours:720,id:'envisoft',name:'Envisoft – trạm tự động quốc gia (bản chụp)',dataset:'envisoft',storeReadings:false,convert,load:async()=>convert(latestSnapshot())};
