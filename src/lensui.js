// ================= ỐNG KÍNH: GIAO DIỆN WEB / ANDROID =================
// 4 chế độ: Soi chỗ câu · Soi con cá (ảnh → máy chủ AI Con Nước) · Đo dòng chảy · Kính câu (chạy trên máy, xem lensflow.js / lensar.js)
// Ảnh: thu nhỏ 1024 px, mã hoá lại JPEG (bỏ EXIF) trước khi gửi; máy chủ xử lý xong là xoá. Mất sóng → giữ tạm trên máy
// (tối đa 2 ảnh, 24 giờ), có sóng thì tự gửi. Kết quả gộp lại bằng quy tắc lens.js với dữ liệu "ở đây có cá gì" trên máy.
const LZ={mode:null,ref:'none',img:null,res:null,raw:null,marks:null,busy:false,err:null,job:null,left:null,stopThink:null,queue:[]};
const LZ_STEPS={fish:['Đang gửi ảnh…','Đang tách hình con cá…','Đang so với các loài cá Việt Nam…','Đang kiểm tra cá độc, loài quý hiếm…'],spot:['Đang gửi ảnh…','Đang tách mặt nước, đo rác nổi…','Đang đọc màu nước sát bờ…','Đang ghép với dữ liệu nơi câu…']};
const LZ_MODES=[['spot','🎯','Chỗ câu'],['fish','🐟','Con cá'],['flow','〰️','Dòng chảy'],['ar','🧭','Kính câu']];
function lensApi(){let a=null;try{a=JSON.parse(localStorage.getItem('connuoc_api_override')||localStorage.getItem('connuoc_api'))}catch(e){}   // _override: test / máy chủ thử
  return(a||CN_CFG.api).replace(/\/$/,'')}
function lensDev(){let d=store.get('lens_dev');if(!d){d=Math.random().toString(36).slice(2)+Date.now().toString(36);store.set('lens_dev',d)}return d}
function lensState(){return{loc:S.loc,water:S.water,fish:S.fish,methods:S.methods,store:{habpick:store.get('habpick'),myplace:store.get('myplace')}}}
const lensPct=p=>Math.round(p*100)+'%';
// ---- ảnh: tệp → JPEG ≤ 1024 px (base64, không EXIF) ----
async function lensPrep(file){const url=URL.createObjectURL(file);
  try{const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('Không đọc được ảnh'));i.src=url});
    const k=Math.min(1,1024/Math.max(im.naturalWidth,im.naturalHeight));const w=Math.round(im.naturalWidth*k),h=Math.round(im.naturalHeight*k);
    const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);
    const b64=c.toDataURL('image/jpeg',.85).split(',')[1];return{b64,w,h,url:'data:image/jpeg;base64,'+b64}}
  finally{URL.revokeObjectURL(url)}}
// ---- gửi máy chủ AI ----
async function lensPost(body,ms){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms||150e3);
  try{const r=await fetch(lensApi()+'/v1/vision',{method:'POST',headers:{'Content-Type':'application/json','x-cn-dev':lensDev()},body:JSON.stringify(body),signal:c.signal});
    let j=null;try{j=await r.json()}catch(e){}if(!r.ok)throw Object.assign(new Error((j&&j.error)||'Máy chủ lỗi '+r.status),{status:r.status});return j}
  catch(e){if(e.status)throw e;throw Object.assign(new Error('offline'),{offline:true})}finally{clearTimeout(t)}}
// kết quả từ máy chủ → gộp lại trên máy (dữ liệu tại chỗ của web đầy đủ hơn ngữ cảnh máy chủ)
function lensMerge(mode,j){const raw=j.raw||{};let v=null;try{v=JSON.parse(j.v)}catch(e){}
  if(mode==='fish'&&raw.cands){const r=lensFishResult(raw.cands,lensLocal(),{water:S.loc?effWater():null,inland:!!S.loc&&S.coastal===false,scene:raw&&raw.scene,open:raw&&raw.open,simMax:raw&&raw.simMax});const t=r.top[0];if(t&&t.key){const b=lensBest(t.key);if(b)r.best=b}
    r.marks=v&&v.marks||null;r.note=LENS_SAFE_NOTE;v=r}
  if(mode==='spot'&&raw.dets){const r=lensSpotResult(raw,lensLocal(),effWater(),{siteRisk:v&&v.siteRisk||null,pending:!!(j.job&&j.job.status!=='done')});
    for(const z of r.zones){const k=z.species[0]&&z.species[0].key;const b=k&&lensBest(k);if(b)z.best=b}
    if(S.loc){r.place=S.loc.name;const sp=nearestSpot(S.loc.lat,S.loc.lon);if(sp&&sp.d<3)r.spot=sp.s[0]}v=r}
  return v}
// ---- hàng chờ khi mất sóng (giữ tạm trên máy, tối đa 2 ảnh, 24 giờ) ----
function lensQLoad(){const q=(store.get('lensq')||[]).filter(x=>Date.now()-x.t<DAY);LZ.queue=q;return q}
function lensQSave(){try{store.set('lensq',LZ.queue.slice(-2))}catch(e){LZ.queue=LZ.queue.slice(-1);store.set('lensq',LZ.queue)}}
async function lensQFlush(){if(!lensQLoad().length||lensQFlush.run)return;lensQFlush.run=1;
  try{for(const it of [...LZ.queue]){try{const j=await lensPost({mode:it.mode,img:it.b64,ref:it.ref,state:lensState()});
        LZ.queue=LZ.queue.filter(x=>x!==it);lensQSave();
        if(LZ.img&&LZ.img.b64===it.b64){LZ.raw=j.raw;LZ.res=lensMerge(it.mode,j);LZ.left=j.left;LZ.marks=null;LZ.err=null;lensJobStart(j.job)}
        toast('Ống kính: đã có kết quả phân tích ảnh');}
      catch(e){if(e.offline)break;LZ.queue=LZ.queue.filter(x=>x!==it);lensQSave();if(LZ.img&&LZ.img.b64===it.b64)LZ.err=e.message}}}
  finally{lensQFlush.run=0;if(S.tab==='lens')renderLens()}}
addEventListener('online',()=>lensQFlush());setInterval(()=>{if(navigator.onLine!==false)lensQFlush()},30e3);

async function lensAnalyze(){if(!LZ.img||LZ.busy)return;const mode=LZ.mode;LZ.busy=true;LZ.err=null;LZ.res=null;LZ.raw=null;LZ.marks=null;LZ.job=null;renderLens();
  try{const j=await lensPost({mode,img:LZ.img.b64,ref:LZ.ref,state:lensState(),consent:mode==='spot'&&!!store.get('lens_consent')});LZ.raw=j.raw;LZ.res=lensMerge(mode,j);LZ.left=j.left;lensJobStart(j.job)}
  catch(e){if(e.offline){LZ.queue=LZ.queue.filter(x=>x.b64!==LZ.img.b64);LZ.queue.push({mode,b64:LZ.img.b64,ref:LZ.ref,t:Date.now()});lensQSave();LZ.err='offline'}
    else LZ.err=e.message}
  finally{LZ.busy=false;renderLens()}}
// MỘT lần bấm: kết quả nhanh hiện ngay, máy chủ xếp hàng "giám khảo" AI (Qwen3-VL) → hỏi lại tới khi xong rồi thay bằng kết quả cuối
function lensJobStart(job){if(!job||!job.id||job.status==='done')return;LZ.job=job;lensJobPoll(job.id)}
async function lensJobPoll(id){const b64=LZ.img&&LZ.img.b64;
  for(let i=0;i<150;i++){await new Promise(r=>setTimeout(r,i<4?2500:5000));if(!LZ.job||LZ.job.id!==id||!LZ.img||LZ.img.b64!==b64)return;
    try{const r=await fetch(lensApi()+'/v1/vision/'+encodeURIComponent(id),{cache:'no-store'});const j=await r.json();if(!r.ok)throw new Error(j.error);
      if(j.status==='done'){LZ.raw={...(LZ.raw||{}),judge:j.judge||null};
        // giám khảo lỗi → máy chủ đã dò chỗ câu bằng Florence-2: dùng nguyên kết quả máy chủ; bình thường gộp lại trên máy (dữ liệu tại chỗ đầy đủ hơn)
        let v=null;if(j.judgeErr){try{v=JSON.parse(j.v)}catch(e){}}LZ.res=v||lensMerge('spot',{raw:LZ.raw,v:j.v,job:j});if(j.judgeErr&&LZ.res)LZ.res.judgeErr=j.judgeErr;LZ.job=null;
        if(S.tab==='lens')renderLens();else toast('Ống kính: AI đã xem xong ảnh – mở Ống kính để xem');return}
      if(j.status==='error'){LZ.job=null;if(LZ.res){LZ.res.pending=false;if(LZ.res.pol)LZ.res.pol.pending=false;LZ.res.judgeErr=j.error}if(S.tab==='lens')renderLens();return}
      LZ.job=j;if(S.tab==='lens'){const e=$('lensJobEta');if(e)e.innerHTML=lensJobText(j)}}catch(e){}}
  LZ.job=null}
const lensJobText=j=>j&&j.status==='queue'&&j.pos>1?`Đang xếp hàng: thứ ${j.pos}${j.eta?` · xong khoảng ${lensHm(j.eta)}`:''}`:`AI đang xem kỹ ảnh…${j&&j.eta?` xong khoảng ${lensHm(j.eta)}`:' (khoảng 1 phút)'}`;

// ---- vẽ ----
function lensSvgZones(r,w,h){const z=(r.zones||[]).map(x=>{const [x0,y0,x1,y1]=x.box,cx=(x0+x1)/2*w,cy=(y0+y1)/2*h,rx=Math.max(14,(x1-x0)/2*w),ry=Math.max(10,(y1-y0)/2*h);
    const c=x.fit==='Thử được'?'#FFC36B':'#4FE3C1';
    return`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${c}" stroke-width="${Math.max(3,w/220)}" ${x.fit==='Thử được'?`stroke-dasharray="${w/90} ${w/120}"`:''}/>
      <g data-lz="${x.i}" style="cursor:pointer"><circle cx="${cx}" cy="${Math.max(w/40,y0*h)}" r="${w/36}" fill="${c}"/><text x="${cx}" y="${Math.max(w/40,y0*h)+w/100}" text-anchor="middle" font-size="${w/28}" font-weight="800" fill="#0A1020">${x.i}</text></g>`}).join('');
  const rk=(r.risks||[]).map(x=>{const [x0,y0,x1,y1]=x.box;return`<rect x="${x0*w}" y="${y0*h}" width="${(x1-x0)*w}" height="${(y1-y0)*h}" fill="none" stroke="#FF8A65" stroke-width="${Math.max(3,w/220)}" stroke-dasharray="${w/90} ${w/120}"/>`}).join('');
  const tb=(r.trash&&r.trash.boxes||[]).map(([x0,y0,x1,y1])=>`<rect x="${x0*w}" y="${y0*h}" width="${(x1-x0)*w}" height="${(y1-y0)*h}" fill="#FF5A3C22" stroke="#FF5A3C" stroke-width="${Math.max(2,w/320)}"/>`).join('');
  return tb+z+rk}
function lensSvgMarks(m,w,h){if(!m)return'';const pt=(p,c,k)=>p?`<circle data-mk="${k}" cx="${p[0]*w}" cy="${p[1]*h}" r="${w/32}" fill="${c}33" stroke="${c}" stroke-width="${w/160}" style="cursor:grab;touch-action:none"/>`:'';
  const ln=(a,b,c)=>a&&b?`<line x1="${a[0]*w}" y1="${a[1]*h}" x2="${b[0]*w}" y2="${b[1]*h}" stroke="${c}" stroke-width="${w/250}" stroke-dasharray="${w/80} ${w/120}"/>`:'';
  // thân cá: đường cong qua đầu → 3 chấm giữa → đuôi (kéo chấm nhỏ theo thân khi cá nằm cong)
  const body=m.head&&m.tail?`<polyline points="${lensCurve(lensBody(m)).map(p=>p[0]*w+','+p[1]*h).join(' ')}" fill="none" stroke="#4FE3C1" stroke-width="${w/250}" stroke-dasharray="${w/80} ${w/120}"/>`:'';
  const mid=(m.mid||[]).map((p,i)=>`<circle data-mk="mid${i}" cx="${p[0]*w}" cy="${p[1]*h}" r="${w/48}" fill="#4FE3C1" stroke="#0A1020" stroke-width="${w/300}" style="cursor:grab;touch-action:none"/>`).join('');
  return body+ln(m.refA,m.refB,'#FFC36B')+mid+pt(m.head,'#4FE3C1','head')+pt(m.tail,'#4FE3C1','tail')+pt(m.refA,'#FFC36B','refA')+pt(m.refB,'#FFC36B','refB')}
function lensFig(){const I=LZ.img;if(!I)return'';const r=LZ.res;let ov='';
  if(r&&LZ.mode==='spot')ov=lensSvgZones(r,I.w,I.h);if(r&&LZ.mode==='fish')ov=lensSvgMarks(LZ.marks,I.w,I.h);
  return`<div class="lfig"><img src="${I.url}" alt="Ảnh đã chụp"><svg id="lensSvg" viewBox="0 0 ${I.w} ${I.h}" preserveAspectRatio="none">${ov}</svg>${LZ.busy?'<div class="lscan" aria-hidden="true"><i></i></div>':''}</div>`}
const lensHm=t=>hm(t);
function lensFishHTML(r){const t=r.top[0];const sz=LZ.marks&&LZ.img&&t?lensMeasure(LZ.marks,LZ.img.w,LZ.img.h,t.key):null;
  const warn=r.warn?`<div class="lwarn ${r.warn.level}"><b>${r.warn.level==='deadly'?'⛔ KHÔNG ĂN':r.warn.level==='venom'?'⚠️ Có gai/ngòi độc':'🛡️ Loài quý hiếm'}</b>${r.warn.level==='deadly'?'':` · ${esc(r.warn.name)}`}<div>${esc(r.warn.msg)}</div>
      <ul>${(r.warn.todo||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
  const chips=[r.uncertain?'<span class="pill">Chưa chắc</span>':r.edible?'<span class="pill ok">✓ Ăn được</span>':'',sz?`<span class="pill">${fmtM(sz.cm).replace(/,0$/,'')} cm · ~${lensFmtKg(sz.g)}</span>`:'',
    r.protected?'<span class="pill hot">Thả lại</span>':t&&!r.uncertain&&!r.warn?'<span class="pill">Không thuộc diện cấm</span>':''].join(' ');
  const rows=r.top.map(x=>`<div class="lrow"><b>${esc(x.name)}${x.key?` <span class="info" data-fishinfo="${x.key}">i</span>`:''}</b><span>${lensPct(x.p)}</span></div><div class="lbar"><i style="width:${Math.round(x.p*100)}%;${x.level==='deadly'?'background:var(--coral)':''}"></i></div>
     <div class="hint" style="margin:2px 0 8px">${esc(x.sci||'')}${x.local?' · có ghi nhận quanh đây':''}</div>`).join('');
  const meas=LZ.marks?`<div class="card"><h3>📏 Đo chiều dài</h3>${sz?`<div class="lbig">${fmtM(sz.cm).replace(/,0$/,'')} cm <small>±${sz.err} cm</small></div><div class="hint">~${lensFmtKg(sz.g)} (ước tính theo dáng thân, ±30%)${sz.small?' · cá còn nhỏ, nên thả lại':''}</div>`:'<div class="hint">Chọn vật so cỡ và kéo 2 chấm vàng vào 2 đầu vật đó để tính chiều dài.</div>'}
      ${LZ.ref==='none'&&LZ.marks.ref&&LZ.marks.ref!=='none'?`<div class="hint" style="color:var(--sun)">Vật so cỡ do app tự nhận (${esc(LENS_REF[LZ.marks.ref].n)}) – kiểm tra lại 2 chấm vàng cho đúng 2 đầu vật.</div>`:''}<div class="hint">Kéo chấm <b style="color:var(--teal)">xanh</b> vào mõm và chót đuôi, 3 chấm nhỏ dọc sống lưng (cá nằm cong). Chấm <b style="color:var(--sun)">vàng</b>: 2 đầu vật so cỡ.</div>
      <div class="chips" style="margin-top:8px">${Object.entries(LENS_REF).map(([k,v])=>`<button class="chip sm ${LZ.marks.ref===k?'on':''}" data-lref="${k}">${esc(v.n)}</button>`).join('')}</div></div>`:'';
  const best=r.best?`<div class="hint">Giờ cá ăn tốt hôm nay: <b style="color:var(--sun)">${lensHm(r.best.from)}–${lensHm(r.best.to)}</b> (${r.best.p}%)</div>`:'';
  return`${warn}<div class="card"><h3>${r.open?'Nhận diện mở rộng':r.uncertain?'Không nhận ra chắc chắn':'Có thể là'}</h3>${r.group?`<div class="hint" style="margin:-4px 0 8px;color:var(--text)"><b>${esc(r.group.n)}</b> ${Math.round(r.group.p*100)}% – nhiều khả năng <b>${esc(r.group.likely)}</b> (các loài trong nhóm rất giống nhau trên ảnh)</div>`:''}${r.ood?`<div class="hint" style="margin:-4px 0 8px;color:var(--sun)"><b>${esc(r.ood.n)}</b> – ${esc(r.ood.d)}</div>`:''}<div class="chips" style="margin-bottom:10px">${chips}</div>${rows}${best}
    ${r.uncertain&&!r.ood?'<div class="hint">Thử lại: đặt cá nằm ngang trên nền trơn, thấy rõ vây lưng và đuôi, tránh bóng đổ. Chưa rõ loài thì <b>không ăn</b> nếu cá có dáng tròn phình, da trơn không vảy (dấu hiệu cá nóc).</div>':''}</div>
    ${meas}<div class="hint">${esc(r.note||'')} Kết quả nhận diện chỉ để tham khảo.</div>`}
// thẻ KẾT LUẬN duy nhất: mức ô nhiễm 0–4 (gộp AI xem ảnh + đo rác + màu nước + dữ liệu nơi câu + bạn báo) – lensPollution trong lens.js
function lensPolHTML(r){const P=(LZ.userWater&&r.polBy&&r.polBy[LZ.userWater])||r.pol;if(!P)return'';
  return`<div class="lpol lv${P.lv}"><b>${P.ic} ${esc(P.n)} <span style="opacity:.8">(${P.lv}/4)</span></b>
    ${P.pending||LZ.job?`<div class="hint" style="color:inherit"><span class="pulse">●</span> <span id="lensJobEta">${lensJobText(LZ.job)}</span> – kết quả sẽ tự cập nhật, có thể chuyển tab.</div>`:''}
    ${P.note?`<div style="margin-top:6px"><i>🤖 ${esc(P.note)}</i></div>`:''}<div style="margin-top:6px">${esc(P.d)}</div>
    ${P.signs.length?`<ul>${P.signs.map(x=>`<li>${esc(x.n)} <span class="lsrc">· ${esc(x.src)}</span></li>`).join('')}</ul>`:''}
    ${P.smell?`<div style="margin-top:6px">👃 ${esc(P.smell)}</div>`:''}<div style="margin-top:6px">🍽️ Ăn cá câu ở đây: <b>${esc(P.eat.n)}</b></div>
    <ul>${P.todo.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
    ${r.judgeErr?`<div class="lsrc">AI xem ảnh lỗi (${esc(r.judgeErr)}) – kết luận chỉ dựa trên đo ảnh và dữ liệu.</div>`:''}
    <div class="lsrc" style="margin-top:6px">Căn cứ: ${esc(P.src||'đo ảnh')}. Mô hình mã nguồn mở chạy trên máy chủ Con Nước – chỉ để tham khảo, không thay xét nghiệm.</div></div>`}
function lensSpotHTML(r){if(r.noWater&&!LZ.job)return`<div class="card"><h3>Không thấy mặt nước</h3><div class="hint">Hãy chụp lại, đưa cả mặt nước và bờ vào khung.</div></div>`;
  const U=LZ.userWater&&LENS_USER_WATER[LZ.userWater];const W=U?{n:U.n,warn:U.warn,d:U.d}:r.water;
  const T=r.trash;const chips=[W?`<span class="pill ${W.warn?'hot':''}">💧 ${esc(W.n)}${U?' (bạn báo)':W.ai?' (AI)':''}</span>`:'',T?`<span class="pill ${T.warn>=2?'hot':''}">🗑 ${esc(T.n)}</span>`:'',...(r.risks||[]).map(x=>`<span class="pill hot">⚠ ${esc(x.n)}</span>`)].join(' ');
  const SR=r.siteRisk;const site=SR?`<div class="card" style="margin-top:10px"><b>🗺️ Dữ liệu bản đồ nơi này: ${esc(SR.n)}</b>${SR.why&&SR.why.length?`<div class="hint">${SR.why.map(esc).join(' · ')}</div>`:''}<div class="hint">Theo tin báo, nguồn thải dọc dòng chảy – đã gộp vào kết luận ở trên.</div></div>`:'';
  const uw=`<div class="card"><h3>Nước thực tế thế nào? <span class="tag">ảnh không ngửi được mùi</span></h3><div class="chips">${Object.entries(LENS_USER_WATER).map(([k,v])=>`<button class="chip sm ${LZ.userWater===k?'on':''}" data-luw="${k}">${esc(v.n)}</button>`).join('')}</div>
    <div class="hint">Chọn để kết luận ở trên tính cả điều bạn thấy / ngửi tại chỗ.</div></div>`;
  const zs=(r.zones||[]).map(z=>`<div class="card lzone" id="lz${z.i}"><div class="row" style="justify-content:space-between"><b><span class="lnum ${z.fit==='Thử được'?'try':''}">${z.i}</span> ${esc(z.n)}</b><b style="color:${z.fit==='Thử được'||z.fit==='Chỉ câu giải trí'?'var(--sun)':'var(--teal)'}">${z.fit}</b></div>
      <div class="hint">Vì sao: ${esc(z.why)} · ${esc(z.layer)}</div>
      <div style="margin-top:8px">${z.species.map(s=>`<span class="chip sm">${esc(s.name)}${s.local?' ✓':''}</span>`).join(' ')}</div>
      <div class="hint" style="color:var(--text)">${esc(z.tip)}</div>${z.best?`<div class="hint">Giờ tốt hôm nay cho ${esc(z.species[0].name.toLowerCase())}: <b style="color:var(--sun)">${lensHm(z.best.from)}–${lensHm(z.best.to)}</b></div>`:''}</div>`).join('');
  const risk=(r.risks||[]).map(x=>`<div class="lwarn venom"><b>⚠ ${esc(x.n)}</b><div>${esc(x.tip)}</div></div>`).join('');
  const none=r.pending||LZ.job?'':'<div class="card"><h3>Chưa thấy chỗ đặc biệt</h3><div class="hint">Không thấy lục bình, cây ngã, trụ cầu… chạm mặt nước. Thử câu sát bờ có bóng râm.</div></div>';
  return`${lensPolHTML(r)}<div class="chips" style="margin:10px 0">${chips}</div>${uw}${(r.zones||[]).length?zs:none}${risk}${site}`}
function lensPhotoHTML(){const fish=LZ.mode==='fish';
  const pick=fish?`<div class="lpick"><label class="btn" for="lensCamIn">📷 Chụp ảnh</label><label class="btn ghost" for="lensGalIn">🖼 Chọn ảnh có sẵn</label></div>`
    :`<label class="hint" style="display:block;margin:0 0 8px"><input type="checkbox" ${store.get('lens_consent')?'checked':''} onchange="store.set('lens_consent',this.checked)"> Đóng góp kết quả (mức ô nhiễm, dấu hiệu) cho dữ liệu quan sát cộng đồng – <b>không gửi ảnh</b>, vị trí làm tròn ~100 m</label><button class="btn" id="lsStart">🎯 Chụp thông minh (tự canh góc, khử phản chiếu)</button><div class="lpick"><label class="btn ghost" for="lensCamIn">📷 Camera thường</label><label class="btn ghost" for="lensGalIn">🖼 Chọn ảnh có sẵn</label></div>`;
  const intro=fish?`<div class="hint">Đặt cá nằm ngang, thấy rõ cả thân và đuôi. Để đo chiều dài, đặt cạnh cá một vật so cỡ (lon 330 ml, thẻ ATM…).</div>
    <div class="chips" style="margin-top:8px">${Object.entries(LENS_REF).map(([k,v])=>`<button class="chip sm ${LZ.ref===k?'on':''}" data-lref0="${k}">${esc(v.n)}</button>`).join('')}</div>`
    :`<div class="hint">Đưa mặt nước và bờ vào khung, chụp <b>chếch xuống</b> mặt nước sát bờ (chụp ngang bị phản chiếu trời, sai màu nước). App tìm lục bình, cây ngã, rễ bần, trụ cầu, cống… rồi chỉ chỗ nên thả mồi.</div>`;
  const q=lensQLoad();const wait=q.length?`<div class="card"><h3>📶 Ảnh đang chờ sóng</h3><div class="hint">${q.length} ảnh giữ tạm trên máy – có sóng sẽ tự gửi. Ảnh tự xoá sau khi có kết quả hoặc sau 24 giờ.</div><button class="btn ghost sm" id="lensQClear">Huỷ, xoá ảnh</button></div>`:'';
  if(LZ.smart&&LZ.smart.on)return`<div class="lvid" id="lsBox"><video id="lsVid" playsinline muted autoplay></video><div class="lhud"><span id="lsTilt">Máy nghiêng —</span><span id="lsCnt"></span></div></div>
    <div class="card" style="text-align:center"><b id="lsMsg">Đang mở camera…</b><div class="hint">Nhìn gần thẳng xuống mặt nước thì phản chiếu chỉ còn ~2% (như mắt đeo kính câu). App tự chụp 5 khung khi đủ góc và máy đứng yên, rồi ghép lại để bỏ ánh loá.</div></div>
    <button class="btn ghost" id="lsCancel">Huỷ</button>`;
  let body='';
  if(LZ.busy)body=thinkHTML(LZ_STEPS[LZ.mode],'Đang soi ảnh');
  else if(LZ.err==='offline')body=`<div class="card"><h3>📶 Không có sóng</h3><div class="hint">Ảnh đang giữ tạm trên máy. Có sóng là tự gửi đi phân tích và báo cho bạn.</div></div>`;
  else if(LZ.err)body=`<div class="err">${esc(LZ.err)}</div>${LZ.img?'<button class="btn ghost" id="lensRetry">Thử lại</button>':''}`;
  else if(LZ.res)body=fish?lensFishHTML(LZ.res):lensSpotHTML(LZ.res);
  return`${LZ.img?'':`<div class="card">${intro}${pick}</div>`}${wait}${lensFig()}${LZ.img&&!LZ.busy?`<div class="lpick" style="margin-top:4px">${pick.replace('<div class="lpick">','').replace('</div>','').replace('📷 Chụp ảnh','📷 Chụp lại').replace('🎯 Chụp thông minh (tự canh góc, khử phản chiếu)','🎯 Chụp thông minh lại')}</div>`:''}${body}
    ${LZ.left!=null?`<div class="hint">Còn ${LZ.left} lượt phân tích hôm nay.</div>`:''}`}
function renderLens(){if(!LZ.mode)LZ.mode=store.get('lens_mode')||'spot';const el=$('lensBody');if(!el)return;
  $('lensModes').innerHTML=LZ_MODES.map(([k,ic,n])=>`<button data-lm="${k}" class="${LZ.mode===k?'on':''}">${ic} ${n}</button>`).join('');
  if(LZ.stopThink){LZ.stopThink();LZ.stopThink=null}
  if(LZ.mode==='flow'){typeof renderLensFlow==='function'?renderLensFlow(el):el.innerHTML='';return}
  if(LZ.mode==='ar'){typeof renderLensAR==='function'?renderLensAR(el):el.innerHTML='';return}
  if(typeof lensFlowStop==='function')lensFlowStop();if(typeof lensARStop==='function')lensARStop();
  el.innerHTML=lensPhotoHTML();if(LZ.busy)LZ.stopThink=thinkRun(el,LZ_STEPS[LZ.mode],2500);
  lensBindDrag()}
function lensBindDrag(){const svg=$('lensSvg');if(!svg||LZ.mode!=='fish'||!LZ.marks)return;let k=null;
  const pos=e=>{const b=svg.getBoundingClientRect();return[Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))]};
  svg.onpointerdown=e=>{const t=e.target.closest('[data-mk]');if(!t)return;k=t.dataset.mk;svg.setPointerCapture(e.pointerId);e.preventDefault()};
  svg.onpointermove=e=>{if(!k)return;const M=LZ.marks;
    if(k.startsWith('mid')){M.mid[+k.slice(3)]=pos(e);M.midEdited=true}
    else{M[k]=pos(e);if((k==='head'||k==='tail')&&!M.midEdited)M.mid=lensMids(M.head,M.tail)}   // chưa uốn thân thì chấm giữa dàn đều theo
    svg.innerHTML=lensSvgMarks(M,LZ.img.w,LZ.img.h)};
  svg.onpointerup=svg.onpointercancel=()=>{if(!k)return;k=null;renderLens()}}
async function lensFile(f){if(!f)return;try{LZ.img=await lensPrep(f)}catch(e){toast(e.message);return}LZ.res=null;LZ.userWater=null;LZ.err=null;LZ.job=null;LZ.marks=null;renderLens();await lensAnalyze();
  if(LZ.mode==='fish'&&LZ.res){const m=LZ.res.marks;const e=LZ.raw&&LZ.raw.fishBox?lensEnds(LZ.raw.fishBox):null;const rb=LZ.raw&&LZ.raw.refBox?lensEnds(LZ.raw.refBox):null;
    const hd=(m&&m.head)||(e&&e.head)||[.2,.5],tl=(m&&m.tail)||(e&&e.tail)||[.8,.5];
    LZ.marks={head:hd,tail:tl,mid:(m&&m.mid)||lensMids(hd,tl),refA:(m&&m.refA)||(rb&&rb.head)||[.45,.8],refB:(m&&m.refB)||(rb&&rb.tail)||[.55,.8],ref:LZ.ref!=='none'?LZ.ref:(LZ.raw&&LZ.raw.refKind)||'none'};renderLens()}}
document.addEventListener('click',e=>{const q=s=>e.target.closest(s);let x;
  if(x=q('[data-lm]')){lensSmartStop();LZ.mode=x.dataset.lm;store.set('lens_mode',LZ.mode);LZ.img=null;LZ.res=null;LZ.err=null;LZ.job=null;LZ.marks=null;renderLens();return}
  if(x=q('[data-luw]')){LZ.userWater=LZ.userWater===x.dataset.luw?null:x.dataset.luw;renderLens();return}
  if(x=q('[data-lref0]')){LZ.ref=x.dataset.lref0;renderLens();return}
  if(x=q('[data-lref]')){if(LZ.marks)LZ.marks.ref=x.dataset.lref;renderLens();return}
  if(x=q('[data-lz]')){const c=$('lz'+x.dataset.lz);if(c)c.scrollIntoView({behavior:'smooth',block:'center'});return}
  if(q('#lensRetry')){lensAnalyze();return}
  if(q('#lensQClear')){LZ.queue=[];lensQSave();LZ.err=null;renderLens();return}});
document.addEventListener('change',e=>{if(e.target.id==='lensCamIn'||e.target.id==='lensGalIn'){const f=e.target.files&&e.target.files[0];e.target.value='';lensFile(f)}});

// ---- CHỤP THÔNG MINH (web/Android): camera trực tiếp + góc nghiêng → tự chụp 5 khung khi đủ dốc & đứng yên → ghép bỏ ánh loá ----
function lensSmartStop(){const m=LZ.smart;if(!m)return;m.on=false;if(m.raf)cancelAnimationFrame(m.raf);if(m.stream)m.stream.getTracks().forEach(t=>t.stop());if(m.ori)removeEventListener('deviceorientation',m.ori);LZ.smart=null}
async function lensSmartStart(){try{if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function')await DeviceOrientationEvent.requestPermission()}catch(e){}
  LZ.smart={on:true,hist:[],pitch:null,shooting:false};LZ.img=null;LZ.res=null;LZ.err=null;LZ.job=null;renderLens();const m=LZ.smart;
  m.ori=e=>{const p=lensPitch(e.beta);if(p==null)return;m.pitch=p;m.hist.push([performance.now(),p]);if(m.hist.length>60)m.hist.shift()};addEventListener('deviceorientation',m.ori);
  try{m.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1920},height:{ideal:1080}},audio:false})}
  catch(e){lensSmartStop();toast('Không mở được camera – dùng camera thường');const i=$('lensCamIn');if(i)i.click();renderLens();return}
  const v=$('lsVid');if(!v){lensSmartStop();return}v.srcObject=m.stream;await v.play().catch(()=>{});
  const tick=()=>{if(!m.on)return;const vv=$('lsVid');if(vv&&vv.srcObject!==m.stream){vv.srcObject=m.stream;vv.play().catch(()=>{})}   // màn hình vẽ lại → gắn lại camera
    const g=lensShotGuide(m.pitch,m.hist,performance.now());const a=$('lsMsg'),t=$('lsTilt');
    if(t)t.textContent=m.pitch==null?'Máy nghiêng —':`Máy nghiêng ${Math.round(m.pitch)}° ${m.pitch>=LENS_SHOT.minPitch?'✓':''}`;if(a)a.textContent=g.msg;
    if(g.ok&&!m.shooting&&vv){m.shooting=true;lensSmartShoot(vv).catch(er=>{toast('Chụp lỗi: '+er.message);m.shooting=false})}m.raf=requestAnimationFrame(tick)};
  // không có cảm biến nghiêng (máy tính, trình duyệt chặn) sau 3 s → cho chụp bằng nút
  setTimeout(()=>{if(m.on&&m.pitch==null){const a=$('lsMsg');if(a)a.innerHTML='Máy không có cảm biến nghiêng – <button class="btn sm" id="lsShootNow" style="width:auto;margin:6px 0 0">Chụp 5 khung</button>'}},3000);
  m.raf=requestAnimationFrame(tick)}
async function lensSmartShoot(v){const m=LZ.smart;if(!m)return;const W0=v.videoWidth,H0=v.videoHeight;if(!W0)throw new Error('camera chưa sẵn sàng');
  const k=Math.min(1,1024/Math.max(W0,H0)),W=Math.round(W0*k),H=Math.round(H0*k);const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});const fr=[];
  for(let i=0;i<LENS_SHOT.frames;i++){g.drawImage(v,0,0,W,H);fr.push({data:g.getImageData(0,0,W,H).data});const n=$('lsCnt');if(n)n.textContent=`● ${i+1}/${LENS_SHOT.frames}`;await new Promise(r=>setTimeout(r,LENS_SHOT.gapMs))}
  const out=lensFuse(fr);g.putImageData(new ImageData(out,W,H),0,0);const b64=c.toDataURL('image/jpeg',.85).split(',')[1];
  const pitch=m.pitch;lensSmartStop();LZ.img={b64,w:W,h:H,url:'data:image/jpeg;base64,'+b64,pitch};LZ.userWater=null;renderLens();await lensAnalyze()}
document.addEventListener('click',e=>{if(e.target.closest('#lsStart')){lensSmartStart();return}if(e.target.closest('#lsCancel')){lensSmartStop();renderLens();return}
  if(e.target.closest('#lsShootNow')){const v=$('lsVid');if(v&&LZ.smart&&!LZ.smart.shooting){LZ.smart.shooting=true;lensSmartShoot(v)}}});
