// ================= CHUỖI SỐ ĐO TRẠM CÔNG KHAI (bảng mstation_readings) → diễn biến theo giai đoạn – hàm thuần, test được =================
// Dữ liệu do job tools/stations_sync.js lưu mỗi giờ (nguồn công bố → CSDL riêng của Con Nước): biểu đồ không phụ thuộc nguồn còn hay mất.
// - gộp 1 thông số theo khung (giờ / ngày / tuần / tháng / quý / năm, theo giờ Việt Nam): trung bình, nhỏ nhất, lớn nhất, số lượt
// - mức ô nhiễm TỪNG lượt đo theo QCVN 08:2023 (cùng cách tính với bản đồ – pollution.classifyStation), đếm Thấp / Trung bình / Cao mỗi khung
// - xu hướng: trung bình 1/3 đầu so với 1/3 cuối khoảng xem; chiều "xấu đi" theo thông số (DO giảm = xấu; COD, Amoni… tăng = xấu)
'use strict';
const M=require('./measure'),PO=require('./pollution');
const DAY=864e5,VN=7*3600e3;
const BUCKETS=['hour','day','week','month','quarter','year'];
// khoảng xem → [số ngày, khung mặc định]
const RANGES={'7d':[7,'hour'],'30d':[30,'day'],'90d':[90,'day'],'1y':[365,'week'],'5y':[1826,'month'],all:[null,'month']};
const BAD_LOW=new Set(['do']);   // thấp = xấu
const NEUTRAL=new Set(['ph','temp','water_level','water_level_m','gw_level','rain','rain_24h','q_nn','wqi_dummy']);
const UP_GOOD=new Set(['wqi']);  // cao = tốt

// đầu khung theo giờ Việt Nam (UTC+7, không đổi giờ) → ms UTC
function bucketStart(t,b){const d=new Date(t+VN);
  if(b==='hour')d.setUTCMinutes(0,0,0);
  else{d.setUTCHours(0,0,0,0);
    if(b==='week')d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
    else if(b==='month')d.setUTCDate(1);
    else if(b==='quarter'){d.setUTCDate(1);d.setUTCMonth(Math.floor(d.getUTCMonth()/3)*3)}
    else if(b==='year'){d.setUTCDate(1);d.setUTCMonth(0)}}
  return d.getTime()-VN}
const iso7=t=>new Date(t+VN).toISOString().replace('Z','+07:00').replace('.000','');
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const r4=v=>+(+v).toPrecision(4);

function pickRange(range,kind){return RANGES[range]?range:(kind==='chat_luong_dinh_ky'?'all':'30d')}

function trendOf(series,param,name){if(series.length<4)return null;const k=Math.max(1,Math.floor(series.length/3));
  const a=mean(series.slice(0,k).map(s=>s.avg)),z=mean(series.slice(-k).map(s=>s.avg));
  const base=Math.abs(a)>1e-9?Math.abs(a):null;const pct=base?(z-a)/base*100:null;
  const dir=pct==null?(z>a?'tang':z<a?'giam':'on_dinh'):Math.abs(pct)<10?'on_dinh':pct>0?'tang':'giam';
  let assess=null;if(!NEUTRAL.has(param)){assess=dir==='on_dinh'?'on_dinh':((dir==='tang')!==(BAD_LOW.has(param)||UP_GOOD.has(param)))?'xau_di':'tot_len'}
  const word={tang:'tăng',giam:'giảm',on_dinh:'ổn định'}[dir];
  const text=`${name} trung bình ${word}${pct!=null&&dir!=='on_dinh'?' '+Math.abs(Math.round(pct))+'%':''} (${r4(a)} → ${r4(z)})`+
    (assess==='xau_di'?' – xấu đi':assess==='tot_len'?' – tốt lên':'');
  return{from_avg:r4(a),to_avg:r4(z),change_pct:pct==null?null:Math.round(pct),direction:dir,assessment:assess,text}}

function levelTrend(levels){const L=levels.filter(l=>l.n);if(L.length<2)return null;const k=Math.max(1,Math.floor(L.length/3));
  const share=a=>{const n=a.reduce((x,l)=>x+l.n,0);return n?a.reduce((x,l)=>x+l.high,0)/n:0};
  const a=share(L.slice(0,k)),z=share(L.slice(-k));const d=z-a;
  return{high_share_from:+a.toFixed(2),high_share_to:+z.toFixed(2),
    text:`Lượt đo mức Cao: ${Math.round(a*100)}% → ${Math.round(z*100)}%`+(Math.abs(d)<0.1?' (ổn định)':d>0?' (xấu đi)':' (tốt lên)')}}

// station: dòng monitoring_stations; rows: [{at, v:{param:value}, kind}] tăng dần theo at
function history({station,rows,range,param,bucket,now=Date.now(),paramName=c=>c,thresholds=null}){
  range=pickRange(range,station.kind);const [days,b0]=RANGES[range];
  const from=days?now-days*DAY:-Infinity;
  rows=(rows||[]).filter(r=>r&&r.v&&typeof r.v==='object'&&Date.parse(r.at)>=from&&Date.parse(r.at)<=now+36e5).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const cnt={};for(const r of rows)for(const [k,v] of Object.entries(r.v))if(isFinite(+v))cnt[k]=(cnt[k]||0)+1;
  const unitOf=c=>{const u=M.stdUnit(c);if(u&&u!=='-')return u;const l=station.latest&&station.latest[c];return(l&&l.unit)||'-'};
  const params=Object.entries(cnt).map(([code,n])=>({code,name:paramName(code),unit:unitOf(code),n})).sort((a,b)=>b.n-a.n);
  const want=param?(M.paramCode(param)||param):null;
  const PREF=['do','cod','bod5','nh4','salinity','wqi','water_level','water_level_m','gw_level','ph'];
  // mặc định: thông số ưu tiên có đủ dữ liệu (≥ 1/2 thông số nhiều lượt nhất), không thì thông số nhiều lượt nhất (vd. trạm TP.HCM: WQI theo tháng)
  const maxN=params.length?params[0].n:0;
  const chosen=params.find(p=>p.code===want)||PREF.map(c=>params.find(p=>p.code===c&&p.n>=maxN*0.5)).find(Boolean)||params[0]||null;
  let b=BUCKETS.includes(bucket)?bucket:b0;
  if(!BUCKETS.includes(bucket)&&range==='all'&&rows.length&&Date.parse(rows[rows.length-1].at)-Date.parse(rows[0].at)>6*365*DAY)b='quarter';
  // 1 thông số theo khung
  const G=new Map();if(chosen)for(const r of rows){const v=+r.v[chosen.code];if(r.v[chosen.code]==null||!isFinite(v))continue;const t=bucketStart(Date.parse(r.at),b);
    const g=G.get(t)||{t,n:0,sum:0,min:Infinity,max:-Infinity};g.n++;g.sum+=v;g.min=Math.min(g.min,v);g.max=Math.max(g.max,v);G.set(t,g)}
  const series=[...G.values()].sort((x,y)=>x.t-y.t).map(g=>({t:iso7(g.t),n:g.n,avg:r4(g.sum/g.n),min:r4(g.min),max:r4(g.max)}));
  // mức ô nhiễm từng lượt đo (chỉ trạm chất lượng nước – trạm xả thải / nước ngầm / mực nước không phân loại)
  const LV=new Map();let rounds=0;
  for(const r of rows){const latest={};for(const [k,v] of Object.entries(r.v))latest[k]={value:v,at:r.at,kind:r.kind||'thuc_do'};
    const q=PO.classifyStation({kind:station.kind,water_body:station.water_body,latest},now);if(!q)continue;rounds++;
    const t=bucketStart(Date.parse(r.at),b);const g=LV.get(t)||{t,n:0,low:0,mid:0,high:0,cls:{}};g.n++;g[['low','mid','high'][q.level]]++;if(q.cls)g.cls[q.cls]=(g.cls[q.cls]||0)+1;LV.set(t,g)}
  const levels=[...LV.values()].sort((x,y)=>x.t-y.t).map(g=>({t:iso7(g.t),n:g.n,low:g.low,mid:g.mid,high:g.high,worst:g.high?2:g.mid?1:0,
    cls:Object.entries(g.cls).sort((x,y)=>y[1]-x[1]).map(([c])=>c)[0]||null}));
  const water=/hồ|ao|đầm/i.test(station.water_body||'')?'ho':'song';
  return{station_id:station.id,range,bucket:b,param:chosen?chosen.code:null,name:chosen?chosen.name:null,unit:chosen?chosen.unit:null,
    thresholds:chosen&&thresholds?thresholds(chosen.code,water):null,params,series,levels,rounds,total:rows.length,
    first_at:rows.length?rows[0].at:null,last_at:rows.length?rows[rows.length-1].at:null,
    trend:chosen?trendOf(series,chosen.code,chosen.name):null,level_trend:levelTrend(levels)}}

module.exports={history,bucketStart,RANGES,BUCKETS,pickRange,trendOf};
