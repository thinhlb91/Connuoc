// ================= BẢN ĐỒ Ô NHIỄM THEO SỐ ĐO + MÔ HÌNH (app Hồ Sơ) – hàm thuần, test được =================
// 1) Phân loại từng trạm quan trắc công khai theo QCVN 08:2023 (mức A–D + giới hạn sức khoẻ Bảng 1) từ số liệu THỰC ĐO nguồn công bố.
//    Bỏ: trạm xả thải (đo ống xả, không phải nước sông), nước dưới đất, giá trị dự báo / chưa kiểm chứng; cần ≥ 2 chỉ tiêu chính.
// 2) Ước lượng ô nhiễm MỌI đoạn sông/kênh (hình học = lớp nước app câu cá – CN.waterIn): mô hình v2 làm nền, hiệu chỉnh bằng phần dư
//    (số đo − mô hình) tại các trạm, lan theo khoảng cách và cùng dòng. Trạng thái: verified (trạm mới gắn đúng đoạn) · estimated (mô hình +
//    số đo, có độ tin cậy) · inferred (chỉ mô hình) · measured_old (chủ yếu số đo cũ) · unknown (ngoài vùng mô hình, không trạm).
'use strict';
const M=require('./measure');
const DAY=864e5,R=6371000,rad=Math.PI/180;
const KEY=['do','bod5','cod','nh4','coliform','tss','tp','tn','toc','coliform_th'];
const LBL=['Thấp','Trung bình','Cao'];
const CLS2LV={A:0,B:0,C:1,D:2};
const FRESH_DAYS=365;
// mức theo WQI Việt Nam (QĐ 1460/QĐ-TCMT): ≥ 76 tốt → Thấp; 51–75 trung bình; ≤ 50 kém → Cao
const wqiLevel=w=>w>=76?0:w>=51?1:2;
function classifyStation(s,now=Date.now()){if(!s||!s.latest||['xa_thai','nuoc_duoi_dat'].includes(s.kind))return null;
  const vals={},ats=[];let wqi=null;
  for(const [k,v] of Object.entries(s.latest)){if(!v||v.value==null||!isFinite(+v.value))continue;if(v.kind&&!['thuc_do','ban_tin'].includes(v.kind))continue;
    if(k==='wqi'){wqi={value:+v.value,at:v.at};if(v.at)ats.push(Date.parse(v.at));continue}
    const code=M.paramCode(k)||k;vals[code]=+v.value;if(v.at)ats.push(Date.parse(v.at))}
  const keys=Object.keys(vals).filter(k=>KEY.includes(k));
  const at=ats.filter(isFinite).length?Math.max(...ats.filter(isFinite)):(s.last_seen?Date.parse(s.last_seen):NaN);if(!isFinite(at))return null;
  const age=(now-at)/DAY;let level=null,cls=null,health={ok:true,exceed:[]},method;
  if(keys.length>=2){const water=/hồ|ao|đầm/i.test(s.water_body||'')?'ho':'song';const c=M.classifySample(vals,water);cls=c.class;health=c.health;
    if(cls)level=CLS2LV[cls];if(M.pollutionExceed(health).length)level=2;method=`QCVN 08:2023/BTNMT${water==='ho'?' Bảng 3':' Bảng 2'} (${keys.length} chỉ tiêu)`}
  else if(wqi){level=wqiLevel(wqi.value);method='WQI (QĐ 1460/QĐ-TCMT)'}
  if(level==null)return null;
  return{level,label:LBL[level],cls,wqi:wqi?wqi.value:null,health_ok:health.ok,exceed:health.exceed.map(x=>`${x.name} ${x.value} > ${x.limit}${M.NATURAL_HEALTH.includes(x.code)?' (có thể do tự nhiên)':''}`),at:new Date(at).toISOString(),
    age_days:Math.round(age),fresh:age<=FRESH_DAYS,params:keys,method}}

// ---- hình học (mét, chiếu phẳng cục bộ) ----
function ptSegDist(p,a,b){const k=Math.cos(p[0]*rad)*111320,m=110540;const ax=(a[1]-p[1])*k,ay=(a[0]-p[0])*m,bx=(b[1]-p[1])*k,by=(b[0]-p[0])*m;
  const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=Math.max(0,Math.min(1,t));return Math.hypot(ax+t*dx,ay+t*dy)}
function lineDist(p,g){let d=Infinity;for(let i=0;i<g.length-1;i++){const x=ptSegDist(p,g[i],g[i+1]);if(x<d)d=x}if(g.length===1)d=ptSegDist(p,g[0],g[0]);return d}
const hav=(a,b)=>{const x=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
function inRing(p,ring){let ins=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [yi,xi]=ring[i],[yj,xj]=ring[j];if((yi>p[0])!==(yj>p[0])&&p[1]<(xj-xi)*(p[0]-yi)/(yj-yi)+xi)ins=!ins}return ins}
const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
const mid=g=>g[Math.floor(g.length/2)];
function simplify(g,max=80){if(g.length<=max)return g;const st=(g.length-1)/(max-1);return Array.from({length:max},(_,i)=>g[Math.round(i*st)])}

// ---- KẾT HỢP MÔ HÌNH + SỐ ĐO cho MỌI đoạn sông/kênh (như app câu cá: đoạn nào cũng có mức) ----
// Nền: mô hình v2 – đoạn có trong pz_* lấy mức đó; đoạn trong vùng đã tính mà KHÔNG có trong pz_* = Thấp (pz chỉ lưu Trung bình/Cao).
// Hiệu chỉnh: tại mỗi trạm, phần dư r = mức đo − mức mô hình của đoạn chứa trạm; lan phần dư ra các đoạn xung quanh theo khoảng cách:
//   w = trọng số trạm (mới 1, cũ 0,35) × e^(−d/L) × hệ số cùng dòng (cùng tên / cùng mặt nước 2,5; khác dòng 0,3 và chỉ ≤ 1,5 km);
//   ước lượng e = mô hình + Σw·r / (Σw + w0), w0 = 0,4 (càng xa trạm càng về mô hình; trạm D cùng sông: ≤ 1 km → Cao, 2–3 km → Trung bình, ~5 km → gần mô hình). Mức = làm tròn e (≥ 1,5 Cao; ≥ 0,5 Trung bình).
// Trạm gắn đúng sông: tên trạm chứa tên sông (≤ 600 m) > trạm nằm trong mặt nước sông lớn → đường tim sông đó (≤ 1,5 km) > đoạn gần nhất ≤ 300 m.
const LN={L:1500,SAME:2.5,OTHER:0.3,OTHER_MAX:1500,SAME_MAX:6000,W0:0.4,OLD:0.35,SHARE:0.25,OLD_MAX_DAYS:1826};   // số đo > 5 năm (lịch sử MKDC nạp lùi) chỉ để xem diễn biến, không tô bản đồ
const core=n=>fold(n).replace(/^(song|kenh|kinh|rach|ho|suoi|ngoi|mương|muong|lach|vam|cua)\s+/,'').trim();
function colorWater({lines=[],polys=[],stations=[],pz=[],covered=true,detail={}}){const DT={line:80,ring:60,minPolyM:0,...detail};
  const cov=typeof covered==='function'?covered:()=>!!covered;   // covered: true/false hoặc hàm (điểm [lat,lon]) → có nằm trong vùng mô hình đã tính
  const r5=g=>g.map(q=>[+q[0].toFixed(5),+q[1].toFixed(5)]);const st=stations.filter(s=>s.quality&&!(s.quality.age_days>LN.OLD_MAX_DAYS));
  const L=lines.map((l,i)=>({i,g:l.g,name:l.name||'',core:core(l.name),kind:l.kind||'',ww:l.ww||'',ip:l.ip==null?-1:l.ip,attached:[]}));
  // mô hình cho từng đoạn: đoạn pz gần (≤ 40 m, cùng tên nếu cả 2 có tên) → mức v2; không có → Thấp (nếu vùng đã tính)
  const pzPts=[];for(const z of pz)for(const p of z.pts||[])pzPts.push({p,z});
  const cell=p=>`${Math.floor(p[0]*500)},${Math.floor(p[1]*500)}`;const grid=new Map();for(const x of pzPts){const k=cell(x.p);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(x)}
  function pzFor(l){const samples=[l.g[0],mid(l.g),l.g[l.g.length-1]];let best=null,bd=40;
    for(const q of samples){const [a,b]=cell(q).split(',').map(Number);for(let da=-1;da<=1;da++)for(let db=-1;db<=1;db++)for(const x of grid.get(`${a+da},${b+db}`)||[]){
      if(l.name&&x.z.name&&fold(l.name)!==fold(x.z.name))continue;const d=hav(q,x.p);if(d<bd){bd=d;best=x.z}}}return best}
  for(const l of L){const z=pzFor(l);l.model=z?z.level:(cov(l.g[l.g.length>>1])?0:null);l.needs=!!(z&&z.needs_evidence);l.resOnly=!!(z&&z.res_only)}
  // gắn trạm vào đoạn
  for(const s of st){const p=[s.lat,s.lon];const sn=fold(s.name);let best=null,bd=Infinity,how=null;
    for(const l of L){if(!l.core||l.core.length<3||!sn.includes(l.core))continue;const d=lineDist(p,l.g);if(d<=600&&d<bd){bd=d;best=l;how='ten'}}
    if(!best){const pi=polys.findIndex(q=>q.rings&&q.rings[0]&&inRing(p,q.rings[0]));
      if(pi>=0)for(const l of L){if(l.ip!==pi)continue;const d=lineDist(p,l.g);if(d<=1500&&d<bd){bd=d;best=l;how='mat_nuoc'}}}
    if(!best)for(const l of L){const d=lineDist(p,l.g);if(d<=300&&d<bd){bd=d;best=l;how='gan'}}
    if(best){best.attached.push({s,d:Math.round(bd),how});s._line=best}}
  // phần dư tại trạm (so với mô hình của đoạn chứa trạm)
  const anchors=st.filter(s=>s._line&&s._line.model!=null).map(s=>({s,line:s._line,r:s.quality.level-s._line.model,wt:s.quality.fresh?1:LN.OLD}));
  const pick=a=>a.slice().sort((x,y)=>(y.s.quality.fresh-x.s.quality.fresh)||y.s.quality.level-x.s.quality.level||Date.parse(y.s.quality.at)-Date.parse(x.s.quality.at))[0];
  const sOut=(a,d)=>({station_id:a.s.id,station:a.s.name,km:+(d/1000).toFixed(2),at:a.s.quality.at,age_days:a.s.quality.age_days,cls:a.s.quality.cls,wqi:a.s.quality.wqi,
    level:a.s.quality.level,fresh:a.s.quality.fresh,method:a.s.quality.method,exceed:a.s.quality.exceed.slice(0,3)});
  const out=[];const n={verified:0,estimated:0,inferred:0,measured_old:0,none:0};
  for(const l of L){let level=null,state='unknown',basis=null;const fresh=l.attached.filter(a=>a.s.quality.fresh);
    if(fresh.length){const a=pick(fresh);level=a.s.quality.level;state='verified';basis={...sOut(a,a.d),stations:[sOut(a,a.d)],model:l.model,how:a.how}}
    else{let sw=0,swr=0;const used=[];const m=mid(l.g);
      for(const A of anchors){const same=(l.core&&l.core===A.line.core)||(l.ip>=0&&l.ip===A.line.ip)||A.line===l;const d=A.line===l?0:lineDist([A.s.lat,A.s.lon],l.g);
        if(d>(same?LN.SAME_MAX:LN.OTHER_MAX))continue;const w=A.wt*Math.exp(-d/LN.L)*(same?LN.SAME:LN.OTHER);if(w<0.02)continue;sw+=w;swr+=w*A.r;used.push({A,d,w})}
      const share=sw/(sw+LN.W0);const base=l.model;
      if(base!=null||share>=LN.SHARE){const e=Math.max(0,Math.min(2,(base??0)+(sw?swr/(sw+LN.W0):0)));level=e>=1.5?2:e>=0.5?1:0;
        const old=l.attached.filter(a=>!a.s.quality.fresh);
        state=share>=LN.SHARE?(old.length&&!used.some(u=>u.A.s.quality.fresh)?'measured_old':'estimated'):'inferred';
        basis={model:base,estimate:+e.toFixed(2),confidence:+share.toFixed(2),stations:used.sort((a,b)=>b.w-a.w).slice(0,3).map(u=>sOut(u.A,u.d)),res_only:l.resOnly,
          note:state==='inferred'?(base===0&&!l.needs?'mô hình: không thấy nguồn thải đáng kể phía trên (Thấp) – chưa có số đo gần':'theo mô hình nguồn thải – chưa có số đo gần')
            :`mô hình ${base==null?'–':LBL[base]} hiệu chỉnh theo ${used.length} trạm (độ tin cậy ${Math.round(share*100)}%)`};
        if(used.length){const t=used.sort((a,b)=>b.w-a.w)[0];Object.assign(basis,{station_id:t.A.s.id,station:t.A.s.name,km:+(t.d/1000).toFixed(2),at:t.A.s.quality.at,age_days:t.A.s.quality.age_days,cls:t.A.s.quality.cls})}}}
    n[level==null?'none':state]++;
    out.push({id:'l'+l.i,name:l.name,kind:l.kind,ww:l.ww,level,label:level==null?'Không đủ dữ liệu':LBL[level],state,needs_evidence:state==='inferred'&&l.needs,basis,pts:r5(simplify(l.g,DT.line))})}
  // MỌI mặt nước (sông lớn, kênh rộng, ao, hồ) đều có mức – như app câu cá:
  //  có đường tim bên trong → trung bình theo ĐỘ DÀI của các đường tim (không lấy mức cao nhất: cửa kênh bẩn đổ vào không làm đỏ cả sông);
  //  không có → mô hình (đoạn pz nằm trong / sát mặt nước, không có = Thấp) + hiệu chỉnh bằng trạm như đường.
  const segLen=g=>{let d=0;for(let k=1;k<g.length;k++)d+=hav(g[k-1],g[k]);return d};
  const outP=[];
  const diag=g=>{let a=90,b=-90,c=180,d=-180;for(const q of g){a=Math.min(a,q[0]);b=Math.max(b,q[0]);c=Math.min(c,q[1]);d=Math.max(d,q[1])}return Math.hypot((b-a)*110540,(d-c)*109000)};
  polys.forEach((p,i)=>{const ring=p.rings&&p.rings[0];if(!ring||ring.length<3)return;if(DT.minPolyM&&diag(ring)<DT.minPolyM)return;
    const inside=st.filter(s=>inRing([s.lat,s.lon],ring));const f=inside.filter(s=>s.quality.fresh);let level=null,state='unknown',basis=null;
    const cl=L.map((l,k)=>({l,o:out[k]})).filter(x=>x.l.ip===i&&x.o.level!=null);
    if(f.length){const s=f.slice().sort((a,b)=>b.quality.level-a.quality.level)[0];level=s.quality.level;state='verified';
      basis={station_id:s.id,station:s.name,at:s.quality.at,cls:s.quality.cls,km:0,age_days:s.quality.age_days}}
    else if(cl.length){let sw=0,sv=0;for(const x of cl){const w=segLen(x.l.g)||1;sw+=w;sv+=w*(x.o.basis&&x.o.basis.estimate!=null?x.o.basis.estimate:x.o.level)}
      const e=sv/sw;level=e>=1.5?2:e>=0.5?1:0;const top=cl.slice().sort((a,b)=>segLen(b.l.g)-segLen(a.l.g))[0].o;state=top.state;
      basis={...(top.basis||{}),estimate:+e.toFixed(2),note:'theo đường tim trong mặt nước (trung bình theo độ dài)'}}
    else{// mô hình: điểm pz nằm trong mặt nước (tối đa 400 điểm thử)
      let s0=90,w0=180,n0=-90,e0=-180;for(const q of ring){s0=Math.min(s0,q[0]);n0=Math.max(n0,q[0]);w0=Math.min(w0,q[1]);e0=Math.max(e0,q[1])}
      let model=cov(ring[0])?0:null,needs=false;for(const x of pzPts){if(x.p[0]<s0||x.p[0]>n0||x.p[1]<w0||x.p[1]>e0)continue;if(inRing(x.p,ring)&&(model==null||x.z.level>model)){model=x.z.level;needs=!!x.z.needs_evidence}}
      let sw=0,swr=0;const used=[];const nm=core(p.name);
      for(const A of anchors){const same=(nm&&nm===A.line.core)||A.line.ip===i;const d=inside.includes(A.s)?0:lineDist([A.s.lat,A.s.lon],ring);if(d>(same?LN.SAME_MAX:LN.OTHER_MAX))continue;
        const w=A.wt*Math.exp(-d/LN.L)*(same?LN.SAME:LN.OTHER);if(w<0.02)continue;sw+=w;swr+=w*(A.s.quality.level-(model??0));used.push({A,d,w})}
      const share=sw/(sw+LN.W0);
      if(model!=null||share>=LN.SHARE){const e=Math.max(0,Math.min(2,(model??0)+(sw?swr/(sw+LN.W0):0)));level=e>=1.5?2:e>=0.5?1:0;state=share>=LN.SHARE?'estimated':'inferred';
        basis={model,estimate:+e.toFixed(2),confidence:+share.toFixed(2),stations:used.sort((a,b)=>b.w-a.w).slice(0,3).map(u=>sOut(u.A,u.d)),needs_evidence:needs,
          note:state==='inferred'?'theo mô hình nguồn thải – chưa có số đo gần':`mô hình hiệu chỉnh theo ${used.length} trạm`}}}
    if(level!=null)outP.push({id:'p'+i,name:p.name||'',kind:p.kind||'',level,label:LBL[level],state,basis,rings:[r5(simplify(ring,DT.ring))]})});
  // giới hạn số mặt nước theo mức thu phóng (giữ mặt nước lớn nhất) – bản đồ điện thoại không vẽ nổi hàng nghìn đa giác
  let polysOut=outP;if(DT.maxPoly&&outP.length>DT.maxPoly){const sz=new Map(outP.map(o=>[o,diag(o.rings[0])]));polysOut=outP.slice().sort((a,b)=>sz.get(b)-sz.get(a)).slice(0,DT.maxPoly)}
  return{lines:out,polys:polysOut,summary:n,polys_total:outP.length}}
module.exports={classifyStation,colorWater,lineDist,wqiLevel,FRESH_DAYS,LN};
