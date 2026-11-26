// ================= ĐIỂM CÂU & PHA BẮT TỪ CSDL (app_data.congdong) =================
// Gộp vào bản đồ hiện có: điểm câu mới vào SPOTS (trùng ≤ 300 m với điểm sẵn có thì gộp loài vào điểm đó), pha bắt hiện thành lớp riêng.
// Tải nhanh: dùng ngay bản lưu trên máy khi mở app; chỉ tải lại khối dữ liệu khi CSDL có bản mới (hỏi updated_at, vài chục byte).
// Sinh dữ liệu: python3 tools/gen_congdong.py <du_lieu_cau_ca.db> → node tools/db_sync.js push congdong
// @engine-start (tới @engine-end: gộp dữ liệu cộng đồng vào SPOTS – app iOS native dùng chung)
let CD=null,mapHab=null;
const CD_LS='cd_v2',CD_LS_AT='cd_v2_at';
const CD_HABT={'Sông':'song','Hồ nước tự nhiên':'hochua','Đập thuỷ lợi':'hochua','Hồ câu dịch vụ':'hocau','Suối':'suoi','Kênh rạch':'kenh','Đầm':'cuasong','Đầm ngập mặn':'rnm','Bãi biển':'baicat','Ghềnh đá':'ghenh','Kè biển':'ghenh','Biển đảo':'dao','Rạn khơi':'dao','Đảo khơi':'dao'};
// lọc theo nơi câu: kênh rạch gồm cả sông (dữ liệu hiếm khi ghi "kênh rạch")…
const CD_HAB_OK={kenh:['kenh','song'],song:['song','kenh'],ao:['ao','kenh'],hochua:['hochua'],hocau:['hocau'],suoi:['suoi','song'],rnm:['rnm','cuasong'],cuasong:['cuasong','rnm'],baicat:['baicat','ghenh'],ghenh:['ghenh','baicat'],dao:['dao'],xakhoi:['dao']};
const CD_W=['ngot','lo','man'];
const CD_LAYER={on:(()=>{try{return localStorage.getItem('connuoc_cdLayer')==='true'}catch(e){return false}})()};
const cdDT=t=>new Date(t).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const cdD=t=>new Date(t).toLocaleDateString('vi-VN');
// tên hiển thị: tên loài như trong dữ liệu (viết hoa chữ đầu), trùng tên app thì dùng tên app
const cdSpName=i=>{const k=CD.sp[i][3],raw=(CD.sp[i][0]||'').trim();const nm=raw?raw[0].toUpperCase()+raw.slice(1).toLowerCase():'Cá';
  if(k&&FISH[k]&&FISH[k].n.toLowerCase().startsWith(nm.toLowerCase()))return FISH[k].n;return nm};

// ---- gộp ----
let cdBase=null;   // SPOTS gốc (để gộp lại khi có bản mới)
function cdMerge(D){
  if(cdBase){SPOTS.length=0;cdBase.forEach(s=>SPOTS.push([...s.slice(0,5),[...s[5]],...s.slice(6)]))}
  else cdBase=SPOTS.map(s=>[...s.slice(0,5),[...s[5]],...s.slice(6)]);
  const base=SPOTS.length,a=D.c;D.cs=[];let t=0;
  D.w.forEach(w=>{w[2]/=1e5;w[3]/=1e5;w.water=CD_W[w[4]];w.hab=CD_HABT[D.types[w[1]]]||'';w.sp=new Map();w.n=0;w.last=0;w.mc={}});
  for(let i=0;i<a.length;i+=6){t=i?t-a[i+2]:a[i+2];const c={lat:a[i]/1e4,lon:a[i+1]/1e4,time:(D.epoch+t*60)*1000,sp:a[i+3],cc:a[i+4],w:a[i+5]};
    const w=D.w[c.w];const f=D.sp[c.sp][2];c.water=w?w.water:f&1?'ngot':f&4?'man':'lo';c.hab=w?w.hab:'';c.vn=c.lat>=7&&c.lat<=24&&c.lon>=101&&c.lon<=118;
    if(w){w.n++;w.sp.set(c.sp,(w.sp.get(c.sp)||0)+1);if(!w.last)w.last=c.time;if(c.cc>=0)w.mc[c.cc]=(w.mc[c.cc]||0)+1}
    D.cs.push(c)}                                                   // mới nhất trước
  delete D.c;
  D.latest=D.cs.length?D.cs[0].time:0;D.wc=D.w.map(()=>[]);D.cs.forEach((c,i)=>{if(c.w>=0)D.wc[c.w].push(i)});
  D.spotOf=new Array(D.w.length);D.wOf={};
  D.w.forEach((w,i)=>{const keys=[...w.sp.entries()].sort((x,y)=>y[1]-x[1]).map(([s])=>D.sp[s][3]).filter((k,x,a)=>k&&FISH[k]&&a.indexOf(k)===x);
    let j=-1;for(let q=0;q<base;q++){const s=SPOTS[q];if(Math.abs(s[2]-w[2])<.004&&Math.abs(s[3]-w[3])<.004&&dist(s[2],s[3],w[2],w[3])<=.3){j=q;break}}
    if(j>=0){const s=SPOTS[j];keys.forEach(k=>{if(!s[5].includes(k))s[5].push(k)})}
    else{j=SPOTS.length;SPOTS.push([w[0],D.types[w[1]]||'Điểm câu',w[2],w[3],w.water,keys,
      w.n?`${w.n} lần câu được ghi, gần nhất ${cdD(w.last)}.`:'Chưa có lần câu nào được ghi.','',0,i])}
    D.spotOf[i]=j;(D.wOf[j]||(D.wOf[j]=[])).push(i)});
  CD=D;
}
// @engine-end
function cdActive(){return !!CD&&typeof mapFilter!=='undefined'&&mapFilter!=='occ'}
function cdRefreshUI(){if(S.tab==='map')renderMap();if(S.tab==='dash'&&S.loc){renderFishHere();renderSpotInfo()}}
// 1) bản lưu trên máy → có ngay khi mở app, trước lần vẽ đầu tiên
try{const t=localStorage.getItem(CD_LS);if(t)cdMerge(JSON.parse(t))}catch(e){CD=null}
// 2) hỏi CSDL có bản mới không; có thì mới tải khối dữ liệu
async function cdSync(){
  let at=null;
  try{if(typeof COMM!=='undefined'&&COMM.url&&COMM.key){const r=await fetch(COMM.url.replace(/\/$/,'')+'/rest/v1/app_data?key=eq.congdong&select=updated_at',{headers:{apikey:COMM.key},cache:'no-store'});
    if(r.ok){const j=await r.json();at=j[0]?j[0].updated_at:''}}}catch(e){}
  let mine=null;try{mine=localStorage.getItem(CD_LS_AT)}catch(e){}
  if(CD&&at!=null&&at===mine)return;                      // đã mới nhất
  if(CD&&at==null)return;                                 // mất mạng: giữ bản trên máy
  try{const r=await fetch('data/congdong.json',{cache:'no-cache'});if(!r.ok)return;const txt=await r.text();const D=JSON.parse(txt);if(D.v!==2)return;
    cdMerge(D);try{localStorage.setItem(CD_LS,txt);localStorage.setItem(CD_LS_AT,at||'')}catch(e){}
    cdRefreshUI()}catch(e){}
}
document.addEventListener('DOMContentLoaded',()=>{cdSync()});

// ---- bản đồ: điểm câu nhiều thì vẽ canvas cho nhanh ----
(function(){const f=renderMap;renderMap=function(){f();
  let hb=$('mapHabs');if(!hb&&$('mapFilter')){hb=document.createElement('div');hb.id='mapHabs';$('mapFilter').after(hb)}
  if(hb)hb.innerHTML='';
  // lớp "🐠 Pha bắt & điểm câu": chấm pha bắt + điểm câu nhập từ dữ liệu – mặc định tắt để thấy rõ sông, kênh (bộ lọc 🎣 Pha bắt hoặc chọn loại nơi câu thì luôn hiện)
  if(typeof map!=='undefined'&&map&&$('mapLayer')&&!$('mapCD')){const btn=$('mapLayer').cloneNode(false);btn.id='mapCD';btn.textContent='🐠 Pha bắt & điểm câu';$('mapLayer').after(btn);
    const st=()=>{btn.classList.toggle('on',CD_LAYER.on);btn.style.opacity=CD_LAYER.on?1:.55};st();
    btn.onclick=()=>{CD_LAYER.on=!CD_LAYER.on;store.set('cdLayer',CD_LAYER.on);st();renderMap()}}
  if(!CD||typeof map==='undefined'||!map||mapFilter==='occ')return;
  const b=document.querySelector('#mapFilter [data-mf="catch"]');if(b)b.textContent='🎣 Pha bắt';
  spotLayer.clearLayers();catchLayer.clearLayers();cdDraw(hb);
  document.querySelectorAll('#spotList [data-spot] .ph').forEach(ph=>{const s=SPOTS[+ph.closest('[data-spot]').dataset.spot];if(s&&s[9]==null&&typeof satThumb==='function')ph.innerHTML=satThumb(s[2],s[3],72,72,14)});
  const sl=$('spotList');if(sl&&sl.querySelector('.sat')&&!sl.querySelector('.satcredit')&&typeof SAT_CREDIT!=='undefined')sl.insertAdjacentHTML('beforeend',`<div class="hint satcredit">${SAT_CREDIT} – ảnh chụp từ trên cao của khu vực điểm câu.</div>`)}})();
function cdCanvas(){return typeof WTR!=='undefined'?(WTR.rd||(WTR.rd=L.canvas({padding:.3,tolerance:8}))):(cdCanvas.r||(cdCanvas.r=L.canvas({padding:.3,tolerance:8})))}
// đưa chấm pha bắt / điểm câu lên trên đường nước sau mỗi lần vẽ lại sông, kênh
function cdFront(){if(typeof spotLayer==='undefined'||!spotLayer)return;for(const g of [spotLayer,catchLayer])g.eachLayer(l=>{if(l.bringToFront&&l.options.renderer)l.bringToFront()})}
// thẻ nổi ngay trên chấm
function cdPop(e,html){L.DomEvent.stopPropagation(e);L.popup({maxWidth:270,minWidth:230,className:'cdpop',autoPanPaddingTopLeft:[10,175],autoPanPaddingBottomRight:[10,50]}).setLatLng(e.latlng).setContent(html).openOn(map)}
function cdPopCatch(i){const c=CD.cs[i],w=CD.w[c.w],k=CD.sp[c.sp][3];
  return`<div class="cdp">${k&&FISH[k]?fishArt(k,236):''}<b class="cdpt">${esc(cdSpName(c.sp))}</b><div class="cdpm"><i>${esc(CD.sp[c.sp][1]||'')}</i></div>
  <div class="cdpr">🕒 ${cdDT(c.time)}</div><div class="cdpr">🎣 ${c.cc>=0?esc(CD.cc[c.cc]):'Không ghi cách câu'}</div>
  <div class="cdpr">${WATERS[c.water].ic} ${w?esc(w[0]):WATERS[c.water].name}${c.hab?' · '+HABS[c.hab].n:''}</div>
  ${k&&FISH[k]?`<div class="cdpr" style="color:var(--mute)">🪝 Mồi hay dùng: ${esc(FISH[k].bait)}</div>`:''}
  <div class="row" style="margin-top:8px;gap:6px"><button class="btn sm" style="margin:0;flex:1" data-cdc="${i}">Chi tiết</button>${k&&FISH[k]?`<button class="btn ghost sm" style="margin:0;flex:1" data-fishinfo="${k}">Về loài này</button>`:''}</div></div>`}
function cdPopSpot(i){const s=SPOTS[i],ws=CD.wOf[i]||[];const ids=ws.flatMap(x=>CD.wc[x]).sort((a,b)=>CD.cs[b].time-CD.cs[a].time);
  const sp=new Map(),mc=new Map();ids.forEach(j=>{const c=CD.cs[j];const nm=cdSpName(c.sp);sp.set(nm,(sp.get(nm)||0)+1);if(c.cc>=0)mc.set(c.cc,(mc.get(c.cc)||0)+1)});
  const topS=[...sp].sort((a,b)=>b[1]-a[1]).slice(0,5),topM=[...mc].sort((a,b)=>b[1]-a[1]).slice(0,3);const k0=ids.length?CD.sp[CD.cs[ids[0]].sp][3]:s[5][0];
  return`<div class="cdp">${k0&&FISH[k0]?fishArt(k0,236):''}<b class="cdpt">${esc(s[0])}</b><div class="cdpm">${WATERS[s[4]].ic} ${esc(s[1])} · ${ids.length?`${ids.length} pha bắt, gần nhất ${cdD(CD.cs[ids[0]].time)}`:'chưa có pha bắt'}</div>
  ${topS.length?`<div class="cdpr">🐟 ${topS.map(([x,n])=>`${esc(x)} <small>(${n})</small>`).join(', ')}</div>`:''}
  ${topM.length?`<div class="cdpr">🎣 ${topM.map(([x,n])=>`${esc(CD.cc[x])} <small>(${n})</small>`).join(', ')}</div>`:''}
  ${ids.slice(0,3).map(j=>{const c=CD.cs[j];return`<div class="cdpr cdpl" data-cdc="${j}">• ${esc(cdSpName(c.sp))} · ${cdDT(c.time)}${c.cc>=0?' · '+esc(CD.cc[c.cc]):''}</div>`}).join('')}
  <div class="row" style="margin-top:8px"><button class="btn sm" style="margin:0;flex:1" data-spot="${i}">Xem điểm câu</button></div></div>`}
function cdSpotHab(i){const ws=CD.wOf[i];return ws?ws.map(w=>CD.w[w].hab).filter(Boolean):[]}
function cdSpotN(i){return(CD.wOf[i]||[]).reduce((n,w)=>n+CD.w[w].n,0)}
function cdDraw(hb){
  const mf=mapFilter,isW=!!WATERS[mf];
  if(hb)hb.innerHTML=isW?`<div class="subtabs" style="margin-top:6px">${Object.entries(HABS).filter(([,v])=>v.w===mf).map(([h,v])=>`<button data-mh="${h}" class="${mapHab===h?'on':''}">${v.ic} ${v.n}</button>`).join('')}</div>`:'';
  const hk=mapHab?CD_HAB_OK[mapHab]||[mapHab]:null;
  const list=mf==='catch'?[]:SPOTS.map((s,i)=>[s,i]).filter(([s,i])=>(mf==='all'||(mf==='mine'?S.fish.some(x=>s[5].includes(x)):s[4]===mf))&&(!hk||cdSpotHab(i).some(h=>hk.includes(h))));
  const showC=mf==='all'||mf==='catch'||isW;
  const cc=showC?CD.cs.map((c,i)=>[c,i]).filter(([c])=>(!isW||c.water===mf)&&(!hk||hk.includes(c.hab))):[];
  // chung 1 canvas với sông/kênh (WTR.rd) để chấm nằm trên đường nước và bấm được (canvas trên cùng nhận hết cú chạm)
  const rend=cdCanvas();
  if(CD_LAYER.on||mf==='catch')cc.forEach(([c,i])=>L.circleMarker([c.lat,c.lon],{renderer:rend,radius:3.5,weight:0,fillColor:'#FF8A65',fillOpacity:.85}).on('click',e=>cdPop(e,cdPopCatch(i))).addTo(catchLayer));
  const showW=CD_LAYER.on||!!mapHab;
  list.forEach(([s,i])=>{if(s[9]==null){const ic=L.divIcon({className:'',html:`<div class="pin" style="background:${WATERS[s[4]].col}"><i>${s[8]?'🛡':''}</i></div>`,iconSize:[26,26],iconAnchor:[13,26]});L.marker([s[2],s[3]],{icon:ic}).on('click',()=>openSpot(i)).addTo(spotLayer);return}
    if(!showW)return;const n=cdSpotN(i);L.circleMarker([s[2],s[3]],{renderer:rend,radius:n>=50?7:n>=10?5.5:4.5,color:'#0A1020',weight:1,fillColor:WATERS[s[4]].col,fillOpacity:n?.95:.5}).on('click',e=>cdPop(e,cdPopSpot(i))).addTo(spotLayer)});
  if(S.loc){if(meMarker)meMarker.remove();meMarker=L.marker([S.loc.lat,S.loc.lon],{icon:L.divIcon({className:'',html:'<div class="mepin"></div>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(map)}
  const ref=S.loc||{lat:14.5,lon:107.5};
  const head=`<div class="hint" style="margin:8px 0">${mf==='catch'?'':list.length.toLocaleString('vi-VN')+' điểm câu · '}${cc.length.toLocaleString('vi-VN')} pha bắt${mapHab?' · '+HABS[mapHab].n+(hk.length>1?' (gồm cả: '+hk.filter(h=>h!==mapHab).map(h=>HABS[h].n.toLowerCase()).join(', ')+')':''):''} · pha bắt mới nhất <b>${cdDT(CD.latest)}</b>.</div>`;
  let body;
  if(mf==='catch')body=cdCatchRows(cc.slice(0,60).map(([,i])=>i));
  else body=list.map(([s,i])=>[s,i,dist(ref.lat,ref.lon,s[2],s[3])]).sort((a,b)=>a[2]-b[2]).slice(0,60).map(([s,i,d])=>{const n=cdSpotN(i),last=Math.max(0,...(CD.wOf[i]||[]).map(w=>CD.w[w].last));
    return`<div class="item" data-spot="${i}"><div class="ph">${s[9]==null||s[5][0]?fishArt(s[5][0],70):`<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:26px">${WATERS[s[4]].ic}</div>`}</div><div style="min-width:0"><b>${esc(s[0])}</b><small>${WATERS[s[4]].ic} ${esc(s[1])}${S.loc?` · cách ${d<10?d.toFixed(1):Math.round(d)} km`:''}${n?` · ${n} lần câu, gần nhất ${cdD(last)}`:''}</small><div class="meta">${s[5].slice(0,4).map(x=>`<span>${FISH[x].n}</span>`).join('')}${s[8]?'<span style="color:#ffb4aa">Khu bảo tồn</span>':''}</div></div></div>`}).join('');
  $('spotList').innerHTML=head+body;
}

// ---- chi tiết ----
const cdArt=k=>k&&FISH[k]?fishArt(k,70):'<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:26px">🐟</div>';
function cdCatchRows(ids){return ids.length?`<div class="list">${ids.map(i=>{const c=CD.cs[i],w=CD.w[c.w];return`<div class="item" data-cdc="${i}"><div class="ph">${cdArt(CD.sp[c.sp][3])}</div><div style="min-width:0"><b>${esc(cdSpName(c.sp))}</b><small>${cdDT(c.time)}${w?' · '+esc(w[0]):''}</small><div class="meta">${c.cc>=0?`<span>🎣 ${esc(CD.cc[c.cc])}</span>`:''}<span>${WATERS[c.water].ic} ${WATERS[c.water].name}</span></div></div></div>`}).join('')}</div>`:'<div class="hint">Không có pha bắt nào.</div>'}
function openCDC(i){const c=CD.cs[i],w=CD.w[c.w],k=CD.sp[c.sp][3];
  $('detTitle').textContent=cdSpName(c.sp);
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px"><i>${esc(CD.sp[c.sp][1])}</i></div>
  <div class="kv" style="margin-top:10px"><div><small>Thời điểm</small><b style="font-size:15px">${cdDT(c.time)}</b></div><div><small>Cách câu</small><b style="font-size:15px">${c.cc>=0?esc(CD.cc[c.cc]):'Không ghi'}</b></div></div>
  <div class="tip">${WATERS[c.water].ic} ${WATERS[c.water].name}${c.hab?' · '+HABS[c.hab].n:''} · ${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}</div>
  ${c.vn?'':'<div class="tip warn">Toạ độ nằm ngoài Việt Nam – có thể ghi sai vị trí.</div>'}
  ${w?`<button class="btn ghost" data-spot="${CD.spotOf[c.w]}">📍 Điểm câu: ${esc(w[0])}</button>`:''}
  ${k&&FISH[k]?`<button class="btn ghost" data-fishinfo="${k}">ℹ Thông tin loài</button>`:''}
  <button class="btn" data-cdcf="${i}">📈 Xem dự báo tại đây</button>`;
  $('detSheet').classList.remove('hidden');
}
function cdSpotExtra(i){const ws=CD.wOf[i];if(!ws)return'';const per=new Map();let n=0,last=0;const mc={};
  ws.forEach(x=>{const w=CD.w[x];n+=w.n;last=Math.max(last,w.last);w.sp.forEach((v,s)=>per.set(s,(per.get(s)||0)+v));for(const m in w.mc)mc[m]=(mc[m]||0)+w.mc[m]});
  if(!n)return'';const ids=ws.flatMap(x=>CD.wc[x]).sort((a,b)=>CD.cs[b].time-CD.cs[a].time).slice(0,8);const top=Object.entries(mc).sort((a,b)=>b[1]-a[1])[0];
  return`<div id="cdSpot"><div class="kv" style="margin-top:10px"><div><small>Lần câu ghi nhận</small><b>${n}</b></div><div><small>Số loài</small><b>${per.size}</b></div><div><small>Gần nhất</small><b>${cdD(last)}</b></div></div>
  ${top?`<div class="tip">🎣 Cách câu hay dùng: <b>${esc(CD.cc[top[0]])}</b></div>`:''}
  <h4 style="margin-top:14px">Loài đã câu được</h4><div class="chips" style="margin-top:6px">${[...per.entries()].sort((a,b)=>b[1]-a[1]).map(([s,v])=>{const k=CD.sp[s][3];return`<button class="chip sm"${k&&FISH[k]?` data-fishinfo="${k}"`:''}>${esc(cdSpName(s))} <b style="margin-left:4px">×${v}</b></button>`}).join('')}</div>
  <h4 style="margin-top:14px">Pha bắt mới nhất tại đây</h4>${cdCatchRows(ids)}</div>`}
(function(){const f=openSpot;openSpot=function(i){const s=SPOTS[i];
  if(!CD||!s||s[9]==null){f(i);if(CD&&CD.wOf[i]&&!$('cdSpot')){const x=cdSpotExtra(i);if(x){const fc=$('detBody').querySelector('[data-fc]');if(fc)fc.insertAdjacentHTML('beforebegin',x);else $('detBody').insertAdjacentHTML('beforeend',x)}}return}
  $('detTitle').textContent=s[0];
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${WATERS[s[4]].ic} ${WATERS[s[4]].name} · ${esc(s[1])} · ${s[2].toFixed(4)}, ${s[3].toFixed(4)}</div>
  ${cdSpotExtra(i)||'<div class="hint">Chưa có lần câu nào được ghi.</div>'}
  <div class="hint">Số liệu do người câu tự ghi, chỉ để tham khảo.</div>
  <button class="btn" data-fc="${i}">📈 Xem dự báo tại đây</button>
  <div class="row" style="margin-top:10px"><a class="btn ghost" style="margin:0;text-align:center;text-decoration:none" href="https://www.google.com/maps/dir/?api=1&destination=${s[2]},${s[3]}" target="_blank" rel="noopener">🧭 Chỉ đường</a>${s[5].length?``:''}</div>`;
  $('detSheet').classList.remove('hidden')}})();
// lọc nước đổi → bỏ lọc nơi câu (chạy trước bộ xử lý chung của app)
document.addEventListener('click',e=>{if(e.target.closest('[data-mf]'))mapHab=null},true);
document.addEventListener('click',async e=>{if(!CD)return;let x;const q=s=>e.target.closest(s);
  if(x=q('[data-cdc]')){openCDC(+x.dataset.cdc);return}
  if(x=q('[data-mh]')){mapHab=mapHab===x.dataset.mh?null:x.dataset.mh;renderMap();return}
  if(x=q('[data-cdcf]')){const c=CD.cs[+x.dataset.cdcf];$('detSheet').classList.add('hidden');if(!S.water)S.water=c.water;await setLoc({lat:c.lat,lon:c.lon,name:cdSpName(c.sp)+' · '+cdD(c.time),src:'Pha bắt'})}});

// ---- bằng chứng loài từ pha bắt (có ngày giờ) cho "Ở đây có cá gì?", vùng nước, điểm câu ----
// Chọn pha bắt: trong R km quanh điểm + (nếu có tên sông/kênh/hồ) pha bắt ở điểm câu cùng tên trong CD_SAME_KM km
// (điểm câu ghi "Sông Đáy - Cầu Gián Khẩu" → thuộc "Sông Đáy"). Trả về chỉ số pha bắt, mới nhất trước.
const CD_SAME_KM=30;
const cdFold=s=>(s||'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const cdBaseName=s=>cdFold((s||'').split(/\s+[–—-]\s+|[,(]/)[0]);
function cdPick(lat,lon,R,name){if(!CD||!CD.cs)return[];const nm=cdBaseName(name);const useN=nm.length>=6&&/^(sông|kênh|kinh|rạch|hồ|suối|đầm|phá|mương)\s/.test(nm);
  const RR=useN?Math.max(R,CD_SAME_KM):R,d=RR/111,dl=d/Math.max(.2,Math.cos(lat*Math.PI/180));
  if(useN&&!CD.wn)CD.wn=CD.w.map(w=>cdBaseName(w[0]));
  const out=[];for(let i=0;i<CD.cs.length;i++){const c=CD.cs[i];if(!c.vn||Math.abs(c.lat-lat)>d||Math.abs(c.lon-lon)>dl)continue;const km=dist(lat,lon,c.lat,c.lon);
    if(km<=R||(useN&&c.w>=0&&CD.wn[c.w]===nm&&km<=RR))out.push(i)}
  return out}
// Đếm pha bắt theo loài: tổng, số pha ≤ 6 tháng, lần gần nhất.
function cdNear(lat,lon,R,name){const o={};
  for(const i of cdPick(lat,lon,R,name)){const c=CD.cs[i];const k=CD.sp[c.sp][3];if(!k||!FISH[k])continue;
    const e=o[k]||(o[k]={n:0,nf:0,last:0});e.n++;if(isFresh(c.time))e.nf++;if(c.time>e.last)e.last=c.time}
  return o}
// Pha bắt ≤ 6 tháng: điểm cao, tính là dữ liệu mới → loài lên đầu danh sách. Pha bắt cũ hơn: điểm thấp, ghi năm.
function cdEvidence(add,lat,lon,R,pond,name){const m=pond?.5:1;const nm=(name||'').split(/\s+[–—-]\s+/)[0];
  const where=cdPick(lat,lon,R,name).some(i=>dist(lat,lon,CD.cs[i].lat,CD.cs[i].lon)>R)?`trong ${R} km & dọc ${nm} (≤ ${CD_SAME_KM} km)`:`trong ${R} km`;
  for(const [k,e] of Object.entries(cdNear(lat,lon,R,name))){
    if(e.nf)add(k,m*(e.nf>=5?85:e.nf>=3?70:e.nf===2?55:40),`🐠 ${e.nf} pha bắt ${where} (6 tháng, gần nhất ${fmtD(e.last)})`,0,e.last);
    else add(k,m*(e.n>=3?30:20),`🐠 ${e.n} pha bắt ${where} (gần nhất ${fmtD(e.last)})`,0,0,new Date(e.last).getFullYear())}}
// Bảng vùng nước: danh sách pha bắt quanh đây / dọc cùng sông, kênh
(function(){const f=openWaterAt;openWaterAt=async function(lat,lon,hab,name,kind){await f(lat,lon,hab,name,kind);const body=$('detBody');if(!body||!CD)return;
  const R=hab==='song'||hab==='kenh'||hab==='rnm'?4:hab==='hochua'?5:2;const ids=cdPick(lat,lon,R,name);if(!ids.length||$('cdWater'))return;
  const nf=ids.filter(i=>isFresh(CD.cs[i].time)).length,far=ids.filter(i=>dist(lat,lon,CD.cs[i].lat,CD.cs[i].lon)>R).length,nm=(name||'').split(/\s+[–—-]\s+/)[0];
  const box=document.createElement('div');box.id='cdWater';box.style.marginTop='12px';
  box.innerHTML=`<h4>🐠 Pha bắt ${far?`quanh đây & dọc ${esc(nm)}`:'quanh đây'} (${ids.length})</h4><div class="hint" style="margin-top:2px">${ids.length-far} pha trong ${R} km${far?` · ${far} pha ở điểm câu cùng tên trong ${CD_SAME_KM} km`:''} · ${nf} pha trong 6 tháng qua</div>${cdCatchRows(ids.slice(0,10))}`;
  const anchor=body.querySelector('.freshsum + .list')||body.querySelector('.freshsum');if(anchor)anchor.after(box);else body.appendChild(box)}})();
// Loài "tổng hợp, không ghi ngày" của một điểm câu: bỏ phần loài gộp từ pha bắt (đã tính riêng, có ngày)
function cdOwnSp(s){if(s[9]!=null)return[];if(!cdBase)return s[5];const i=SPOTS.indexOf(s);return i>=0&&cdBase[i]?cdBase[i][5]:s[5]}

// ---- popup: bấm nút trong thẻ thì đóng thẻ ----
document.addEventListener('click',e=>{if(e.target.closest('.cdpop [data-cdc],.cdpop [data-spot],.cdpop [data-fishinfo]')&&typeof map!=='undefined'&&map)map.closePopup()});

// ---- ⓘ Chú thích bản đồ: ký hiệu theo các lớp đang bật ----
function legendHTML(){const on=(x,t)=>x?'':' <span class="lgoff">(lớp đang tắt)</span>';
  const cdOn=CD_LAYER.on||mapFilter==='catch'||!!mapHab,wtr=typeof WTR==='undefined'||WTR.on,occ=typeof OCC!=='undefined'&&OCC.on,wq=typeof WQ==='undefined'||WQ.on;
  const flow=typeof FLOW!=='undefined'&&FLOW.layer&&FLOW.layer.getLayers().length>0;
  const row=(sym,txt)=>`<div class="lgr"><span class="lgs">${sym}</span><span>${txt}</span></div>`;
  return`<div class="lgh">Chú thích</div>
  ${row('<i class="lgline" style="background:#5fb3ff"></i>','Sông, kênh, rạch, hồ, ao – chạm để xem có cá gì, bấm giữ để xem dòng chảy'+on(wtr))}
  ${row('<i class="lgdot" style="background:#FF8A65;width:8px;height:8px"></i>','Pha bắt – chạm để xem loài, giờ câu, cách câu'+on(cdOn))}
  ${row(`<i class="lgdot" style="background:${WATERS.ngot.col}"></i><i class="lgdot" style="background:${WATERS.lo.col}"></i><i class="lgdot" style="background:${WATERS.man.col}"></i>`,'Điểm câu (ngọt · lợ · mặn), chấm to = nhiều lần câu, mờ = chưa có lần câu – chạm để xem loài, cách câu'+on(cdOn))}
  ${row(`<i class="lgpin" style="background:${WATERS.ngot.col}"></i>`,'Điểm câu nổi bật của app (màu theo loại nước, 🛡 = khu bảo tồn)')}
  ${row('<i class="lgdot" style="background:#4FE3C1;box-shadow:0 0 0 3px #4FE3C144"></i>','Vị trí của bạn')}
  ${row('⚠️','Tin ô nhiễm, cá chết có toạ độ'+on(wq))}
  ${row('<i class="salpin" style="display:inline-grid;min-width:22px;height:14px;font-size:9px;background:#FFC36B">2,5</i>','Trạm đo mặn (g/l)'+on(wq))}
  ${row('<i class="occpin" style="display:inline-grid;width:16px;height:16px;font-size:9px">3</i>','Ghi nhận cá iNaturalist/GBIF (số loài), xanh = có ghi nhận ≤ 6 tháng'+on(occ))}
  ${row('<i class="lgline" style="background:#FF8A65;opacity:.6"></i>','Thượng nguồn đã lần (~5 km ngược dòng)'+(flow?'':' <span class="lgoff">(bấm giữ vào sông để hiện)</span>'))}
  ${row('<i class="lgline lgdash" style="color:#4FE3C1"></i>','Hạ nguồn (~3 km xuôi dòng)')}
  ${row('<i class="lgline" style="background:#E5534B;height:5px"></i>','Đường nước từ nguồn ô nhiễm nặng tới chỗ bạn (vàng = nhẹ hơn), mũi tên = hướng chảy')}
  ${row('<i class="youpin" style="display:inline-block;width:12px;height:12px;box-shadow:0 0 0 2px #0A1020"></i>','Chỗ bạn vừa bấm giữ')}`}
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||!$('mapLayers')||$('mapLegend'))return;
  const b=document.createElement('button');b.id='mapLegend';b.textContent='ⓘ Chú thích';$('mapLayers').after(b);
  const p=document.createElement('div');p.id='legendPanel';p.className='lgpanel hidden';$('mapBox').appendChild(p);L.DomEvent.disableClickPropagation(p);L.DomEvent.disableScrollPropagation(p);
  b.onclick=e=>{e.stopPropagation();const o=p.classList.toggle('hidden');if(!o)p.innerHTML=legendHTML()+'<button class="btn ghost sm" style="margin-top:8px" data-lgclose>Đóng</button>'};
  p.addEventListener('click',e=>{if(e.target.closest('[data-lgclose]'))p.classList.add('hidden')})}})();
