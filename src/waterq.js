// ================= CHẤT LƯỢNG NƯỚC =================
// Không có nơi nào đo chất lượng nước cho từng kênh rạch nhỏ, nên app ghép các nguồn có thật, ghi rõ từng loại:
//  • Độ mặn ĐBSCL: data/salinity.json – bản tin xâm nhập mặn KTTV (10 ngày/lần mùa khô), Smax theo trạm (đo thật)
//  • Tin cá chết / ô nhiễm: data/pollution.json – báo chí, đọc RSS hằng ngày, khớp theo tên kênh/hồ trên OSM
//  • Nguy cơ ô nhiễm ước tính: khu công nghiệp, bãi rác, nhà máy xử lý nước thải, ao nuôi dày… quanh vùng nước (OSM) –
//    chỉ là ước tính từ bản đồ, KHÔNG phải số đo.
const WQ={pol:null,sal:null,layer:null,on:true};
// tải 1 lần, dùng chung cho mọi lượt gọi; làm mới sau 30 phút (trước đây tải lại ở MỖI lần đánh giá → chậm ~1 s mỗi lần)
let WQ_P=null,WQ_AT=0;
// Khoảng tin thực có: CSDL tin chỉ thu thập từ 5/2026 (giữ tối đa 2 năm) → ghi "từ tháng/năm" thay vì "2 năm" cho đúng
function polSince(){let m=Infinity;for(const e of (typeof WQ!=='undefined'&&WQ.pol&&WQ.pol.events)||[]){const t=Date.parse(e.date);if(t<m)m=t}
  if(!isFinite(m)||Date.now()-m>730*864e5)return'2 năm qua';const d=new Date(m);return'từ '+(d.getMonth()+1)+'/'+d.getFullYear()}
function loadWQ(){if(WQ_P&&Date.now()-WQ_AT<30*60e3)return WQ_P;WQ_AT=Date.now();
  WQ_P=(async()=>{await Promise.all([['pol','data/pollution.json'],['sal','data/salinity.json']].map(async([k,f])=>{try{const r=await fetch(f,{cache:'no-cache'});if(r.ok){WQ[k]=await r.json();store.set('wq_'+k,WQ[k])}}catch(e){}if(!WQ[k])WQ[k]=store.get('wq_'+k)}))})();
  return WQ_P}
const salLevel=v=>v==null?['không có số','#8C97B2']:v<1?['ngọt (< 1‰)','#4FE3C1']:v<4?['lợ nhẹ (1–4‰)','#FFC36B']:v<10?['lợ (4–10‰)','#FF8A65']:['mặn (≥ 10‰)','#E5534B'];
const fz=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();
// Tin ô nhiễm: hỏi CSDL Supabase (bảng pollution_news, job RSS cập nhật 2 lần/ngày) theo vị trí + tên vùng nước;
// mất mạng / CSDL lỗi thì dùng data/pollution.json (bản sao cùng job). Kết quả CSDL được gộp vào WQ.pol để dòng chảy dùng chung.
const POLDB=new Map();const polKey=name=>fz(name).split(/\s+[–—-]\s+|[,(]/)[0].replace(/^(ho dieu hoa|kenh|kinh|rach|song|ho|ao|muong|lach|suoi)\s+/,'').trim();
// khoá hỏi CSDL: tên lõi (≥ 4 ký tự) – tên lõi ngắn (sông Lam, sông Lừ, kênh Bắc…) dùng cả loại ("song lam") để không khớp nhầm chữ khác
const polQ=name=>{const k=polKey(name);if(/^(ho|song|kenh|kinh|rach|muong|lach|suoi|ao|dam|vinh|pha)$/.test(k))return'';if(k.length>=4)return k;const t=fz(name).split(/\s+[–—-]\s+|[,(]/)[0].replace(/^ho dieu hoa\s+/,'ho ').trim();return k.length>=2&&/\s/.test(t)?t:''};
// khớp nguyên từ (không khớp "lam" trong "lam dong", "song ma" trong "song mai")
const polHas=(s,q)=>!!q&&new RegExp('(^|[^a-z0-9])'+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)').test(fz(s));
// tin cùng tên: khớp nguyên từ trên nơi/tiêu đề, trừ khi tin nói về vùng nước tên DÀI hơn ("kênh Bắc" ≠ "kênh Bắc Hưng Hải")
const polName=(e,q)=>{if(!q||!(polHas(e.place_text,q)||polHas(e.title,q)))return false;
  // M2: tên chỉ xuất hiện như đơn vị hành chính ("TP.Đồng Nai", "tỉnh Cần Thơ") → không phải tin về vùng nước cùng tên
  if(typeof entOccurrences==='function'){const oc=[...entOccurrences(e.place_text||'',q),...entOccurrences(e.title||'',q)];if(oc.length&&oc.every(o=>o.role==='admin'))return false}
  return!(e.places||[e.place_text]).some(n=>{const f=fz(n||'').trim(),c=polKey(n||'');return f.startsWith(q+' ')||c.startsWith(q+' ')})};
// hồ, đầm, vịnh lớn (Trị An, Dầu Tiếng, Nha Phu…): tin trùng tên có toạ độ cách tới 30 km vẫn là cùng vùng nước; kênh rạch trùng tên > 8 km là nơi khác
const polFar=(name,e)=>/^(ho|dam|vinh|pha|bau|vung)\s/.test(fz(name).trim())||/^(ho|dam|vinh|pha|bau|vung)\s/.test(fz(e.place_text||'').trim())?30:8;
async function polFetch(lat,lon,name){const k=lat.toFixed(3)+','+lon.toFixed(3)+'|'+polQ(name);if(POLDB.has(k))return POLDB.get(k);
  let rows=null;const c=new AbortController();const t=setTimeout(()=>c.abort(),7000);
  try{const r=await fetch(COMM.url+'/rest/v1/rpc/pollution_for',{method:'POST',headers:commH(),signal:c.signal,body:JSON.stringify({p_lat:lat,p_lon:lon,p_key:polQ(name),p_km:3})});
    if(r.ok)rows=(await r.json()).map(e=>({id:e.id,kind:e.kinds||[],date:e.date,title:e.title,url:e.url,source:e.source,province:e.province,place_text:e.place_text||'',place:e.lat!=null?{lat:e.lat,lon:e.lon}:null,sources:e.sources,db:e.match||'db'}))}
  catch(e){}finally{clearTimeout(t)}
  POLDB.set(k,rows);if(rows&&rows.length){WQ.pol=WQ.pol||{events:[]};const have=new Set(WQ.pol.events.map(e=>e.id));for(const e of rows)if(!have.has(e.id))WQ.pol.events.push(e)}
  return rows}
// điểm của tin gần chỗ bấm nhất: hình kênh (geom) nếu job đã tìm được, không thì toạ độ đơn
function polNear(e,lat,lon){if(e.geom&&e.geom.length){let b=null;for(const q of e.geom){const d=dist(lat,lon,q[0],q[1]);if(!b||d<b.d)b={d,lat:q[0],lon:q[1]}}return{...e,place:{...(e.place||{}),lat:b.lat,lon:b.lon},_d:b.d}}
  return e.place?{...e,_d:dist(lat,lon,e.place.lat,e.place.lon)}:{...e,_d:null}}
function polFor(lat,lon,name){const D=WQ.pol;const n=polQ(name);
  const local=D?D.events.map(e=>polNear(e,lat,lon)).filter(e=>(e._d!=null&&e._d<=3)||polName(e,n)):[];
  const db=(POLDB.get(lat.toFixed(3)+','+lon.toFixed(3)+'|'+n)||[]).map(e=>polNear(e,lat,lon)).filter(e=>e._d!=null||polName(e,n));/* M2: tin chưa có toạ độ phải khớp tên VÙNG NƯỚC */const m=new Map();for(const e of [...db,...local])if(!m.has(e.id))m.set(e.id,e);
  // đã biết vị trí mà cách > 8 km (hồ/đầm/vịnh lớn: 30 km) → vùng nước trùng tên ở nơi khác: bỏ
  return[...m.values()].filter(e=>e._d==null||e._d<=polFar(name,e)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6)}
const polWhere=e=>e._d==null?' <span style="color:var(--mute)">(cùng tên, chưa rõ đoạn)</span>':e._d<.5?' <span style="color:var(--mute)">· ngay đoạn này</span>':` <span style="color:var(--mute)">· cách ~${e._d<10?e._d.toFixed(1).replace('.',','):Math.round(e._d)} km</span>`;
function salNear(lat,lon,km=25){const D=WQ.sal;if(!D)return null;let b=null;for(const s of D.stations){if(!s.loc)continue;const d=dist(lat,lon,s.loc.lat,s.loc.lon);if(d<=km&&(!b||d<b.d))b={s,d}}return b}
async function wqRiskRaw(lat,lon){const r=.007,bb=`${(lat-r).toFixed(4)},${(lon-r).toFixed(4)},${(lat+r).toFixed(4)},${(lon+r).toFixed(4)}`;
  // khu công nghiệp, khu dân cư: từ ô bản đồ vector (ổn định); bãi rác, nhà máy xử lý nước thải, ao nuôi: Overpass nếu trả lời kịp
  const [T,j]=await Promise.all([vtWater(lat-r,lon-r,lat+r,lon+r,{land:true}).catch(()=>null),
    overpass(`[out:json][timeout:12];(nwr["man_made"="wastewater_plant"](${bb});nwr["landuse"="landfill"](${bb});nwr["amenity"="waste_disposal"](${bb});nwr["landuse"="aquaculture"](${bb}););out tags center qt 200;`,7000,true).catch(()=>null)]);
  if(!T&&!j)throw new Error('mất mạng');
  const c={ind:0,wwtp:0,dump:0,aqua:0,res:0};const seen=new Set();
  for(const z of (T&&T.land)||[]){const k=z.cls+'|'+ringCenter(z.rings).map(v=>v.toFixed(3)).join();if(seen.has(k))continue;seen.add(k);if(z.cls==='industrial')c.ind++;else if(z.cls==='residential')c.res++}
  for(const e of (j&&j.elements)||[]){const t=e.tags||{};if(t.man_made==='wastewater_plant')c.wwtp++;else if(t.landuse==='landfill'||t.amenity==='waste_disposal')c.dump++;else if(t.landuse==='aquaculture')c.aqua++}
  const why=[];let sc=0;if(c.ind){sc+=2;why.push(`${c.ind} khu/cụm công nghiệp`)}if(c.dump){sc+=2;why.push(`${c.dump} bãi rác/điểm xử lý rác`)}if(c.wwtp){sc+=1;why.push(`${c.wwtp} nhà máy xử lý nước thải (điểm xả)`)}if(c.aqua>=3){sc+=1;why.push(`${c.aqua} khu ao nuôi`)}if(c.res>=4){sc+=1;why.push('khu dân cư dày')}
  return{sc,why,partial:!j,lvl:sc>=3?['Cao','#E5534B']:sc>=1?['Trung bình','#FFC36B']:['Thấp','#4FE3C1']}}
let wqRisk=wqRiskRaw;
async function wqSection(lat,lon,name,hab){const body=$('detBody');if(!body)return;
  // khung chất lượng nước đặt TRÊN CÙNG (ngay dưới dòng mô tả vùng nước), hiện ngay hiệu ứng đang phân tích
  const box=document.createElement('div');box.className='wqbox';const WQS=['Tra CSDL tin cá chết, ô nhiễm nguồn nước','Đọc bản tin độ mặn KTTV','So khớp tên kênh, đoạn sông'];
  box.innerHTML=`<div class="row" style="justify-content:space-between"><b>💧 Chất lượng nước</b></div>${thinkHTML(WQS)}`;
  const top=body.querySelector('.hint');if(top)top.after(box);else body.prepend(box);const stop=thinkRun(box,WQS,800);
  await loadWQ();const dbr=await polFetch(lat,lon,name);
  // sông/kênh/rạch: mọi đánh giá theo DÒNG CHẢY (nguồn mà nước đi qua trước khi tới đây), không theo khoảng cách đường chim bay
  let F=null;if(typeof flowFor==='function'){const st=box.querySelector('.tks');if(st)st.textContent='Lần theo dòng chảy tới chỗ này';try{F=await (typeof flowQuick==='function'?flowQuick:flowFor)(lat,lon,true)}catch(e){}}const FM=!!(F&&F.fa);stop();const pol=FM?flowNews(F,lat,lon,name):polFor(lat,lon,name);const sal=hab!=='hocau'&&salNear(lat,lon);
  let h=`<div class="row" style="justify-content:space-between"><b>💧 Chất lượng nước</b><small style="color:var(--mute)">ghép nhiều nguồn</small></div>`;
  if(pol.length)h+=`<div style="margin-top:8px;font-size:13px"><b style="color:#FF8A65">⚠️ Tin báo chí (${polSince()})</b> <span style="color:var(--mute);font-size:12px">${dbr?'· CSDL tin ô nhiễm':'· bản lưu offline'}</span>${pol.map(e=>`<div style="margin-top:3px">${fmtD(Date.parse(e.date))} · ${esc((e.kind||[]).join(', ')||'ô nhiễm')} – ${esc(e.title.slice(0,90))} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source||'nguồn')}</a>${e._where||polWhere(e)}</div>`).join('')}</div>`;
  else h+=`<div style="margin-top:8px;font-size:13px;color:var(--mute)">Chưa thấy tin cá chết / ô nhiễm ${FM?'về vùng nước này hay dọc dòng chảy tới đây':'về vùng nước này'} ${polSince()} (${dbr?'tra CSDL tin ô nhiễm – báo chí, cập nhật 2 lần/ngày':'bản lưu offline – chưa hỏi được CSDL'}).</div>`;
  if(sal){const [lb,cc]=salLevel(sal.s.smax_gl);const age=(Date.now()-Date.parse(WQ.sal.issued))/DAY;
    h+=`<div style="margin-top:8px;font-size:13px"><b>🧂 Độ mặn</b> – trạm ${esc(sal.s.station)} (sông ${esc(sal.s.river)}, cách ~${Math.round(sal.d)} km): <b style="color:${cc}">${sal.s.smax_gl??'–'} g/l · ${lb}</b> (cao nhất kỳ ${esc((WQ.sal.table.match(/từ ngày ([^)]*)/i)||[])[1]||'')})${age>45?`<div style="color:var(--mute)">Bản tin gần nhất ${fmtD(Date.parse(WQ.sal.issued))} – ngoài mùa khô KTTV không phát bản tin mặn.</div>`:''}<div style="color:var(--mute)">Nguồn: <a href="${esc(WQ.sal.url)}" target="_blank" rel="noopener">Tin dự báo xâm nhập mặn Nam Bộ – KTTV</a>. Toạ độ trạm gần đúng theo địa danh.</div></div>`}
  h+=`<div id="wqRisk" style="margin-top:8px;font-size:13px;color:var(--mute)">${thinkHTML(FM?['Chấm nguy cơ theo nguồn dọc dòng chảy']:['Dò khu công nghiệp, dân cư trên bản đồ ~700 m','Tìm bãi rác, nhà máy xử lý nước thải','Chấm nguy cơ ô nhiễm'])}</div>`;
  box.innerHTML=h;
  let r=null;try{r=FM?flowRisk(F):await wqRisk(lat,lon)}catch(e){}
  const el=$('wqRisk');if(el){if(!r)el.textContent='Không ước tính được nguy cơ ô nhiễm (mất mạng).';
    else if(r.flow)el.innerHTML=`<b style="color:var(--text)">🌊 Nguy cơ ô nhiễm theo dòng chảy:</b> <b style="color:${r.lvl[1]}">${r.lvl[0]}</b> – ${r.here?`có ${r.here} tin ô nhiễm về chính kênh này${r.via.length?'; ':''}`:''}${r.via.length?'nước chảy tới đây đi qua '+r.via.join('; '):r.here?'':r.pre?'nguồn thải dọc dòng chảy tới đây chưa đủ lớn so với lưu lượng để vượt ngưỡng':`không thấy khu công nghiệp, bãi rác, điểm xả hay tin ô nhiễm trong 300 m dọc ${r.upKm.toFixed(1).replace('.',',')} km ngược dòng${r.tidal?' và '+r.downKm.toFixed(1).replace('.',',')+' km xuôi dòng':''}`}.<div style="color:var(--mute)">${r.pre?`Tính sẵn trên máy chủ${r.preAt?' ('+fmtD(Date.parse(r.preAt))+')':''} cho cả mạng sông kênh: tới ${r.upKm.toFixed(0)} km ngược dòng${r.tidal?` và ${r.downKm.toFixed(0)} km xuôi dòng (vùng triều)`:''}, cùng mô hình với bấm giữ – không tính theo khoảng cách trên bản đồ. Bấm giữ vào kênh để xem đường nước. Ước tính, không phải số đo.`:`Tính theo mạng lưới sông, kênh OpenStreetMap: đã lần ${r.upKm.toFixed(1).replace('.',',')} km ngược dòng${r.tidal?` và ${r.downKm.toFixed(1).replace('.',',')} km xuôi dòng (vùng triều, nước chảy hai chiều)`:''} – không tính theo khoảng cách trên bản đồ. Bấm giữ vào kênh để xem đường nước. Ước tính, không phải số đo.`}</div>`;
    else el.innerHTML=`<b style="color:var(--text)">🏭 Nguy cơ ô nhiễm (ước tính):</b> <b style="color:${r.lvl[1]}">${r.lvl[0]}</b>${r.why.length?' – trong ~700 m có '+r.why.join(', '):' – không thấy khu công nghiệp, bãi rác, điểm xả lớn trong ~700 m'}.<div style="color:var(--mute)">Hồ/ao không có hướng chảy nên ước tính theo bán kính ~700 m. Suy từ OpenStreetMap, không phải số đo. Quan trắc chính thức (VN_WQI) chỉ có ở sông lớn và kênh trọng điểm, công bố định kỳ dạng báo cáo.</div>`}
  if(!document.querySelector('#detBody .eatbox')){const hint=(document.querySelector('#detBody .hint')||{}).textContent||'';box.insertAdjacentHTML('afterend',eatHTML(eatAssess(hab,hint,name,pol,r)))}}
(function(){const f=openWaterAt;openWaterAt=async function(lat,lon,hab,name,kind){await f(lat,lon,hab,name,kind);wqSection(lat,lon,name,hab)}})();
// lớp bản đồ ⚠️ Nước: tin ô nhiễm có toạ độ + trạm đo mặn
function wqDraw(){if(!WQ.layer)return;WQ.layer.clearLayers();if(!WQ.on)return;
  for(const e of (WQ.pol&&WQ.pol.events)||[])if(e.place)L.marker([e.place.lat,e.place.lon],{icon:L.divIcon({className:'',html:'<div class="wqpin">⚠️</div>',iconSize:[24,24],iconAnchor:[12,12]})}).on('click',()=>openWaterAt(e.place.lat,e.place.lon,e.place.type==='sông'?'song':'hochua',e.place.name.replace(/^\S+\s+/,''),e.place.name)).addTo(WQ.layer);
  for(const s of (WQ.sal&&WQ.sal.stations)||[])if(s.loc){const cc=salLevel(s.smax_gl)[1];L.marker([s.loc.lat,s.loc.lon],{icon:L.divIcon({className:'',html:`<div class="salpin" style="background:${cc}">${s.smax_gl??'–'}</div>`,iconSize:[30,20],iconAnchor:[15,10]})}).on('click',()=>openWaterAt(s.loc.lat,s.loc.lon,'song',s.river,'Trạm đo mặn '+s.station)).addTo(WQ.layer)}}
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map)return;
  if(!WQ.layer){WQ.layer=L.layerGroup().addTo(map);const b=$('mapLayer').cloneNode(false);b.id='mapWQ';b.textContent='⚠️ Ô nhiễm & mặn';b.classList.add('on');$('mapLayer').after(b);
    b.onclick=()=>{WQ.on=!WQ.on;b.classList.toggle('on',WQ.on);b.style.opacity=WQ.on?1:.55;wqDraw()}}
  loadWQ().then(wqDraw)}})();

// ================= CÓ NÊN ĂN CÁ CÂU Ở ĐÂY? =================
// Không có xét nghiệm cá theo từng kênh rạch ở VN → app chỉ ĐÁNH GIÁ RỦI RO, thận trọng: thiếu dữ liệu không bao giờ ra mức thấp.
// Nguồn khuyến cáo: US EPA "Should I Eat the Fish I Catch?"; NY State Dept. of Health "Tips for healthier eating";
// bằng chứng VN: chì trong cá rô phi hồ kinh thành Huế vượt giới hạn Bộ Y tế; kim loại nặng kênh nội đô TP.HCM.
const EAT_SRC=`<a href="https://sites.nicholas.duke.edu/superfundcec/files/2019/09/EPA_Should_I_Eat_Fish_I_Catch_english.pdf" target="_blank" rel="noopener">US EPA – Should I Eat the Fish I Catch?</a> · <a href="https://healthweb-back.health.ny.gov/environmental/outdoors/fish/health_advisories/tips.htm" target="_blank" rel="noopener">NY Dept. of Health</a> · <a href="https://vjol.info.vn/vjfc/article/view/58573" target="_blank" rel="noopener">Chì trong cá rô phi hồ Huế</a> · <a href="https://doaj.org/article/7b417370da194267920971b6ac49a991" target="_blank" rel="noopener">Kim loại nặng kênh TP.HCM</a>`;
function eatAssess(hab,kind,name,pol,risk){const R=[],nm=fz(name+' '+(kind||''));let lv=1; // 0 rủi ro thấp hơn · 1 hạn chế · 2 không nên ăn
  // vùng triều (ĐBSCL, TP.HCM): OSM gắn waterway=stream cho rạch nhỏ, nước tù – không phải suối nước chảy sạch → xét như kênh rạch
  if(hab==='suoi'&&risk&&risk.tidal)hab='kenh';
  const big=['song','hochua','cuasong','dao','xakhoi','ghenh','baicat'].includes(hab);
  // sông/hồ lớn: tin chỉ TRÙNG TÊN, chưa rõ đoạn (vd. 1 con rạch ở nội thành mang tên sông) không đủ để kết luận cả con sông
  const vague=big?pol.filter(e=>e._vague):[];pol=pol.filter(e=>!vague.includes(e));
  const yr=Date.now()-365*DAY,bad=pol.filter(e=>(e.kind||[]).some(k=>/cá chết|xả thải|nước đen/.test(k)));
  if(/thoat nuoc|nuoc thai/.test(nm)){lv=2;R.push('mương / kênh thoát nước thải')}
  if(/dieu hoa/.test(nm)){lv=Math.max(lv,2);R.push('hồ điều hoà – nhận nước mưa, nước thải đô thị')}
  const recent=bad.filter(e=>Date.parse(e.date)>=yr);const toxic=recent.filter(e=>(e.kind||[]).some(k=>/xả thải|nước đen/.test(k)));
  if(toxic.length){lv=2;R.push(`${toxic.length} tin xả thải / nước đen trong 12 tháng`)}
  else if(recent.length&&!big){lv=2;R.push(`${recent.length} tin cá chết trong 12 tháng ở vùng nước nhỏ, tù`)}
  else if(recent.length){lv=Math.max(lv,1);R.push(`${recent.length} tin cá chết hàng loạt trong 12 tháng – ở hồ/sông lớn thường do thiếu ôxy (nuôi lồng, thời tiết), chưa chắc do độc chất; đọc tin để biết nguyên nhân`)}
  else if(bad.length){lv=Math.max(lv,1);R.push('từng có tin ô nhiễm (hơn 12 tháng trước)')}
  // tin chỉ gắn "rác, ô nhiễm" (vd. "rạch ô nhiễm nhất TP.HCM", dự án cải tạo kênh ô nhiễm) về chính kênh rạch nhỏ này
  const dirty=recent.length?[]:pol.filter(e=>Date.parse(e.date)>=yr&&(e.kind||[]).includes('rác, ô nhiễm'));
  if(dirty.length>=2&&!big){lv=2;R.push(`${dirty.length} tin báo chí trong 12 tháng nêu kênh rạch này ô nhiễm`)}else if(dirty.length){lv=Math.max(lv,1);R.push('có tin báo chí nêu ô nhiễm trong 12 tháng')}
  const vr=vague.filter(e=>Date.parse(e.date)>=yr&&(e.kind||[]).some(k=>/cá chết|xả thải|nước đen/.test(k)));
  if(vr.length){lv=Math.max(lv,1);R.push(`${vr.length} tin ô nhiễm cùng tên ${kind?kind.toLowerCase():'vùng nước'} nhưng chưa rõ đoạn nào – xem tin để biết có gần chỗ bạn không`)}
  if(risk&&risk.sc>=3){lv=2;R.push('gần '+risk.why.join(', '))}else if(risk&&risk.sc>=1){lv=Math.max(lv,1);R.push('gần '+risk.why.join(', '))}
  if(lv<2&&(hab==='kenh'||hab==='ao')&&(!risk||risk.sc>=1)){lv=Math.max(lv,1);R.push('kênh rạch / ao nhỏ, nước ít lưu thông')}
  if(hab==='hocau'){R.push('hồ câu dịch vụ – cá nuôi, hỏi chủ hồ về nguồn nước & thuốc')}
  if(!risk){lv=Math.max(lv,1);R.push('chưa đủ dữ liệu quanh đây – không thể kết luận an toàn')}
  if(lv===1&&!R.length)R.push('chưa có tin báo ô nhiễm hay xét nghiệm nước ở đây');
  if(lv===1&&risk&&risk.sc===0&&!bad.length&&!vr.length&&['song','hochua','suoi','dao','ghenh','baicat','xakhoi','cuasong','rnm'].includes(hab))lv=0;
  return{lv,R}}
function eatHTML(a){const L=[['Rủi ro thấp hơn','#4FE3C1','Không thấy dấu hiệu ô nhiễm từ các nguồn hiện có – vẫn không phải chứng nhận an toàn.'],['Hạn chế ăn','#FFC36B','Có yếu tố rủi ro hoặc chưa đủ dữ liệu: ăn ít, ưu tiên cá nhỏ, làm sạch kỹ.'],['Không nên ăn','#E5534B','Có dấu hiệu ô nhiễm rõ – nên câu giải trí rồi thả, không đem về ăn.']][a.lv];
  return`<div class="eatbox"><div class="row" style="justify-content:space-between;align-items:baseline"><b>🍽️ Có nên ăn cá câu ở đây?</b><b style="color:${L[1]}">${L[0]}</b></div>
  <div style="font-size:12.5px;margin-top:4px">${L[2]}</div>${a.R.length?`<div style="font-size:12.5px;margin-top:4px;color:var(--mute)">Lý do: ${a.R.map(esc).join(' · ')}</div>`:''}
  <details style="margin-top:6px"><summary style="font-size:12.5px;cursor:pointer;color:var(--teal)">Cách giảm rủi ro & dấu hiệu không nên ăn</summary><ul style="font-size:12.5px;margin:6px 0 0;padding-left:18px;line-height:1.55">
  <li>Bỏ da, mỡ bụng, mỡ lưng, đường mỡ sẫm hai bên thân, đầu và toàn bộ nội tạng – chất ô nhiễm hữu cơ (như PCB) tích ở mỡ và dưới da.</li>
  <li>Nướng hoặc hấp trên vỉ để mỡ chảy đi; không dùng nước mỡ chảy ra để làm nước sốt.</li>
  <li>Thuỷ ngân nằm trong thịt cá, không giảm khi làm sạch hay nấu – chỉ có cách ăn ít và không ăn thường xuyên từ cùng một chỗ.</li>
  <li>Trẻ em, phụ nữ mang thai hoặc cho con bú nên hạn chế nhất.</li>
  <li>Không ăn cá chết sẵn, cá nổi đầu, cá có vết loét, dị dạng, mùi dầu / hoá chất; nước có váng dầu, màu lạ, mùi hôi – không ăn cá ở đó.</li>
  <li>Kim loại nặng (chì, cadimi…) trong kênh hồ đô thị đã được ghi nhận vượt giới hạn Bộ Y tế ở một số nơi tại VN – không thấy, không ngửi được.</li></ul>
  <div style="font-size:11.5px;color:var(--mute);margin-top:4px">Nguồn: ${EAT_SRC}. App chỉ đánh giá rủi ro từ dữ liệu sẵn có, không thay cho xét nghiệm.</div></details></div>`}
// gắn vào mục Chất lượng nước (bản đồ)
(function(){const f=wqSection;wqSection=function(lat,lon,name,hab){WQ._hab=hab;return f(lat,lon,name,hab)}})();
// gắn vào "Ở đây có cá gì?" (tab Dự báo) cho vị trí đang xem
const EATC={};
(function(){const f=renderFishHere;renderFishHere=function(){f();const el=$('fishHere');if(!el||!S.loc)return;const card=el.querySelector('.card');if(!card)return;
  const H=(typeof currentHab==='function'&&currentHab().hab)||(S.water==='ngot'?'kenh':'cuasong');const key=S.loc.lat.toFixed(4)+','+S.loc.lon.toFixed(4)+'|'+H;
  const slot=document.createElement('div');slot.id='eatHere';card.insertBefore(slot,card.children[1]||null);
  const fill=()=>{const s=$('eatHere');if(s&&EATC[key]&&EATC[key].html)s.innerHTML=EATC[key].html};
  if(EATC[key]){fill();return}EATC[key]={};
  (async()=>{await loadWQ();await polFetch(S.loc.lat,S.loc.lon,S.loc.name||'');let r=null,F=null;try{F=typeof flowQuick==='function'?await flowQuick(S.loc.lat,S.loc.lon):typeof flowFor==='function'?await flowFor(S.loc.lat,S.loc.lon):null}catch(e){}
    try{r=F&&F.fa?flowRisk(F):await wqRisk(S.loc.lat,S.loc.lon)}catch(e){}
    EATC[key].html=eatHTML(eatAssess(H,'',S.loc.name||'',F&&F.fa?flowNews(F,S.loc.lat,S.loc.lon,S.loc.name||''):polFor(S.loc.lat,S.loc.lon,S.loc.name||''),r));fill()})()}})();
