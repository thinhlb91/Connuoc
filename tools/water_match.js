#!/usr/bin/env node
// Ghép bản ghi cá (iNaturalist, GBIF, cộng đồng Con Nước) với vùng nước trên OpenStreetMap → data/water_species.json
// (app_data.water_species). Mỗi điểm: sông/kênh/rạch/suối gần nhất ≤ 150 m, hoặc hồ/ao/sông dạng mặt nước chứa điểm.
// Hình vùng nước lấy từ ô bản đồ vector OpenFreeMap z14 (cùng nguồn với lớp "Vùng nước" của app).
// Vùng nước có tên: gộp theo tên + loại trong bán kính 30 km; không tên: theo ô ~1 km.
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');const {mvtDecode,lon2tile,lat2tile}=require('../src/mvt.js');
const IN=ROOT+'/data/occ_points.json',OUT=ROOT+'/data/water_species.json',Z=14,NEAR=150;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fold=s=>String(s||'').normalize('NFC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');
const km=(a,b,c,d)=>{const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
function segDist(p,a,b){const k=Math.cos(p[0]*Math.PI/180)*111320,m=110540;const ax=(a[1]-p[1])*k,ay=(a[0]-p[0])*m,bx=(b[1]-p[1])*k,by=(b[0]-p[0])*m;
  const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=Math.max(0,Math.min(1,t));return{d:Math.hypot(ax+t*dx,ay+t*dy),q:[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]}}
function inRings(p,rings){let c=false;for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const [yi,xi]=r[i],[yj,xj]=r[j];if(((yi>p[0])!==(yj>p[0]))&&(p[1]<(xj-xi)*(p[0]-yi)/(yj-yi)+xi))c=!c}return c}
// loại sinh cảnh theo tên trước (Rạch…, Kênh…), rồi theo thẻ OSM – giống habFromTags của app
function habOf(cls,water,name){const n=fold(name);
  if(/^(rach|kenh|kinh|muong|lach|ngoi)\b/.test(n))return'kenh';if(/^song\b/.test(n))return'song';if(/^(suoi|khe)\b/.test(n))return'suoi';
  if(cls==='river'||water==='river')return'song';if(['canal','ditch','drain'].includes(cls))return'kenh';if(cls==='stream')return'suoi';
  if(water==='lake'||/^ho\b/.test(n))return'hochua';return'ao'}
const kindOf=(n,k)=>{const m=fold(n).match(/^(rach|kenh|kinh|muong|lach|ngoi|song|suoi|khe|ho|ao|dam|bau)\b/);return m?{rach:'Rạch',kenh:'Kênh',kinh:'Kênh',muong:'Mương',lach:'Lạch',ngoi:'Ngòi',song:'Sông',suoi:'Suối',khe:'Khe',ho:'Hồ',ao:'Ao',dam:'Đầm',bau:'Bàu'}[m[1]]:k};
const KIND={river:'Sông',canal:'Kênh',stream:'Suối, rạch',ditch:'Mương',drain:'Mương thoát nước',lake:'Hồ',pond:'Ao',water:'Mặt nước'};

async function getTile(tpl,x,y){for(let i=0;i<4;i++){try{const r=await fetch(tpl.replace('{z}',Z).replace('{x}',x).replace('{y}',y),{headers:{'User-Agent':'ConNuoc-water-match/1.0'}});
  if(r.status===204||r.status===404)return{};if(!r.ok)throw new Error(r.status);return mvtDecode(await r.arrayBuffer(),Z,x,y,['waterway','water','water_name'])}catch(e){if(i===3)throw e;await sleep(1500*(i+1))}}}

(async()=>{
  const P=JSON.parse(fs.readFileSync(IN,'utf8')).points;
  // cộng đồng Con Nước: vị trí đã làm mờ 1–5 km → không ghép được vào đúng con kênh; chỉ đếm, không ghép
  const tj=await (await fetch('https://tiles.openfreemap.org/planet')).json();const tpl=tj.tiles[0];
  const byTile=new Map();for(const p of P){const k=lon2tile(p[1],Z)+','+lat2tile(p[0],Z);(byTile.get(k)||byTile.set(k,[]).get(k)).push(p)}
  console.log(`${P.length} điểm trong ${byTile.size} ô bản đồ z${Z} – nguồn ô: ${tpl}`);
  const W=new Map();let matched=0,unmatched=0,done=0,fail=0;const keys=[...byTile.keys()];
  function addTo(key,base,p,on){let w=W.get(key);if(!w){w={...base,sp:{},n:0,src:{i:0,g:0},pts:[]};W.set(key,w)}
    w.n++;w.src[p[4]]=(w.src[p[4]]||0)+1;const e=w.sp[p[2]]||(w.sp[p[2]]=[0,'']);e[0]++;if(p[3]>e[1])e[1]=p[3];if(w.pts.length<400)w.pts.push(on)}
  await Promise.all([...Array(8)].map(async()=>{while(keys.length){const k=keys.shift();const [x,y]=k.split(',').map(Number);let L;
    try{L=await getTile(tpl,x,y)}catch(e){fail++;unmatched+=byTile.get(k).length;continue}
    const lines=[],polys=[];
    for(const f of L.waterway||[]){const c=f.props.class;if(!KIND[c])continue;for(const g of f.parts)if(g.length>1)lines.push({c,name:f.props.name||'',g})}
    // tên hồ/ao nằm ở lớp water_name (điểm hoặc đường nhãn) → gán cho mặt nước chứa điểm nhãn
    const labels=(L.water_name||[]).filter(f=>f.props.name&&f.parts[0]&&f.parts[0].length).map(f=>{const g=f.parts[0];return{name:f.props.name,p:g[Math.floor(g.length/2)]}});
    for(const f of L.water||[]){const c=f.props.class;if(c==='ocean'||c==='swimming_pool')continue;const rings=f.parts.filter(g=>g.length>3);if(!rings.length)continue;
      let name=f.props.name||'';if(!name){const lb=labels.find(l=>inRings(l.p,rings));if(lb)name=lb.name}polys.push({c,name,rings})}
    for(const p of byTile.get(k)){const q=[p[0],p[1]];let best=null;
      for(const l of lines)for(let i=0;i<l.g.length-1;i++){const s=segDist(q,l.g[i],l.g[i+1]);if(s.d<=NEAR&&(!best||s.d<best.d))best={d:s.d,on:s.q,l}}
      let base,on;
      if(best){const n=best.l.name,c=best.l.c;base={name:n,cls:c,water:'',hab:habOf(c,'',n),kind:kindOf(n,KIND[c])};on=best.on}
      else{const a=polys.find(o=>inRings(q,o.rings));if(!a){unmatched++;continue}const n=a.name,c=a.c;base={name:n,cls:c==='lake'||c==='river'||c==='pond'?c:'water',water:c,hab:habOf('',c,n),kind:kindOf(n,KIND[c]||'Mặt nước')};on=q}
      matched++;
      // khoá: có tên → tên + loại, tách nhóm nếu cách nhau > 30 km; không tên → ô ~1 km
      let key;if(base.name){const f0=fold(base.name)+'|'+base.cls;let i=0;for(;;i++){const w=W.get(f0+'#'+i);if(!w||km(w.pts[0][0],w.pts[0][1],on[0],on[1])<=30)break}key=f0+'#'+i}
      else key='_|'+base.cls+'|'+(on[0]/0.01|0)+','+(on[1]/0.01|0);
      addTo(key,base,p,[+on[0].toFixed(5),+on[1].toFixed(5)])}
    if(++done%200===0)console.log(`  ${done}/${byTile.size} ô · ghép ${matched} · ngoài vùng nước ${unmatched}`)}}));
  const out=[...W.values()].map(w=>{const la=w.pts.reduce((a,p)=>a+p[0],0)/w.pts.length,lo=w.pts.reduce((a,p)=>a+p[1],0)/w.pts.length;
    // điểm đại diện: điểm thật nằm trên/ trong vùng nước, gần tâm cụm nhất
    const c=w.pts.reduce((b,p)=>!b||km(la,lo,p[0],p[1])<km(la,lo,b[0],b[1])?p:b,null);
    const last=Object.values(w.sp).reduce((m,e)=>e[1]>m?e[1]:m,'');
    return{name:w.name,kind:w.kind,cls:w.cls,hab:w.hab,lat:c[0],lon:c[1],n:w.n,src:w.src,last,sp:w.sp,
      bbox:[Math.min(...w.pts.map(p=>p[0])),Math.min(...w.pts.map(p=>p[1])),Math.max(...w.pts.map(p=>p[0])),Math.max(...w.pts.map(p=>p[1]))].map(v=>+v.toFixed(4))}})
    .sort((a,b)=>b.n-a.n);
  if(fail>byTile.size/3){console.error(`Lỗi tải ${fail}/${byTile.size} ô – không ghi đè`);process.exit(1)}
  fs.writeFileSync(OUT,JSON.stringify({updated:new Date().toISOString(),near_m:NEAR,tiles:'OpenFreeMap (OpenStreetMap) z'+Z,
    sources:['iNaturalist (verifiable, sai số ≤ 1 km)','GBIF (country VN, trừ iNaturalist, sai số ≤ 1 km)'],
    stats:{points:P.length,matched,unmatched,tiles:byTile.size,tile_fail:fail,waters:out.length,named:out.filter(w=>w.name).length},waters:out}));
  console.log(`\nGhép ${matched}/${P.length} điểm vào ${out.length} vùng nước (${out.filter(w=>w.name).length} có tên); ${unmatched} điểm không nằm trên/cạnh vùng nước (biển, chợ, sai toạ độ…) → ${path.relative(ROOT,OUT)}`);
  for(const w of out.slice(0,12))console.log(`  ${(w.name||'(không tên)').padEnd(28)} ${w.kind.padEnd(10)} ${String(w.n).padStart(4)} bản ghi · ${Object.keys(w.sp).length} loài`);
})();
