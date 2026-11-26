// ================= App "Hồ Sơ Con Nước" – hàm thuần (không gọi mạng, test được) =================
// • vùng vẽ (đa giác): điểm trong đa giác, khung bao, diện tích
// • đoạn sông tính sẵn (pz_*) → lớp bản đồ ĐÁNH GIÁ V2: "Cao" chỉ do khu dân cư (không tin báo) → "Trung bình – cần xác minh"
// • bản tin mặn theo điểm: trạm gần nhất, khoảng cách, tuổi dữ liệu, xu hướng, độ phủ – KHÔNG BAO GIỜ nội suy
// • khử trùng lặp sự kiện (nhiều bài báo cùng 1 sự cố)
// • thẻ điểm (point brief): "điểm của tôi có gì cần chú ý hôm nay?"
'use strict';
const crypto=require('crypto');
const R=6371,rad=Math.PI/180,DAY=864e5;
const kmBetween=(a,b,c,d)=>{const x=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();
const LBL=['Thấp','Trung bình','Cao'];

// ---------- đa giác [[lat,lon],…] ----------
function polyClean(poly){if(!Array.isArray(poly))return null;const p=poly.map(x=>[+x[0],+x[1]]).filter(x=>x[0]>=6&&x[0]<=24&&x[1]>=102&&x[1]<=118);
  return p.length>=3&&p.length<=200?p:null}
function polyBbox(p){let s=90,w=180,n=-90,e=-180;for(const [a,b] of p){s=Math.min(s,a);n=Math.max(n,a);w=Math.min(w,b);e=Math.max(e,b)}return[s,w,n,e]}
function inPoly(lat,lon,p){let ins=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [yi,xi]=p[i],[yj,xj]=p[j];
  if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)ins=!ins}return ins}
// diện tích km² (chiếu phẳng quanh tâm – đủ cho vùng vài chục km)
function polyAreaKm2(p){const lat0=p.reduce((s,x)=>s+x[0],0)/p.length,k=111.32*Math.cos(lat0*rad),m=110.54;let a=0;
  for(let i=0,j=p.length-1;i<p.length;j=i++)a+=(p[j][1]*k)*(p[i][0]*m)-(p[i][1]*k)*(p[j][0]*m);return Math.abs(a/2)}
// vòng tròn → đa giác 32 đỉnh (dùng chung 1 đường xử lý cho "bán kính" và "vẽ vùng")
function circlePoly(lat,lon,km,n=32){const out=[];for(let i=0;i<n;i++){const t=2*Math.PI*i/n;out.push([lat+km/110.54*Math.sin(t),lon+km/(111.32*Math.cos(lat*rad))*Math.cos(t)])}return out}

// ---------- đoạn sông tính sẵn (app_data pz_<i>_<j>) → lớp v2 ----------
const PZ_KIND={i:'industrial',l:'landfill',w:'wwtp',o:'outfall',r:'residential',n:'news'};
const PZ_KIND_VI={industrial:'Khu/cụm công nghiệp',landfill:'Bãi rác',wwtp:'Nhà máy xử lý nước thải',outfall:'Điểm xả nước thải',residential:'Khu dân cư (nước thải sinh hoạt)',news:'Tin ô nhiễm'};
// quy tắc v2 cho 1 đoạn (dùng chung với app câu cá: src/pzones.js pzDecode, src/flow.js flowRisk)
function v2Level(raw,kinds){const resOnly=raw===2&&kinds.length>0&&kinds.every(k=>k==='residential');return{level:resOnly?1:raw,resOnly,needsEvidence:resOnly}}
function decodePz(tile,{bbox=null,maxPts=200}={}){const out=[],srcOut=[];if(!tile||!Array.isArray(tile.z))return{segments:out,sources:srcOut};const src=tile.src||[];
  for(const z of tile.z){const [lv,,,q,,tid,name,ww,enc,cont]=z;if(!Array.isArray(enc)||enc.length<4)continue;const pts=[];let la=0,lo=0;
    for(let i=0;i<enc.length;i+=2){la+=enc[i];lo+=enc[i+1];pts.push([+(la/1e5).toFixed(5),+(lo/1e5).toFixed(5)])}
    if(bbox&&!pts.some(p=>p[0]>=bbox[0]&&p[0]<=bbox[2]&&p[1]>=bbox[1]&&p[1]<=bbox[3]))continue;
    const srcs=(cont||[]).map(c=>{const S=src[c[0]];if(!S)return null;const kind=PZ_KIND[S[0]]||'outfall';return{kind,kind_vi:PZ_KIND_VI[kind],name:S[1]||'',lat:S[2],lon:S[3],pct:c[3],side:c[2]===1?'down':c[2]===2?'here':'up'}}).filter(Boolean);
    const v=v2Level(lv,srcs.map(s=>s.kind));const step=pts.length>maxPts?pts.length/maxPts:1;const sp=step>1?Array.from({length:maxPts},(_,i)=>pts[Math.floor(i*step)]).concat([pts[pts.length-1]]):pts;
    const key=`${ww||''}|${name||''}|${pts[0][0].toFixed(4)},${pts[0][1].toFixed(4)}`;
    out.push({id:crypto.createHash('sha1').update(key+'|'+v.level).digest('hex').slice(0,12),name:name||'',ww:ww||null,raw_level:lv,level:v.level,label:LBL[v.level],
      state:'inferred',res_only:v.resOnly,needs_evidence:v.needsEvidence,tidal:!!tid,q:q==null?null:+q,pts:sp,sources:srcs.slice(0,3)})}
  for(const S of src){if(!Array.isArray(S))continue;const kind=PZ_KIND[S[0]]||'outfall';if(kind==='news'||kind==='residential')continue;
    if(bbox&&!(S[2]>=bbox[0]&&S[2]<=bbox[2]&&S[3]>=bbox[1]&&S[3]<=bbox[3]))continue;srcOut.push({kind,kind_vi:PZ_KIND_VI[kind],name:S[1]||'',lat:S[2],lon:S[3],label:'nguồn có khả năng liên quan'})}
  return{segments:out,sources:srcOut}}
const pzKeysFor=(s,w,n,e)=>{const ks=[];for(let a=Math.floor(s*4);a<=Math.floor(n*4);a++)for(let b=Math.floor(w*4);b<=Math.floor(e*4);b++)ks.push(`pz_${a}_${b}`);return ks};

// ---------- bản tin mặn theo điểm (không nội suy) ----------
const stationOf=m=>{const s=String(m.sample_id||'');const k=s.match(/^kttv-\d{4}-\d{2}-\d{2}-(.+)$/);return k?k[1]:(m.lab&&m.lab!=='Trung tâm Dự báo KTTV Quốc gia'?m.lab:null)||`${(+m.lat).toFixed(3)},${(+m.lon).toFixed(3)}`};
function salinityBrief(lat,lon,rows,{now=Date.now(),maxKm=60,bulletin=null}={}){
  const groups=new Map();for(const m of rows||[]){if(m.param!=='salinity'||!isFinite(+m.value))continue;if(!['published','approved'].includes(m.status||'published'))continue;
    const k=`${(+m.lat).toFixed(3)},${(+m.lon).toFixed(3)}`;if(!groups.has(k))groups.set(k,{name:stationOf(m),lat:+m.lat,lon:+m.lon,pts:[]});groups.get(k).pts.push({at:Date.parse(m.at),v:+m.value})}
  // bản tin KTTV hiện tại (app_data salinity) – dùng khi chuỗi trong CSDL chưa có trạm đó
  if(bulletin&&Array.isArray(bulletin.stations))for(const s of bulletin.stations){if(!s.loc||!isFinite(s.smax_gl))continue;const k=`${(+s.loc.lat).toFixed(3)},${(+s.loc.lon).toFixed(3)}`;
    const at=Date.parse(bulletin.issued+'T15:00:00+07:00');if(!groups.has(k))groups.set(k,{name:s.station+(s.river?' ('+s.river+')':''),lat:s.loc.lat,lon:s.loc.lon,pts:[]});
    const g=groups.get(k);if(!g.pts.some(p=>Math.abs(p.at-at)<DAY))g.pts.push({at,v:+s.smax_gl})}
  let best=null;for(const g of groups.values()){const d=kmBetween(lat,lon,g.lat,g.lon);if(d<=maxKm&&(!best||d<best.km))best={...g,km:d}}
  if(!best)return{available:false,interpolated:false,why:`Không có trạm đo mặn trong ${maxKm} km hoặc ngoài mùa bản tin.`,check:'Nếu ở vùng ven biển / ĐBSCL: tự đo độ mặn tại chỗ trước khi lấy nước.'};
  const pts=best.pts.filter(p=>isFinite(p.at)).sort((a,b)=>a.at-b.at);const last=pts[pts.length-1];const age=(now-last.at)/DAY;
  let trend=null;const prev=pts.slice().reverse().find(p=>last.at-p.at>=4*DAY&&last.at-p.at<=12*DAY);
  if(prev){const dv=last.v-prev.v;trend={delta:+dv.toFixed(2),days:Math.round((last.at-prev.at)/DAY),dir:Math.abs(dv)<0.3?'on_dinh':dv>0?'tang':'giam',text:Math.abs(dv)<0.3?'ổn định':dv>0?'tăng':'giảm'}}
  const n30=pts.filter(p=>now-p.at<=30*DAY).length;const warn=[];
  if(best.km>20)warn.push(`Trạm cách ~${best.km.toFixed(0)} km – không đại diện cho điểm của bạn.`);
  if(age>15)warn.push(`Số liệu đã ${Math.round(age)} ngày – có thể đã thay đổi nhiều.`);
  if(!trend)warn.push('Chưa đủ chuỗi số liệu để tính xu hướng.');
  const lv=last.v>=4?2:last.v>=1?1:0;
  return{available:true,interpolated:false,station:best.name,lat:best.lat,lon:best.lon,km:+best.km.toFixed(1),latest:{value:last.v,unit:'g/L',at:new Date(last.at).toISOString()},
    age_days:+age.toFixed(1),trend,coverage:{points_month:n30,points_total:pts.length},level:lv,label:['Thấp (< 1 g/L)','Đáng chú ý (1–4 g/L)','Cao (≥ 4 g/L)'][lv],warnings:warn,
    series:pts.slice(-30).map(p=>({at:new Date(p.at).toISOString(),value:p.v})),
    check:warn.length?'Đo độ mặn TẠI CHỖ trước khi lấy nước – số liệu trạm chỉ để tham khảo.':'Đo độ mặn tại chỗ khi lấy nước vào giờ triều lên.',
    note:'Số liệu trạm gần nhất – KHÔNG nội suy về điểm của bạn.'}}

// ---------- khử trùng lặp sự kiện ----------
const toks=s=>new Set(fold(s).replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>=3&&!/^(nhung|duoc|trong|nguoi|tren|chua|dang|theo|tinh|thanh|pho|xuat|hien)$/.test(w)));
function jacc(a,b){const A=toks(a),B=toks(b);if(!A.size||!B.size)return 0;let i=0;for(const x of A)if(B.has(x))i++;return i/(A.size+B.size-i)}
// mức trùng: 'chac' (cùng link), 'co_the' (cùng tên vùng nước ±7 ngày, hoặc tiêu đề giống ≥ 0,45), null
function dupLevel(a,b,{urlA,urlB,waterA,waterB}={}){if(urlA&&urlB&&urlA===urlB)return'chac';
  const dd=Math.abs(Date.parse(a.occurred_on||a.date)-Date.parse(b.occurred_on||b.date))/DAY;
  if(waterA&&waterB&&fold(waterA)===fold(waterB)&&dd<=7)return'co_the';
  if(a.lat!=null&&b.lat!=null&&kmBetween(a.lat,a.lon,b.lat,b.lon)<=2&&dd<=5)return'co_the';
  if(dd<=10&&jacc(a.title,b.title)>=0.45)return'co_the';return null}

// ---------- thẻ điểm ----------
function pointBrief({lat,lon,name,assessment,events=[],measurements=[],salinity=null,features=[],now=Date.now()}){
  const ev=events.map(e=>({id:e.id||null,title:e.title,date:String(e.occurred_on||e.date||'').slice(0,10),kinds:e.kinds||[],km:e.lat!=null?+kmBetween(lat,lon,e.lat,e.lon).toFixed(1):null,
    located:e.lat!=null,url:e.url||null})).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
  // số đo: mỗi thông số lấy giá trị gần nhất (khoảng cách, tuổi)
  const byP=new Map();for(const m of measurements){if(!['approved','published'].includes(m.status))continue;const d=kmBetween(lat,lon,m.lat,m.lon);const o=byP.get(m.param);
    if(!o||d<o.km-0.2||(Math.abs(d-o.km)<=0.2&&Date.parse(m.at)>Date.parse(o.at)))byP.set(m.param,{param:m.param,value:m.value,unit:m.unit,at:m.at,km:+d.toFixed(1),age_days:+((now-Date.parse(m.at))/DAY).toFixed(0),lab:m.lab||null})}
  const meas=[...byP.values()].filter(x=>x.param!=='salinity').sort((a,b)=>a.km-b.km);
  const feats=features.map(f=>({...f,km:+kmBetween(lat,lon,f.lat,f.lon).toFixed(1)})).sort((a,b)=>a.km-b.km).slice(0,12);
  const attention=[],checks=[],unknowns=[];const A=assessment;
  if(A&&A.level===2)attention.push(`Đánh giá v2: ${A.label} (${A.state==='verified'?'đã xác minh bằng số đo':A.state==='observed'?'có tin / quan sát':'suy luận'})`);
  if(A&&A.needsEvidence)attention.push('Áp lực cao chỉ do khu dân cư – chưa có tin / số đo, cần xác minh.');
  const recent=ev.filter(e=>now-Date.parse(e.date)<=30*DAY);if(recent.length)attention.push(`${recent.length} sự kiện trong 30 ngày quanh đây.`);
  if(salinity&&salinity.available&&salinity.level>=1)attention.push(`Mặn ${salinity.latest.value} g/L tại trạm ${salinity.station} (cách ${salinity.km} km, ${Math.round(salinity.age_days)} ngày trước).`);
  if(feats.some(f=>f.cat==='structure'))unknowns.push('Có đập/cống gần đây – trạng thái vận hành không rõ, nước có thể bị chặn hoặc điều tiết.');
  if(!meas.length)unknowns.push('Không có số đo hoá học đã duyệt trong 5 km – mọi mức ô nhiễm là SUY LUẬN.');
  else if(meas.every(m=>m.age_days>90))unknowns.push('Số đo gần nhất đã cũ hơn 3 tháng.');
  if(!A||A.level==null)unknowns.push('Chưa đủ dữ liệu để đánh giá điểm này (không tô màu).');
  unknowns.push('Lưu lượng dùng trung bình nhiều năm, không phải lưu lượng hôm nay.');
  if(recent.length)checks.push('Đọc tin gốc, xác nhận sự kiện đúng nguồn nước của bạn.');
  if(!meas.length||(A&&A.level>=1))checks.push('Đo nhanh pH, DO, NH4+ (và độ mặn nếu ven biển) tại điểm trước khi dùng nước.');
  if(salinity&&salinity.available)checks.push(salinity.check);
  if(!checks.length)checks.push('Không có điều gì nổi bật – vẫn nên đo định kỳ nếu dùng nước cho sản xuất.');
  return{lat,lon,name:name||null,generated:new Date(now).toISOString(),assessment_id:A?A.id:null,assessment:A||null,attention,events:ev,measurements:meas,salinity,features:feats,checks,unknowns,
    summary:attention.length?'Có điều cần chú ý':'Không có điều gì nổi bật',
    note:'Tổng hợp nguồn mở và mô hình – không phải kết quả đo tại điểm của bạn, không kết luận nguồn nước bị ô nhiễm.'}}

module.exports={kmBetween,fold,polyClean,polyBbox,inPoly,polyAreaKm2,circlePoly,v2Level,decodePz,pzKeysFor,salinityBrief,stationOf,dupLevel,jacc,pointBrief,PZ_KIND_VI,DAY};
