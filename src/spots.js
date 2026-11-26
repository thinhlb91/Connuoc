// ================= ĐIỂM CÂU: ẢNH VỆ TINH THẬT & NGUỒN LOÀI CÁ =================
// Ảnh: ghép ô ảnh vệ tinh Esri World Imagery quanh toạ độ điểm câu (ảnh thật của nơi đó, không phải ảnh cá).
function satThumb(lat,lon,w,h,z=15,dot=true){
  const T=128,Z=z+1,n=2**Z*T;                       // ô 128px ở mức zoom z+1 = sắc nét trên màn hình retina
  const px=(lon+180)/360*n,la=lat*Math.PI/180,py=(1-Math.log(Math.tan(la)+1/Math.cos(la))/Math.PI)/2*n;
  const x0=Math.floor((px-w/2)/T),x1=Math.floor((px+w/2)/T),y0=Math.floor((py-h/2)/T),y1=Math.floor((py+h/2)/T);let g='';
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)g+=`<img src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Z}/${y}/${x}" alt="" loading="lazy" referrerpolicy="no-referrer" style="position:absolute;left:${Math.round(x*T-px+w/2)}px;top:${Math.round(y*T-py+h/2)}px;width:${T}px;height:${T}px;max-width:none">`;
  return`<div class="sat" style="width:${w}px;height:${h}px">${g}${dot?'<i class="satdot"></i>':''}</div>`;
}
const SAT_CREDIT='Ảnh vệ tinh © Esri World Imagery';
(function(){const f=renderMap;renderMap=function(){f();
  document.querySelectorAll('#spotList [data-spot] .ph').forEach(ph=>{const s=SPOTS[+ph.closest('[data-spot]').dataset.spot];if(s)ph.innerHTML=satThumb(s[2],s[3],72,72,14)});
  const sl=$('spotList');if(sl&&sl.querySelector('.sat')&&!sl.querySelector('.satcredit'))sl.insertAdjacentHTML('beforeend',`<div class="hint satcredit">${SAT_CREDIT} – ảnh chụp từ trên cao của khu vực điểm câu.</div>`)}})();

// ---- Nguồn cho danh sách loài ở từng điểm câu ----
const SPOT_R=10; // km
async function spotEvidence(i){
  const s=SPOTS[i],lat=s[2],lon=s[3],key='sp'+i;const all=store.get('spotev2')||{};const c=all[key];if(c&&Date.now()-c.at<DAY)return c;
  // inat/comm: ghi nhận ≤ 6 tháng (có ngày) · gbif: lịch sử (năm mới nhất)
  const ev={at:Date.now(),inat:{},gbif:{},gy:{},comm:{},last:{},inatOk:false,gbifOk:false,commOk:false};
  const seen=(k,t)=>{if(t&&t>(ev.last[k]||0))ev.last[k]=t};
  const jobs=[];
  jobs.push((async()=>{const j=await getJSON(`https://api.inaturalist.org/v1/observations?lat=${lat}&lng=${lon}&radius=${SPOT_R}&iconic_taxa=Actinopterygii${s[4]!=='ngot'?',Mollusca':''}&verifiable=true&d1=${isoDay(freshCut())}&order_by=observed_on&order=desc&per_page=200`,15000);
    for(const o of j.results||[]){const k=speciesFor(o.taxon&&o.taxon.name);const t=Date.parse(o.observed_on||'');if(!k||!t)continue;ev.inat[k]=(ev.inat[k]||0)+1;seen(k,t)}ev.inatOk=true})().catch(()=>{}));
  jobs.push((async()=>{const d=SPOT_R/111;const bx=gbifBox(lat,lon,d);const j=await gbifPage(bx,GBIF_FISH,0);ev.gbifUrl=gbifWebUrl(bx);
    for(const r of j.results||[]){const k=speciesFor(r.species||'')||(r.genus?speciesFor(r.genus+' sp'):null);if(k){ev.gbif[k]=(ev.gbif[k]||0)+1;if(r.year>(ev.gy[k]||0))ev.gy[k]=r.year}}ev.gbifOk=true})().catch(()=>{}));
  await Promise.all(jobs);
  // Mất mạng: dùng ảnh chụp hằng tuần (data/fresh.json) cho phần ≤ 6 tháng
  if(!ev.inatOk&&FRESH.snap){const p=FRESH.snap.places['spot:'+s[0]];if(p){ev.snap=FRESH.snap.updated;for(const [k,v] of Object.entries(p.sp||{})){const t=Date.parse(v.last);if(isFresh(t)){ev.inat[k]=v.n;seen(k,t)}}}}
  if(ev.inatOk||ev.gbifOk){all[key]=ev;store.set('spotev2',all)}
  return ev;
}
function spotSurveys(s){return Object.values(SURVEYS).filter(v=>dist(s[2],s[3],v.lat,v.lon)<=v.r)}
const svYear=v=>{const m=(v.src||'').match(/\((\d{4})\)/);return m?+m[1]:0};
function spotFishHTML(i,ev){
  const s=SPOTS[i];const sv=spotSurveys(s);const ks=[...new Set(s[5])];const cd=typeof cdNear==='function'?cdNear(s[2],s[3],SPOT_R,s[0]):{};
  if(ev){const extra=new Set([...Object.keys(ev.inat),...Object.keys(ev.gbif),...Object.keys(ev.comm)]);sv.forEach(v=>v.sp.forEach(k=>extra.add(k)));
    [...extra].filter(k=>FISH[k]&&!ks.includes(k)&&FISH[k].w.includes(s[4])&&(ev.inat[k]||ev.comm[k]||(ev.gbif[k]||0)>=2)).sort((a,b)=>((ev.inat[b]||0)+(ev.comm[b]||0)*3+(ev.gbif[b]||0))-((ev.inat[a]||0)+(ev.comm[a]||0)*3+(ev.gbif[a]||0))).slice(0,6).forEach(k=>ks.push(k))}
  Object.keys(cd).filter(k=>!ks.includes(k)&&FISH[k].w.includes(s[4])).sort((a,b)=>cd[b].nf-cd[a].nf||cd[b].n-cd[a].n).slice(0,8).forEach(k=>ks.push(k));
  // pha bắt ≤ 6 tháng tính là ghi nhận mới
  const last=k=>Math.max(ev&&ev.last[k]||0,cd[k]&&cd[k].nf?cd[k].last:0);
  const fresh=k=>isFresh(last(k));const cdn=k=>cd[k]?cd[k].nf*1e4+cd[k].n:0;
  ks.sort((a,b)=>fresh(b)-fresh(a)||cdn(b)-cdn(a));
  const nf=ks.filter(fresh).length;
  const rows=ks.map(k=>{const t=[];let oldY=0;
    sv.filter(v=>v.sp.includes(k)).forEach(v=>{const y=svYear(v);oldY=Math.max(oldY,y);t.push(`🔬 <a href="${v.url}" target="_blank" rel="noopener">${esc(v.n)}</a>${y?' ('+y+')':''}`)});
    if(ev&&ev.inat[k])t.push(`📷 iNaturalist ${ev.inat[k]}`);if(ev&&ev.gbif[k]){oldY=Math.max(oldY,ev.gy[k]||0);t.push(`🌐 GBIF ${ev.gbif[k]}${ev.gy[k]?' (mới nhất '+ev.gy[k]+')':''}`)}if(ev&&ev.comm[k])t.push(`👥 ${ev.comm[k]} pha bắt`);
    if(cd[k]){t.push(`🐠 ${cd[k].n} pha bắt${cd[k].nf?` (${cd[k].nf} trong 6 tháng)`:''}`);if(!cd[k].nf)oldY=Math.max(oldY,new Date(cd[k].last).getFullYear())}
    if(typeof basinsAt==='function'){for(const b of basinsAt(s[2],s[3]))if(b.sp[k])t.push(`📚 Lưu vực ${esc(b.n)} (${b.sp[k]})`);for(const e of stockNear(s[2],s[3]))if(e.species.includes(k)){t.push(stockLabel(e));if(ev&&isFresh(Date.parse(e.date))&&Date.parse(e.date)>(ev.last[k]||0))ev.last[k]=Date.parse(e.date)}}
    const nc=typeof srcCats==='function'?srcCats(t.map(x=>x.replace(/<[^>]+>/g,''))).length:0;
    const inList=s[5].includes(k);
    const fl=!ev&&!cd[k]?'':fresh(k)?`<div style="font-size:11.5px;color:var(--teal);margin-top:2px">🕒 Ghi nhận gần nhất ${fmtD(last(k))}</div>`:`<div style="font-size:11.5px;color:#C9A86B;margin-top:2px">🕒 Chưa có ghi nhận trong 6 tháng${oldY?' · nguồn gần nhất năm '+oldY:''}</div>`;
    const fz=nc>=2?`<div style="font-size:11.5px;color:var(--teal);font-weight:700;margin-top:2px">✔ ${nc} nguồn độc lập</div>`:'';
    return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card)">${fishArt(k,48)}<div style="min-width:0;flex:1"><b>${FISH[k].n}</b>
      <div style="font-size:11.5px;color:var(--mute);margin-top:2px;line-height:1.5">${t.length?t.join(' · '):ev?'Chưa có nguồn kiểm chứng – Con Nước tổng hợp':'Đang tra nguồn…'}${inList?'':' · <span style="color:var(--teal)">ghi nhận thêm</span>'}</div>${fl}${fz}</div></div>`}).join('');
  const src=[];
  sv.forEach(v=>src.push(`🔬 <a href="${v.url}" target="_blank" rel="noopener">${esc(v.src)}</a> <span style="color:#C9A86B">(dữ liệu cũ)</span>`));
  if(ev&&ev.inatOk)src.push(`📷 <a href="https://www.inaturalist.org/observations?lat=${s[2]}&lng=${s[3]}&radius=${SPOT_R}&iconic_taxa=Actinopterygii&d1=${isoDay(freshCut())}&subview=grid" target="_blank" rel="noopener">iNaturalist 6 tháng gần nhất</a>: ảnh người dân chụp & cộng đồng định danh trong ${SPOT_R} km (số = lượt quan sát, từ ${fmtD(freshCut())})`);
  else if(ev&&ev.snap)src.push(`📷 iNaturalist 6 tháng – theo ảnh chụp dữ liệu ngày ${fmtD(Date.parse(ev.snap))} (đang ngoại tuyến)`);
  if(ev&&ev.gbifOk&&ev.gbifUrl)src.push(`🌐 <a href="${ev.gbifUrl}" target="_blank" rel="noopener">GBIF</a>: mẫu bảo tàng & khảo sát quốc tế trong ~${SPOT_R} km – mọi năm (số = bản ghi, tối đa 300 bản ghi đầu)`);
  if(ev&&ev.commOk)src.push(`👥 Cộng đồng Con Nước: pha bắt người dùng chia sẻ trong ${SPOT_R} km, 6 tháng (chưa kiểm chứng)`);
  {const n=Object.values(cd).reduce((a,e)=>a+e.n,0);if(n)src.push(`🐠 Pha bắt: ${n} pha bắt có ngày giờ trong ${SPOT_R} km (dữ liệu câu cá cộng đồng, số = pha bắt)`)}
  src.push('📍 Con Nước tổng hợp: danh sách loài, mô tả và mùa câu ban đầu của điểm – tham khảo từ kinh nghiệm câu phổ biến, không có tài liệu gốc, không ghi ngày');
  if(ev&&!ev.inatOk&&!ev.gbifOk&&!ev.snap)src.push('⚠️ Không tra được iNaturalist/GBIF (mất mạng?) – thử lại sau');
  if(typeof basinsAt==='function'){const bs=basinsAt(s[2],s[3]);if(bs.length)src.splice(src.length-1,0,`📚 <a href="${XSRC.basins.url}" target="_blank" rel="noopener">Lưu vực ${bs.map(b=>esc(b.n)).join(', ')}</a> – Tedesco và cs. 2017 (CC0, dữ liệu cũ)`)}
  const stk=typeof stockNear==='function'?[...stockNear(s[2],s[3]),...stockSameWater(s[0])]:[];
  const stkHTML=stk.length?`<div class="tip" style="font-size:12.5px;margin-top:8px"><b>🐟 Thả cá tái tạo</b>${stk.slice(0,4).map(e=>`<div style="margin-top:3px">${fmtD(Date.parse(e.date))} · ${esc(e.place?e.place.name:e.place_text)}${e.province?' ('+esc(e.province)+')':''}${e.count?' · '+e.count.v.toLocaleString('vi-VN')+' '+e.count.u:''}${e.species.length?' · '+e.species.map(x=>FISH[x].n).join(', '):''} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source||'nguồn')}</a></div>`).join('')}</div>`:'';
  const sum=ev||Object.keys(cd).length?`<div class="freshsum"><b>${nf}</b>/${ks.length} loài có ghi nhận trong 6 tháng qua (tính từ ${fmtD(freshCut())})</div>`:'';
  return`${sum}<div class="list" style="margin-top:8px">${rows}</div>${stkHTML}<details style="margin-top:8px" open><summary style="font-size:12.5px;color:var(--mute);cursor:pointer">Nguồn dữ liệu</summary><div class="hint" style="line-height:1.6">${src.join('<br>')}</div></details>`;
}
(function(){const f=openSpot;openSpot=function(i){f(i);const body=$('detBody');const s=SPOTS[i];
  body.insertAdjacentHTML('afterbegin',`<div class="satwide">${satThumb(s[2],s[3],Math.min(body.clientWidth||340,560),170,15)}<small>${SAT_CREDIT}</small></div>`);
  const h4=[...body.querySelectorAll('h4')].find(x=>/Loài thường gặp/.test(x.textContent));
  if(h4){h4.innerHTML='Loài cá ở điểm này <span style="font-size:11.5px;color:var(--mute);font-weight:500">· kèm nguồn</span>';const ch=h4.nextElementSibling;
    const box=document.createElement('div');box.id='spotFish';box.innerHTML=spotFishHTML(i,null);ch.replaceWith(box);
    spotEvidence(i).then(ev=>{const b=$('spotFish');if(b&&!$('detSheet').classList.contains('hidden'))b.innerHTML=spotFishHTML(i,ev)})}
  const tipTxt=[...body.querySelectorAll('.tip')].find(x=>x.textContent.trim()===s[6]);if(tipTxt)tipTxt.insertAdjacentHTML('beforeend','<div style="font-size:11.5px;color:var(--mute);margin-top:4px">Mô tả: Con Nước tổng hợp</div>');
}})();
