// ================= MÔ HÌNH LAN TRUYỀN Ô NHIỄM THEO DÒNG NƯỚC (sàng lọc, cân bằng khối lượng) =================
// Dùng chung cho web và app iOS (flow.js gọi). Cơ sở: phương trình bình lưu – khuếch tán – phân huỷ bậc 1 (QUAL2K, Thomann & Mueller):
//  • Pha loãng: trộn đều thì nồng độ ≈ tải lượng / lưu lượng tại chỗ câu (W/Q) – yếu tố CHÍNH, không phải khoảng cách.
//  • Sông không triều, nguồn ở thượng nguồn: C = W/Q · e^(−k·t), t = thời gian nước chảy từ nguồn tới chỗ câu.
//  • Vùng triều (cửa sông, kênh rạch TP.HCM, ĐBSCL): nghiệm dừng cho cửa sông với dòng trôi ròng U, khuếch tán dọc E:
//      xuôi dòng (nguồn ở thượng nguồn): C = W/(Q·m)·e^(j2·x),  ngược dòng (nguồn ở hạ nguồn, triều đẩy lên): C = W/(Q·m)·e^(−j1·x)
//      m = √(1+4kE/U²), j1,2 = U/(2E)·(1 ± m). Chất bền (k=0): xuôi dòng KHÔNG giảm theo khoảng cách, ngược dòng giảm với thang E/U.
//  • Hai nhóm chất: phân huỷ được (hữu cơ, vi sinh, k≈0,35/ngày – trung vị đo ở sông nhiệt đới) và bền (kim loại, chất độc, k≈0)
//    – nhóm bền quyết định "có nên ăn cá" vì tích tụ trong bùn và trong cá.
//  • Gần điểm xả, chất bẩn chưa kịp trộn đều bề ngang → nồng độ sát bờ cao hơn W/Q (hệ số vùng gần).
// Lưu lượng Q: GloFAS (theo ngày) / HydroRIVERS (TB nhiều năm) khi có (wqFlow), không thì ước lượng theo loại sông/kênh trên OpenStreetMap.
// Đây là ước tính sàng lọc, không thay được quan trắc / xét nghiệm.

const WQM={
  K_DEG:0.35/86400,     // 1/s – phân huỷ chất hữu cơ, vi sinh (≈0,35/ngày)
  K_PER:0.01/86400,     // 1/s – chất bền: chỉ lắng rất chậm
  // tham số theo loại đường nước (OSM waterway): Q m³/s, u m/s (không triều), Ur dòng trôi ròng vùng triều m/s, E m²/s, Lm m chiều dài trộn ngang
  CLS:{
    river:{Q:40,u:0.4,Ur:0.05,E:150,Lm:2000,n:'sông'},
    canal:{Q:6,u:0.25,Ur:0.03,E:50,Lm:600,n:'kênh'},
    tidal_channel:{Q:4,u:0.2,Ur:0.03,E:40,Lm:400,n:'rạch triều'},
    stream:{Q:1.5,u:0.2,Ur:0.02,E:20,Lm:250,n:'rạch, suối'},
    drain:{Q:0.3,u:0.15,Ur:0.01,E:5,Lm:80,n:'mương thoát nước'},
    ditch:{Q:0.3,u:0.15,Ur:0.01,E:5,Lm:80,n:'mương'},
  },
  // ngưỡng mức (đơn vị chỉ số – hiệu chỉnh ở giai đoạn 3)
  T:{degHigh:4,degMid:0.8,perHigh:2,perMid:0.4},
  // khu dân cư / ha so với KCN đã xử lý (0,25/ha): đô thị VN ~300 người/ha × ~50 g BOD/người/ngày, bể tự hoại giảm một phần,
  // phần lớn chưa qua xử lý tập trung → ≈ 2 lần KCN / ha (hiệu chỉnh bằng bộ kiểm định tests/p3.test.js)
  RES_D:0.5,RES_P:0.003,
  QMIN:{river:2,canal:0.5,tidal_channel:0.5,stream:0.2,drain:0.05,ditch:0.05},   // chặn dưới: tránh khớp nhầm đoạn HydroRIVERS rất nhỏ
  QMAX:{canal:30,tidal_channel:20,stream:10,drain:1,ditch:1},
  hr:new Map(),   // ô HydroRIVERS đã tải
};

// ---- M3: công trình thuỷ lợi / thuỷ điện (sửa 25/11/2026) ----
// Phía trên đập hồ chứa KHÔNG chịu triều (đập chặn) dù nằm trong khung toạ độ ĐBSCL – TP.HCM hay ≤ 40 km trạm triều.
// Trước đây hồ Trị An bị tính "vùng triều, triều đẩy lên" (phát hiện 24/11/2026). Vùng: [tên, lat, lon, bán kính km, điều kiện thêm]
const WQ_DAM_ZONES=[
  ['Hồ Trị An (trên đập Trị An)',11.15,107.15,32,(la,lo)=>la>=11.0&&lo>=107.01],
  ['Hồ chứa Dầu Tiếng (trên đập)',11.37,106.33,20,()=>true],
  ['Hồ Phước Hòa (trên đập dâng Phước Hòa, sông Bé)',11.33,106.75,14,(la)=>la>=11.26],
];
function wqTidalExcluded(lat,lon,tags){tags=tags||{};
  if(tags.water==='reservoir'||tags.landuse==='reservoir'||tags.reservoir_type)return'hồ chứa (OSM)';
  for(const [n,a,b,r,f] of WQ_DAM_ZONES){const dk=Math.hypot((lat-a)*110.54,(lon-b)*111.32*Math.cos(a*Math.PI/180));if(dk<=r&&f(lat,lon))return n}
  return null}
// nhà máy thuỷ điện / nhiệt điện bị OSM gắn landuse=industrial → KHÔNG phải nguồn nước thải công nghiệp
// (trước đây "Nhà máy thủy điện Trị An – Khu/cụm công nghiệp" là nguồn ô nhiễm)
const wqIsPowerPlant=(name,tags)=>{tags=tags||{};if(tags.power==='plant'||tags.power==='generator'||/^(hydro|water)$/.test(tags['plant:source']||''))return true;
  const f=(name||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();return/\b(thuy dien|hydro ?power|hydroelectric|tram bien ap|tram dien)\b/.test(f)};

// ---- Lưu lượng thật (giai đoạn 2) ----
// GloFAS (Open-Meteo Flood API, lưới 5 km, theo ngày – có mùa khô/mùa mưa) cho đường nước loại "sông";
// HydroRIVERS (HydroSHEDS, lưu lượng TB nhiều năm, ô 1° trong CSDL app_data hr_<lat>_<lon>) để đối chiếu, cho kênh rạch, và kiểm tra hướng chảy.
const wqTimeout=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),ms))]);
async function wqGlofas(lat,lon){const k='glofas:'+lat.toFixed(2)+','+lon.toFixed(2)+':'+new Date().toISOString().slice(0,10);
  const c=store.get(k);if(c!=null)return c;
  try{const r=await fetch(`https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=river_discharge&past_days=1&forecast_days=1`);
    if(!r.ok)return null;const j=await r.json();const v=((j.daily||{}).river_discharge||[]).filter(x=>x!=null);const q=v.length?v[v.length-1]:null;store.set(k,q);return q}catch(e){return null}}
async function wqHrTile(la,lo){const key=`hr_${la}_${lo}`;if(WQM.hr.has(key))return WQM.hr.get(key);
  const pr=(async()=>{const c=store.get(key);if(c)return c;
    try{const r=await fetch(COMM.url+'/rest/v1/app_data?key=eq.'+key+'&select=data',{headers:{apikey:COMM.key}});if(!r.ok)return null;const j=await r.json();const d=j[0]?j[0].data:{r:[]};
      try{store.set(key,d)}catch(e){}return d}catch(e){return null}})();
  WQM.hr.set(key,pr);return pr}
// đoạn HydroRIVERS gần điểm (m) – trả [{q,ord,d,dir:[dlat,dlon]}]
async function wqHrNear(lat,lon,maxM){const ks=new Set();for(const a of [-.02,.02])for(const b of [-.02,.02])ks.add(Math.floor(lat+a)+'_'+Math.floor(lon+b));
  const ts=await Promise.all([...ks].map(k=>{const [a,b]=k.split('_');return wqHrTile(+a,+b)}));const out=[];
  for(const t of ts)for(const r of (t&&t.r)||[]){const f=r[5];let best=1e9,bi=0;for(let i=0;i<f.length-2;i+=2){const d=segDist([lat,lon],[f[i],f[i+1]],[f[i+2],f[i+3]]).d;if(d<best){best=d;bi=i}}
    if(f.length===2)best=mDist([lat,lon],[f[0],f[1]]);if(best<=maxM)out.push({id:r[0],q:r[2],ord:r[3],up:r[4],d:best,f,dir:f.length>=4?[f[bi+2]-f[bi],f[bi+3]-f[bi+1]]:null})}
  return out.sort((a,b)=>a.d-b.d)}
// ---- Nguồn thải tính sẵn: job 'Vùng nước ô nhiễm' (tools/pollution_zones_build.js, bản OSM Geofabrik) → app_data ps_<lat>_<lon> + ps_meta ----
async function wqAppData(key){const c=store.get(key);if(c&&c._at&&Date.now()-c._at<7*86400e3)return c;
  try{const r=await fetch(COMM.url+'/rest/v1/app_data?key=eq.'+key+'&select=data',{headers:{apikey:COMM.key}});if(!r.ok)return c||null;const j=await r.json();
    const d=j[0]?{...j[0].data,_at:Date.now()}:{_none:true,_at:Date.now()};try{store.set(key,d)}catch(e){}return d}catch(e){return c||null}}
// nguồn thải trong khung [s,w,n,e]; null = chưa có dữ liệu tính sẵn (dùng cách cũ: Overpass + ô bản đồ)
// null = chưa đủ dữ liệu tính sẵn cho vùng này (ô chưa quét) → nơi gọi tự hỏi Overpass
async function wqSources(s,w,n,e){const meta=await wqAppData('ps_meta');if(!meta||meta._none||meta.v!==2||!meta.done||!Array.isArray(meta.tiles))return null;
  const have=new Set(meta.tiles),keys=[];for(let a=Math.floor(s);a<=Math.floor(n);a++)for(let b=Math.floor(w);b<=Math.floor(e);b++){const k=`ps_${a}_${b}`;if(!meta.done[k])return null;if(have.has(k))keys.push(k)}
  const ts=await Promise.all(keys.map(wqAppData));if(ts.some(t=>!t))return null;const K={i:'industrial',l:'landfill',w:'wwtp',o:'outfall'};
  const IC={industrial:['🏭','Khu/cụm công nghiệp',3],landfill:['🗑️','Bãi rác / xử lý rác',3],outfall:['🚰','Điểm xả nước thải',3],wwtp:['💧','Nhà máy xử lý nước thải (điểm xả đã xử lý)',1]};
  const out=[];for(const t of ts)for(const x of t.s||[]){const [k,name,la,lo,ha,f]=x;if(la<s||la>n||lo<w||lo>e)continue;const kind=K[k];const pts=[];for(let i=0;i<(f||[]).length;i+=2)pts.push([f[i],f[i+1]]);
    out.push({kind,ha,c:[la,lo],pts:pts.length?pts:undefined,ic:IC[kind][0],n:(name?name+' – ':'')+IC[kind][1],w:IC[kind][2],pre:true})}
  return out}

// ---- GHÉP con sông OSM với đoạn HydroRIVERS (conflation) ----
// Cách làm chuẩn khi gắn điểm vào mạng sông (ECMWF/GloFAS station mapping; Burek & Smilovic – điểm trùng khớp không gian + diện tích lưu vực;
// GRASS r.stream.snap): KHÔNG chọn đoạn gần nhất hay Q lớn nhất trong bán kính – chọn đoạn CHẠY DỌC đúng con sông.
// Trước 24/11/2026 lấy Q lớn nhất trong 1,5 km → sông nhánh / kênh cạnh sông lớn nhận Q sông lớn (sông Cần Thơ 8.165 m³/s của sông Hậu,
// kênh Thị Nghè 82 m³/s của sông Sài Gòn) → luôn "Thấp"; còn lấy gần nhất thì bắt nhầm nhánh nhỏ (sông Lòng Tàu 3,2 thay vì 1.260).
// cands: [{q, up (km² lưu vực), d0 (m từ điểm bấm), near(lat,lon) → {d (m), dir:[dlat,dlon]}}]
// samples: [{p:[lat,lon], dir:[dlat,dlon]|null}] dọc CHÍNH con sông OSM (cùng tên, ±1,5 km, gồm điểm bấm) → {q, up, overlap, align, d0} hoặc null.
// Nhận 1 đoạn khi ≥ 60% điểm mẫu nằm trong ngưỡng lệch VÀ cùng hướng (|cos| trung bình ≥ 0,5 – sông khớp đúng 0,9; uốn khúc mạnh ~0,55 (Sài Gòn – Hoà Phú); nhánh cắt ngang ở ngã ba 0,1–0,3).
// Ngưỡng lệch theo cỡ lưu vực: lưới HydroRIVERS 15″ ≈ 460 m + sông lớn rộng hơn, đường đã giản lược (đo 24/11/2026: dòng chính sông Nhà Bè
// lệch đường tim OSM ~780 m, sông Sài Gòn ở Hoà Phú ~835 m) → 450 + 120·log10(lưu vực km²), tối đa 900 m.
// Nhiều đoạn cùng đạt → DÒNG CHÍNH (lưu vực lớn nhất – Burek & Smilovic ưu tiên UPA lớn hơn khi ngang điểm), ngang nhau (±5%) → gần hơn.
const WQ_CONF={minOv:.6,minAl:.5,minS:2,tol:up=>Math.min(900,450+120*Math.log10(Math.max(1,up||1)))};
function wqConflate(cands,samples){if(!cands||!cands.length||!samples||samples.length<WQ_CONF.minS)return null;let best=null;
  // các đoạn NỐI TIẾP của cùng 1 dòng (Q và lưu vực chênh ≤ 25%) mỗi đoạn chỉ phủ 1 phần chiều dài mẫu → gộp thành 1 đường rồi mới chấm
  const sim=(a,b)=>Math.max(a,b)<=1.25*Math.min(a,b),G=[];
  for(const c of [...cands].sort((x,y)=>x.d0-y.d0)){const g=G.find(g=>sim(g[0].q,c.q)&&sim(g[0].up||1,c.up||1));if(g)g.push(c);else G.push([c])}
  // chấm CẢ từng đoạn riêng lẻ lẫn nhóm: gộp 2 đoạn song song lệch hướng làm độ thẳng hướng của nhóm tụt dưới ngưỡng → loại mất
  // đoạn chính (sông Cần Giuộc: 10,48 m³/s đạt riêng 0,62/0,58 nhưng nhóm với 9,37 bị loại → nhận nhánh nhỏ 0,75; sửa 25/11/2026)
  cands=[...cands,...G.filter(g=>g.length>1).map(g=>({q:g[0].q,up:g[0].up,d0:g[0].d0,near:(la,lo)=>{let b=null;for(const c of g){const r=c.near(la,lo);if(!b||r.d<b.d)b=r}return b}}))];
  for(const c of cands){const tol=WQ_CONF.tol(c.up);let k=0,cs=0,nc=0;
    for(const s of samples){const r=c.near(s.p[0],s.p[1]);if(r.d>tol)continue;k++;
      if(s.dir&&r.dir){const n=Math.hypot(...s.dir)*Math.hypot(...r.dir);if(n>0){cs+=Math.abs(s.dir[0]*r.dir[0]+s.dir[1]*r.dir[1])/n;nc++}}}
    const ov=k/samples.length,al=nc?cs/nc:1;if(ov<WQ_CONF.minOv||al<WQ_CONF.minAl)continue;
    const o={q:c.q,up:c.up||0,overlap:ov,align:al,d0:c.d0};
    if(!best||o.up>best.up*1.05||(o.up>=best.up/1.05&&o.d0<best.d0))best=o}
  return best}
// điểm gần nhất trên đường gấp khúc phẳng [lat,lon,lat,lon,…] → {d (m), dir hướng đoạn đó}
function wqPolyNear(f,lat,lon){if(!f||f.length<2)return{d:1e9,dir:null};if(f.length===2)return{d:mDist([lat,lon],[f[0],f[1]]),dir:null};let b=1e9,bi=0;
  for(let i=0;i<f.length-2;i+=2){const d=segDist([lat,lon],[f[i],f[i+1]],[f[i+2],f[i+3]]).d;if(d<b){b=d;bi=i}}return{d:b,dir:[f[bi+2]-f[bi],f[bi+3]-f[bi+1]]}}
// chọn ban đầu khi CHƯA có điểm mẫu dọc sông: đoạn trong ngưỡng lệch, cùng hướng đoạn OSM; nhiều đoạn → lưu vực lớn nhất
function wqPickNear(hr,seg){const a=seg&&seg.B?[seg.B[0]-seg.A[0],seg.B[1]-seg.A[1]]:null;
  const al=x=>{if(!a||!x.dir)return 0;const n=Math.hypot(...a)*Math.hypot(...x.dir);return n>0?Math.abs(a[0]*x.dir[0]+a[1]*x.dir[1])/n:0};
  const ok=x=>!a||!x.dir||al(x)>=WQ_CONF.minAl,big=(p,q)=>(q.up||0)-(p.up||0);
  // trong ngưỡng lệch → chắc; không có → TẠM lấy dòng chính trong 1,5 km (sông rộng: đường HydroRIVERS có thể lệch ~1 km) – wqFlowAlong
  // ghép bằng mẫu dọc sông sẽ quyết định cuối: không khớp đoạn nào thì bỏ Q tạm (và GloFAS) về ước lượng theo loại
  return (hr||[]).filter(x=>x.d<=WQ_CONF.tol(x.up)&&ok(x)).sort(big)[0]||(hr||[]).filter(ok).sort(big)[0]||null}

// lưu lượng tại chỗ câu + nguồn số liệu; seg = đoạn OSM tại chỗ câu (để kiểm tra hướng chảy)
async function wqFlow(lat,lon,tags,seg){const c=wqCls(tags),isRiver=c===WQM.CLS.river;const w=wqWw(tags);
  const [g,hr]=await Promise.all([isRiver?wqTimeout(wqGlofas(lat,lon),4000):null,wqTimeout(wqHrNear(lat,lon,isRiver?1500:400),4000)]);
  const pick=isRiver?wqPickNear(hr,seg):null;const hrQ=hr&&hr.length?(isRiver?(pick?pick.q:null):hr[0].q):null;
  let Q=c.Q,src='ước lượng theo loại '+c.n;
  // GloFAS lưới 5 km: lưu vực nhỏ / gần ngã ba hay bắt nhầm sông lớn (ECMWF) → chỉ dùng khi khớp đoạn HydroRIVERS đã ghép (lệch ≤ 2 lần)
  if(isRiver){if(g!=null&&g>0&&hrQ!=null&&g>=hrQ*0.5&&g<=hrQ*2){Q=g;src='GloFAS hôm nay (mô hình thuỷ văn toàn cầu, lưới 5 km)'}
    else if(hrQ!=null&&hrQ>0){Q=hrQ;src='HydroRIVERS – lưu lượng trung bình nhiều năm'}}
  else if(hrQ!=null&&hrQ>0){Q=Math.min(WQM.QMAX[w]||10,hrQ);src='HydroRIVERS – đoạn gần nhất (trung bình nhiều năm)'}
  const qmin=WQM.QMIN[isRiver?'river':w]||0.2;if(Q<qmin){Q=qmin;src+=' (nâng lên mức tối thiểu cho loại '+c.n+')'}
  // hướng chảy: HydroRIVERS vẽ theo chiều nước chảy; OSM ngược chiều rõ rệt → nghi ngờ hướng, xét cả 2 phía
  let dirDoubt=false;if(seg&&hr&&hr.length&&hr[0].dir&&hr[0].d<300){const a=seg.B?[seg.B[0]-seg.A[0],seg.B[1]-seg.A[1]]:null;
    if(a){const dot=a[0]*hr[0].dir[0]+a[1]*hr[0].dir[1],n=Math.hypot(...a)*Math.hypot(...hr[0].dir);if(n>0&&dot/n<-0.5)dirDoubt=true}}
  return{Q,src,glofas:g,hrQ,dirDoubt,hr:isRiver?hr:null}}

// loại đường thuỷ hiệu dụng: OSM hay gắn kênh / rạch đô thị là waterway=river (Kênh Nhiêu Lộc, Kênh Thị Nghè…) → bị xét như sông:
// tra HydroRIVERS 1,5 km lấy Q LỚN NHẤT, GloFAS lưới 5 km, Q lớn nhất dọc cùng tên → bắt trúng sông Sài Gòn cạnh đó (Q 40–80 m³/s thay vì ~2),
// nước thải bị pha loãng hàng chục lần, kênh ô nhiễm nặng ra "Thấp". Tên nói rõ là kênh / rạch thì tin tên.
function wqWw(tags){const w=(tags&&tags.waterway)||'';if(w!=='river')return w;const n=((tags&&tags.name)||'').trim().toLowerCase();
  return /^(kênh|kinh)\s|^k\.\s?\S/.test(n)?'canal':/^rạch\s|^r\.\s?\S/.test(n)?'tidal_channel':w}   // cả viết tắt "K.", "R." (R.Bà Cua)
function wqCls(tags){const w=wqWw(tags);if(WQM.CLS[w])return WQM.CLS[w];
  const n=((tags&&tags.name)||'').toLowerCase();if(/^sông/.test(n))return WQM.CLS.river;if(/^(kênh|kinh)/.test(n))return WQM.CLS.canal;if(/^rạch/.test(n))return WQM.CLS.stream;
  if(tags&&(tags.water==='river'))return WQM.CLS.river;if(tags&&tags.water==='canal')return WQM.CLS.canal;return WQM.CLS.stream}

// diện tích vòng (ha) – nguồn càng rộng tải lượng càng lớn
function wqAreaHa(rings){let s=0;for(const r of rings||[]){if(!r||r.length<3)continue;const la0=r[0][0]*Math.PI/180,kx=111320*Math.cos(la0),ky=110540;let a=0;
  for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][1]*kx)*(r[i][0]*ky)-(r[i][1]*kx)*(r[j][0]*ky);s+=Math.abs(a)/2}return s/1e4}

// tải lượng tương đối theo loại nguồn: Ld = nhóm phân huỷ được, Lp = nhóm bền (đơn vị chỉ số, cùng thang cho mọi nguồn)
function wqLoad(s,now){now=now||Date.now();
  if(s.kind==='industrial'){const ha=Math.max(2,Math.min(800,s.ha||20));const trt=0.5; // KCN thường có trạm xử lý nhưng không rõ hiệu quả
    return{Ld:0.5*ha*trt,Lp:0.3*ha*trt}}
  // khu dân cư: nước thải sinh hoạt phần lớn chưa xử lý (đô thị VN xử lý được một phần nhỏ) – hữu cơ, vi sinh; ít chất bền
  if(s.kind==='residential'){const ha=Math.max(1,Math.min(1500,s.ha||10));return{Ld:WQM.RES_D*ha,Lp:WQM.RES_P*ha}}
  if(s.kind==='landfill')return{Ld:15,Lp:15};
  if(s.kind==='outfall')return{Ld:10,Lp:4};
  if(s.kind==='wwtp')return{Ld:4,Lp:1};
  if(s.kind==='news'){const k=(s.ev&&s.ev.kind||[]).join(' ');const S=/xả thải|nước đen/.test(k)?30:/cá chết/.test(k)?20:10;
    const age=Math.max(0,(now-Date.parse(s.ev&&s.ev.date||0))/86400e3);   // tin là 1 đợt xả: giảm theo số ngày đã qua
    return{Ld:S*Math.exp(-age/45),Lp:S*0.4*Math.exp(-age/365)}}
  return{Ld:5,Lp:2}}

// suy giảm từ nguồn tới chỗ câu cho 1 nhóm chất (k): side 'up' = nguồn ở thượng nguồn, 'down' = hạ nguồn
function wqAtten(k,x,t,side,tidal,c){
  if(!tidal){if(side!=='up')return 0;return Math.exp(-k*t)}
  const U=c.Ur,E=c.E,m=Math.sqrt(1+4*k*E/(U*U));
  if(side==='up')return Math.exp(U/(2*E)*(1-m)*x)/m;          // xuôi theo dòng trôi ròng
  return Math.exp(-U/(2*E)*(1+m)*x)/m}                        // triều đẩy ngược lên

// Đánh giá tại chỗ câu: fa = kết quả flowAnalysis (nguồn đã có along, t, side), cls = loại đường nước tại chỗ câu
function wqAssess(fa,tidal,P,tags){
  const c=wqCls(tags);let Q=c.Q,qsrc='ước lượng theo loại '+c.n;
  if(fa.flow&&fa.flow.Q>0){Q=fa.flow.Q;qsrc=fa.flow.src}
  if(fa.flow&&fa.flow.dirDoubt)tidal=true;   // hướng chảy không chắc → xét nguồn ở cả 2 phía (như vùng triều)
  const now=Date.now();let Id=0,Ip=0;const parts=[];
  const all=[...(fa.here||[]).map(s=>({...s,side:'up',along:0,t:0,here:true})),...fa.found];
  for(const s of all){const L=wqLoad(s,now);const x=s.along||0,t=s.t!=null?s.t:x/c.u;
    const nf=1+2*Math.exp(-x/c.Lm);                                  // vùng gần: chưa trộn đều bề ngang
    const ad=wqAtten(WQM.K_DEG,x,t,s.side,tidal,c),ap=wqAtten(WQM.K_PER,x,t,s.side,tidal,c);
    const d=L.Ld/Q*ad*nf,p=L.Lp/Q*ap*nf;if(d+p<=1e-6)continue;Id+=d;Ip+=p;
    parts.push({s,d,p,hours:t/3600})}
  const tot=Id+Ip||1;parts.forEach(x=>x.share=(x.d+x.p)/tot);parts.sort((a,b)=>(b.d+b.p)-(a.d+a.p));
  const T=WQM.T;const lvl=Id>=T.degHigh||Ip>=T.perHigh?2:Id>=T.degMid||Ip>=T.perMid?1:0;
  return{Id,Ip,lvl,Q,qsrc,cls:c.n,parts,label:['Thấp','Trung bình','Cao'][lvl],color:['#4FE3C1','#FFC36B','#E5534B'][lvl]}}

// mô tả 1 nguồn cho người đọc: khoảng cách, thời gian nước chảy, phần đóng góp
function wqPartText(x){const s=x.s;const km=s.along<1000?Math.round(s.along/10)*10+' m':(s.along/1000).toFixed(1).replace('.',',')+' km';
  const dir=s.here?'ngay trên đoạn này':s.side==='up'?`cách ${km} ngược dòng`:`cách ${km} xuôi dòng (triều đẩy lên)`;
  const h=x.hours;const tt=s.side==='up'&&!s.here&&h>0?` · nước chảy ~${h<1?Math.max(1,Math.round(h*60))+' phút':h<48?Math.round(h)+' giờ':Math.round(h/24)+' ngày'}`:'';
  return{dir,tt,pct:Math.round(x.share*100)}}
