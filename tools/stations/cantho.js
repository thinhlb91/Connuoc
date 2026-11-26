// Cần Thơ (mới: + Hậu Giang, Sóc Trăng) – Dashboard quan trắc môi trường: trạm tự động nước mặt (độ mặn, pH, nhiệt độ), gồm mạng mặn Sóc Trăng cũ.
// /api/latest.php: 1 dòng / trạm / thông số (giờ VN). Bỏ trạm không khí.
'use strict';
const M=require('../../server/intel/measure');
const BASE='https://quantrac.cantho.gov.vn';
function convert(j){const by=new Map();for(const r of (j&&j.data)||[]){if(r.data_type!=='Water')continue;
    if(!by.has(r.station_code))by.set(r.station_code,{r,latest:{},at:null});const g=by.get(r.station_code);
    const code=/^(SAL|DOMAN)$/i.test(r.parameter_code)?'salinity':M.paramCode(r.short_name)||M.paramCode(r.parameter_name)||M.paramCode(r.parameter_code)||String(r.parameter_code).toLowerCase();
    const v=+r.value;if(!isFinite(v))continue;const at=r.measured_at?r.measured_at.replace(' ','T')+'+07:00':null;
    const std=M.paramCode(code)?M.toStdUnit(code,v,r.unit||''):null;g.latest[code]={value:std!=null?std:v,unit:std!=null?M.stdUnit(code):(r.unit||'-'),at,kind:'thuc_do'};
    if(at&&(!g.at||at>g.at))g.at=at}
  const stations=[],readings=[];
  for(const [code,g] of by){const r=g.r;const sal=!!g.latest.salinity;
    stations.push({code,name:r.station_name,kind:sal?'man':'chat_luong_tu_dong',operator:'TP Cần Thơ – mạng quan trắc tự động',province:'Cần Thơ',lat:+r.lat,lon:+r.lng,
      params:Object.keys(g.latest),url:BASE+'/',status:g.at&&Date.now()-Date.parse(g.at)<2*864e5?'hoat_dong':'ngung',last_seen:g.at,latest:g.latest,meta:{dia_chi:r.address||null,nhom:r.group_name||null}});
    for(const [p,x] of Object.entries(g.latest))if(x.at)readings.push({code,param:p,value:x.value,unit:x.unit,at:x.at})}
  return{stations,readings}}
module.exports={id:'cantho',name:'Cần Thơ – trạm tự động (mặn, pH, nhiệt độ)',dataset:'cantho-qt',storeReadings:true,convert,
  load:async ctx=>convert(await ctx.fetchJSON(BASE+'/api/latest.php',{headers:{'X-Requested-With':'XMLHttpRequest',Accept:'application/json'},timeout:60e3}))};
