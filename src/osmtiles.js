// ================= SÔNG / KÊNH / RẠCH TỪ Ô BẢN ĐỒ VECTOR (OpenFreeMap – dữ liệu OpenStreetMap) =================
// Thay cho Overpass (hay quá tải trên mạng di động): ô tĩnh qua CDN, ~20 KB/ô, có waterway (river/canal/stream/drain/ditch
// kèm tên, giữ hướng vẽ = hướng chảy), water (mặt nước), landuse (khu công nghiệp, dân cư…). Mức chi tiết tối đa z14.
const VT={tpl:null,cache:new Map(),pending:new Map(),Z:14};
async function vtTemplate(){if(VT.tpl)return VT.tpl;const c=store.get('vt_tpl');
  try{const r=await fetch('https://tiles.openfreemap.org/planet',{cache:'no-cache'});const j=await r.json();VT.tpl=j.tiles[0];store.set('vt_tpl',VT.tpl)}catch(e){VT.tpl=c||'https://tiles.openfreemap.org/planet/20261101_080013_pt/{z}/{x}/{y}.pbf'}return VT.tpl}
async function vtTile(x,y,z=VT.Z){const k=z+'/'+x+'/'+y;if(VT.cache.has(k))return VT.cache.get(k);if(VT.pending.has(k))return VT.pending.get(k);
  const pr=(async()=>{const tpl=await vtTemplate();const c=new AbortController();const t=setTimeout(()=>c.abort(),12000);
    try{const r=await fetch(tpl.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal:c.signal});if(r.status===204||r.status===404)return{};if(!r.ok)throw new Error('ô bản đồ '+r.status);
      const L=mvtDecode(await r.arrayBuffer(),z,x,y,['waterway','water','landuse']);if(VT.cache.size>250)VT.cache.delete(VT.cache.keys().next().value);VT.cache.set(k,L);return L}
    finally{clearTimeout(t);VT.pending.delete(k)}})();
  VT.pending.set(k,pr);return pr}
function vtTilesFor(s,w,n,e,z=VT.Z){const x0=lon2tile(w,z),x1=lon2tile(e,z),y0=lat2tile(n,z),y1=lat2tile(s,z);const out=[];for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)out.push([x,y]);return out}
// Vùng nước trong khung: lines = đường sông/kênh/rạch (giữ hướng), polys = mặt nước
const VT_WW={river:'river',canal:'canal',stream:'stream',drain:'drain',ditch:'ditch'};
// mức ô lớn nhất ≤ z mà khung cần ≤ max ô (tránh "khung quá rộng" khi phần lẻ mức zoom làm số ô vượt ngưỡng)
function vtFitZ(s,w,n,e,z,max=36){while(z>9&&vtTilesFor(s,w,n,e,z).length>max)z--;return z}
async function vtWater(s,w,n,e,opt={}){let tz=opt.z||VT.Z;if(opt.fit)tz=vtFitZ(s,w,n,e,tz);const tiles=vtTilesFor(s,w,n,e,tz);if(tiles.length>36)throw new Error('khung quá rộng');
  const res=await Promise.allSettled(tiles.map(([x,y])=>vtTile(x,y,tz)));const lines=[],polys=[],land=[];let bad=0;
  for(let ti=0;ti<res.length;ti++){const r=res[ti];if(r.status!=='fulfilled'){bad++;continue}const L=r.value||{};
    // opt.clip (bản đồ): cắt đúng mép ô – ô vector có vùng đệm tràn sang ô bên cạnh → mặt nước chồng nhau, viền thẳng ngang/dọc
    const B=opt.clip?vtBounds(tiles[ti][0],tiles[ti][1],tz):null;
    for(const f of L.waterway||[]){const c=VT_WW[f.props.class];if(!c||(opt.big&&!['river','canal'].includes(c)))continue;const tags={waterway:c,name:f.props.name||f.props['name:latin']||''};
      for(const g0 of f.parts)for(const g of B?clipLine(g0,B):[g0])if(g.length>1)lines.push({tags,g})}
    for(const f of L.water||[]){const c=f.props.class;if(c==='swimming_pool'||c==='ocean')continue;
      // MVT: vòng ngoài & vòng trong (đảo) phân biệt theo chiều vẽ – tách thành nhiều đa giác (vòng ngoài + các lỗ của nó)
      for(const rings0 of B?mvtPolys(f.parts):[f.parts.filter(g=>g.length>3)]){if(!rings0.length)continue;const outer=B?clipRing(rings0[0],B):rings0[0];if(outer.length<4)continue;
        const rings=[outer,...rings0.slice(1).map(g=>B?clipRing(g,B):g).filter(g=>g.length>3)];polys.push({tags:{natural:'water',water:c==='lake'?'lake':c==='river'?'river':c==='pond'?'pond':c||'',name:f.props.name||''},rings})}}
    if(opt.land)for(const f of L.landuse||[]){const rings=f.parts.filter(g=>g.length>3);if(rings.length)land.push({cls:f.props.class,name:f.props.name||'',rings})}}
  if(bad===tiles.length)throw new Error('không tải được ô bản đồ vector');
  return{lines:opt.clip?stitchLines(lines):lines,polys,land,bad,z:tz}}
// ---- cắt theo mép ô (toạ độ [lat,lon]; mép ô Mercator là đường lat/lon hằng nên cắt thẳng trên lat/lon là đúng) ----
function vtBounds(x,y,z){const n=2**z,lat=t=>{const r=Math.PI*(1-2*t/n);return Math.atan(Math.sinh(r))*180/Math.PI};return{S:lat(y+1),N:lat(y),W:x/n*360-180,E:(x+1)/n*360-180}}
// Sutherland–Hodgman: vòng kín (đầu = cuối) → vòng kín đã cắt ([] nếu nằm ngoài)
function clipRing(r,B){let p=r.slice(0,r.length>1&&r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1]?-1:r.length);
  const E=[[q=>q[1]>=B.W,(a,b)=>{const t=(B.W-a[1])/(b[1]-a[1]);return[a[0]+t*(b[0]-a[0]),B.W]}],[q=>q[1]<=B.E,(a,b)=>{const t=(B.E-a[1])/(b[1]-a[1]);return[a[0]+t*(b[0]-a[0]),B.E]}],
    [q=>q[0]>=B.S,(a,b)=>{const t=(B.S-a[0])/(b[0]-a[0]);return[B.S,a[1]+t*(b[1]-a[1])]}],[q=>q[0]<=B.N,(a,b)=>{const t=(B.N-a[0])/(b[0]-a[0]);return[B.N,a[1]+t*(b[1]-a[1])]}]];
  for(const [ins,cut] of E){if(!p.length)break;const o=[];for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],ia=ins(a),ib=ins(b);if(ib){if(!ia)o.push(cut(a,b));o.push(b)}else if(ia)o.push(cut(a,b))}p=o}
  return p.length>2?[...p,p[0]]:[]}
// Liang–Barsky từng đoạn: đường → các phần nằm trong ô
function clipLine(g,B){const out=[];let cur=null;
  for(let i=1;i<g.length;i++){const a=g[i-1],b=g[i],dy=b[0]-a[0],dx=b[1]-a[1];let t0=0,t1=1,ok=true;
    for(const [p,q] of [[-dx,a[1]-B.W],[dx,B.E-a[1]],[-dy,a[0]-B.S],[dy,B.N-a[0]]]){if(p===0){if(q<0){ok=false;break}continue}const t=q/p;if(p<0){if(t>t1){ok=false;break}if(t>t0)t0=t}else{if(t<t0){ok=false;break}if(t<t1)t1=t}}
    if(!ok){cur=null;continue}const P=t=>t===0?a:t===1?b:[a[0]+t*dy,a[1]+t*dx];
    if(!cur||t0>0){cur=[P(t0)];out.push(cur)}cur.push(P(t1));if(t1<1)cur=null}
  return out.filter(c=>c.length>1)}
// MVT đa giác: vòng chiều dương (diện tích > 0 trên lưới ô, y hướng xuống ≡ lat hướng lên đảo dấu) = vòng ngoài, các vòng sau nó là lỗ
function mvtPolys(parts){const A=r=>{let s=0;for(let i=1;i<r.length;i++)s+=(r[i][1]-r[i-1][1])*(r[i][0]+r[i-1][0]);return s};const out=[];let sg=0;
  for(const r of parts){if(r.length<4)continue;const a=A(r);if(!out.length||(Math.sign(a)===sg)){if(!out.length)sg=Math.sign(a)||1;out.push([r])}else out[out.length-1].push(r)}return out}
// nối các phần cùng con sông bị cắt ở mép ô (đầu – cuối trùng nhau ≤ ~2 m)
function stitchLines(lines){const k=q=>q[0].toFixed(5)+','+q[1].toFixed(5),near=(a,b)=>Math.abs(a[0]-b[0])<2e-5&&Math.abs(a[1]-b[1])<2e-5;
  const same=(a,b)=>a.tags.waterway===b.tags.waterway&&a.tags.name===b.tags.name;const live=lines.map(l=>({tags:l.tags,g:l.g.slice()}));
  for(let pass=0;pass<2;pass++){const byStart=new Map();for(const l of live)if(l.g){const kk=k(l.g[0]);(byStart.get(kk)||byStart.set(kk,[]).get(kk)).push(l)}
    for(const l of live){if(!l.g)continue;for(let guard=0;guard<50;guard++){const e=l.g[l.g.length-1];const c=(byStart.get(k(e))||[]).find(m=>m!==l&&m.g&&same(m,l)&&near(m.g[0],e));if(!c)break;l.g.push(...c.g.slice(1));c.g=null}}}
  return live.filter(l=>l.g)}
// điểm trong đa giác nhiều vòng (chẵn–lẻ: vòng trong = đảo/cồn)
function inRings(p,rings){let c=false;for(const r of rings){for(let i=0,j=r.length-1;i<r.length;j=i++){const [yi,xi]=r[i],[yj,xj]=r[j];if(((yi>p[0])!==(yj>p[0]))&&(p[1]<(xj-xi)*(p[0]-yi)/(yj-yi)+xi))c=!c}}return c}
// điểm đại diện của đa giác (lấy mẫu đỉnh, để đo khoảng cách tới dòng chảy)
const ringPts=(rings,n=40)=>{const a=rings.flat();if(a.length<=n)return a;const st=a.length/n;return Array.from({length:n},(_,i)=>a[Math.floor(i*st)])};
const ringCenter=rings=>{const a=rings[0];let la=0,lo=0;for(const q of a){la+=q[0];lo+=q[1]}return[la/a.length,lo/a.length]};
// ---- mạng sông cho lớp "An toàn ăn cá" (bản đồ iOS) ----
// Vào: lines [{g,ww,name,…}], polys [{rings}]. Ra: lines tách thành các đoạn TRONG / NGOÀI mặt nước
//  · ip = chỉ số mặt nước chứa đoạn (−1: ngoài) – đường tim sông nằm trong đa giác sông không vẽ thành nét mảnh nữa,
//    mà dùng để tô dải màu bên trong mặt nước (đường tim nhánh sông chạy vào sông chính = vệt hoà trộn ở cửa nhánh);
//  · j0/j1 = chỗ nối ở đầu / cuối đoạn: [đoạn khác, đỉnh của nó, 1 = cùng dòng nước (nối tiếp) | 0 = nhánh đổ vào];
//  · polys thêm w = bề rộng ước lượng (m) = 2·diện tích / chu vi.
function waterTopo(lines,polys){const M=111320,cosL=Math.cos(((polys[0]&&polys[0].rings[0][0][0])||(lines[0]&&lines[0].g[0][0])||10)*Math.PI/180);
  const dm=(a,b)=>Math.hypot((a[0]-b[0])*M,(a[1]-b[1])*M*cosL);
  // chia nhỏ đoạn > 60 m (dải màu đổi dần theo khoảng cách cần đủ điểm)
  const dens=g=>{const o=[g[0]];for(let i=1;i<g.length;i++){const n=Math.ceil(dm(g[i-1],g[i])/60);for(let k=1;k<n;k++)o.push([+(g[i-1][0]+(g[i][0]-g[i-1][0])*k/n).toFixed(6),+(g[i-1][1]+(g[i][1]-g[i-1][1])*k/n).toFixed(6)]);o.push(g[i])}return o};
  // lưới bao các mặt nước (ô 0,01°)
  const C=.01,grid=new Map(),cell=(la,lo)=>Math.floor(la/C)+':'+Math.floor(lo/C);
  const pb=polys.map((p,i)=>{let s=90,w=180,n=-90,e=-180;for(const q of p.rings[0]){if(q[0]<s)s=q[0];if(q[0]>n)n=q[0];if(q[1]<w)w=q[1];if(q[1]>e)e=q[1]}
    for(let a=Math.floor(s/C);a<=Math.floor(n/C);a++)for(let b=Math.floor(w/C);b<=Math.floor(e/C);b++){const k=a+':'+b;(grid.get(k)||grid.set(k,[]).get(k)).push(i)}return[s,w,n,e]});
  const inPoly=q=>{for(const i of grid.get(cell(q[0],q[1]))||[]){const b=pb[i];if(q[0]<b[0]||q[0]>b[2]||q[1]<b[1]||q[1]>b[3])continue;if(inRings(q,polys[i].rings))return i}return-1};
  // bề rộng mặt nước
  for(const p of polys){const r=p.rings[0];let A=0,P=0;for(let i=1;i<r.length;i++){const x0=r[i-1][1]*M*cosL,y0=r[i-1][0]*M,x1=r[i][1]*M*cosL,y1=r[i][0]*M;A+=x0*y1-x1*y0;P+=Math.hypot(x1-x0,y1-y0)}
    p.w=Math.round(Math.max(5,Math.min(3000,P>0?Math.abs(A)/P*2:5)))}
  // tách đường theo trong / ngoài mặt nước (điểm cắt tìm bằng chia đôi đoạn)
  const out=[];
  lines.forEach((l,li)=>{const g=l.g,ins=g.map(inPoly);let cur=[g[0]],ip=ins[0];const runs=[];
    for(let i=1;i<g.length;i++){if(ins[i]===ip){cur.push(g[i]);continue}
      let a=g[i-1],b=g[i];for(let k=0;k<10;k++){const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(inPoly(m)===ip)a=m;else b=m}
      const x=[+a[0].toFixed(6),+a[1].toFixed(6)];cur.push(x);runs.push({g:cur,ip});cur=[x,g[i]];ip=ins[i]}
    runs.push({g:cur,ip});
    // bỏ mẩu ngắn < 15 m kẹp giữa (sai số mép) – gộp vào đoạn trước
    const rs=[];for(const r of runs){let L=0;for(let i=1;i<r.g.length;i++)L+=dm(r.g[i-1],r.g[i]);if(rs.length&&L<15){rs[rs.length-1].g.push(...r.g.slice(1));continue}rs.push(r)}
    rs.forEach((r,k)=>out.push({...l,g:dens(r.g),ip:r.ip,_o:li,_k:k}))});
  // chỗ nối: đầu/cuối mỗi đoạn ↔ đỉnh gần nhất (≤ 15 m) của đoạn khác
  const V=1.5e-4,vg=new Map(),vk=(la,lo)=>Math.floor(la/V)+':'+Math.floor(lo/V);
  out.forEach((l,li)=>l.g.forEach((q,vi)=>{const k=vk(q[0],q[1]);(vg.get(k)||vg.set(k,[]).get(k)).push([li,vi])}));
  const named=(a,b)=>a.name&&a.name===b.name;
  for(let li=0;li<out.length;li++){const l=out[li];
    for(const [end,vi] of [['j0',0],['j1',l.g.length-1]]){const q=l.g[vi];let best=null;const a=Math.floor(q[0]/V),b=Math.floor(q[1]/V);
      for(let x=a-1;x<=a+1;x++)for(let y=b-1;y<=b+1;y++)for(const [oi,ov] of vg.get(x+':'+y)||[]){if(oi===li)continue;const o=out[oi],d=dm(q,o.g[ov]);if(d>15)continue;
        const oEnd=ov===0||ov===o.g.length-1,sameLine=o._o===l._o&&Math.abs(o._k-l._k)===1;
        // ưu tiên: đoạn kề của chính con sông > cùng tên > nối đầu–cuối > gần nhất
        const sc=(sameLine?0:named(o,l)?1:oEnd?2:3)*100+d;if(!best||sc<best.sc)best={sc,oi,ov,same:sameLine||named(o,l)||(oEnd&&o.ww===l.ww&&!o.name&&!l.name)?1:0}}
      l[end]=best?[best.oi,best.ov,best.same]:null}}
  // đường tim kênh chạy vào lòng sông nhưng dừng trước tim sông chính (hay gặp ở OSM): nối tới đỉnh gần nhất của
  // đường tim khác cùng nằm trong mặt nước (≤ 2 lần bề rộng + 300 m, chỉ nối vào dòng rộng hơn) → có vệt hoà trộn thay vì nêm màu cụt
  const inner=out.map((l,i)=>[l,i]).filter(([l])=>l.ip>=0);
  for(const [l,li] of inner)for(const [end,vi] of [['j0',0],['j1',l.g.length-1]]){if(l[end])continue;const q=l.g[vi],lim=2*((polys[l.ip]||{}).w||100)+300;let best=null;
    const wl=egW(l,polys);for(const [o,oi] of inner){if(oi===li||o._o===l._o||egW(o,polys)<=wl)continue;for(let k=0;k<o.g.length;k++){const d=dm(q,o.g[k]);if(d<=lim&&(!best||d<best.d))best={d,oi,k}}}
    if(best)l[end]=[best.oi,best.k,0]}
  for(const l of out){delete l._o;delete l._k}
  return out}
// ---- dải màu PHA LOÃNG ô nhiễm (mô hình tham chiếu – Swift EatGrad.field làm y hệt; test m1 kiểm) ----
// Giá trị 0 = ít rủi ro · 1 = hạn chế · 2 = không nên ăn (kết quả eatAt từng đoạn mẫu ~1,2 km), base[đoạn][đỉnh] (null = chưa tính).
// Lưu lượng ước theo bề rộng (Q ~ W^1,5). Ở chỗ nhánh T đổ vào dòng nhận R:
//   nồng độ hoà trộn hoàn toàn c_mix = (Q_T·c_T + Q_R·c_R)/(Q_T + Q_R);
//   trên R: vệt nước nhánh chưa kịp hoà (~15 lần bề rộng nhánh, 300–1.500 m) + vùng hoà trộn (~10 lần bề rộng R, 0,5–4 km – vùng triều nước đẩy qua lại vài km), xuôi dòng mạnh, ngược dòng (triều) ½;
//   trên T: gần cửa nhánh tiến dần về c_mix (nước triều trộn ngược vào nhánh).
// Cùng một dòng nước (2 đoạn mẫu nối nhau): chuyển dần qua ~500 m thay vì đổi màu đột ngột.
const EG={W:{river:120,canal:25,stream:8,drain:4,ditch:3},LS:500};
// kênh/rạch đô thị OSM hay gắn waterway=river (Thị Nghè, Nhiêu Lộc…) → bề rộng theo tên
const egW=(l,polys)=>{const n=(l.name||'').toLowerCase(),d=/^(kênh|kinh|k\.)/.test(n)?25:/^(rạch|r\.|lạch|ngòi|mương)/.test(n)?15:EG.W[l.ww]||5;return d===120&&l.ip>=0&&polys[l.ip]?Math.max(d,polys[l.ip].w||0):d};
function eatGrad(lines,polys,base){const M=111320,cl=(x,a,b)=>Math.max(a,Math.min(b,x));
  const cum=lines.map(l=>{const c=[0],k=Math.cos(l.g[0][0]*Math.PI/180);for(let i=1;i<l.g.length;i++)c.push(c[i-1]+Math.hypot((l.g[i][0]-l.g[i-1][0])*M,(l.g[i][1]-l.g[i-1][1])*M*k));return c});
  const W=lines.map(l=>egW(l,polys)),Q=W.map(w=>w**1.5),at=(li,vi)=>base[li]?base[li][vi]:null;
  const inc=lines.map(()=>[]);   // nhánh đổ vào: [đỉnh nhận, nhánh, đỉnh cửa nhánh]
  lines.forEach((l,li)=>{for(const [j,vi] of [[l.j0,0],[l.j1,l.g.length-1]])if(j&&!j[2])inc[j[0]].push([j[1],li,vi])});
  return lines.map((l,li)=>{const b=base[li]||[],c=cum[li],n=l.g.length;
    const jt=[];for(let i=1;i<n;i++)if(b[i]!=null&&b[i-1]!=null&&b[i]!==b[i-1])jt.push(i);
    return l.g.map((_,g)=>{const s=b[g];if(s==null)return null;let v=s;
      for(const i of jt){const o=g<i?b[i]:b[i-1];v+=(o-s)*.5*Math.exp(-Math.abs(c[i]-c[g])/EG.LS)}
      for(const [j,vi] of [[l.j0,0],[l.j1,n-1]]){if(!j)continue;const o=at(j[0],j[1]),e=b[vi];if(o==null||e==null)continue;const d=Math.abs(c[g]-c[vi]);
        if(j[2])v+=(o-e)*.5*Math.exp(-d/EG.LS);
        else{const mix=(Q[li]*e+Q[j[0]]*o)/(Q[li]+Q[j[0]]);v+=(mix-e)*Math.exp(-d/cl(10*W[li],200,800))}}
      for(const [vi,t,tv] of inc[li]){const cT=at(t,tv),cR=b[vi];if(cT==null||cR==null)continue;const mix=(Q[t]*cT+Q[li]*cR)/(Q[t]+Q[li]);
        const d=Math.abs(c[g]-c[vi])/(g>=vi?1:.5);v+=(mix-cR)*Math.exp(-d/cl(10*W[li],500,4000))+(cT-mix)*.7*Math.exp(-d/cl(15*W[t],300,1500))}
      return Math.round(cl(v,0,2)*100)/100})})}
