// ================= ỐNG KÍNH: KÍNH CÂU (camera + la bàn, chạy trên máy) =================
// Hướng camera ra sông → nhãn hiện đúng hướng thật: nước chảy về đâu, gió, mặt trời, con nước, nguồn thải, ngã ba sông, điểm câu.
// Dữ liệu (lensARContext) lấy 1 lần từ các phần engine sẵn có: bản đồ vector OSM (hướng vẽ đường sông = hướng nước chảy),
// thời tiết Open-Meteo, SunCalc, mô hình triều, nguồn thải tính sẵn (ps_*), điểm câu. Không dùng ARKit / 3D – chỉ vẽ phẳng theo hướng.
// Không có bản đồ độ sâu kênh rạch → không vẽ "hố sâu"; chỉ đánh dấu ngã ba, cửa cống – nơi thường sâu và có cá.

const lensDeg=r=>r*180/Math.PI,lensRad=d=>d*Math.PI/180;
function lensBearing(a,b,c,d){const y=Math.sin(lensRad(d-b))*Math.cos(lensRad(c)),x=Math.cos(lensRad(a))*Math.sin(lensRad(c))-Math.sin(lensRad(a))*Math.cos(lensRad(c))*Math.cos(lensRad(d-b));return(lensDeg(Math.atan2(y,x))+360)%360}
const lensRel=(brg,head)=>((brg-head+540)%360)-180;          // -180..180: âm = bên trái hướng nhìn
// vị trí ngang trên màn hình rộng w (góc nhìn ngang hfov độ); ngoài khung → {edge:'l'|'r'}
function lensScreenX(brg,head,hfov,w){const r=lensRel(brg,head);if(Math.abs(r)>hfov/2)return{edge:r<0?'l':'r',rel:r};return{x:w/2+r/hfov*w,rel:r}}
function lensDir8(d){return['Bắc','Đông Bắc','Đông','Đông Nam','Nam','Tây Nam','Tây','Tây Bắc'][Math.round(((d%360)+360)%360/45)%8]}
// la bàn: iOS Safari webkitCompassHeading (đã là hướng bắc); Android deviceorientationabsolute alpha (ngược chiều kim đồng hồ)
function lensHeading(e,screenAngle){if(!e)return null;let h=null;if(e.webkitCompassHeading!=null&&!isNaN(e.webkitCompassHeading))h=e.webkitCompassHeading;
  else if(e.absolute&&e.alpha!=null)h=360-e.alpha;else return null;return((h+(screenAngle||0))%360+360)%360}
// lọc nhiễu la bàn (trung bình theo vòng tròn, có trọng số)
function lensSmoothHeading(prev,h,k){if(prev==null)return h;const d=lensRel(h,prev);return(prev+d*(k||.25)+360)%360}

// ---- ngữ cảnh tại chỗ đứng ----
async function lensARContext(lat,lon,R){R=R||500;const now=Date.now();const out={at:now,lat,lon,arrows:[],points:[],notes:[]};
  // 1) hướng nước chảy: đường sông/kênh gần nhất (OSM vẽ theo hướng chảy), vùng có triều: nước lên thì chảy ngược
  try{let det=await detectWater(lat,lon,false);
    // đứng trên bờ sông rộng (sông Đồng Nai, sông Hậu rộng ~1 km): đường tim sông có khi cách vài trăm mét → tìm rộng hơn;
    // nhận sông lớn trong 1,2 km, kênh rạch nhỏ trong 400 m
    if(!det||det.kind!=='line'){const w=await detectWater(lat,lon,true);const lim=w&&w.el&&w.el.tags&&w.el.tags.waterway==='river'?1200:400;if(w&&w.kind==='line'&&(w.snapD||w.d||0)<=lim)det=w}
    if(det&&det.kind==='line'){const A=det.g[det.i],B=det.g[det.i+1];let brg=lensBearing(A[0],A[1],B[0],B[1]);const tags=det.el.tags||{};const tidal=tidalAt(lat,lon,tags);
      let rev=false;try{const c=cond(now);if(tidal&&c.tide&&c.tide.up)rev=true}catch(e){}
      if(rev)brg=(brg+180)%360;
      out.water={name:tags.name||null,kind:tags.waterway||null,dist:Math.round(det.d||0),tidal};
      out.arrows.push({k:'flow',brg:Math.round(brg),n:`Nước chảy ${rev?'ngược (nước lên)':''} → ${lensDir8(brg)}`.replace('  ',' '),c:'#4FE3C1'})}
    else if(det&&det.kind==='area')out.water={name:(det.el.tags||{}).name||null,kind:'area'};
  }catch(e){out.notes.push('Không đọc được bản đồ sông, kênh')}
  // 2) gió (hướng gió THỔI TỚI = hướng gió + 180)
  try{if(S.wx){const C=S.wx.current||{};const g=k=>C[k]!=null?C[k]:at(series(S.wx,k),now);const wd=g('wind_direction_10m'),ws=g('wind_speed_10m');
    if(wd!=null&&ws!=null)out.arrows.push({k:'wind',brg:Math.round((wd+180)%360),n:`Gió ${lensDir8(wd)} ${Math.round(ws)} km/h`,c:'#7CC8FF',from:Math.round(wd),kmh:Math.round(ws)})}}catch(e){}
  // 3) mặt trời
  try{const p=SunCalc.getPosition(new Date(now),lat,lon);const brg=(lensDeg(p.azimuth)+180)%360,alt=lensDeg(p.altitude);const a=astro(dayStart(now));
    out.sun={brg:Math.round(brg),alt:Math.round(alt),set:a.sunset,rise:a.sunrise,
      n:alt>0?`Mặt trời ${lensDir8(brg)}, lặn ${hm(a.sunset)}`:`Mặt trời đã lặn · mọc ${hm(a.sunrise+(now>a.sunrise?DAY:0))}`,
      shade:alt>0?`Bờ phía ${lensDir8((brg+180)%360)} có bóng râm (nắng chiếu từ ${lensDir8(brg)})`:null}}catch(e){}
  // 4) con nước
  try{const c=cond(now);if(c.tide){const sl=series(S.mar,'sea_level_height_msl');const ex=tideExtremes(sl,now,now+DAY)[0];out.tide={up:c.tide.up,next:ex?ex.t:null,n:`Nước ${c.tide.up?'lên':'xuống'}${ex?' · đứng '+hm(ex.t):''}`}}}catch(e){}
  // trong đất liền (kênh rạch TP.HCM, ĐBSCL): Open-Meteo Marine chỉ có lưới biển → không có triều; lấy lần nước đứng kế tiếp ở trạm KTTV
  // gần nhất như tab Dự báo (cùng điều kiện tideShow(): nước lợ/mặn, hoặc nước ngọt vùng triều; trạm ≤ KTTV_FAR km)
  try{if(!out.tide&&tideShow()&&typeof kttvNear==='function'){const n=kttvNear(lat,lon);
    if(n&&n.d<=KTTV_FAR){const nx=kttvEvents(n.s).find(e=>e.t>now);if(nx)out.tide={up:!!nx.hi,next:nx.t,n:`Nước ${nx.hi?'lên':'xuống'} · đứng ${hm(nx.t)} (trạm ${n.s.name}${n.d>KTTV_NEAR?', cách '+Math.round(n.d)+' km':''})`}}}}catch(e){}
  // 5) nguồn thải tính sẵn trong bán kính R
  const d=R/111000,dl=d/Math.cos(lensRad(lat));
  try{const ps=await wqSources(lat-d,lon-dl,lat+d,lon+dl);for(const s of ps||[]){const m=dist(lat,lon,s.c[0],s.c[1])*1000;if(m>R)continue;
      out.points.push({k:'risk',brg:Math.round(lensBearing(lat,lon,s.c[0],s.c[1])),m:Math.round(m),n:s.n.split(' – ').pop(),ic:s.ic,c:'#FF8A65'})}}catch(e){}
  // 6) ngã ba sông/kênh: đỉnh dùng chung bởi ≥ 3 nhánh đường nước
  try{const T=await vtWater(lat-d,lon-dl,lat+d,lon+dl);const cnt=new Map();const key=p=>p[0].toFixed(5)+','+p[1].toFixed(5);
    for(const l of T.lines){const g=l.g;g.forEach((p,i)=>{const k=key(p);const v=cnt.get(k)||{p,n:0};v.n+=(i===0||i===g.length-1)?1:2;cnt.set(k,v)})}
    const J=[...cnt.values()].filter(v=>v.n>=3).map(v=>({p:v.p,m:dist(lat,lon,v.p[0],v.p[1])*1000})).filter(v=>v.m<=R&&v.m>15).sort((a,b)=>a.m-b.m);
    const kept=[];for(const j of J){if(kept.some(k=>dist(k.p[0],k.p[1],j.p[0],j.p[1])*1000<60))continue;kept.push(j);if(kept.length>=3)break}
    for(const j of kept)out.points.push({k:'junction',brg:Math.round(lensBearing(lat,lon,j.p[0],j.p[1])),m:Math.round(j.m),n:'Ngã ba sông, rạch',ic:'🎣',c:'#4FE3C1'})}catch(e){}
  // 7) điểm câu tham khảo trong 2 km
  try{SPOTS.forEach(s=>{const m=dist(lat,lon,s[2],s[3])*1000;if(m<=2000&&m>30)out.points.push({k:'spot',brg:Math.round(lensBearing(lat,lon,s[2],s[3])),m:Math.round(m),n:s[0],ic:'📍',c:'#FFC36B'})})}catch(e){}
  out.points.sort((a,b)=>a.m-b.m);out.points=out.points.slice(0,12);return out}

// ================= GIAO DIỆN (web) =================
const LA={stream:null,ctx:null,head:null,raf:0,ori:null,on:{flow:1,wind:1,sun:1,risk:1,junction:1,spot:1},err:null,loading:false,perm:null,at:0};
const LA_LAYERS=[['flow','Hướng nước chảy'],['wind','Gió'],['sun','Mặt trời & bóng râm'],['risk','Nguồn ô nhiễm'],['junction','Ngã ba sông'],['spot','Điểm câu']];
function lensARStop(){if(LA.raf)cancelAnimationFrame(LA.raf);LA.raf=0;if(LA.stream){LA.stream.getTracks().forEach(t=>t.stop());LA.stream=null}
  if(LA.ori){removeEventListener('deviceorientationabsolute',LA.ori);removeEventListener('deviceorientation',LA.ori);LA.ori=null}}
function lensARItems(){const C=LA.ctx;if(!C)return[];const it=[];
  for(const a of C.arrows)if(LA.on[a.k])it.push({brg:a.brg,n:a.n,c:a.c,arrow:1,k:a.k});
  if(C.sun&&LA.on.sun&&C.sun.alt>-2)it.push({brg:C.sun.brg,n:'☀️ '+C.sun.n,c:'#FFC36B',k:'sun'});
  for(const p of C.points)if(LA.on[p.k])it.push({brg:p.brg,n:`${p.ic} ${p.n} · ${p.m} m`,c:p.c,m:p.m,k:p.k});return it}
// la bàn phẳng (khi không có camera / la bàn): bắc ở trên, mỗi mục là một chấm theo hướng
function lensRadar(){const C=LA.ctx;if(!C)return'';const R=120,cx=150,cy=150;const it=lensARItems();
  const dots=it.map(x=>{const a=lensRad(x.brg),r=x.arrow||x.k==='sun'?R:Math.max(30,Math.min(R,(x.m||R)/500*R));const X=cx+Math.sin(a)*r,Y=cy-Math.cos(a)*r;
    return x.arrow?`<line x1="${cx}" y1="${cy}" x2="${X}" y2="${Y}" stroke="${x.c}" stroke-width="4" marker-end="url(#lah)"/>`:`<circle cx="${X}" cy="${Y}" r="7" fill="${x.c}"/>`}).join('');
  return`<svg viewBox="0 0 300 300" style="width:100%;max-width:320px;display:block;margin:10px auto" role="img" aria-label="La bàn các hướng quanh chỗ đứng">
    <defs><marker id="lah" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#22304E" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${R/2}" fill="none" stroke="#22304E" stroke-dasharray="4 4"/>
    <text x="${cx}" y="22" text-anchor="middle" fill="#8C97B2" font-size="14" font-weight="800">B</text><text x="${cx}" y="292" text-anchor="middle" fill="#8C97B2" font-size="14">N</text>
    <text x="10" y="${cy+5}" fill="#8C97B2" font-size="14">T</text><text x="282" y="${cy+5}" fill="#8C97B2" font-size="14">Đ</text>${dots}<circle cx="${cx}" cy="${cy}" r="5" fill="#EEF2FA"/></svg>`}
function lensARHTML(){const C=LA.ctx;const lay=`<div class="chips" style="margin-top:10px">${LA_LAYERS.map(([k,n])=>`<button class="chip sm ${LA.on[k]?'on':''}" data-lal="${k}">${n}</button>`).join('')}</div>`;
  const list=C?`<div class="card"><h3>Quanh chỗ đứng${C.water&&C.water.name?' · '+esc(C.water.name):''}</h3>
     ${C.tide?`<div>🌊 ${esc(C.tide.n)}</div>`:''}${C.sun&&C.sun.shade?`<div class="hint">${esc(C.sun.shade)}</div>`:''}
     ${lensARItems().map(x=>`<div class="lrow" style="margin-top:6px"><span><b style="color:${x.c}">●</b> ${esc(x.n)}</span><span class="hint" style="margin:0">${x.k==='wind'?'thổi về ':x.k==='flow'?'chảy về ':''}${lensDir8(x.brg)}</span></div>`).join('')||'<div class="hint">Không có gì đáng chú ý trong 500 m.</div>'}
     ${C.notes.map(n=>`<div class="hint">${esc(n)}</div>`).join('')}<div class="hint">Không có bản đồ độ sâu kênh rạch nên app chỉ đánh dấu ngã ba, cửa cống – nơi thường sâu và có cá.</div></div>`:'';
  const cam=`<div class="lvid" id="laBox"><video id="laVid" playsinline muted autoplay></video><div class="lhud"><span id="laHead">🧭 —</span><span>${C&&C.tide?'🌊 '+esc(C.tide.n):''}</span></div><div id="laTags"></div></div>`;
  return`${LA.loading?thinkHTML(['Đang đọc sông, kênh quanh đây…','Đang lấy gió, mặt trời, con nước…','Đang tìm nguồn thải, ngã ba sông…'],'Đang chuẩn bị Kính câu'):''}
    ${LA.err?`<div class="err">${esc(LA.err)}</div>`:''}${LA.perm==='need'?'<button class="btn" id="laPerm">🧭 Bật la bàn</button>':''}
    ${LA.stream||LA.perm!=='nocam'?cam:''}${LA.perm==='nocam'||LA.head==null?lensRadar():''}${lay}${list}`}
function lensARDraw(){const box=$('laBox'),T=$('laTags');if(!box||!T){LA.raf=0;return}const w=box.clientWidth,h=box.clientHeight||w*1.3;
  const hd=$('laHead');if(hd)hd.textContent=LA.head==null?'🧭 Chưa có la bàn':`🧭 ${lensDir8(LA.head)} ${Math.round(LA.head)}°`;
  if(LA.head!=null){const items=lensARItems();const ed={l:0,r:0};
    T.innerHTML=items.map(x=>{const p=lensScreenX(x.brg,LA.head,50,w);
      if(p.edge)return`<div class="ltag" style="${p.edge==='l'?'left:8px;transform:none':'right:8px;left:auto;transform:none'};top:${48+(ed[p.edge]++)*30}px;color:${x.c}">${p.edge==='l'?'← ':''}${esc(x.n)}${p.edge==='r'?' →':''}</div>`;
      const y=x.arrow?h*.62:x.k==='sun'?h*.18:Math.max(h*.25,Math.min(h*.85,h*.85-((x.m||250)/500)*h*.5));
      return`<div class="ltag" style="left:${p.x}px;top:${y}px;color:${x.c}">${x.arrow?(lensRel(x.brg,LA.head)<0?'⬅ ':'➡ '):''}${esc(x.n)}</div>`}).join('')}
  LA.raf=requestAnimationFrame(lensARDraw)}
async function lensARLoad(){if(!S.loc){LA.err='Chưa có vị trí – chọn vị trí ở tab Dự báo trước.';return}
  // bản đã tính lúc thời tiết chưa về (thiếu mục gió) thì tính lại khi đã có S.wx
  if(LA.ctx&&Date.now()-LA.at<10*MIN&&LA.ctx.lat===S.loc.lat&&LA.ctx.lon===S.loc.lon&&(!S.wx||LA.ctx.arrows.some(a=>a.k==='wind')))return;LA.loading=true;renderLens();
  try{LA.ctx=await lensARContext(S.loc.lat,S.loc.lon);LA.at=Date.now()}catch(e){LA.err='Không lấy được dữ liệu quanh chỗ đứng'}finally{LA.loading=false}}
// thời tiết vừa về khi đang mở Kính câu (không camera) → vẽ lại để có mục gió
function lensARWxReady(){if(S.tab==='lens'&&LZ.mode==='ar'&&LA.ctx&&(!LA.stream||LA.head==null))renderLens()}
function lensARCompass(){if(LA.ori)return;LA.ori=e=>{const h=lensHeading(e,(screen.orientation&&screen.orientation.angle)||0);if(h!=null)LA.head=lensSmoothHeading(LA.head,h,.25)};
  addEventListener('deviceorientationabsolute',LA.ori);addEventListener('deviceorientation',LA.ori)}
async function renderLensAR(el){if(typeof lensFlowStop==='function')lensFlowStop();el.innerHTML=lensARHTML();
  if(!LA.ctx&&!LA.loading){await lensARLoad();el.innerHTML=lensARHTML()}
  if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'&&LA.perm==null){LA.perm='need';el.innerHTML=lensARHTML()}
  else if(LA.perm!=='need')lensARCompass();
  const v=$('laVid');if(v&&LA.perm!=='nocam'){try{if(!LA.stream)LA.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});v.srcObject=LA.stream;await v.play().catch(()=>{})}
    catch(e){LA.perm='nocam';el.innerHTML=lensARHTML()}}
  if(!LA.raf)LA.raf=requestAnimationFrame(lensARDraw)}
document.addEventListener('click',async e=>{const q=s=>e.target.closest(s);let x;
  if(x=q('[data-lal]')){LA.on[x.dataset.lal]=LA.on[x.dataset.lal]?0:1;const el=$('lensBody');if(el){el.querySelectorAll('[data-lal]').forEach(b=>b.classList.toggle('on',!!LA.on[b.dataset.lal]));if(!LA.stream||LA.head==null)renderLens()}return}
  if(q('#laPerm')){try{const r=await DeviceOrientationEvent.requestPermission();LA.perm=r==='granted'?'ok':'denied';if(r==='granted')lensARCompass();else LA.err='Chưa cho phép la bàn – vào Cài đặt để bật.'}catch(er){LA.perm='denied'}renderLens()}});
