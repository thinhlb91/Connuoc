// ================= ỐNG KÍNH: ĐO DÒNG CHẢY (chạy trên máy, không AI) =================
// Quay ~5 giây mặt nước, chạm vào vật đang trôi (bọt, lá, rác) → bám theo vật qua từng khung hình (so khớp khối ảnh),
// chiếu từng vị trí xuống MẶT NƯỚC PHẲNG theo góc nghiêng điện thoại + độ cao cầm máy + góc nhìn camera → tốc độ (m/s).
// Phần tính toán ở đây không dùng DOM (test được trong Node); giao diện ở cuối tệp (chỉ chạy trên web).

// ---- bám vật: khung = {w,h,g: Uint8Array ảnh xám}; p0 = [x,y] (pixel của khung) ----
function lfSad(A,B,w,ax,ay,bx,by,r){let s=0;for(let dy=-r;dy<=r;dy++){const ia=(ay+dy)*w,ib=(by+dy)*w;for(let dx=-r;dx<=r;dx++)s+=Math.abs(A[ia+ax+dx]-B[ib+bx+dx])}return s}
function lensTrack(frames,p0,opt){opt=opt||{};const r=opt.patch||7,R=opt.search||14;if(!frames.length)return{pts:[],q:0};
  const {w,h}=frames[0];let [x,y]=p0.map(Math.round);const pts=[[x,y]];let bad=0,qs=[];
  const inb=(a,b)=>a-r-1>=0&&b-r-1>=0&&a+r+1<w&&b+r+1<h;
  let ref=frames[0].g,rx=x,ry=y;    // khối mẫu: cập nhật mỗi khung (vật đổi dáng dần)
  for(let i=1;i<frames.length;i++){const F=frames[i].g;let best=1e18,bx=x,by=y;
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const nx=x+dx,ny=y+dy;if(!inb(nx,ny))continue;const s=lfSad(ref,F,w,rx,ry,nx,ny,r);if(s<best){best=s;bx=nx;by=ny}}
    const q=best/((2*r+1)**2);qs.push(q);if(q>opt.maxErr||best===1e18)bad++;
    x=bx;y=by;pts.push([x,y]);ref=F;rx=x;ry=y;if(!inb(x,y))break}
  qs.sort((a,b)=>a-b);return{pts,err:qs.length?qs[qs.length>>1]:0,bad}}
// ---- chiếu điểm ảnh xuống mặt nước: camera nghiêng xuống pitch (độ, so với phương ngang), cao hM (m), góc nhìn cạnh dài fovL (độ) ----
function lensGround(u,v,w,h,pitch,hM,fovL){const f=(Math.max(w,h)/2)/Math.tan((fovL||65)*Math.PI/360);
  const rx=(u-w/2)/f,ry=(v-h/2)/f,rz=1,t0=pitch*Math.PI/180;
  const Yd=ry*Math.cos(t0)+rz*Math.sin(t0),Z=rz*Math.cos(t0)-ry*Math.sin(t0);if(Yd<=1e-3)return null;   // tia không chạm mặt nước (trên đường chân trời)
  const t=hM/Yd;return[rx*t,Z*t]}
// tốc độ (m/s) từ chuỗi điểm (pixel) lấy mẫu đều fps
function lensSpeed(pts,fps,w,h,pitch,hM,fovL){const G=pts.map(p=>lensGround(p[0],p[1],w,h,pitch,hM,fovL)).filter(Boolean);if(G.length<4)return null;
  const step=[];for(let i=1;i<G.length;i++)step.push(Math.hypot(G[i][0]-G[i-1][0],G[i][1]-G[i-1][1])*fps);
  const s=[...step].sort((a,b)=>a-b);const a=Math.floor(s.length*.15),b=Math.ceil(s.length*.85);const mid=s.slice(a,Math.max(a+1,b));
  const v=mid.reduce((x,y)=>x+y,0)/mid.length;
  // độ đều: hệ số biến thiên giữa các bước (vật bị lạc / máy rung → lớn)
  const mean=step.reduce((x,y)=>x+y,0)/step.length,sd=Math.sqrt(step.reduce((x,y)=>x+(y-mean)**2,0)/step.length);
  const dist=Math.hypot(G[G.length-1][0]-G[0][0],G[G.length-1][1]-G[0][1]);
  return{v:Math.round(v*100)/100,lo:Math.round(v*.7*100)/100,hi:Math.round(v*1.3*100)/100,cv:mean?sd/mean:9,dist:Math.round(dist*10)/10,n:G.length}}
// đo tay: thả lá/que, đếm giây trôi qua một đoạn bờ (m)
function lensManualSpeed(m,s){m=+m;s=+s;if(!(m>0)||!(s>0))return null;const v=m/s;return{v:Math.round(v*100)/100,lo:Math.round(v*.85*100)/100,hi:Math.round(v*1.15*100)/100,manual:1}}
// góc nghiêng camera xuống dưới so với phương ngang từ DeviceOrientation (điện thoại dọc): beta 90° = dựng đứng nhìn thẳng
function lensPitch(beta){if(beta==null||isNaN(beta))return null;return Math.max(0,Math.min(89,90-beta))}

// ================= GIAO DIỆN (web) =================
const LF={stream:null,raf:0,frames:[],rec:false,p0:null,res:null,pitch:null,h:1.4,err:null,manual:false,t0:0,ori:null};
const LF_H=[[0.8,'Ngồi sát nước'],[1.4,'Đứng trên bờ'],[3,'Trên cầu thấp'],[6,'Trên cầu cao']];
function lensFlowStop(){if(LF.raf)cancelAnimationFrame(LF.raf);LF.raf=0;LF.rec=false;if(LF.stream){LF.stream.getTracks().forEach(t=>t.stop());LF.stream=null}
  if(LF.ori){removeEventListener('deviceorientation',LF.ori);LF.ori=null}}
function lensFlowHTML(){const R=LF.res;let out='';
  if(R){const rig=lensRig(R.v),cf=lensCurrentFish(R.v,lensLocal(),effWater());let tide='';
    try{const c=cond(Date.now());if(c.tide){const sl=series(S.mar,'sea_level_height_msl');const ex=tideExtremes(sl,Date.now(),Date.now()+DAY)[0];
      tide=`<div class="card"><h3>🌊 Con nước</h3><div>Nước đang ${c.tide.up?'lên':'xuống'}${ex?`, dự kiến đứng lúc <b style="color:var(--sun)">${hm(ex.t)}</b>`:''}.</div><div class="hint">Lúc nước đứng chuyển con, cá thường ăn mạnh.</div></div>`}}catch(e){}
    out=`<div class="card" style="text-align:center"><h3 style="justify-content:center">Tốc độ mặt nước</h3><div class="lbig">${fmtM(R.v).replace(/,0$/,'')} m/s</div>
        <span class="pill">${esc(rig.level)} · khoảng ${fmtM(R.lo)}–${fmtM(R.hi)}</span>${R.manual?'<div class="hint">Đo tay theo vật trôi</div>':`<div class="hint">Đo trên ${R.dist} m mặt nước · máy nghiêng ${Math.round(LF.pitch)}° · cao ${fmtM(LF.h)} m</div>`}</div>
      <div class="card"><h3>🎣 Đồ nghề</h3><div>Câu đáy / lăng xê: chì <b>${rig.bottom[0]}–${rig.bottom[1]} g</b>${rig.float?` · câu phao: phao <b>${rig.float[0]}–${rig.float[1]} g</b>`:''}.</div><div class="hint">${esc(rig.note)} Tốc độ sát đáy thường chậm hơn mặt nước 15–20% (đã tính vào bảng chì).</div></div>
      ${tide}<div class="card"><h3>🐟 Loài hợp dòng này</h3><div>${cf.like.length?esc(cf.like.join(', '))+(cf.flowing?' (thích nước chảy)':' (thích nước lặng)'):'—'}</div>${cf.avoid.length?`<div class="hint">Ít hợp: ${esc(cf.avoid.join(', '))}</div>`:''}</div>
      <button class="btn ghost" id="lfAgain">Đo lại</button>`;return out}
  const hs=`<div class="chips" style="margin-top:8px">${LF_H.map(([v,n])=>`<button class="chip sm ${LF.h===v?'on':''}" data-lfh="${v}">${n} (${fmtM(v)} m)</button>`).join('')}</div>`;
  if(LF.manual)return`<div class="card"><h3>✋ Đo tay</h3><div class="hint">Thả một chiếc lá hoặc que xuống nước, đếm số giây nó trôi hết một đoạn bờ đã biết dài (ví dụ 5 bước chân ≈ 3,5 m).</div>
      <div class="lpick" style="margin-top:8px"><input id="lfM" class="inp" type="number" inputmode="decimal" placeholder="Quãng đường (m)" value="5"><input id="lfS" class="inp" type="number" inputmode="decimal" placeholder="Số giây"></div>
      <button class="btn" id="lfManGo">Tính tốc độ</button>${LF.err?`<div class="err">${esc(LF.err)}</div>`:''}<button class="btn ghost sm" id="lfCam">📷 Đo bằng camera</button></div>`;
  return`<div class="card"><div class="hint" style="margin-top:0">Giữ máy ngang ngực, chĩa xuống mặt nước (nghiêng 25–60°). <b>Chạm vào bọt, lá hoặc rác đang trôi</b>, rồi bấm Đo 5 giây.</div>${hs}</div>
    <div class="lvid" id="lfBox"><video id="lfVid" playsinline muted autoplay></video><canvas class="ov" id="lfOv"></canvas>
      <div class="lhud"><span id="lfTilt">Máy nghiêng —</span><span id="lfRec">${LF.p0?'Đã chọn vật trôi':'Chạm vào vật trôi'}</span></div></div>
    <button class="btn" id="lfGo" ${LF.p0?'':'disabled'}>⏺ Đo 5 giây</button>${LF.err?`<div class="err">${esc(LF.err)}</div>`:''}
    <button class="btn ghost sm" id="lfMan">✋ Không dùng camera – đo tay</button>`}
async function renderLensFlow(el){if(typeof lensARStop==='function')lensARStop();el.innerHTML=lensFlowHTML();if(LF.res||LF.manual){lensFlowStop();return}
  const v=$('lfVid');if(!v)return;
  if(!LF.ori){LF.ori=e=>{const p=lensPitch(e.beta);if(p!=null)LF.pitch=p;const t=$('lfTilt');if(t)t.textContent=p==null?'Không đọc được góc nghiêng':`Máy nghiêng ${Math.round(p)}° ${p>=25&&p<=60?'✓':'(nên 25–60°)'}`};addEventListener('deviceorientation',LF.ori)}
  try{if(!LF.stream)LF.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280}},audio:false});v.srcObject=LF.stream;await v.play().catch(()=>{})}
  catch(e){LF.manual=true;LF.err='Không mở được camera ('+(e.name||'lỗi')+') – dùng cách đo tay.';renderLens();return}
  const box=$('lfBox');box.onpointerdown=e=>{const b=v.getBoundingClientRect();LF.p0=[(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];$('lfGo').disabled=false;$('lfRec').textContent='Đã chọn vật trôi';lfDraw()};
  lfDraw()}
function lfDraw(pts,w,h){const c=$('lfOv'),v=$('lfVid');if(!c||!v)return;const b=v.getBoundingClientRect();c.width=b.width*devicePixelRatio;c.height=b.height*devicePixelRatio;const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
  g.lineWidth=3*devicePixelRatio;g.strokeStyle='#4FE3C1';
  if(pts&&pts.length>1){g.setLineDash([6,6]);g.beginPath();pts.forEach((p,i)=>{const x=p[0]/w*c.width,y=p[1]/h*c.height;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.setLineDash([])}
  const p=pts&&pts.length?[pts[pts.length-1][0]/w,pts[pts.length-1][1]/h]:LF.p0;if(p){g.beginPath();g.arc(p[0]*c.width,p[1]*c.height,16*devicePixelRatio,0,7);g.stroke()}}
function lfGrab(v,W){const k=W/v.videoWidth,H=Math.round(v.videoHeight*k);const c=lfGrab.c||(lfGrab.c=document.createElement('canvas'));c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(v,0,0,W,H);
  const d=g.getImageData(0,0,W,H).data,o=new Uint8Array(W*H);for(let i=0,j=0;i<o.length;i++,j+=4)o[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;return{w:W,h:H,g:o}}
async function lfRecord(){const v=$('lfVid');if(!v||!LF.p0||LF.rec)return;if(LF.pitch==null){LF.err='Chưa đọc được góc nghiêng của máy – thử đo tay.';LF.manual=true;renderLens();return}
  LF.rec=true;LF.err=null;const W=320,fps=12,N=5*fps;const frames=[];$('lfGo').disabled=true;const pitch0=LF.pitch;let pmin=pitch0,pmax=pitch0;
  for(let i=0;i<N;i++){frames.push(lfGrab(v,W));pmin=Math.min(pmin,LF.pitch);pmax=Math.max(pmax,LF.pitch);const r=$('lfRec');if(r)r.textContent=`● Đang đo ${((i+1)/fps).toFixed(1)} / 5 s`;await new Promise(r=>setTimeout(r,1000/fps))}
  LF.rec=false;const f0=frames[0];const tr=lensTrack(frames,[LF.p0[0]*f0.w,LF.p0[1]*f0.h],{maxErr:40});lfDraw(tr.pts,f0.w,f0.h);
  const sp=lensSpeed(tr.pts,fps,f0.w,f0.h,(pmin+pmax)/2,LF.h,65);
  if(!sp||pmax-pmin>12||tr.bad>N*.3||sp.cv>.9){LF.err=pmax-pmin>12?'Máy bị nghiêng/rung khi đo – giữ máy yên rồi đo lại.':'Không bám được vật trôi – chọn vật rõ hơn (bọt trắng, lá) rồi đo lại.';LF.p0=null;renderLens();return}
  LF.pitch=(pmin+pmax)/2;LF.res=sp;renderLens()}
document.addEventListener('click',e=>{const q=s=>e.target.closest(s);let x;
  if(x=q('[data-lfh]')){LF.h=+x.dataset.lfh;renderLens();return}
  if(q('#lfGo')){lfRecord();return}
  if(q('#lfAgain')){LF.res=null;LF.p0=null;LF.err=null;renderLens();return}
  if(q('#lfMan')){lensFlowStop();LF.manual=true;LF.err=null;renderLens();return}
  if(q('#lfCam')){LF.manual=false;LF.err=null;renderLens();return}
  if(q('#lfManGo')){const r=lensManualSpeed($('lfM').value,$('lfS').value);if(!r){LF.err='Nhập quãng đường (m) và số giây lớn hơn 0.';renderLens();return}LF.res=r;LF.err=null;renderLens();return}});
