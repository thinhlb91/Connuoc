// ================= M6 – SỐ ĐO THẬT: nhập CSV, chuẩn hoá đơn vị, phân loại theo QCVN 08:2023/BTNMT, duyệt =================
// Ngưỡng trích NGUYÊN VĂN Bảng 1–3 QCVN 08:2023/BTNMT (cùng bộ với migration 20261125000000_kho_bang_chung.sql – test i7 so 2 nơi).
// Phân loại 1 thông số: A nếu đạt ngưỡng A, không thì B, không thì C, còn lại D. Mức của mẫu = mức XẤU NHẤT các thông số
// (QCVN 2.3: áp dụng cho từng thông số riêng lẻ; đánh giá năm dùng trung bình – ở đây phân loại từng mẫu để sàng lọc).
// Bảng 1 (giới hạn sức khoẻ): vượt bất kỳ thông số nào → "không đạt" (đánh giá riêng, không gộp vào A–D).
'use strict';
const T2=[ // [mã, tên, đơn vị, op, A, B, C] – Bảng 2 (sông, suối, kênh, mương, khe, rạch)
  ['ph','pH','-','range',[6.5,8.5],[6.0,8.5],[6.0,8.5]],['bod5','BOD5','mg/L','le',4,6,10],['cod','COD','mg/L','le',10,15,20],['toc','TOC','mg/L','le',4,6,8],
  ['tss','TSS','mg/L','le',25,100,null],['do','DO','mg/L','ge',6.0,5.0,4.0],['tp','Tổng Phosphor','mg/L','le',0.1,0.3,0.5],['tn','Tổng Nitơ','mg/L','le',0.6,1.5,2.0],
  ['coliform','Tổng Coliform','CFU/100mL','le',1000,5000,7500],['coliform_th','Coliform chịu nhiệt','CFU/100mL','le',200,1000,1500]];
const T3=[ // Bảng 3 (hồ, ao, đầm)
  ['ph','pH','-','range',[6.5,8.5],[6.0,8.5],[6.0,8.5]],['bod5','BOD5','mg/L','le',4,6,10],['cod','COD','mg/L','le',10,15,20],['toc','TOC','mg/L','le',4,6,8],
  ['tss','TSS','mg/L','le',5,15,null],['do','DO','mg/L','ge',6.0,5.0,4.0],['tp','Tổng Phosphor','mg/L','le',0.1,0.3,0.5],['tn','Tổng Nitơ','mg/L','le',0.6,1.5,2.0],
  ['chla','Chlorophyll a','mg/m3','le',14,35,70],['coliform','Tổng Coliform','CFU/100mL','le',1000,5000,7500],['coliform_th','Coliform chịu nhiệt','CFU/100mL','le',200,1000,1500]];
const T1={no2:['Nitrit (NO2- theo N)','mg/L',0.05],nh4:['Amoni (NH4+ theo N)','mg/L',0.3],cl:['Chloride','mg/L',250],f:['Fluoride','mg/L',1],cn:['Cyanide','mg/L',0.01],
  as:['Arsenic (As)','mg/L',0.01],cd:['Cadmi (Cd)','mg/L',0.005],pb:['Chì (Pb)','mg/L',0.02],cr6:['Chromi (6+)','mg/L',0.01],cr:['Tổng Chromi','mg/L',0.05],
  cu:['Đồng (Cu)','mg/L',0.1],zn:['Kẽm (Zn)','mg/L',0.5],ni:['Nickel (Ni)','mg/L',0.1],mn:['Mangan (Mn)','mg/L',0.1],hg:['Thuỷ ngân (Hg)','mg/L',0.001],
  fe:['Sắt (Fe)','mg/L',0.5],oil:['Tổng dầu, mỡ','mg/L',5.0],phenol:['Tổng Phenol','mg/L',0.005],ecoli:['E.coli','CFU/100mL',20]};
// thông số ngoài QCVN nhưng hay đo hiện trường (chỉ lưu, không phân loại)
const EXTRA={water_level:['Mực nước','cm'],gw_level:['Mực nước dưới đất','m'],wqi:['Chỉ số WQI','-'],salinity:['Độ mặn','g/L'],ec:['Độ dẫn điện','µS/cm'],tds:['TDS','mg/L'],turbidity:['Độ đục','NTU'],temp:['Nhiệt độ nước','°C'],no3:['Nitrat (NO3- theo N)','mg/L'],
  // thông số của nguồn thuỷ sản / cấp nước (Cà Mau, MarineMekong, DAWACO) – không có ngưỡng QCVN 08
  po4:['Phosphat PO4³⁻','mg/L'],alkalinity:['Độ kiềm','mg/L'],vibrio:['Vibrio tổng số','CFU/mL'],vibrio_para:['Vibrio parahaemolyticus','CFU/mL'],chla:['Chlorophyll-a','µg/L'],
  h2s:['H2S','mg/L'],water_level_m:['Mực nước','m'],water_level_antrach_m:['Mực nước trạm bơm An Trạch','m']};
const ALIAS={'ph':'ph','bod':'bod5','bod5':'bod5','cod':'cod','toc':'toc','tss':'tss','ss':'tss','do':'do','oxy hoa tan':'do','tp':'tp','tong p':'tp','tong phosphor':'tp','tn':'tn','tong n':'tn','tong nito':'tn',
  'coliform':'coliform','tong coliform':'coliform','coliform chiu nhiet':'coliform_th','fecal coliform':'coliform_th','e.coli':'ecoli','ecoli':'ecoli','nh4':'nh4','nh4+':'nh4','amoni':'nh4','no2':'no2','no2-':'no2','nitrit':'no2',
  'no3':'no3','nitrat':'no3','as':'as','cd':'cd','pb':'pb','hg':'hg','cu':'cu','zn':'zn','fe':'fe','mn':'mn','ni':'ni','cr6':'cr6','cr':'cr','do man':'salinity','salinity':'salinity','man':'salinity',
  'ec':'ec','tds':'tds','do duc':'turbidity','turbidity':'turbidity','nhiet do':'temp','temp':'temp','chla':'chla','chlorophyll a':'chla','dau mo':'oil','phenol':'phenol','cl':'cl','f':'f','cn':'cn'};
const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
const paramCode=s=>ALIAS[fold(s).replace(/\s+/g,' ')]||null;
// đổi đơn vị về đơn vị chuẩn của thông số
function toStdUnit(code,value,unit){const u=fold(unit).replace(/\s+/g,'');
  if(code==='salinity'&&(u==='‰'||u==='ppt'||u==='psu'||u==='g/l'||u==='')) return value;
  if(/^(mg\/l|ppm)$/.test(u)||u===''||u==='-')return value;
  if(u==='µg/l'||u==='ug/l'||u==='ppb')return value/1000;
  if(/^(cfu|mpn)(\/100ml)?$/.test(u))return value;
  if(u==='g/l'&&code!=='salinity')return value*1000;
  if(u==='µs/cm'||u==='us/cm'||u==='ntu'||u==='°c'||u==='c'||u==='mg/m3')return value;
  return null}
function classifyParam(code,value,water='song',ctx={}){const T=(water==='ho'?T3:T2).find(r=>r[0]===code);if(!T)return null;const [,,,op,A,B,C]=T;
  const pass=(lim)=>lim==null?false:op==='le'?value<=lim:op==='ge'?value>=lim:op==='range'?value>=lim[0]&&value<=lim[1]:false;
  if(pass(A))return'A';if(pass(B))return'B';
  if(code==='tss'){return ctx.floatingTrash?'D':'C'}   // TSS: C = vượt B và KHÔNG có rác nổi; có rác nổi → D
  if(pass(C))return'C';return'D'}
// phân loại 1 mẫu (nhiều thông số) → {class, byParam, health:{ok, exceed:[...]}}
function classifySample(values,water='song',ctx={}){const by={};let worst=null;const ord='ABCD';const exceed=[];
  for(const [code,v] of Object.entries(values)){if(v==null||!isFinite(v))continue;const c=classifyParam(code,v,water,ctx);if(c){by[code]=c;if(worst==null||ord.indexOf(c)>ord.indexOf(worst))worst=c}
    if(T1[code]&&v>T1[code][2])exceed.push({code,name:T1[code][0],value:v,limit:T1[code][2],unit:T1[code][1]})}
  return{class:worst,byParam:by,health:{ok:!exceed.length,exceed}}}
// Bảng 1 – chỉ tiêu thường vượt do TỰ NHIÊN (đất phèn: Fe, Mn; xâm nhập mặn: Cl-; địa chất: F-) → vẫn báo "vượt Bảng 1" nhưng KHÔNG tự nâng mức ô nhiễm
const NATURAL_HEALTH=['fe','mn','cl','f'];
const pollutionExceed=h=>(h&&h.exceed||[]).filter(x=>!NATURAL_HEALTH.includes(x.code));
const CLASS_TXT={A:'Mức A – chất lượng tốt',B:'Mức B – trung bình',C:'Mức C – xấu',D:'Mức D – rất xấu'};

// ---- CSV: sample_id,at,lat,lon,water,param,value,unit,method,lab (dấu phẩy hoặc chấm phẩy; số thập phân dấu chấm hoặc phẩy) ----
function parseCSV(text){const lines=String(text||'').replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim());if(!lines.length)return{rows:[],errors:['tệp trống']};
  const sep=lines[0].includes(';')?';':',';const head=lines[0].split(sep).map(h=>fold(h).replace(/\s+/g,'_'));const need=['at','lat','lon','param','value'];
  const miss=need.filter(n=>!head.includes(n));if(miss.length)return{rows:[],errors:['thiếu cột: '+miss.join(', ')]};
  const rows=[],errors=[];
  lines.slice(1).forEach((l,i)=>{const c=l.split(sep);const o=Object.fromEntries(head.map((h,j)=>[h,(c[j]||'').trim()]));const ln=i+2;
    const num=s=>{s=String(s).replace(/\s/g,'');if(sep===';')s=s.replace(',','.');const v=+s;return s!==''&&isFinite(v)?v:NaN};
    const code=paramCode(o.param);if(!code){errors.push(`dòng ${ln}: thông số "${o.param}" không nhận ra`);return}
    const v=num(o.value);if(!isFinite(v)){errors.push(`dòng ${ln}: giá trị không phải số`);return}
    const lat=num(o.lat),lon=num(o.lon);if(!(lat>=6&&lat<=24&&lon>=102&&lon<=118)){errors.push(`dòng ${ln}: toạ độ ngoài Việt Nam`);return}
    const at=Date.parse(o.at);if(!isFinite(at)||at>Date.now()+864e5){errors.push(`dòng ${ln}: thời điểm lấy mẫu không hợp lệ`);return}
    const unit=o.unit||(T1[code]?T1[code][1]:(T2.find(r=>r[0]===code)||EXTRA[code]||[,,'-'])[2]||'-');
    const sv=toStdUnit(code,v,unit);if(sv==null){errors.push(`dòng ${ln}: đơn vị "${unit}" chưa hỗ trợ cho ${code}`);return}
    if(sv<0){errors.push(`dòng ${ln}: giá trị âm`);return}
    rows.push({param:code,value:sv,unit:stdUnit(code),at:new Date(at).toISOString(),lat,lon,water:fold(o.water)==='ho'?'ho':'song',method:o.method||null,lab:o.lab||null,sample_id:o.sample_id||null})});
  return{rows,errors}}
function stdUnit(code){if(T1[code])return T1[code][1];const t=T2.find(r=>r[0]===code)||T3.find(r=>r[0]===code);if(t)return t[2];return EXTRA[code]?EXTRA[code][1]:'-'}

// nhập vào CSDL ở trạng thái 'pending' (chờ duyệt) – không bao giờ tự 'approved'
async function importMeasurements(db,text,{submitter,dataset='partner-csv'}={}){const {rows,errors}=parseCSV(text);if(!rows.length)return{added:0,errors};
  const out=await db.insert('measurements',rows.map(r=>({...r,status:'pending',submitted_by:submitter||null,dataset_id:dataset})),{onConflict:'sample_id,param'});
  return{added:out.length,errors,ids:out.map(r=>r.id)}}
async function reviewMeasurement(db,id,{status,reviewer,note}){if(!['approved','rejected'].includes(status))throw new Error('trạng thái duyệt không hợp lệ');
  if(!reviewer)throw new Error('cần người duyệt');if(status==='rejected'&&!note)throw new Error('từ chối phải ghi lý do');
  const r=await db.update('measurements',{id},{status,reviewer,review_note:note||null,reviewed_at:new Date().toISOString()});if(!r.length)throw new Error('không có số đo '+id);return r[0]}
// gom số đo đã duyệt quanh 1 điểm thành các mẫu (theo sample_id hoặc cùng toạ độ + ngày) rồi phân loại
function summarize(measurements,{water='song'}={}){const groups=new Map();
  for(const m of measurements){if(!['approved','published'].includes(m.status))continue;const k=m.sample_id||`${(+m.lat).toFixed(4)},${(+m.lon).toFixed(4)}|${String(m.at).slice(0,10)}`;
    const g=groups.get(k)||groups.set(k,{key:k,at:m.at,lat:m.lat,lon:m.lon,values:{},lab:m.lab}).get(k);g.values[m.param]=m.value;if(m.at>g.at)g.at=m.at}
  return[...groups.values()].map(g=>({...g,...classifySample(g.values,water)})).sort((a,b)=>String(b.at).localeCompare(String(a.at)))}
module.exports={NATURAL_HEALTH,pollutionExceed,T1,T2,T3,EXTRA,paramCode,toStdUnit,classifyParam,classifySample,CLASS_TXT,parseCSV,importMeasurements,reviewMeasurement,summarize,stdUnit};
