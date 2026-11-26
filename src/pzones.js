// ================= VÙNG NƯỚC Ô NHIỄM TÍNH SẴN (đọc từ CSDL) =================
// Job "Vùng nước ô nhiễm" (tools/pollution_zones_build.js, GitHub Actions) chạy CÙNG mô hình wqmodel.js cho cả Việt Nam
// và ghi app_data pz_<i>_<j> (ô 0,25°: i=floor(lat·4), j=floor(lon·4) – chỉ các đoạn mức Trung bình/Cao) + pz_meta.
// App chỉ đọc ô quanh chỗ chạm (thường 1 ô, vài chục KB, lưu trên máy) thay vì tải bản đồ 15 km quanh đó rồi lần dòng chảy
// trên điện thoại → "Chất lượng nước", "Có nên ăn" ra gần như ngay. Ô trong bbox mà không có trong pz_meta.tiles = không có
// đoạn ô nhiễm. Chưa có dữ liệu tính sẵn / lỗi mạng → dùng cách cũ (flowFor). Bấm giữ vẫn lần dòng chảy trên máy để vẽ đường nước.
const PZ={meta:null,metaAt:0,metaP:null,tiles:new Map(),layer:null,rd:null,MAXD:35};
const PZ_K={i:['🏭','Khu/cụm công nghiệp','industrial',3],l:['🗑️','Bãi rác / xử lý rác','landfill',3],w:['💧','Nhà máy xử lý nước thải (điểm xả đã xử lý)','wwtp',1],
  o:['🚰','Điểm xả nước thải','outfall',3],r:['🏘️','Khu dân cư (nước thải sinh hoạt)','residential',1],n:['⚠️','Tin ô nhiễm','news',3]};
const pzQsrc=(qs,cls)=>['ước lượng theo loại '+cls,'HydroRIVERS – lưu lượng trung bình nhiều năm','HydroRIVERS – đoạn gần nhất (trung bình nhiều năm)'][qs&3]+(qs&16?' (mượn đoạn cùng sông gần nhất)':'')+(qs&8?' (nâng lên mức tối thiểu cho loại '+cls+')':'')+' · tính sẵn';
async function pzGet(key,ms=6000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(COMM.url+'/rest/v1/app_data?key=eq.'+key+'&select=data',{headers:{apikey:COMM.key},signal:c.signal});if(!r.ok)throw new Error('CSDL '+r.status);
    const j=await r.json();return j[0]?j[0].data:null}finally{clearTimeout(t)}}
// danh sách ô: hỏi lại sau 30 phút; mất mạng → bản lưu trên máy
function pzMeta(){if(PZ.meta&&Date.now()-PZ.metaAt<30*60e3)return Promise.resolve(PZ.meta);if(PZ.metaP)return PZ.metaP;
  PZ.metaP=(async()=>{try{const m=await pzGet('pz_meta',4000);if(m&&m.v===1){PZ.meta=m;PZ.metaAt=Date.now();try{store.set('pz_meta',m)}catch(e){}}}
    catch(e){if(!PZ.meta){const c=store.get('pz_meta');if(c&&c.v===1){PZ.meta=c;PZ.metaAt=Date.now()-25*60e3}}}
    PZ.metaP=null;return PZ.meta})();return PZ.metaP}
const pzCovers=(m,lat,lon)=>!!(m&&m.bbox&&lat>=m.bbox[0]&&lat<m.bbox[2]&&lon>=m.bbox[1]&&lon<m.bbox[3]);
const pzKey=(la,lo)=>`pz_${Math.floor(la*4)}_${Math.floor(lo*4)}`;
function pzDecode(d){const Z=(d&&d.z||[]).map(z=>{const a=z[8],pts=[];let la=0,lo=0,s=90,w=180,n=-90,e=-180;
    for(let i=0;i<a.length;i+=2){la+=a[i];lo+=a[i+1];const p=[la/1e5,lo/1e5];pts.push(p);if(p[0]<s)s=p[0];if(p[0]>n)n=p[0];if(p[1]<w)w=p[1];if(p[1]>e)e=p[1]}
    // ĐÁNH GIÁ V2 (26/11/2026, dùng chung với app Hồ Sơ – server/intel/brief.js v2Level): "Cao" mà mọi nguồn góp đều là khu dân cư
    // (không tin báo, không KCN/bãi rác/điểm xả) → "Trung bình – cần xác minh" (chống đỏ hoá: 64,6% đoạn Cao toàn quốc chỉ do dân cư)
    const ks=(z[9]||[]).map(c=>(d&&d.src&&d.src[c[0]]||[])[0]);const resOnly=z[0]===2&&ks.length>0&&ks.every(k=>k==='r');
    return{lvl:resOnly?1:z[0],lvl0:z[0],resOnly,Id:z[1],Ip:z[2],Q:z[3],qs:z[4],tidal:!!z[5],name:z[6]||'',ww:z[7],pts,bb:[s,w,n,e],cont:z[9]||[]}});
  return{src:(d&&d.src)||[],Z,updated:d&&d.updated}}
// 1 ô: bộ nhớ → bản lưu trên máy (cùng phiên bản pz_meta.updated) → CSDL. null = ô không có đoạn ô nhiễm
async function pzTile(m,key){if(!m.tiles||!m.tiles[key])return null;const ver=m.updated;const c=PZ.tiles.get(key);if(c&&c.ver===ver)return c.p;
  const p=(async()=>{const s=store.get('pzt_'+key);if(s&&s.ver===ver&&s.d)return pzDecode(s.d);
    const d=await pzGet(key);if(d){try{if(JSON.stringify(d).length<600e3)store.set('pzt_'+key,{ver,d})}catch(e){}}return pzDecode(d)})();
  p.catch(()=>PZ.tiles.delete(key));PZ.tiles.set(key,{ver,p});if(PZ.tiles.size>40)PZ.tiles.delete(PZ.tiles.keys().next().value);return p}
// đoạn tính sẵn gần điểm (≤ maxM m). null = không có (mức Thấp); lỗi mạng → ném lỗi
async function pzNear(lat,lon,maxM,name){const m=await pzMeta();if(!pzCovers(m,lat,lon))throw new Error('ngoài vùng tính sẵn');
  const dl=maxM/110540,dn=maxM/(111320*Math.cos(lat*Math.PI/180)),ks=new Set();for(const a of [-dl,dl])for(const b of [-dn,dn])ks.add(pzKey(lat+a,lon+b));
  const ts=await Promise.all([...ks].map(k=>pzTile(m,k)));let best=null;const nm=fz(name||'');
  for(const t of ts)if(t)for(const z of t.Z){if(lat<z.bb[0]-dl||lat>z.bb[2]+dl||lon<z.bb[1]-dn||lon>z.bb[3]+dn)continue;
    // kênh khác tên chạy sát bên: không lấy nhầm – trừ khi sát tới ≤ 8 m: chỗ nối 2 tên của CÙNG 1 con kênh (Kênh Nhiêu Lộc → Kênh Thị Nghè)
    const lim=nm&&z.name&&fz(z.name)!==nm?Math.min(8,maxM):maxM;
    for(let i=0;i<z.pts.length-1;i++){const d=segDist([lat,lon],z.pts[i],z.pts[i+1]).d;if(d<=lim&&(!best||d<best.d))best={d,z,t}}}
  return best}
// dựng kết quả giống flowAnalysis + wqAssess để flowRisk / flowNews / eatAssess dùng nguyên như cũ
function pzFa(hit,at,tags){const m=PZ.meta||{},pr=m.params||{},z=hit&&hit.z,c=wqCls(tags);const tidal=z?z.tidal:tidalAt(at[0],at[1],tags);
  const evs=(WQ.pol&&WQ.pol.events)||[],parts=[],found=[],here=[];
  for(const [li,along,side,pct,h] of z?z.cont:[]){const d=z.Id*pct/100,p=z.Ip*pct/100;   // phần đóng góp: máy chủ chỉ lưu % (≥ 3%, tối đa 3 nguồn)
    const S=hit.t.src[li];if(!S)continue;const K=PZ_K[S[0]]||PZ_K.o,x=S[4]||{};
    const ev=S[0]==='n'?(evs.find(e=>e.id===x.id)||{id:x.id,kind:x.kinds||[],date:x.date,title:S[1]||'',url:x.url,source:'',place:{lat:S[2],lon:S[3]}}):null;
    const s={kind:K[2],ic:K[0],w:K[3],c:[S[2],S[3]],along,t:h*3600,off:0,side:side===1?'down':'up',here:side===2,ha:x.ha,pre:true,
      n:ev?`${(ev.kind||[]).join(', ')||'ô nhiễm'} (${fmtD(Date.parse(ev.date))}) – ${(ev.title||'').slice(0,70)}`:(S[1]?S[1]+' – ':'')+K[1],ev:ev||undefined,url:ev?ev.url:undefined};
    (s.here?here:found).push(s);parts.push({s,d,p,hours:h,share:pct/100})}
  const lvl=z?z.lvl:0;
  const wq={tidal,Id:z?z.Id:0,Ip:z?z.Ip:0,lvl,Q:z?z.Q:c.Q,qsrc:z?pzQsrc(z.qs,c.n):'ước lượng theo loại '+c.n+' · tính sẵn',cls:c.n,parts,
    label:['Thấp','Trung bình','Cao'][lvl],color:['#4FE3C1','#FFC36B','#E5534B'][lvl],v2down:!!(z&&z.resOnly)};
  return{pre:true,preAt:m.updated,up:[],down:[],found,here,P:at,tags,tribs:[],upKm:(pr.up||15000)/1000,downKm:tidal?(pr.down||8000)/1000:0,wq}}
// thay cho flowFor ở chỗ chỉ cần KẾT LUẬN (chất lượng nước, có nên ăn, chế độ an toàn ăn cá) – không cần vẽ đường nước
const PZQ=new Map();
function flowQuick(lat,lon,onWater){const k=lat.toFixed(4)+','+lon.toFixed(4)+(onWater?'w':'');if(PZQ.has(k))return PZQ.get(k);
  const pr=(async()=>{try{const m=await wqTimeout(pzMeta(),4000);
      if(pzCovers(m,lat,lon)){const det=await detectWater(lat,lon,onWater);if(!det||det.kind!=='line')return{det,fa:null};
        const at=det.snap||[lat,lon],tags=det.el.tags||{};const hit=await pzNear(at[0],at[1],PZ.MAXD,tags.name);
        const fa=pzFa(hit,at,tags);return{det,fa,at,tidal:fa.wq.tidal,pre:true}}}catch(e){}
    return flowFor(lat,lon,onWater)})();
  pr.catch(()=>PZQ.delete(k));if(PZQ.size>60)PZQ.delete(PZQ.keys().next().value);PZQ.set(k,pr);return pr}

// ---- lớp bản đồ: đoạn sông kênh ô nhiễm (tính sẵn) – hiện cùng nút "⚠️ Ô nhiễm & mặn", từ zoom 12 ----
const PZ_COL=['#4FE3C1','#FFC36B','#E5534B'];
// đoạn trong khung [s,w,n,e] – dùng chung cho lớp bản đồ web và app iOS (ios-engine)
async function pzSegments(s,w,n,e,maxTiles=16){const m=await pzMeta();if(!m||!m.tiles)return[];const ks=[];
  for(let a=Math.floor(s*4);a<=Math.floor(n*4);a++)for(let b=Math.floor(w*4);b<=Math.floor(e*4);b++){const k=`pz_${a}_${b}`;if(m.tiles[k])ks.push(k)}
  if(ks.length>maxTiles)return[];const ts=await Promise.all(ks.map(k=>pzTile(m,k).catch(()=>null)));const out=[];
  for(const t of ts)if(t)for(const z of t.Z)if(!(z.bb[2]<s||z.bb[0]>n||z.bb[3]<w||z.bb[1]>e))out.push(z);return out}
let pzT=null,pzSeq=0;
async function pzDraw(){if(typeof L==='undefined'||typeof map==='undefined'||!map||!PZ.layer)return;const seq=++pzSeq;
  if(!WQ.on||S.tab!=='map'||map.getZoom()<12){PZ.layer.clearLayers();return}
  const b=map.getBounds();let segs=[];try{segs=await pzSegments(b.getSouth(),b.getWest(),b.getNorth(),b.getEast())}catch(e){}
  if(seq!==pzSeq)return;PZ.layer.clearLayers();const rd=PZ.rd||(PZ.rd=L.canvas({padding:.3,tolerance:6}));
  for(const z of segs){const t={waterway:z.ww,name:z.name};
    L.polyline(z.pts,{renderer:rd,color:PZ_COL[z.lvl],weight:z.lvl===2?5:4,opacity:.85,lineCap:'round'})
      .on('click',ev=>{const p=ev.latlng;openWaterAt(p.lat,p.lng,habFromTags(t),z.name,wwKind(t)||'Kênh rạch')}).addTo(PZ.layer)}}
(function(){if(typeof renderMap!=='function')return;const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||typeof L==='undefined')return;
  if(!PZ.layer){PZ.layer=L.layerGroup().addTo(map);map.on('moveend',()=>{clearTimeout(pzT);pzT=setTimeout(pzDraw,350)})}pzDraw()}})();
if(typeof wqDraw==='function')(function(){const f=wqDraw;wqDraw=function(){f();pzDraw()}})();
