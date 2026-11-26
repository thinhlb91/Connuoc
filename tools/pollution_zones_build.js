#!/usr/bin/env node
// ================= VÙNG NƯỚC Ô NHIỄM TÍNH SẴN (máy chủ) =================
// Thay cho việc app tự lần dòng chảy 15 km + chấm mô hình mỗi lần chạm vào kênh rạch (chậm 2–6 s, tốn mạng):
// job này tính MỘT LẦN cho cả Việt Nam rồi ghi vào CSDL, app chỉ đọc ô dữ liệu gần chỗ chạm (vài chục KB, < 0,5 s).
//
// Dữ liệu vào (chuẩn bị bằng tools/pollution_zones_prep.sh từ bản OSM Việt Nam của Geofabrik):
//   1) <ways.opl>   – mọi sông/kênh/rạch/suối/mương OSM, có toạ độ nút (osmium … locations_on_ways) → mạng lưới theo ĐÚNG nút OSM
//   2) <src.geojsonseq> – khu công nghiệp, bãi rác, nhà máy XLNT, điểm xả, khu dân cư (osmium export)
//   3) CSDL: tin ô nhiễm (pollution_news, 2 năm) + lưu lượng HydroRIVERS (app_data hr_<lat>_<lon>)
// Mô hình: ĐÚNG mã src/wqmodel.js của app (nạp bằng vm) – tải lượng wqLoad, suy giảm wqAtten, loại sông wqCls, ngưỡng WQM.T.
// Cách tính (ngược với app nhưng cho cùng kết quả): app đi từ chỗ câu NGƯỢC dòng tìm nguồn; ở đây đi từ mỗi NGUỒN XUÔI dòng
// ≤ 15 km (Dijkstra trên mạng lưới), cộng phần đóng góp vào mọi điểm tính (cách nhau ≤ 200 m dọc mỗi đoạn kênh);
// vùng triều thêm chiều ngược lại ≤ 8 km (triều đẩy lên). Sau đó chia cho lưu lượng tại chỗ (HydroRIVERS / theo loại kênh).
//
// Kết quả: app_data pz_<i>_<j> (ô 0,25°: i=floor(lat·4), j=floor(lon·4)) – chỉ đoạn có mức Trung bình/Cao;
//          app_data pz_meta – danh sách ô, thời điểm tính. Kèm nguồn thải ps_<lat>_<lon> + ps_meta cho app (xem psRows).
//          Ô nằm trong bbox mà không có trong tiles = không có đoạn ô nhiễm.
//   pz_<i>_<j> = {v:1, updated, src:[[loại i|l|w|o|r|n, tên, lat, lon, {ha}|{id,date,kinds,url}]],
//                 z:[[mức 1|2, Id, Ip (đã chia Q), Q m³/s, mã nguồn Q, vùng triều 0|1, tên, waterway, hình (số nguyên 1e-5°, chênh lệch),
//                     [[chỉ số src, cách m, 0 ngược dòng|1 xuôi dòng (triều)|2 chính đoạn này, % đóng góp, giờ nước chảy]]]]}
// Chạy: node tools/pollution_zones_build.js /tmp/pz/ways.opl /tmp/pz/src.geojsonseq
//   SUPABASE_SERVICE_ROLE_KEY=… → ghi CSDL; không có khoá → chỉ ghi data/pz/ để xem thử.
//   PZ_NEWS_FILE=<json>, PZ_HR_DIR=<thư mục hr_*.json>: dùng tệp thay cho CSDL (test). PZ_NOW=<ISO>: cố định "hôm nay" (test).
const fs=require('fs'),path=require('path'),readline=require('readline'),vm=require('vm');
const ROOT=path.join(__dirname,'..');
const BASE=require('../server/config').load().db,KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
const PUB=require('../server/config').load().key;   // đọc công khai (tin ô nhiễm, HydroRIVERS) khi không có khoá ghi
const OUT=process.env.PZ_OUT||path.join(ROOT,'data','pz');
const NOW=process.env.PZ_NOW?Date.parse(process.env.PZ_NOW):Date.now();
const P={UP:15000,DOWN:8000,NEAR:300,STEP:200,TQ:4,BBOX:[8,102,24,110]};   // cùng tham số FLOW của app (src/flow.js)
const SRC_TXT='Con Nước – mô hình lan truyền ô nhiễm theo dòng chảy (OSM ODbL, HydroRIVERS, tin báo chí), tính sẵn';
const t0=Date.now(),log=(...a)=>console.log(`[${((Date.now()-t0)/1000).toFixed(0)}s]`,...a);

// ---------- mô hình dùng chung với app ----------
function loadModel(){const code=fs.readFileSync(path.join(ROOT,'src','wqmodel.js'),'utf8');
  const ctx=vm.createContext({console,store:{get:()=>null,set(){}},COMM:{}});vm.runInContext(code+'\n;this.__M={WQM,wqLoad,wqAtten,wqCls,wqWw,wqConflate,WQ_CONF,wqTidalExcluded,wqIsPowerPlant};',ctx);return ctx.__M}
const M=loadModel();const {WQM,wqLoad,wqAtten,wqCls,wqWw,wqConflate,WQ_CONF}=M;
const KTTV_TIDE=vm.runInNewContext(fs.readFileSync(path.join(ROOT,'refdata','vnsrc.js'),'utf8').match(/const KTTV_TIDE=(\[[\s\S]*?\]\]);/)[1]);
const CL=['river','canal','tidal_channel','stream','drain','ditch'],CLI=Object.fromEntries(CL.map((c,i)=>[c,i]));
const CLO=CL.map(w=>wqCls({waterway:w}));   // tham số Q, u, Ur, E, Lm theo loại
function dist(a,b,c,d){const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
// vùng chịu triều – như tidalAt() của app
const tidalAt=(lat,lon,ww)=>ww==='tidal_channel'||(!M.wqTidalExcluded(lat,lon,{})&&((lat>8.4&&lat<11.3&&lon>104.3&&lon<107.2)||KTTV_TIDE.some(s=>dist(lat,lon,s[1],s[2])<=40)));   // M3: trên đập hồ chứa không có triều
// khoảng cách điểm–đoạn (m), mặt phẳng địa phương – như segDist() của app
function segDist(pl,po,al,ao,bl,bo){const k=Math.cos(pl*Math.PI/180)*111320,m=110540;const ax=(ao-po)*k,ay=(al-pl)*m,bx=(bo-po)*k,by=(bl-pl)*m;
  const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=t<0?0:t>1?1:t;const x=ax+t*dx,y=ay+t*dy;return[Math.hypot(x,y),t]}
const mLen=(al,ao,bl,bo)=>{const k=Math.cos(al*Math.PI/180)*111320;return Math.hypot((bo-ao)*k,(bl-al)*110540)};

// ---------- mảng tăng dần (typed) ----------
class Grow{constructor(T,n=1<<16){this.T=T;this.a=new T(n);this.n=0}push(v){if(this.n===this.a.length){const b=new this.T(this.a.length*2);b.set(this.a);this.a=b}this.a[this.n++]=v;return this.n-1}done(){return this.a.subarray(0,this.n)}}
// hàng đợi ưu tiên (heap) mảng song song
class Heap{constructor(){this.v=new Grow(Int32Array);this.d=new Grow(Float64Array);this.t=new Grow(Float64Array)}get size(){return this.v.n}
  push(v,d,t){let i=this.v.push(v);this.d.push(d);this.t.push(t);const V=this.v.a,D=this.d.a,T=this.t.a;
    while(i>0){const p=(i-1)>>1;if(D[p]<=D[i])break;[V[p],V[i]]=[V[i],V[p]];[D[p],D[i]]=[D[i],D[p]];[T[p],T[i]]=[T[i],T[p]];i=p}}
  pop(o){const V=this.v.a,D=this.d.a,T=this.t.a;o[0]=V[0];o[1]=D[0];o[2]=T[0];const n=--this.v.n;this.d.n--;this.t.n--;
    if(n){V[0]=V[n];D[0]=D[n];T[0]=T[n];let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<n&&D[l]<D[m])m=l;if(r<n&&D[r]<D[m])m=r;if(m===i)break;
      [V[m],V[i]]=[V[i],V[m]];[D[m],D[i]]=[D[i],D[m]];[T[m],T[i]]=[T[i],T[m]];i=m}}}}

// ---------- 1) mạng lưới sông kênh từ OPL ----------
const unesc=s=>s.replace(/%([0-9a-fA-F]+)%/g,(_,h)=>String.fromCodePoint(parseInt(h,16)));
function tagsOf(s){const o={};if(!s)return o;for(const kv of s.split(',')){const i=kv.indexOf('=');if(i>0)o[unesc(kv.slice(0,i))]=unesc(kv.slice(i+1))}return o}
async function readWays(file){
  const id2v=new Map(),vLat=new Grow(Float64Array),vLon=new Grow(Float64Array),vCnt=new Grow(Uint8Array);const ways=[];
  const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
  for await(const line of rl){if(line[0]!=='w')continue;let T='',N='';for(const tok of line.split(' ')){if(tok[0]==='T')T=tok.slice(1);else if(tok[0]==='N')N=tok.slice(1)}
    const tg=tagsOf(T);const c=CLI[wqWw(tg)];if(c==null||!N)continue;   // kênh gắn nhầm river → kênh (wqWw)
    const refs=N.split(','),vs=[];let bad=false;
    for(const r of refs){const x=r.indexOf('x'),y=r.indexOf('y');const id=+r.slice(1,x),lo=parseFloat(r.slice(x+1,y)),la=parseFloat(r.slice(y+1));
      if(!isFinite(la)||!isFinite(lo)){bad=true;break}
      let v=id2v.get(id);if(v==null){v=vLat.push(la);vLon.push(lo);vCnt.push(0);id2v.set(id,v)}vs.push(v)}
    if(bad||vs.length<2)continue;
    const C=vCnt.a;C[vs[0]]=Math.min(250,C[vs[0]]+2);C[vs[vs.length-1]]=Math.min(250,C[vs[vs.length-1]]+2);for(let i=1;i<vs.length-1;i++)C[vs[i]]=Math.min(250,C[vs[i]]+1);
    ways.push({c,name:tg.name||'',v:Int32Array.from(vs)})}
  return{ways,lat:vLat.done(),lon:vLon.done(),cnt:vCnt.done(),V:vLat.n}}

// đoạn (chain) = phần của 1 way giữa 2 nút "chốt" (đầu/cuối way hoặc nút chung nhiều way) – Dijkstra chạy trên nút chốt
function buildChains(G){const {ways,lat,lon,cnt}=G;const ch=[];
  for(let w=0;w<ways.length;w++){const v=ways[w].v;let s=0;for(let i=1;i<v.length;i++)if(i===v.length-1||cnt[v[i]]>=2){if(i>s)ch.push({w,v:v.subarray(s,i+1)});s=i}}
  const C=ch.length,A=new Int32Array(C),B=new Int32Array(C),LEN=new Float64Array(C),CLS=new Uint8Array(C),cum=new Array(C),R0=new Int32Array(C),RN=new Int32Array(C);
  let R=0;for(let c=0;c<C;c++){const v=ch[c].v,cm=new Float64Array(v.length);for(let i=1;i<v.length;i++)cm[i]=cm[i-1]+mLen(lat[v[i-1]],lon[v[i-1]],lat[v[i]],lon[v[i]]);
    cum[c]=cm;A[c]=v[0];B[c]=v[v.length-1];LEN[c]=cm[v.length-1];CLS[c]=ways[ch[c].w].c;R0[c]=R;RN[c]=Math.max(1,Math.ceil(LEN[c]/P.STEP));R+=RN[c]}
  // danh sách kề (liên kết đơn): out[a] → các đoạn bắt đầu ở a; inn[b] → các đoạn kết thúc ở b
  const oH=new Int32Array(G.V).fill(-1),oN=new Int32Array(C),iH=new Int32Array(G.V).fill(-1),iN=new Int32Array(C);
  for(let c=0;c<C;c++){oN[c]=oH[A[c]];oH[A[c]]=c;iN[c]=iH[B[c]];iH[B[c]]=c}
  // điểm tính: giữa mỗi khúc ≤ 200 m dọc đoạn
  const rLat=new Float64Array(R),rLon=new Float64Array(R),rOff=new Float64Array(R),rCh=new Int32Array(R),rTid=new Uint8Array(R);
  for(let c=0;c<C;c++){const v=ch[c].v,cm=cum[c],n=RN[c];let j=0;for(let k=0;k<n;k++){const o=(k+.5)*LEN[c]/n;while(j<v.length-2&&cm[j+1]<o)j++;
    const f=cm[j+1]>cm[j]?(o-cm[j])/(cm[j+1]-cm[j]):0,r=R0[c]+k;rLat[r]=lat[v[j]]+(lat[v[j+1]]-lat[v[j]])*f;rLon[r]=lon[v[j]]+(lon[v[j+1]]-lon[v[j]])*f;rOff[r]=o;rCh[r]=c;
    rTid[r]=tidalAt(rLat[r],rLon[r],CL[CLS[c]])?1:0}}
  return{ch,C,A,B,LEN,CLS,cum,R0,RN,R,oH,oN,iH,iN,rLat,rLon,rOff,rCh,rTid}}

// lưới chỉ mục không gian cho từng khúc thẳng (ô 0,003° ≈ 330 m ≥ bán kính 300 m → chỉ cần 3×3 ô)
const GS=0.003,gk=(a,b)=>a*40000+b;
function segIndex(G,N){const M=new Map();const sc=new Grow(Int32Array),si=new Grow(Int32Array);
  for(let c=0;c<N.C;c++){const v=N.ch[c].v;for(let i=0;i<v.length-1;i++){const id=sc.push(c);si.push(i);
    const a0=Math.floor(Math.min(G.lat[v[i]],G.lat[v[i+1]])/GS),a1=Math.floor(Math.max(G.lat[v[i]],G.lat[v[i+1]])/GS),b0=Math.floor(Math.min(G.lon[v[i]],G.lon[v[i+1]])/GS),b1=Math.floor(Math.max(G.lon[v[i]],G.lon[v[i+1]])/GS);
    for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++){const k=gk(a,b);const L=M.get(k);if(L)L.push(id);else M.set(k,[id])}}}
  return{M,sc:sc.done(),si:si.done()}}

// ---------- 2) nguồn ô nhiễm ----------
const areaHa=r=>{if(r.length<3)return 0;const la0=r[0][0]*Math.PI/180,kx=111320*Math.cos(la0),ky=110540;let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][1]*kx)*(r[i][0]*ky)-(r[i][1]*kx)*(r[j][0]*ky);return Math.abs(a)/2/1e4};
const thin=(r,n=24)=>{if(r.length<=n)return r;const st=r.length/n;return Array.from({length:n},(_,i)=>r[Math.floor(i*st)])};
// khu công nghiệp ≥ 0,5 ha, bãi rác, XLNT, điểm xả (cũng ghi ra ps_* cho app) + khu dân cư
const kindOf=t=>t.landuse==='industrial'?'industrial':t.landuse==='landfill'||t.amenity==='waste_disposal'?'landfill':t.man_made==='wastewater_plant'?'wwtp':t.man_made==='outfall'?'outfall':t.landuse==='residential'?'residential':null;
const KC={industrial:'i',landfill:'l',wwtp:'w',outfall:'o',residential:'r',news:'n'};
async function readSources(file){const out=[];const rl=readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity});
  for await(let line of rl){line=line.replace(/^\x1e/,'').trim();if(!line)continue;let f;try{f=JSON.parse(line)}catch(e){continue}
    const t=f.properties||{},kind=kindOf(t),g=f.geometry;if(!kind||!g)continue;let c=null,rings=[];
    if(g.type==='Point')c=[g.coordinates[1],g.coordinates[0]];
    else if(g.type==='Polygon')rings=[g.coordinates[0]];else if(g.type==='MultiPolygon')rings=g.coordinates.map(p=>p[0]);else continue;
    rings=rings.map(r=>r.map(p=>[p[1],p[0]]));const all=rings.flat();
    if(all.length)c=[all.reduce((a,p)=>a+p[0],0)/all.length,all.reduce((a,p)=>a+p[1],0)/all.length];if(!c)continue;
    const ha=rings.reduce((a,r)=>a+areaHa(r),0);if(kind==='industrial'&&ha<0.5)continue;
    if(kind==='industrial'&&M.wqIsPowerPlant(t.name,t))continue;   // M3: nhà máy thuỷ điện không phải nguồn nước thải   // xưởng lẻ rất nhỏ: bỏ (như job nguồn thải)
    out.push({kind,name:t.name||'',c,ha:Math.round(ha*10)/10,pts:all.length?thin(all):[c]})}
  // như app (flowAnalysis): khu dân cư có tâm cách khu đã tính < 300 m thì bỏ (tránh đếm trùng) – ở đây ưu tiên khu lớn hơn
  const res=out.filter(s=>s.kind==='residential').sort((a,b)=>b.ha-a.ha),keep=[],RG=new Map(),rk=(a,b)=>a*40000+b;
  for(const s of res){const a0=Math.floor(s.c[0]/GS),b0=Math.floor(s.c[1]/GS);let dup=false;
    for(let a=a0-1;a<=a0+1&&!dup;a++)for(let b=b0-1;b<=b0+1&&!dup;b++)for(const o of RG.get(rk(a,b))||[])if(mLen(o[0],o[1],s.c[0],s.c[1])<300){dup=true;break}
    if(dup)continue;keep.push(s);const k=rk(a0,b0);(RG.get(k)||RG.set(k,[]).get(k)).push(s.c)}
  return[...out.filter(s=>s.kind!=='residential'),...keep]}
// ---------- dữ liệu CSDL ----------
const HDR=()=>{const k=KEY||PUB;const h={apikey:k,'Content-Type':'application/json','User-Agent':'connuoc-pollution-zones/1.0 (GitHub Actions)'};if(!k.startsWith('sb_'))h.Authorization='Bearer '+k;return h};
async function api(p,opt={}){for(let i=0;i<4;i++){try{const r=await fetch(BASE+'/rest/v1/'+p,{...opt,headers:{...HDR(),...(opt.headers||{})}});
    if(r.ok)return r.status===204?null:await r.json().catch(()=>null);const tx=(await r.text()).slice(0,300);if(r.status<500)throw new Error(`${r.status} ${tx}`);log('  CSDL',r.status,tx)}
  catch(e){if(/^\d{3} /.test(e.message))throw e;log('  CSDL lỗi',e.message)}await new Promise(r=>setTimeout(r,3000*(i+1)))}throw new Error('CSDL không trả lời: '+p.split('?')[0])}
async function loadNews(){let ev;
  if(process.env.PZ_NEWS_FILE)ev=JSON.parse(fs.readFileSync(process.env.PZ_NEWS_FILE,'utf8')).events||[];
  else{const rows=await api('pollution_news?select=id,kinds,date,title,url,lat,lon,geom&order=date.desc&limit=5000');
    ev=rows.map(r=>({id:r.id,kind:r.kinds||[],date:r.date,title:r.title,url:r.url,place:r.lat!=null?{lat:r.lat,lon:r.lon}:null,geom:r.geom||null}))}
  const cut=NOW-730*864e5;
  return ev.filter(e=>e.place&&Date.parse(e.date)>=cut).map(e=>({kind:'news',ev:{kind:e.kind||[],date:e.date},id:e.id,title:e.title||'',url:e.url||'',
    c:[e.place.lat,e.place.lon],pts:e.geom&&e.geom.length?thin(e.geom,48):[[e.place.lat,e.place.lon]],geom:!!(e.geom&&e.geom.length)}))}
async function loadHR(){const tiles=[];
  if(process.env.PZ_HR_DIR){for(const f of fs.readdirSync(process.env.PZ_HR_DIR))if(/^hr_.*\.json$/.test(f))tiles.push(JSON.parse(fs.readFileSync(path.join(process.env.PZ_HR_DIR,f),'utf8')))}
  else{const ks=(await api('app_data?select=key&key=like.hr_*')).map(x=>x.key);
    for(let i=0;i<ks.length;i+=8){const j=await api(`app_data?select=data&key=in.(${ks.slice(i,i+8).join(',')})`);for(const x of j)tiles.push(x.data)}}
  // chỉ mục ô 0,01° cho từng khúc HydroRIVERS
  const HG=0.01,M=new Map(),segs=[],reach=[];for(const t of tiles)for(const r of (t&&t.r)||[]){const f=r[5]||[],q=r[2];if(!(q>0))continue;const ri=reach.push({q,up:r[4]||0,s:[]})-1;
    const add=(a,b,c,d)=>{const id=segs.push([q,a,b,c,d,ri])-1;reach[ri].s.push(id);for(let x=Math.floor(Math.min(a,c)/HG);x<=Math.floor(Math.max(a,c)/HG);x++)for(let y=Math.floor(Math.min(b,d)/HG);y<=Math.floor(Math.max(b,d)/HG);y++){const k=x*20000+y;const L=M.get(k);if(L)L.push(id);else M.set(k,[id])}};
    if(f.length===2)add(f[0],f[1],f[0],f[1]);for(let i=0;i<f.length-2;i+=2)add(f[i],f[i+1],f[i+2],f[i+3])}
  // điểm gần nhất trên 1 đoạn HydroRIVERS → {d (m), dir}
  const rnear=(ri,lat,lon)=>{let b={d:1e9,dir:null};for(const id of reach[ri].s){const s=segs[id];const [d]=segDist(lat,lon,s[1],s[2],s[3],s[4]);if(d<b.d)b={d,dir:[s[3]-s[1],s[4]-s[2]]}}return b};
  return{n:segs.length,
    // các khúc trong bán kính: [d, q] (như cũ – kênh rạch dùng khúc gần nhất)
    near(lat,lon,maxM){return this.reaches(lat,lon,maxM).map(x=>[x.d0,x.q])},
    // các ĐOẠN (reach) trong bán kính – ứng viên cho wqConflate (giống wqHrNear của app)
    reaches(lat,lon,maxM){const r=Math.ceil(maxM/1000)+1,x0=Math.floor(lat/HG),y0=Math.floor(lon/HG);const best=new Map();
      for(let x=x0-r;x<=x0+r;x++)for(let y=y0-r;y<=y0+r;y++)for(const id of M.get(x*20000+y)||[]){const s=segs[id];const [d]=segDist(lat,lon,s[1],s[2],s[3],s[4]);
        if(d<=maxM&&(!best.has(s[5])||best.get(s[5])>d))best.set(s[5],d)}
      return [...best].map(([ri,d0])=>({q:reach[ri].q,up:reach[ri].up,d0,near:(la,lo)=>rnear(ri,la,lo)})).sort((a,b)=>a.d0-b.d0)}}}
// lưu lượng tại điểm tính – như wqFlow() của app (trừ GloFAS theo ngày: máy chủ dùng HydroRIVERS trung bình nhiều năm)
// mã nguồn Q: 0 ước lượng theo loại · 1 HydroRIVERS (sông) · 2 HydroRIVERS đoạn gần nhất (kênh rạch) · +8 nâng lên mức tối thiểu
function flowQ(HR,lat,lon,ci){const w=CL[ci],c=CLO[ci],isRiver=c===WQM.CLS.river;
  let hrQ=null;if(isRiver){const C=HR.reaches(lat,lon,1500),big=(a,b)=>b.up-a.up;   // trong ngưỡng lệch; không có → tạm dòng chính trong 1,5 km (qAlong quyết định cuối)
    const k=C.filter(x=>x.d0<=WQ_CONF.tol(x.up)).sort(big)[0]||C.sort(big)[0];hrQ=k?k.q:null}
  else{const hr=HR.near(lat,lon,400);hrQ=hr.length?hr[0][1]:null}let Q=c.Q,qs=0;
  if(isRiver){if(hrQ>0){Q=hrQ;qs=1}}else if(hrQ>0){Q=Math.min(WQM.QMAX[w]||10,hrQ);qs=2}
  const qmin=WQM.QMIN[isRiver?'river':w]||0.2;if(Q<qmin){Q=qmin;qs|=8}return[Q,qs]}

// ---------- 3) lan truyền từ mỗi nguồn ----------
const TOP=4;
function propagate(G,N,IX,srcs){const {lat,lon}=G,{A,B,LEN,CLS,cum,R0,RN,oH,oN,iH,iN,rLat,rLon,rOff,rTid}=N;
  const R=N.R,Id=new Float64Array(R),Ip=new Float64Array(R);
  const tS=new Int32Array(R*TOP).fill(-1),tV=new Float32Array(R*TOP),tX=new Float32Array(R*TOP),tT=new Float32Array(R*TOP),tSide=new Uint8Array(R*TOP),tD=new Float32Array(R*TOP),tP=new Float32Array(R*TOP);
  const dist=new Float64Array(G.V),stamp=new Int32Array(G.V).fill(-1);const H=new Heap(),o=[0,0,0];let st=0;
  const sp=ci=>CLO[ci].u;
  function add(r,s,L,x,t,side){const c=CLO[CLS[N.rCh[r]]],tid=!!rTid[r],sd=side===1?'down':'up';const nf=1+2*Math.exp(-x/c.Lm);
    const d=L.Ld*wqAtten(WQM.K_DEG,x,t,sd,tid,c)*nf,p=L.Lp*wqAtten(WQM.K_PER,x,t,sd,tid,c)*nf;if(!(d+p>0))return;Id[r]+=d;Ip[r]+=p;
    const v=d+p,b=r*TOP;let k=TOP-1;if(tS[b+k]>=0&&tV[b+k]>=v)return;
    while(k>0&&(tS[b+k-1]<0||tV[b+k-1]<v)){tS[b+k]=tS[b+k-1];tV[b+k]=tV[b+k-1];tX[b+k]=tX[b+k-1];tT[b+k]=tT[b+k-1];tSide[b+k]=tSide[b+k-1];tD[b+k]=tD[b+k-1];tP[b+k]=tP[b+k-1];k--}
    tS[b+k]=s;tV[b+k]=v;tX[b+k]=x;tT[b+k]=t;tSide[b+k]=side;tD[b+k]=d;tP[b+k]=p}
  // nguồn gắn vào đoạn nào: mọi khúc thẳng cách điểm nguồn (≤ 24 điểm viền / hình kênh của tin) ≤ 300 m
  function attach(s){const m=new Map();for(const [pl,po] of s.pts){const a0=Math.floor(pl/GS),b0=Math.floor(po/GS);
      for(let a=a0-1;a<=a0+1;a++)for(let b=b0-1;b<=b0+1;b++)for(const id of IX.M.get(gk(a,b))||[]){const c=IX.sc[id],i=IX.si[id],v=N.ch[c].v;
        const [d,t]=segDist(pl,po,lat[v[i]],lon[v[i]],lat[v[i+1]],lon[v[i+1]]);if(d>P.NEAR)continue;const off=cum[c][i]+t*(cum[c][i+1]-cum[c][i]);
        const L=m.get(c);if(L)L.push(off);else m.set(c,[off])}}
    for(const L of m.values())L.sort((x,y)=>x-y);return m}
  // điểm tính → khoảng cách nhỏ nhất từ nguồn đang xét (mảng + dấu lượt, không cấp phát lại mỗi nguồn)
  const mk=()=>({X:new Float64Array(R),T:new Float64Array(R),S:new Int32Array(R).fill(-1),L:new Grow(Int32Array,1<<12)});const UPB=mk(),DNB=mk();
  const cand=(M,r,x,t)=>{if(M.S[r]!==st){M.S[r]=st;M.X[r]=x;M.T[r]=t;M.L.push(r)}else if(x<M.X[r]){M.X[r]=x;M.T[r]=t}};
  let nAtt=0,nReach=0,tl=Date.now();
  for(let s=0;s<srcs.length;s++){const S=srcs[s];const L=wqLoad(S,NOW);if(!(L.Ld+L.Lp>0))continue;const m=attach(S);if(!m.size)continue;nAtt++;
    // a) XUÔI dòng ≤ 15 km: điểm tính nhận nguồn này ở THƯỢNG nguồn (side 'up')
    st++;const sUp=st;UPB.L.n=0;H.v.n=H.d.n=H.t.n=0;
    for(const [c,offs] of m){const u=sp(CLS[c]),len=LEN[c];let j=-1;
      for(let k=0;k<RN[c];k++){const ro=rOff[R0[c]+k];while(j+1<offs.length&&offs[j+1]<=ro)j++;if(j>=0){const x=ro-offs[j];if(x<=P.UP)cand(UPB,R0[c]+k,x,x/u)}}
      const d0=len-offs[offs.length-1],b=B[c];if(d0<=P.UP&&(stamp[b]!==st||d0<dist[b])){stamp[b]=st;dist[b]=d0;H.push(b,d0,d0/u)}}
    while(H.size){H.pop(o);const n=o[0],d=o[1],t=o[2];if(d>dist[n])continue;
      for(let c=oH[n];c>=0;c=oN[c]){const u=sp(CLS[c]);for(let k=0;k<RN[c];k++){const ro=rOff[R0[c]+k],x=d+ro;if(x>P.UP)break;cand(UPB,R0[c]+k,x,t+ro/u)}
        const nb=B[c],nd=d+LEN[c];if(nd<=P.UP&&(stamp[nb]!==st||nd<dist[nb])){stamp[nb]=st;dist[nb]=nd;H.push(nb,nd,t+LEN[c]/u)}}}
    // b) NGƯỢC dòng ≤ 8 km – chỉ có ý nghĩa ở vùng triều (triều đẩy nước bẩn lên); chỉ chạy khi nguồn ở gần vùng triều
    const [cl,co]=S.c;DNB.L.n=0;
    if(tidalAt(cl,co)||tidalAt(cl+.08,co+.08)||tidalAt(cl-.08,co-.08)||tidalAt(cl+.08,co-.08)||tidalAt(cl-.08,co+.08)){st++;H.v.n=H.d.n=H.t.n=0;
      for(const [c,offs] of m){let j=offs.length;for(let k=RN[c]-1;k>=0;k--){const ro=rOff[R0[c]+k];while(j-1>=0&&offs[j-1]>=ro)j--;if(j<offs.length){const x=offs[j]-ro;if(x<=P.DOWN)cand(DNB,R0[c]+k,x,0)}}
        const d0=offs[0],a=A[c];if(d0<=P.DOWN&&(stamp[a]!==st||d0<dist[a])){stamp[a]=st;dist[a]=d0;H.push(a,d0,0)}}
      while(H.size){H.pop(o);const n=o[0],d=o[1];if(d>dist[n])continue;
        for(let c=iH[n];c>=0;c=iN[c]){const len=LEN[c];for(let k=RN[c]-1;k>=0;k--){const x=d+len-rOff[R0[c]+k];if(x>P.DOWN)break;cand(DNB,R0[c]+k,x,0)}
          const na=A[c],nd=d+len;if(nd<=P.DOWN&&(stamp[na]!==st||nd<dist[na])){stamp[na]=st;dist[na]=nd;H.push(na,nd,0)}}}}
    // c) tin ô nhiễm có hình kênh đi qua điểm tính (≤ 300 m) = tin về CHÍNH đoạn này (app: fa.here) → khoảng cách 0
    const here=new Set();
    if(S.kind==='news'&&S.geom)for(const c of m.keys())for(let k=0;k<RN[c];k++){const r=R0[c]+k;
      if(S.pts.some(q=>mLen(q[0],q[1],rLat[r],rLon[r])<=P.NEAR)){here.add(r);add(r,s,L,0,0,2);nReach++}}
    for(let i=0;i<UPB.L.n;i++){const r=UPB.L.a[i];if(here.has(r))continue;add(r,s,L,UPB.X[r],UPB.T[r],0);nReach++}
    for(let i=0;i<DNB.L.n;i++){const r=DNB.L.a[i];if(!rTid[r]||UPB.S[r]===sUp||here.has(r))continue;add(r,s,L,DNB.X[r],0,1);nReach++}
    if(Date.now()-tl>30000){tl=Date.now();log(`  lan truyền ${s}/${srcs.length} nguồn · ${nReach} lượt đóng góp`)}}
  log(`  ${nAtt} nguồn nằm gần sông kênh, ${nReach} lượt đóng góp`);
  return{Id,Ip,tS,tX,tT,tSide,tD,tP}}

// ---------- 4) mức theo điểm tính → đoạn ô nhiễm theo ô 0,25° ----------
// Douglas–Peucker (m) cho hình đoạn
function simplify(pts,tol=3){if(pts.length<3)return pts;const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;const st=[[0,pts.length-1]];
  while(st.length){const [a,b]=st.pop();let md=-1,mi=-1;for(let i=a+1;i<b;i++){const [d]=segDist(pts[i][0],pts[i][1],pts[a][0],pts[a][1],pts[b][0],pts[b][1]);if(d>md){md=d;mi=i}}
    if(md>tol){keep[mi]=1;st.push([a,mi],[mi,b])}}return pts.filter((_,i)=>keep[i])}
// mã hoá hình: số nguyên 1e-5° (≈ 1 m), điểm đầu tuyệt đối, sau đó chênh lệch
function enc(pts){const o=[];let pl=0,po=0;for(const [la,lo] of pts){const a=Math.round(la*1e5),b=Math.round(lo*1e5);o.push(a-pl,b-po);pl=a;po=b}return o}
const r3=v=>v>=100?Math.round(v):v>=10?Math.round(v*10)/10:Math.round(v*1000)/1000;
function subLine(G,N,c,o0,o1){const v=N.ch[c].v,cm=N.cum[c],pt=o=>{let j=0;while(j<v.length-2&&cm[j+1]<o)j++;const f=cm[j+1]>cm[j]?(o-cm[j])/(cm[j+1]-cm[j]):0;
    return[j,[G.lat[v[j]]+(G.lat[v[j+1]]-G.lat[v[j]])*f,G.lon[v[j]]+(G.lon[v[j+1]]-G.lon[v[j]])*f]]};
  const [j0,p0]=pt(o0),[j1,p1]=pt(o1);const out=[p0];for(let j=j0+1;j<=j1;j++)out.push([G.lat[v[j]],G.lon[v[j]]]);out.push(p1);return out}
function zones(G,N,HR,srcs,acc){const {Id,Ip,tS,tX,tT,tSide,tD,tP}=acc;const {R0,RN,LEN,CLS,rLat,rLon}=N;const ways=G.ways;
  const T=WQM.T,tiles=new Map(),tk=(la,lo)=>`pz_${Math.floor(la*P.TQ)}_${Math.floor(lo*P.TQ)}`;let nSeg=0,km=[0,0,0];
  const Q=new Float64Array(N.R),QS=new Uint8Array(N.R),LV=new Int8Array(N.R);
  // sông: ghép với đoạn HydroRIVERS CHẠY DỌC con sông (wqConflate của app – mẫu là các điểm tính CÙNG TÊN sông trong 1,5 km, có hướng).
  // Thay "Q lớn nhất cùng tên trong 3 km" (bắt Q sông lớn ở ngã ba cho sông nhánh: sông Cần Thơ 8.165 m³/s của sông Hậu).
  const byName=new Map(),fq=new Map();const FQ=r=>{let v=fq.get(r);if(!v){v=flowQ(HR,rLat[r],rLon[r],CLS[N.rCh[r]]);fq.set(r,v)}return v};
  for(let r=0;r<N.R;r++){const ci=CLS[N.rCh[r]];if(CLO[ci]!==WQM.CLS.river)continue;const nm=ways[N.ch[N.rCh[r]].w].name;if(!nm)continue;
    let L=byName.get(nm);if(!L)byName.set(nm,L=[]);L.push(r)}
  const dirAt=r=>{const c=N.rCh[r],a=r+1<N.R&&N.rCh[r+1]===c?r+1:(r>0&&N.rCh[r-1]===c?r-1:-1);return a<0?null:a>r?[rLat[a]-rLat[r],rLon[a]-rLon[r]]:[rLat[r]-rLat[a],rLon[r]-rLon[a]]};
  const qAlong=r=>{const [q,qs]=FQ(r);const ci=CLS[N.rCh[r]];if(CLO[ci]!==WQM.CLS.river)return[q,qs];const L=byName.get(ways[N.ch[N.rCh[r]].w].name);if(!L)return[q,qs];
    const S=[{p:[rLat[r],rLon[r]],dir:dirAt(r)}];
    for(const x of L){if(S.length>=24)break;if(x===r||Math.abs(rLat[x]-rLat[r])>.015||Math.abs(rLon[x]-rLon[r])>.015)continue;
      if(mLen(rLat[r],rLon[r],rLat[x],rLon[x])>1500||S.some(o=>mLen(o.p[0],o.p[1],rLat[x],rLon[x])<150))continue;S.push({p:[rLat[x],rLon[x]],dir:dirAt(x)})}
    if(S.length<WQ_CONF.minS)return[q,qs];
    const m=confAt(r,S);
    if(!m){// không ghép được: MƯỢN Q của đoạn CÙNG SÔNG gần nhất (≤ 5 km) đã ghép được – lưu lượng đổi chậm dọc sông; trước đây rơi về
      // ước lượng 40 m³/s trong khi đoạn kế bên ghép được → 2 điểm cách 1 km trên cùng sông lệch mức (sông Cần Giuộc, sửa 25/11/2026)
      const near=[];for(const x of L){if(x===r||Math.abs(rLat[x]-rLat[r])>.05||Math.abs(rLon[x]-rLon[r])>.05)continue;const dd=mLen(rLat[r],rLon[r],rLat[x],rLon[x]);if(dd<=5000)near.push([x,dd])}
      near.sort((a,b)=>a[1]-b[1]);let last=-1e9;let tries=0;
      for(const [x,dd] of near){if(dd-last<400)continue;last=dd;if(++tries>12)break;const m2=confAt(x);if(m2)return[Math.max(m2.q,WQM.QMIN.river),1|16|(m2.q<WQM.QMIN.river?8:0)]}
      return qs&1?[Math.max(c0(ci).Q,WQM.QMIN.river),0]:[q,qs]}
    const v=Math.max(m.q,WQM.QMIN.river);return[v,1|(m.q<WQM.QMIN.river?8:0)]};
  // ghép HydroRIVERS tại 1 điểm (không mượn) – nhớ kết quả để mượn cho đoạn lân cận
  const CONF=new Map();function confAt(r,S0){if(CONF.has(r))return CONF.get(r);let S=S0;
    if(!S){const L=byName.get(ways[N.ch[N.rCh[r]].w].name);S=[{p:[rLat[r],rLon[r]],dir:dirAt(r)}];
      for(const x of L||[]){if(S.length>=24)break;if(x===r||Math.abs(rLat[x]-rLat[r])>.015||Math.abs(rLon[x]-rLon[r])>.015)continue;
        if(mLen(rLat[r],rLon[r],rLat[x],rLon[x])>1500||S.some(o=>mLen(o.p[0],o.p[1],rLat[x],rLon[x])<150))continue;S.push({p:[rLat[x],rLon[x]],dir:dirAt(x)})}}
    const m=S.length>=WQ_CONF.minS?wqConflate(HR.reaches(rLat[r],rLon[r],1500),S):null;CONF.set(r,m);return m}
  const c0=ci=>CLO[ci];
  for(let r=0;r<N.R;r++){if(!(Id[r]+Ip[r]>0))continue;const [q,qs]=qAlong(r);Q[r]=q;QS[r]=qs;
    const d=Id[r]/q,p=Ip[r]/q;LV[r]=d>=T.degHigh||p>=T.perHigh?2:d>=T.degMid||p>=T.perMid?1:0;km[LV[r]]+=LEN[N.rCh[r]]/RN[N.rCh[r]]/1000}
  // khúc liền nhau cùng mức, cùng ô, cùng đường nước (qua nút chung giữa 2 đoạn của 1 way) → gộp 1 bản ghi; đại diện = điểm bẩn nhất
  let open=null;
  const close=()=>{if(!open)return;const {key,lv,c,rep,pts}=open;open=null;let tile=tiles.get(key);if(!tile)tiles.set(key,tile={src:[],sm:new Map(),z:[]});
    const tot=Id[rep]+Ip[rep],cont=[];
    for(let j=0;j<TOP;j++){const b=rep*TOP+j,s=tS[b];if(s<0)break;const pct=Math.round((tD[b]+tP[b])/tot*100);if(pct<3||cont.length>=3)continue;
      let li=tile.sm.get(s);if(li==null){const S=srcs[s];li=tile.src.push([KC[S.kind],S.kind==='news'?S.title.slice(0,90):S.name,+S.c[0].toFixed(5),+S.c[1].toFixed(5),
        ...(S.kind==='news'?[{id:S.id,date:S.ev.date,kinds:S.ev.kind,url:S.url}]:S.ha?[{ha:S.ha}]:[])])-1;tile.sm.set(s,li)}
      cont.push([li,Math.round(tX[b]/10)*10,tSide[b],pct,Math.round(tT[b]/360)/10])}
    const w=ways[N.ch[c].w];tile.z.push([lv,r3(Id[rep]/Q[rep]),r3(Ip[rep]/Q[rep]),r3(Q[rep]),QS[rep],N.rTid[rep],w.name,CL[w.c],enc(simplify(pts)),cont]);nSeg++};
  for(let c=0;c<N.C;c++){const n=RN[c];let k=0;
    if(open&&(N.ch[c].w!==N.ch[open.c].w||!open.toEnd))close();
    while(k<n){const r=R0[c]+k,lv=LV[r];if(lv<1){close();k++;continue}const key=tk(rLat[r],rLon[r]);let e=k;
      while(e+1<n&&LV[R0[c]+e+1]===lv&&tk(rLat[R0[c]+e+1],rLon[R0[c]+e+1])===key)e++;
      let rep=r,best=-1;for(let q=k;q<=e;q++){const x=R0[c]+q,v=(Id[x]+Ip[x])/Q[x];if(v>best){best=v;rep=x}}
      const pts=subLine(G,N,c,k*LEN[c]/n,(e+1)*LEN[c]/n);
      if(open&&k===0&&open.key===key&&open.lv===lv){open.pts.push(...pts.slice(1));if(best>open.best){open.best=best;open.rep=rep}open.c=c}
      else{close();open={key,lv,c,rep,best,pts}}
      open.toEnd=e===n-1;if(!open.toEnd)close();k=e+1}}
  close();
  return{tiles,nSeg,km}}

// ---------- 5) ghi ----------
// ghi 1 bộ khoá <prefix>_* + khoá meta: ô mới → xoá ô cũ không còn → meta ghi SAU CÙNG (app không thấy ô đã xoá)
async function publish(prefix,rows,metaKey,meta,src){const now=new Date().toISOString();
  for(const r of rows)fs.writeFileSync(path.join(OUT,r.key+'.json'),JSON.stringify(r.data));fs.writeFileSync(path.join(OUT,metaKey+'.json'),JSON.stringify(meta));
  const bytes=rows.reduce((a,r)=>a+JSON.stringify(r.data).length,0);
  log(`${prefix}: ${rows.length} ô (${(bytes/1048576).toFixed(1)} MB, lớn nhất ${(Math.max(0,...rows.map(r=>JSON.stringify(r.data).length))/1024).toFixed(0)} KB) → ${path.relative(ROOT,OUT)}/`);
  if(!KEY)return;
  const old=(await api(`app_data?select=key&key=like.${prefix}_*`)).map(x=>x.key).filter(k=>k.startsWith(prefix+'_')&&k!==metaKey);
  let batch=[],sz=0;const flush=async()=>{if(!batch.length)return;await api('app_data?on_conflict=key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify(batch.map(r=>({key:r.key,data:r.data,source:src,updated_at:now})))});batch=[];sz=0};
  for(const r of rows){const s=JSON.stringify(r.data).length;if(sz+s>4e6)await flush();batch.push(r);sz+=s}await flush();
  const keep=new Set(rows.map(r=>r.key)),gone=old.filter(k=>!keep.has(k));
  for(let i=0;i<gone.length;i+=100)await api(`app_data?key=in.(${gone.slice(i,i+100).join(',')})`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
  await api('app_data?on_conflict=key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{key:metaKey,data:meta,source:src,updated_at:now}])});
  log(`↑ CSDL ${prefix}: ${rows.length} ô, xoá ${gone.length} ô cũ, ${metaKey}`)}
// Nguồn thải theo ô 1° cho app (bấm giữ lần dòng chảy trên máy: src/wqmodel.js wqSources) – trước đây job Overpass riêng
// (pollution_sources_build.js, nhiều giờ); nay lấy luôn từ bản OSM đã đọc. Khu dân cư không đưa vào (app lấy từ ô bản đồ).
//   ps_<lat>_<lon> = {v:1, src, updated, s:[[i|l|w|o, tên, lat, lon, ha, [lat,lon,… ≤ 24 điểm viền]]]}
//   ps_meta = {v:2, bbox, done:{ps_a_b: thời điểm}, tiles:[ô có nguồn]} – mọi ô trong bbox đều "done" (bản OSM phủ cả Việt Nam)
const PS_SRC='OpenStreetMap (ODbL, Geofabrik) – nguồn thải tiềm tàng';
function psRows(osm,now){const by=new Map();
  for(const S of osm){if(S.kind==='residential')continue;const key=`ps_${Math.floor(S.c[0])}_${Math.floor(S.c[1])}`;
    const pts=S.pts.length>1?S.pts.flatMap(q=>[+q[0].toFixed(5),+q[1].toFixed(5)]):[];
    (by.get(key)||by.set(key,[]).get(key)).push([KC[S.kind],S.name,+S.c[0].toFixed(5),+S.c[1].toFixed(5),S.ha||0,pts])}
  const rows=[...by].map(([key,s])=>({key,data:{v:1,src:PS_SRC,updated:now,s}}));const done={};
  for(let a=P.BBOX[0];a<P.BBOX[2];a++)for(let b=P.BBOX[1];b<P.BBOX[3];b++)done[`ps_${a}_${b}`]=now;
  return{rows,meta:{v:2,bbox:P.BBOX,done,tiles:rows.map(r=>r.key),updated:now,src:PS_SRC}}}
async function write(tiles,osm,stats){fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(OUT,{recursive:true});const now=new Date().toISOString();
  if(!KEY)log('Không có SUPABASE_SERVICE_ROLE_KEY: chỉ ghi tệp');
  const ps=psRows(osm,now);await publish('ps',ps.rows,'ps_meta',ps.meta,PS_SRC);
  const rows=[...tiles].map(([key,t])=>({key,data:{v:1,updated:now,src:t.src,z:t.z}}));
  const meta={v:1,updated:now,step:1/P.TQ,bbox:P.BBOX,tiles:Object.fromEntries(rows.map(r=>[r.key,r.data.z.length])),stats,params:{up:P.UP,down:P.DOWN,near:P.NEAR,step:P.STEP,T:WQM.T}};
  await publish('pz',rows,'pz_meta',meta,SRC_TXT)}

(async()=>{const [wf,sf]=process.argv.slice(2);if(!wf||!sf){console.error('Dùng: node tools/pollution_zones_build.js <ways.opl> <sources.geojsonseq>');process.exit(2)}
  const G=await readWays(wf);log(`Mạng lưới: ${G.ways.length} đường nước, ${G.V} nút`);
  const N=buildChains(G);log(`${N.C} đoạn, ${N.R} điểm tính`);const IX=segIndex(G,N);
  const [osm,news,HR]=await Promise.all([readSources(sf),loadNews(),loadHR()]);
  const by={};for(const s of osm)by[s.kind]=(by[s.kind]||0)+1;log(`Nguồn OSM ${osm.length} ${JSON.stringify(by)} · tin ô nhiễm có toạ độ ${news.length} · HydroRIVERS ${HR.n} khúc`);
  const srcs=[...news,...osm];const acc=propagate(G,N,IX,srcs);
  const {tiles,nSeg,km}=zones(G,N,HR,srcs,acc);log(`Đoạn ô nhiễm: ${nSeg} · ${km[1].toFixed(0)} km Trung bình · ${km[2].toFixed(0)} km Cao · ${tiles.size} ô`);
  await write(tiles,osm,{segments:nSeg,km_mid:Math.round(km[1]),km_high:Math.round(km[2]),ways:G.ways.length,sources:by,news:news.length,hr:HR.n,sec:Math.round((Date.now()-t0)/1000)})})()
  .catch(e=>{console.error(e);process.exit(1)});
