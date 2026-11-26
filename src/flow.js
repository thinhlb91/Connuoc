// ================= BẤM GIỮ VÀO KÊNH RẠCH: NHẬN DIỆN & ẢNH HƯỞNG THEO DÒNG CHẢY =================
// • Bấm giữ (hoặc chuột phải) trên bản đồ → đọc ô bản đồ vector OpenStreetMap (OpenFreeMap) xem ≤ 30 m có sông/kênh/rạch/mương/suối,
//   hoặc điểm nằm trong mặt nước (sông, hồ). Không phải vùng nước → KHÔNG hiện gì.
// • OSM vẽ đường sông/kênh theo HƯỚNG NƯỚC CHẢY. Từ điểm bấm lần theo mạng lưới: ngược dòng ~5 km (nước chảy tới
//   chỗ bạn) và xuôi dòng ~3 km; tìm nguồn ô nhiễm trong 300 m dọc đường: khu công nghiệp, bãi rác, nhà máy xử lý
//   nước thải, điểm xả, tin cá chết/ô nhiễm. Vùng chịu triều (ĐBSCL, TP.HCM, ven biển): nước đổi chiều theo con nước
//   → xét cả hai phía.
const FLOW={layer:null,busy:false,UP:15000,DOWN:8000,NEAR:300,NEAR_R:5500};  // lần 15 km ngược dòng: ô chi tiết z14 trong 5,5 km, ô z12 (sông, kênh) tới 15 km
// khoảng cách điểm–đoạn (m) trên mặt phẳng địa phương
function segDist(p,a,b){const k=Math.cos(p[0]*Math.PI/180)*111320,m=110540;const ax=(a[1]-p[1])*k,ay=(a[0]-p[0])*m,bx=(b[1]-p[1])*k,by=(b[0]-p[0])*m;
  const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=Math.max(0,Math.min(1,t));const x=ax+t*dx,y=ay+t*dy;return{d:Math.hypot(x,y),t}}
const mDist=(a,b)=>dist(a[0],a[1],b[0],b[1])*1000;
// vùng chịu triều: ĐBSCL + TP.HCM, rạch triều, hoặc ≤ 40 km quanh trạm triều KTTV
function tidalAt(lat,lon,tags){if(tags&&tags.waterway==='tidal_channel')return true;if(typeof wqTidalExcluded==='function'&&wqTidalExcluded(lat,lon,tags))return false;/* M3: trên đập hồ chứa – không triều */if(lat>8.4&&lat<11.3&&lon>104.3&&lon<107.2)return true;
  return typeof KTTV_TIDE!=='undefined'&&KTTV_TIDE.some(s=>dist(lat,lon,s[1],s[2])<=40)}

// 1) nhận diện vùng nước tại điểm bấm – từ ô bản đồ vector (không cần Overpass)
function nearLine(lines,p,max){let best=null;for(const l of lines){const g=l.g;for(let i=0;i<g.length-1;i++){const s=segDist(p,g[i],g[i+1]);if(s.d<=max&&(!best||s.d<best.d))best={el:{tags:l.tags},g,i,t:s.t,d:s.d}}}return best}
async function detectWater(lat,lon,onWater){const p=[lat,lon],d=.0007;
  const T=await vtWater(lat-d,lon-d,lat+d,lon+d);
  const line=nearLine(T.lines,p,30);if(line)return{kind:'line',...line};
  const area=T.polys.find(x=>inRings(p,x.rings));
  if(area&&area.tags.water!=='river'&&area.tags.water!=='canal')return{kind:'area',el:{tags:area.tags},g:null}; // hồ, ao: không có hướng chảy
  // Bấm trong mặt sông/kênh (hoặc sát mép nước): bắt vào ĐƯỜNG TIM sông/kênh gần nhất để lần dòng chảy.
  // Mặt sông rộng / cửa sông có khi cách đường tim cả km (vd. sông Cần Giuộc) – tìm rộng dần tới 2 km;
  // ngoài mặt nước chỉ bắt trong 300 m. Nhờ vậy các điểm trên cùng một dòng nước cho cùng kết luận.
  const wide=area||onWater;   // onWater: người dùng chạm đúng hình sông/hồ trên bản đồ (zoom thấp hình mặt nước rộng hơn)
  const maxD=wide?2000:300;
  const DM=wide?.02:.004,TW=await vtWater(lat-DM,lon-DM,lat+DM,lon+DM);   // tải 1 lần (cũng là ô vùng gần mà phần lần dòng chảy cần)
  for(const D of wide?[.0045,.012,.02]:[.004]){const T2={lines:TW.lines.filter(l=>l.g.some(q=>Math.abs(q[0]-lat)<=D&&Math.abs(q[1]-lon)<=D))};const r=Math.min(maxD,D*111000);
    const best=nearLine(T2.lines.filter(l=>['river','canal'].includes(l.tags.waterway)),p,r)||nearLine(T2.lines,p,Math.min(r,wide?r:300));
    if(best){if(!best.el.tags.name&&area&&area.tags.name)best.el.tags={...best.el.tags,name:area.tags.name};
      const A=best.g[best.i],B=best.g[best.i+1];const snap=[A[0]+(B[0]-A[0])*best.t,A[1]+(B[1]-A[1])*best.t];
      return{kind:'line',viaArea:area?{tags:area.tags}:undefined,snap,snapD:best.d,...best}}}
  return area?{kind:'area',el:{tags:area.tags},g:null}:null}

// 2) mạng lưới dòng chảy quanh điểm + nguồn ô nhiễm
// Ô vector cắt đường sông ở mép ô (có vùng đệm) → nối đầu mút "lơ lửng" vào đoạn của ô bên cạnh mà nó nằm lên.
const nk=q=>q[0].toFixed(6)+','+q[1].toFixed(6);
// lưới chỉ mục không gian (ô ~220 m) cho đoạn thẳng – dò "điểm gần đoạn nào" nhanh khi mạng lưới lớn
function segGrid(){const G=new Map(),S=0.002;const key=(a,b)=>a+','+b;
  return{add(A,B,v){const a0=Math.floor(Math.min(A[0],B[0])/S),a1=Math.floor(Math.max(A[0],B[0])/S),b0=Math.floor(Math.min(A[1],B[1])/S),b1=Math.floor(Math.max(A[1],B[1])/S);
      for(let i=a0;i<=a1;i++)for(let j=b0;j<=b1;j++){const k=key(i,j);(G.get(k)||G.set(k,[]).get(k)).push(v)}},
    near(P,m){const r=Math.ceil(m/200),i0=Math.floor(P[0]/S),j0=Math.floor(P[1]/S);const out=new Set();
      for(let i=i0-r;i<=i0+r;i++)for(let j=j0-r;j<=j0+r;j++)for(const v of G.get(key(i,j))||[])out.add(v);return out}}}
// hàng đợi ưu tiên (heap) cho Dijkstra
function minHeap(){const h=[];return{get size(){return h.length},push(x){h.push(x);let i=h.length-1;while(i>0){const p=(i-1)>>1;if(h[p][1]<=h[i][1])break;[h[p],h[i]]=[h[i],h[p]];i=p}},
  pop(){const top=h[0],last=h.pop();if(h.length){h[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<h.length&&h[l][1]<h[m][1])m=l;if(r<h.length&&h[r][1]<h[m][1])m=r;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return top}}}
async function flowAnalysis(det,lat,lon){
  const box=R=>[lat-R/110540,lon-R/(111320*Math.cos(lat*Math.PI/180)),lat+R/110540,lon+R/(111320*Math.cos(lat*Math.PI/180))];
  const Rn=FLOW.NEAR_R,Rf=FLOW.UP+500,bn=box(Rn),bf=box(Rf);
  // nguồn thải tính sẵn (CSDL) – có thì không cần Overpass (nhanh, đủ cả vùng 15 km)
  const PS=await wqTimeout(wqSources(bf[0],bf[1],bf[2],bf[3]).catch(()=>null),4000);
  const [T,TF,X]=await Promise.all([vtWater(bn[0],bn[1],bn[2],bn[3],{land:true}),
    vtWater(bf[0],bf[1],bf[2],bf[3],{land:true,z:12}).catch(()=>({lines:[],polys:[],land:[]})),   // vùng xa: sông, kênh, khu công nghiệp (ô z12)
    // bổ sung (không bắt buộc): bãi rác, nhà máy xử lý nước thải, điểm xả – chỉ có trên Overpass
    // không bắt người dùng chờ: Overpass hay chậm/quá tải – quá 2,5 s thì bỏ qua (giai đoạn 3 thay bằng dữ liệu tính sẵn)
    PS?null:Promise.race([overpass(`[out:json][timeout:12];(nwr(around:${Rn},${lat},${lon})["man_made"~"^(wastewater_plant|outfall)$"];nwr(around:${Rn},${lat},${lon})["landuse"="landfill"];nwr(around:${Rn},${lat},${lon})["amenity"="waste_disposal"];);out tags center qt 200;`,7000,true).catch(()=>null),
      new Promise(r=>setTimeout(()=>r(null),2500))])]);
  const N=new Map(),out=new Map(),inn=new Map(),srcs=[];const add=(m,k,v)=>{(m.get(k)||m.set(k,[]).get(k)).push(v)};
  const lines=T.lines.map(l=>({...l,z:14}));if(!lines.some(l=>l.g===det.g))lines.push({tags:det.el.tags,g:det.g,z:14});
  // vùng xa: chỉ lấy đường z12 có phần nằm ngoài vùng gần (trong vùng gần đã có bản chi tiết)
  for(const l of TF.lines){if(l.g.some(q=>q[0]<bn[0]||q[0]>bn[2]||q[1]<bn[1]||q[1]>bn[3]))lines.push({...l,z:12})}
  const GL=segGrid();
  for(const l of lines){const ks=l.g.map(nk);l.g.forEach((q,i)=>N.set(ks[i],q));l.ks=ks;
    for(let i=0;i<ks.length-1;i++){if(ks[i]===ks[i+1])continue;const ed={a:ks[i],b:ks[i+1],w:l};add(out,ks[i],ed);add(inn,ks[i+1],ed);GL.add(l.g[i],l.g[i+1],{l,i})}}
  // nối đầu mút lơ lửng: mép ô và rạch/mương OSM vẽ hở cách kênh vài chục m (cùng mức zoom ≤ 40 m – trước 6 m làm mạng nước đứt,
  // 2 đoạn rạch sát nhau ra 2 màu khác nhau) và nối vùng gần ↔ vùng xa (khác mức zoom, hình đã giản lược: ≤ 60 m)
  for(const l of lines){for(const [end,k] of [[1,l.ks[l.ks.length-1]],[0,l.ks[0]]]){
    // cuối đường mà không có cạnh đi ra (hoặc đầu đường không có cạnh đi vào) = nước bị "kẹt": kể cả khi 2 rạch vẽ chảy dồn vào nhau
    if(end?(out.get(k)||[]).length:(inn.get(k)||[]).length)continue;const P=N.get(k);let best=null;
    for(const {l:m,i} of GL.near(P,60)){if(m===l||m.ks[i]===k||m.ks[i+1]===k)continue;const tol=m.z===l.z?40:60;const r=segDist(P,m.g[i],m.g[i+1]);if(r.d<=tol&&(!best||r.d<best.d))best={d:r.d,a:m.ks[i],b:m.ks[i+1],w:m}}
    if(best){if(end){const ed={a:k,b:best.b,w:best.w};add(out,k,ed);add(inn,best.b,ed)}else{const ed={a:best.a,b:k,w:best.w};add(out,best.a,ed);add(inn,k,ed)}}}}
  // nguồn: khu công nghiệp (vùng gần z14 + vùng xa z12, bỏ trùng), bãi rác / điểm xả / XLNT (Overpass), tin ô nhiễm
  const seenInd=[];
  const pwr=n=>typeof wqIsPowerPlant==='function'&&wqIsPowerPlant(n);   // M3: nhà máy thuỷ điện không phải nguồn thải
  if(PS)for(const x of PS){if(x.kind==='industrial'&&pwr(x.n))continue;srcs.push(x)}
  else for(const z of [...T.land,...(TF.land||[])])if(z.cls==='industrial'&&!pwr(z.name)){const c=ringCenter(z.rings);if(seenInd.some(o=>mDist(o,c)<400))continue;seenInd.push(c);
    srcs.push({kind:'industrial',ha:wqAreaHa(z.rings),c,pts:ringPts(z.rings),ic:'🏭',n:(z.name?z.name+' – ':'')+'Khu/cụm công nghiệp',w:3})}
  // khu dân cư dọc dòng (nước thải sinh hoạt) – từ ô bản đồ (vùng gần chi tiết + vùng xa), bỏ trùng
  const seenRes=[];for(const z of [...T.land,...(TF.land||[])])if(z.cls==='residential'){const c=ringCenter(z.rings);if(seenRes.some(o=>mDist(o,c)<300))continue;seenRes.push(c);
    srcs.push({kind:'residential',ha:wqAreaHa(z.rings),c,pts:ringPts(z.rings,24),ic:'🏘️',n:(z.name?z.name+' – ':'')+'Khu dân cư (nước thải sinh hoạt)',w:1})}
  for(const e of (X&&X.elements)||[]){const t=e.tags||{};const c=e.center?[e.center.lat,e.center.lon]:e.lat!=null?[e.lat,e.lon]:null;if(!c)continue;
    const k=t.landuse==='landfill'||t.amenity==='waste_disposal'?['landfill','🗑️','Bãi rác / xử lý rác',3]:t.man_made==='outfall'?['outfall','🚰','Điểm xả nước thải',3]:['wwtp','💧','Nhà máy xử lý nước thải (điểm xả đã xử lý)',1];
    srcs.push({kind:k[0],c,ic:k[1],n:(t.name?t.name+' – ':'')+k[2],w:k[3]})}
  for(const e of (WQ.pol&&WQ.pol.events)||[])if(e.place&&(dist(lat,lon,e.place.lat,e.place.lon)<=Rf/1000||(e.geom&&e.geom.some(q=>dist(lat,lon,q[0],q[1])<=Rf/1000))))srcs.push({kind:'news',ev:e,c:[e.place.lat,e.place.lon],pts:e.geom||undefined,ic:'⚠️',n:`${(e.kind||[]).join(', ')||'ô nhiễm'} (${fmtD(Date.parse(e.date))}) – ${e.title.slice(0,70)}`,w:3,url:e.url});
  // điểm bấm nằm trên đoạn (a→b) của đường đã chọn
  const W={tags:det.el.tags},ia=nk(det.g[det.i]),ib=nk(det.g[det.i+1]);const P=[lat,lon];
  const startUp=mDist(P,det.g[det.i]),startDown=mDist(P,det.g[det.i+1]);const sp=l=>wqCls(l&&l.tags).u;
  // duyệt theo cạnh (Dijkstra, heap): ngược dòng dùng inn, xuôi dòng dùng out; mỗi cạnh nhớ cạnh trước (prev) để dựng lại đường nước,
  // và thời gian nước chảy (t0,t1 giây) theo vận tốc từng loại sông/kênh
  function walk(first,limit,map,next){const start=first.Bk,seen=new Map([[start,first.d1]]),via=new Map([[start,first]]),edges=[first];const Q=minHeap();Q.push([start,first.d1]);
    while(Q.size){const [n,d]=Q.pop();if(d>seen.get(n))continue;const pe=via.get(n);for(const ed of map.get(n)||[]){const m=next(ed);const A=N.get(n),B=N.get(m);if(!A||!B)continue;const len=mDist(A,B),nd=d+len;if(nd>limit)continue;
      if(!seen.has(m)||seen.get(m)>nd){const e={A,B,d0:d,d1:nd,t0:pe.t1,t1:pe.t1+len/sp(ed.w),w:ed.w,prev:pe};edges.push(e);via.set(m,e);seen.set(m,nd);Q.push([m,nd])}}}return edges}
  // Vùng triều: triều lên đẩy nước ở hạ nguồn ngược về chỗ bấm. Nước ở mỗi điểm hạ nguồn gồm cả nước từ THƯỢNG NGUỒN của điểm đó
  // (vd. kênh nhánh đổ ra sông: đoạn sông phía trên ngã ba chảy qua ngã ba rồi theo triều vào kênh). Lần xuôi rồi được rẽ ngược
  // (chỉ đổi chiều 1 lần: xuôi → ngược), tổng ≤ FLOW.DOWN. Trước đây chỉ lần xuôi → kênh nhánh không thấy nguồn trên sông chính,
  // cùng mạng nước với đoạn sông "không nên ăn" mà lại tô "ít rủi ro".
  function walkTide(first,limit){const K=(n,ph)=>n+'|'+ph,s0=K(first.Bk,0),seen=new Map([[s0,first.d1]]),via=new Map([[s0,first]]),edges=[first];const Q=minHeap();Q.push([s0,first.d1]);
    while(Q.size){const [sk,d]=Q.pop();if(d>seen.get(sk))continue;const i=sk.lastIndexOf('|'),n=sk.slice(0,i),ph=+sk.slice(i+1),pe=via.get(sk);
      const nx=[...(ph?[]:(out.get(n)||[]).map(ed=>[ed,ed.b,0])),...(inn.get(n)||[]).filter(ed=>ed!==pe.ed).map(ed=>[ed,ed.a,1])];
      for(const [ed,m,p2] of nx){const A=N.get(n),B=N.get(m);if(!A||!B)continue;const len=mDist(A,B),nd=d+len;if(nd>limit)continue;const mk=K(m,p2);
        if(!seen.has(mk)||seen.get(mk)>nd){const e={A,B,d0:d,d1:nd,t0:pe.t1,t1:pe.t1+len/sp(ed.w),w:ed.w,prev:pe,ed};edges.push(e);via.set(mk,e);seen.set(mk,nd);Q.push([mk,nd])}}}return edges}
  const tide=tidalAt(lat,lon,det.el.tags||{});
  const up=walk({A:P,B:det.g[det.i],Bk:ia,d0:0,d1:startUp,t0:0,t1:startUp/sp(W),w:W,prev:null},FLOW.UP,inn,ed=>ed.a),
        down=tide?walkTide({A:P,B:det.g[det.i+1],Bk:ib,d0:0,d1:startDown,t0:0,t1:startDown/sp(W),w:W,prev:null},FLOW.DOWN)
                 :walk({A:P,B:det.g[det.i+1],Bk:ib,d0:0,d1:startDown,t0:0,t1:startDown/sp(W),w:W,prev:null},FLOW.DOWN,out,ed=>ed.b);
  const gridOf=edges=>{const G=segGrid();for(const e of edges)G.add(e.A,e.B,e);return G};const GU=gridOf(up),GD=gridOf(down);
  // nguồn ô nhiễm gần đường lần theo (≤ 300 m)
  const near=(G,s)=>{let b=null;for(const c of s.pts||[s.c])for(const e of G.near(c,FLOW.NEAR)){const r=segDist(c,e.A,e.B);if(r.d<=FLOW.NEAR){const along=e.d0+(e.d1-e.d0)*r.t,tt=e.t0+(e.t1-e.t0)*r.t;
      if(!b||along<b.along||(along===b.along&&r.d<b.off))b={along,t:tt,off:r.d,e,t_:r.t,src:c}}}return b};
  // đường nước: điểm nguồn → điểm chiếu lên dòng → … → chỗ bấm (theo chuỗi cạnh prev)
  const route=b=>{const q=[b.e.A[0]+(b.e.B[0]-b.e.A[0])*b.t_,b.e.A[1]+(b.e.B[1]-b.e.A[1])*b.t_];const pts=[b.src,q];for(let e=b.e;e;e=e.prev)pts.push(e.A);return pts};
  const found=[],here=[];for(const s of srcs){
    // tin ô nhiễm có hình kênh đi qua chỗ bấm (≤ 300 m) = tin về CHÍNH đoạn kênh này, không phải nguồn ở xa
    if(s.pts&&s.kind==='news'&&s.pts.some(q=>mDist(q,P)<=FLOW.NEAR)){here.push(s);continue}
    const u=near(GU,s),d=near(GD,s);const b=u||d;if(!b)continue;found.push({...s,side:u?'up':'down',along:b.along,t:b.t,off:b.off,c:b.src,path:route(b)})}
  found.sort((a,b)=>a.along-b.along);
  const names=new Set(up.map(e=>e.w.tags&&e.w.tags.name).filter(Boolean));
  return{up,down,found,here,P,tags:W.tags,tribs:[...names].filter(n=>n!==(W.tags||{}).name),upKm:Math.max(...up.map(e=>e.d1))/1000,downKm:Math.max(...down.map(e=>e.d1))/1000}}

// 3) đánh giá ảnh hưởng
// mô hình cân bằng khối lượng (wqmodel.js): pha loãng theo lưu lượng, phân huỷ theo thời gian nước chảy, lan ngược do triều
function flowVerdict(fa,tidal){const a=fa.wq&&fa.wq.tidal===tidal?fa.wq:(fa.wq=Object.assign(wqAssess(fa,tidal,fa.P||[0,0],fa.tags),{tidal}));
  // ĐÁNH GIÁ V2: kết luận hiển thị (bấm giữ, Kính câu, /v2) – "Cao" chỉ do khu dân cư, không tin về chính kênh → "Trung bình" (cần xác minh). fa.wq giữ nguyên mức mô hình.
  if(a.lvl===2&&!(fa.here&&fa.here.length)&&(a.parts||[]).length>0&&a.parts.every(x=>x.s&&x.s.kind==='residential'))return['Trung bình','#FFC36B',1];
  return[a.label,a.color,a.lvl]}
const kmTxt=m=>m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1).replace('.',',')+' km';


// ---- vẽ: đường nước từ từng nguồn ô nhiễm tới chỗ bấm, vạch chạy theo hướng nước, mũi tên dọc đường ----
FLOW.svg=null;
function pathLen(pts){let d=0;for(let i=1;i<pts.length;i++)d+=mDist(pts[i-1],pts[i]);return d}
function arrowsAlong(pts,every,color,layer){let acc=every/2;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],L0=mDist(a,b);let t=acc;
    while(t<L0){const f=t/L0,p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];const A=map.latLngToLayerPoint(a),B=map.latLngToLayerPoint(b);const deg=Math.atan2(B.y-A.y,B.x-A.x)*180/Math.PI;
      L.marker(p,{interactive:false,icon:L.divIcon({className:'',html:`<div class="flowarr" style="transform:rotate(${deg}deg);color:${color}">➤</div>`,iconSize:[16,16],iconAnchor:[8,8]})}).addTo(layer);t+=every}
    acc=t-L0}}
function drawFlow(fa,lat,lon,tidal){const lay=FLOW.layer;const svg=FLOW.svg||(FLOW.svg=L.svg({padding:.5}));
  // nền: vùng thượng/hạ nguồn đã lần (mờ)
  for(const e of fa.up)L.polyline([e.A,e.B],{color:'#FF8A65',weight:3,opacity:.45}).addTo(lay);
  for(const e of fa.down)L.polyline([e.A,e.B],{color:'#4FE3C1',weight:3,opacity:.45,dashArray:'5 7'}).addTo(lay);
  // đường nước từ nguồn: nguồn gần nhất và nặng nhất trước, tối đa 5
  const top=fa.found.map((s,i)=>({s,i})).sort((a,b)=>(b.s.w-a.s.w)||(a.s.along-b.s.along)).slice(0,5);FLOW.paths=[];
  for(const {s,i} of top){const col=s.side==='down'?'#FFC36B':s.w>=3?'#E5534B':'#FFC36B';const g=L.layerGroup().addTo(lay);
    L.polyline(s.path,{renderer:svg,color:'#0A1020',weight:11,opacity:.75,lineCap:'round',lineJoin:'round'}).addTo(g);
    L.polyline(s.path,{renderer:svg,color:col,weight:6,opacity:.95,lineCap:'round',lineJoin:'round',dashArray:s.side==='down'?'10 8':null}).addTo(g);
    L.polyline(s.path,{renderer:svg,color:'#fff',weight:2.5,opacity:.95,className:'flowanim'+(s.side==='down'?' slow':''),interactive:false}).addTo(g);
    arrowsAlong(s.path,Math.max(250,pathLen(s.path)/6),col,g);
    L.marker(s.c,{icon:L.divIcon({className:'',html:`<div class="srclabel" style="border-color:${col}">${s.ic} ${({'🏭':'KCN','🗑️':'Bãi rác','🚰':'Điểm xả','💧':'XL nước thải','⚠️':'Tin ô nhiễm'})[s.ic]||''} · ${kmTxt(s.along)}${s.side==='down'?' ↺':''}</div>`,iconSize:null,iconAnchor:[0,14]})})
      .on('click',()=>flowFocus(i)).addTo(g);FLOW.paths[i]=g}
  // nguồn còn lại (ngoài 5 đường vẽ): chỉ ghim
  for(const [i,s] of fa.found.entries())if(!FLOW.paths[i])L.marker(s.c,{icon:L.divIcon({className:'',html:`<div class="srcpin">${s.ic}</div>`,iconSize:[24,24],iconAnchor:[12,12]})}).on('click',()=>flowFocus(i)).addTo(lay);
  // chỗ bạn chọn
  L.marker([lat,lon],{interactive:false,icon:L.divIcon({className:'',html:'<div class="youpin"><span></span></div>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(lay);
  FLOW.fa=fa;FLOW.at0=[lat,lon]}
function flowFocus(i){const fa=FLOW.fa;if(!fa||!fa.found[i])return;const s=fa.found[i];
  for(const [k,g] of Object.entries(FLOW.paths||{}))g.eachLayer(l=>{const el=l.getElement&&l.getElement();if(el)el.style.opacity=+k===i?'':'0.25'});
  if(S.tab==='map')map.fitBounds(L.latLngBounds([FLOW.at0,...s.path]).pad(.25),{maxZoom:17});
  clearTimeout(FLOW.unfocus);FLOW.unfocus=setTimeout(()=>{for(const g of Object.values(FLOW.paths||{}))g.eachLayer(l=>{const el=l.getElement&&l.getElement();if(el)el.style.opacity=''})},6000)}
document.addEventListener('click',e=>{const r=e.target.closest('.flowsrc');if(!r)return;if(e.target.closest('a'))return;$('detSheet').classList.add('hidden');flowFocus(+r.dataset.fsi)});

// ---- dùng chung: phân tích dòng chảy cho 1 điểm (bấm thường, bấm giữ, tab Dự báo) – nhớ theo toạ độ ----
FLOW.cache=new Map();
function flowFor(lat,lon,onWater){const k=lat.toFixed(4)+','+lon.toFixed(4)+(onWater?'w':'');if(FLOW.cache.has(k))return FLOW.cache.get(k);
  const pr=(async()=>{const det=await detectWater(lat,lon,onWater);if(!det||det.kind!=='line')return{det,fa:null};await loadWQ();
    const at=det.snap||[lat,lon];   // lần dòng chảy từ điểm đã bắt vào đường tim sông/kênh
    const [fa,fq]=await Promise.all([flowAnalysis(det,at[0],at[1]),
      wqFlow(at[0],at[1],det.el.tags,{A:det.g[det.i],B:det.g[det.i+1]}).catch(()=>null)]);   // lưu lượng thật (GloFAS / HydroRIVERS) song song
    fa.flow=fq;
    if(fq)try{await wqFlowAlong(fq,fa,det.el.tags||{})}catch(e){}
    // 1 khu công nghiệp / bãi rác vắt qua mép 2 ô bản đồ bị đếm 2 lần → gộp nguồn trùng (cùng loại, cùng tên, cách nhau < 150 m dọc dòng)
    {const seen=[];fa.found=fa.found.filter(s=>{if(seen.some(o=>o.ic===s.ic&&o.n===s.n&&o.side===s.side&&Math.abs(o.along-s.along)<150))return false;seen.push(s);return true})}
    return{det,fa,at,tidal:tidalAt(at[0],at[1],det.el.tags||{})}})();
  pr.catch(()=>FLOW.cache.delete(k));if(FLOW.cache.size>40)FLOW.cache.delete(FLOW.cache.keys().next().value);FLOW.cache.set(k,pr);return pr}
// Sông: ghép con sông OSM với đúng đoạn HydroRIVERS chạy dọc nó (wqConflate – mẫu dọc CHÍNH con sông này: cùng tên, cả thượng lẫn hạ nguồn,
// trong 1,5 km, cách nhau ≥ 150 m). Thay cách cũ "Q lớn nhất dọc sông trong 3 km" (bắt Q sông lớn ở ngã ba cho sông nhánh).
async function wqFlowAlong(fq,fa,tags){if(wqCls(tags)!==WQM.CLS.river)return;const nm=tags.name||'';
  const same=e=>{const t=e.w&&e.w.tags||{};return nm?t.name===nm:t.waterway==='river'&&!t.name};const S=[{p:fa.P,dir:null}];
  for(const e of [...fa.up,...fa.down])if(e.d1<=1500&&same(e)&&!S.some(q=>mDist(e.B,q.p)<150))S.push({p:e.B,dir:[e.B[0]-e.A[0],e.B[1]-e.A[1]]});
  const hr=fq.hr||await wqHrNear(fa.P[0],fa.P[1],1500).catch(()=>[]);if(!hr||!hr.length)return;
  let m=wqConflate(hr.map(x=>({q:x.q,up:x.up,d0:x.d,near:(la,lo)=>wqPolyNear(x.f,la,lo)})),S.slice(0,24));
  let borrowed=false;
  // không ghép được tại chỗ: MƯỢN đoạn HydroRIVERS đã ghép được ở điểm CÙNG SÔNG gần nhất (≤ 5 km dọc đường đã lần) – như job tính sẵn
  if(!m&&S.length>=WQ_CONF.minS){const hrW=await wqHrNear(fa.P[0],fa.P[1],5000).catch(()=>[]);const pts=[];
    for(const e of [...fa.up,...fa.down])if(e.d1<=5000&&same(e))pts.push({p:e.B,dir:[e.B[0]-e.A[0],e.B[1]-e.A[1]],d:e.d1});
    pts.sort((a,b)=>a.d-b.d);let last=-1e9,tries=0;
    for(const q of pts){if(q.d-last<400)continue;last=q.d;if(++tries>12)break;const S2=[{p:q.p,dir:q.dir}];
      for(const o of pts){if(S2.length>=24)break;if(mDist(o.p,q.p)>1500||S2.some(x=>mDist(x.p,o.p)<150))continue;S2.push({p:o.p,dir:o.dir})}
      const C2=(hrW||[]).map(x=>({q:x.q,up:x.up,d0:wqPolyNear(x.f,q.p[0],q.p[1]).d,near:(la,lo)=>wqPolyNear(x.f,la,lo)})).filter(c=>c.d0<=1500);
      const m2=wqConflate(C2,S2);if(m2){m=m2;borrowed=true;break}}}
  if(!m){if(S.length>=WQ_CONF.minS&&/^(HydroRIVERS|GloFAS)/.test(fq.src)){const c=wqCls(tags);fq.Q=Math.max(c.Q,WQM.QMIN.river);fq.src='ước lượng theo loại '+c.n+' (không đoạn HydroRIVERS nào chạy dọc sông này)';fq.hrQ=null}return}
  fq.hrQ=m.q;fq.match={overlap:+m.overlap.toFixed(2),align:+m.align.toFixed(2),up:m.up};const g=fq.glofas;
  if(g!=null&&g>0&&g>=m.q*0.5&&g<=m.q*2){fq.Q=g;fq.src='GloFAS hôm nay (mô hình thuỷ văn toàn cầu, lưới 5 km)'}
  else{fq.Q=Math.max(m.q,WQM.QMIN.river);fq.src='HydroRIVERS – đoạn chạy dọc sông này (trung bình nhiều năm)'+(borrowed?' (mượn đoạn cùng sông gần nhất)':'')+(m.q<WQM.QMIN.river?' (nâng lên mức tối thiểu cho loại sông)':'')}}
// Danh sách hiển thị: 1 khu có tên (vd. "KCN Tân Bình") bị OSM vẽ thành nhiều mảnh → chạm dòng ở nhiều chỗ, hiện 2 lần
// ("cách 270 m · … · cách 990 m"). Chỉ giữ chỗ gần nhất cùng phía (danh sách đã xếp theo khoảng cách). Mô hình vẫn tính đủ từng mảnh.
function flowSrcUniq(list){const seen=new Set();return list.filter(s=>{if(s.kind==='news'||!/ – /.test(s.n||''))return true;
  const k=s.ic+'|'+s.n+'|'+s.side;if(seen.has(k))return false;seen.add(k);return true})}
const srcShort=s=>({'🏘️':'khu dân cư','🏭':'khu/cụm công nghiệp','🗑️':'bãi rác','🚰':'điểm xả thải','💧':'nhà máy xử lý nước thải','⚠️':'điểm có tin ô nhiễm'})[s.ic]||'nguồn ô nhiễm';
// nguy cơ ô nhiễm theo dòng chảy (thay cho bán kính 700 m)
function flowRisk(F){const fa=F.fa;flowVerdict(fa,F.tidal);const a=fa.wq;
  // gộp nguồn trùng lý do (vd. 2 phần của cùng KCN cách 140 m → 1 dòng, cộng %) – trước đây "KCN Tân Bình" hiện 2 lần
  const vm=new Map();for(const x of a.parts.filter(x=>!x.s.here)){const t=wqPartText(x);const k=`${srcShort(x.s)} ${t.dir}${t.tt}`;vm.set(k,(vm.get(k)||0)+(+t.pct||0))}
  const via=[...vm].slice(0,4).map(([k,p])=>`${k} (${p}%)`);
  // Cao mà CHỈ do khu dân cư (nước thải sinh hoạt): giữ mức (vi sinh là nguy cơ thật) nhưng nói rõ đây là ước tính, chưa có tin / số đo
  // ĐÁNH GIÁ V2 (26/11/2026): "Cao" CHỈ do khu dân cư, không tin về chính kênh → "Trung bình – cần xác minh" (như /v2 và app Hồ Sơ).
  // Dữ liệu tính sẵn: pzDecode đã hạ mức (a.v2down); lần dòng chảy trực tiếp: hạ ở đây.
  const resOnly=(a.lvl===2||a.v2down)&&!fa.here.length&&a.parts.length>0&&a.parts.every(x=>x.s.kind==='residential');
  const lv=resOnly?1:a.lvl;
  const why=[...(fa.here.length?[`${fa.here.length} tin ô nhiễm về chính kênh này`]:[]),...via,...(resOnly?['chủ yếu do nước thải sinh hoạt khu dân cư – ước tính theo mật độ dân cư, chưa có tin báo / số đo – cần xác minh']:[])];
  return{sc:lv===2?3:lv===1?1:0,why,via,resOnly,v2:resOnly?'can_xac_minh':null,here:fa.here.length,lvl:resOnly?['Trung bình','#FFC36B']:[a.label,a.color],flow:true,pre:!!fa.pre,preAt:fa.preAt,tidal:F.tidal,upKm:fa.upKm,downKm:fa.downKm,n:a.parts.length,
    model:{Id:a.Id,Ip:a.Ip,Q:a.Q,qsrc:a.qsrc,cls:a.cls,parts:a.parts.slice(0,6).map(x=>({name:x.s.n,ic:x.s.ic,kind:x.s.kind,...wqPartText(x),d:x.d,p:x.p}))}}}
// tin ô nhiễm liên quan theo dòng chảy: về chính kênh · nằm dọc dòng · trùng tên (chưa rõ đoạn)
function flowNews(F,lat,lon,name){const fa=F.fa,out=new Map(),mu=t=>` <span style="color:var(--mute)">· ${t}</span>`;
  for(const s of fa.here)if(s.ev)out.set(s.ev.id,{...s.ev,_where:mu('chính kênh này')});
  for(const s of fa.found)if(s.ev&&!out.has(s.ev.id)&&(s.side==='up'||F.tidal))out.set(s.ev.id,{...s.ev,_where:mu(`cách ${kmTxt(s.along)} ${s.side==='up'?'ngược dòng':'xuôi dòng'}`)});
  // tin có toạ độ ngay quanh chỗ bấm (≤ 1 km, CSDL/bản lưu) mà lượt tính dòng chảy chưa có – vd. tin mới định vị sau lượt job vùng ô nhiễm
  const k=polQ(name);
  // (cùng tên kênh: tới 3 km – tin định vị theo 1 đoạn của con kênh dài)
  for(const e of polFor(lat,lon,name))if(!out.has(e.id)&&e.place&&e._d!=null&&(e._d<=1||(e._d<=3&&polName(e,k))))out.set(e.id,{...e,_where:mu(e._d<.5?'ngay đoạn này':'cách ~'+kmTxt(e._d*1000))});
  if(k)for(const e of polFor(lat,lon,name))if(!out.has(e.id)&&!e.place&&polName(e,k))out.set(e.id,{...e,_where:mu('cùng tên, chưa rõ đoạn'),_vague:true});
  return[...out.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6)}

async function onLongPress(latlng){
  if(FLOW.busy||Date.now()-(FLOW.at||0)<1200)return;FLOW.at=Date.now();FLOW.busy=true;const lat=latlng.lat,lon=latlng.lng;
  try{let det=null;thinkPill('Đang nhận diện con kênh, rạch tại đây…');try{det=await detectWater(lat,lon)}catch(e){thinkPill('');toast('Không tải được bản đồ sông, kênh – kiểm tra mạng rồi thử lại ('+e.message+')');return}
    thinkPill('');if(!det)return; // không phải kênh rạch / sông hồ → không hiện gì
    if(navigator.vibrate)navigator.vibrate(15);
    const t=(det.el.tags)||{};const hab=habFromTags(det.viaArea?det.viaArea.tags:t);const name=t.name||(det.viaArea&&det.viaArea.tags&&det.viaArea.tags.name)||'';
    const kind=wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.landuse==='aquaculture'?'Ao nuôi':t.water==='lake'?'Hồ':'Mặt nước');
    if(!FLOW.layer)FLOW.layer=L.layerGroup().addTo(map);FLOW.layer.clearLayers();
    if(det.g)L.polyline(det.g,{color:'#fff',weight:7,opacity:.55}).addTo(FLOW.layer);
    await openWaterAt(lat,lon,hab,name,kind);
    if(det.kind!=='line'){return} // ao/hồ: không có hướng chảy
    const tidal=tidalAt(lat,lon,t);const box=document.createElement('div');box.className='flowbox';const FS=['Tải bản đồ sông, kênh trong ~5 km','Nối các đoạn kênh thành mạng lưới dòng chảy','Lần ngược dòng 5 km, xuôi dòng 3 km','Dò khu công nghiệp, bãi rác, điểm xả dọc dòng','Đối chiếu tin báo chí ô nhiễm','Vẽ đường nước tới chỗ bạn'];box.innerHTML='<b>🌊 Ảnh hưởng theo dòng chảy</b>'+thinkHTML(FS);
    const anchor=document.querySelector('#detBody .eatbox')||document.querySelector('#detBody .wqbox')||document.querySelector('#detBody .hint');if(anchor)anchor.after(box);else $('detBody').prepend(box);const stopF=thinkRun(box,FS,1000);
    await loadWQ();let fa;try{fa=(await flowFor(lat,lon)).fa||await flowAnalysis(det,lat,lon);stopF()}catch(e){stopF();box.innerHTML='<b>🌊 Ảnh hưởng theo dòng chảy</b><div class="hint">Không lần được dòng chảy (mất mạng) – bấm giữ lại để thử.</div>';return}
    drawFlow(fa,lat,lon,tidal);
    const [lb,cc]=flowVerdict(fa,tidal);const notRes=s=>s.kind!=='residential';const up=flowSrcUniq(fa.found.filter(s=>s.side==='up'&&notRes(s))),dn=flowSrcUniq(fa.found.filter(s=>s.side==='down'&&notRes(s)));const res=fa.found.filter(s=>!notRes(s)&&(s.side==='up'||tidal));
    const li=s=>`<div class="flowsrc" data-fsi="${fa.found.indexOf(s)}" style="margin-top:3px">${s.ic} ${esc(s.n)} · cách <b>${kmTxt(s.along)}</b> ${s.side==='up'?'ngược dòng':'xuôi dòng'}${s.off>50?` (lệch ${Math.round(s.off)} m khỏi dòng)`:''}${s.url?` · <a href="${esc(s.url)}" target="_blank" rel="noopener">tin</a>`:''}</div>`;
    box.innerHTML=`<div class="row" style="justify-content:space-between;align-items:baseline"><b>🌊 Ảnh hưởng theo dòng chảy</b><b style="color:${cc}">${lb}</b></div>
    <div style="font-size:12.5px;margin-top:4px">${esc(name||kind)}: đã lần <b style="color:#FF8A65">${fa.upKm.toFixed(1).replace('.',',')} km ngược dòng</b> (nước chảy tới chỗ bạn) và <b style="color:var(--teal)">${fa.downKm.toFixed(1).replace('.',',')} km xuôi dòng</b>${fa.tribs.length?` · nhận nước từ: ${fa.tribs.slice(0,4).map(esc).join(', ')}`:''}.</div>
    ${tidal?`<div class="tip" style="font-size:12.5px;margin-top:6px">Vùng chịu ảnh hưởng thủy triều: nước chảy theo hướng trên bản đồ khi triều rút và <b>chảy ngược khi triều lên</b> – nguồn ô nhiễm ở cả hai phía đều có thể tới chỗ bạn.</div>`:''}
    ${fa.here.length?`<div style="font-size:12.5px;margin-top:6px"><b>Tin ô nhiễm về chính kênh này:</b>${fa.here.map(s=>`<div style="margin-top:3px">⚠️ ${esc(s.n)}${s.url?` · <a href="${esc(s.url)}" target="_blank" rel="noopener">tin</a>`:''}</div>`).join('')}</div>`:''}
    <div style="font-size:12.5px;margin-top:6px">${up.length?`<b>Thượng nguồn (ảnh hưởng trực tiếp):</b>${up.map(li).join('')}`:'Không thấy khu công nghiệp, bãi rác, điểm xả hay tin ô nhiễm trong 300 m dọc đoạn ngược dòng.'}</div>
    ${res.length?`<div style="font-size:12.5px;margin-top:6px">🏘️ Khu dân cư dọc dòng: <b>${res.length}</b> khu (~${Math.round(res.reduce((a,s)=>a+(s.ha||0),0))} ha) – nước thải sinh hoạt</div>`:''}
    ${(fa.wq&&fa.wq.qsrc)?`<div style="font-size:11.5px;color:var(--mute);margin-top:6px">Lưu lượng tại đây ~${fa.wq.Q<10?fa.wq.Q.toFixed(1).replace('.',','):Math.round(fa.wq.Q)} m³/s (${esc(fa.wq.qsrc)}) – chất bẩn được pha loãng theo lưu lượng này.</div>`:''}
    ${dn.length?`<div style="font-size:12.5px;margin-top:6px"><b>Hạ nguồn${tidal?' (ảnh hưởng khi triều lên)':' (ít ảnh hưởng)'}:</b>${dn.map(li).join('')}</div>`:''}
    <div style="font-size:11.5px;color:var(--mute);margin-top:6px">Trên bản đồ: <span style="color:#E5534B">━ đường nước từ nguồn ô nhiễm tới chỗ bạn</span> (vạch trắng chạy = hướng nước chảy; chạm vào nguồn ở danh sách trên để xem riêng) · <span style="color:#FF8A65">─ vùng thượng nguồn</span> · <span style="color:var(--teal)">┄ hạ nguồn</span>. Hướng chảy theo cách vẽ của OpenStreetMap; nguồn ô nhiễm từ OSM và báo chí – ước tính, không phải số đo.</div>`;
    try{const pts=fa.found.length?[[lat,lon],...fa.found.slice(0,5).flatMap(f=>f.path)]:[...fa.up.flatMap(e=>[e.A,e.B]),...fa.down.flatMap(e=>[e.A,e.B])];const b=L.latLngBounds(pts);if(b.isValid()&&S.tab==='map')map.fitBounds(b.pad(.15),{maxZoom:16})}catch(e){}
  }finally{FLOW.busy=false;thinkPill("")}}

// bấm giữ: contextmenu (chuột phải / Leaflet trên điện thoại) + bộ đếm chạm 600 ms cho iOS
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||map._flowBound)return;map._flowBound=true;
  map.on('contextmenu',e=>{if(e.originalEvent&&e.originalEvent.preventDefault)e.originalEvent.preventDefault();onLongPress(e.latlng)});
  const el=map.getContainer();let tm=null,sx=0,sy=0;
  el.addEventListener('touchstart',ev=>{if(ev.touches.length!==1)return;sx=ev.touches[0].clientX;sy=ev.touches[0].clientY;clearTimeout(tm);
    tm=setTimeout(()=>{const r=el.getBoundingClientRect();onLongPress(map.containerPointToLatLng([sx-r.left,sy-r.top]))},600)},{passive:true});
  const cancel=ev=>{if(ev.type==='touchmove'){const t=ev.touches[0];if(Math.hypot(t.clientX-sx,t.clientY-sy)<10)return}clearTimeout(tm)};
  ['touchmove','touchend','touchcancel'].forEach(n=>el.addEventListener(n,cancel,{passive:true}));
  const hint=document.createElement('div');hint.className='hint';hint.style.marginTop='6px';hint.textContent='Mẹo: bấm giữ vào một con kênh, rạch, sông để xem đó là gì, có cá gì và ảnh hưởng ô nhiễm theo dòng chảy.';$('mapBox').after(hint)}})();
