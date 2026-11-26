// ================= BẢN ĐỒ: GHI NHẬN CÁ & MỌI VÙNG NƯỚC (OSM) =================
// 🐟 Ghi nhận cá: data/occ_vn.json – mọi bản ghi cá có toạ độ ở VN (iNaturalist + GBIF), gộp ô ~2 km, cập nhật hằng tuần.
// 💧 Vùng nước: OpenStreetMap (Overpass) – sông, kênh, rạch, suối, mương, hồ, ao trong khung nhìn (zoom ≥ 13).
//    Chạm một vùng nước → suy ra loài cho đúng vùng nước đó: ghi nhận gần (iNat/GBIF), khảo sát, lưu vực, thả giống,
//    điểm câu, nhật ký của bạn, cộng đồng – lọc theo loại nước (rạch ≠ sông lớn ≠ hồ) và gộp nguồn.
const OCC={data:null,layer:null,on:(()=>{try{return localStorage.getItem('connuoc_occLayer')==='true'}catch(e){return false}})()};const WTR={layer:null,on:true,box:null,els:[],status:''};
async function loadOcc(){if(OCC.data)return OCC.data;try{const r=await fetch('data/occ_vn.json',{cache:'no-cache'});if(r.ok)OCC.data=await r.json()}catch(e){}return OCC.data}
const dParse=d=>!d?0:d.length===4?Date.parse(d+'-07-01'):Date.parse(d);
function mergeCells(cs){const sp={};let i=0,g=0,o=0;for(const c of cs){for(const [k,[n,d]] of Object.entries(c[2])){const e=sp[k]||(sp[k]=[0,'']);e[0]+=n;if(d>e[1])e[1]=d}i+=c[3];g+=c[4];o+=c[5]}return{sp,i,g,o}}
function occNear(lat,lon,km){const D=OCC.data;if(!D)return[];const dl=km/111,dn=dl/Math.cos(lat*Math.PI/180);return D.cells.filter(c=>Math.abs(c[0]-lat)<=dl&&Math.abs(c[1]-lon)<=dn&&dist(lat,lon,c[0],c[1])<=km)}

// ---- loại vùng nước từ thẻ OSM → loại nơi câu của app ----
function habFromTags(t){const ww=t.waterway,w=t.water,n=(t.name||'').toLowerCase();
  // tên tiếng Việt đáng tin hơn thẻ: rạch ở ĐBSCL/TP.HCM hay bị gắn waterway=stream
  if(ww||w==='river'||w==='canal'){if(/^(rạch|kênh|kinh|mương|lạch|ngòi)\b/.test(n))return'kenh';if(/^sông\b/.test(n))return'song';if(/^(suối|khe)\b/.test(n))return'suoi'}
  if(t.landuse==='aquaculture'||w==='fishpond')return/câu/.test(n)?'hocau':'ao';
  if(ww==='river'||w==='river')return'song';if(ww==='canal'||ww==='ditch'||ww==='drain'||w==='canal'||w==='ditch')return'kenh';
  if(ww==='stream')return'suoi';if(ww==='tidal_channel')return'rnm';if(w==='lagoon')return'cuasong';
  if(w==='reservoir'||t.landuse==='reservoir'||w==='lake')return'hochua';if(w==='pond'||t.landuse==='basin')return/câu/.test(n)?'hocau':'ao';
  return/^hồ/.test(n)?'hochua':'ao'}
const habWater=h=>h==='rnm'||h==='cuasong'?'lo':'ngot';
const OSM_KIND0={river:'Sông',canal:'Kênh',ditch:'Mương / rạch',drain:'Mương thoát nước',stream:'Suối',tidal_channel:'Rạch triều'};
// loại theo tên trước (Rạch…, Kênh…), không có tên mới theo thẻ OSM
function wwKind(t){const n=(t.name||'').toLowerCase(),m=n.match(/^(rạch|kênh|kinh|mương|lạch|ngòi|sông|suối|khe)\b/);if(t.waterway&&m)return m[1][0].toUpperCase()+m[1].slice(1);return OSM_KIND0[t.waterway]}

// ---- suy loài cho một vùng nước ----
async function waterSpecies(lat,lon,hab,name){
  const ev={};const add=(k,pts,tag,u,last,old)=>{if(!FISH[k])return;const e=ev[k]||(ev[k]={s:0,t:[],last:0,oldY:0});e.s+=pts;e.t.push(tag);if(u)e.u=1;if(last&&last>e.last)e.last=last;if(old&&old>e.oldY)e.oldY=old};
  const R=hab==='song'||hab==='kenh'||hab==='rnm'?4:hab==='hochua'?5:2;
  const cs=occNear(lat,lon,R);const m=mergeCells(cs);
  for(const [k,[n,d]] of Object.entries(m.sp)){const t=dParse(d);add(k,isFresh(t)?60:22,`📷 ${n} ghi nhận iNaturalist/GBIF trong ${R} km`,0,isFresh(t)?t:0,isFresh(t)?0:(t?new Date(t).getFullYear():1));if(t&&!isFresh(t)){const e=ev[k];e.lastOld=Math.max(e.lastOld||0,t)}}
  for(const v of Object.values(SURVEYS))if(dist(lat,lon,v.lat,v.lon)<=v.r&&(v.habs||[]).includes(hab)){const y=+((v.src.match(/\((\d{4})\)/)||[])[1]||0);v.sp.forEach(k=>add(k,40,`🔬 Khảo sát ${v.n}${y?' ('+y+')':''}`,0,0,y||1))}
  if(typeof basinsAt==='function')for(const b of basinsAt(lat,lon))for(const [k,st] of Object.entries(b.sp))add(k,10,`📚 Lưu vực ${b.n} – ${st} (Tedesco 2017)`,0,0,2017);
  if(typeof stockNear==='function'){const st=[...stockNear(lat,lon),...(name?stockSameWater(name):[])];for(const e of st)for(const k of e.species)add(k,isFresh(Date.parse(e.date))?30:12,`${stockLabel(e)} – ${e.place?e.place.name:e.place_text}`,0,Date.parse(e.date))}
  if(typeof cdEvidence==='function')cdEvidence(add,lat,lon,R,hab==='hocau',name);
  for(const s of SPOTS)if(dist(lat,lon,s[2],s[3])<=3)(typeof cdOwnSp==='function'?cdOwnSp(s):s[5]).forEach(k=>add(k,15,`📍 Điểm câu ${s[0]} (tổng hợp, không ghi ngày)`,0,0,1));
  // lọc theo môi trường sống của loài (trừ khi chính bạn đã câu được)
  const W=habWater(hab);
  for(const k in ev){const e=ev[k];if(e.u)continue;const hs=(HAB[k]||'').split(' ');if(!(hs.includes(hab)||(!HAB[k]&&FISH[k].w.includes(W))))delete ev[k]}
  if(typeof fuseEvidence==='function')fuseEvidence(ev);for(const k in ev)ev[k].fresh=isFresh(ev[k].last);
  return{list:Object.entries(ev).filter(([,e])=>e.s>0).sort((a,b)=>(b[1].u||0)-(a[1].u||0)||(b[1].fresh-a[1].fresh)||b[1].s-a[1].s),R,occ:m,W}}

function speciesRows(list,max=20){return list.slice(0,max).map(([k,e])=>{const [cl,cc]=CONF(e);
  return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card)">${fishArt(k,52)}<div style="min-width:0;flex:1"><div class="row" style="justify-content:space-between"><b>${FISH[k].n}</b><span style="font-size:12px;font-weight:800;color:${cc};white-space:nowrap">${cl}</span></div>
  <div style="font-size:11.5px;color:var(--mute);margin-top:2px;line-height:1.5">${[...new Set(e.t)].slice(0,3).map(esc).join(' · ')}</div>${freshLine(e)}</div></div>`}).join('')}
async function openWaterAt(lat,lon,hab,name,kindLabel){
  $('detTitle').textContent=name||kindLabel||HABS[hab].n;
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${HABS[hab].ic} ${HABS[hab].n}${kindLabel?' · '+esc(kindLabel):''} · ${WATERS[habWater(hab)].name} · ${lat.toFixed(4)}, ${lon.toFixed(4)}</div>${thinkHTML(['Đọc ghi nhận iNaturalist, GBIF quanh đây','Đối chiếu khảo sát khoa học, lưu vực sông','Lọc dữ liệu ≤ 6 tháng','Gộp nguồn, chấm điểm từng loài'],'Đang tìm hiểu vùng nước này')}`;thinkRun($('detBody'),['Đọc ghi nhận iNaturalist, GBIF quanh đây','Đối chiếu khảo sát khoa học, lưu vực sông','Lọc dữ liệu ≤ 6 tháng','Gộp nguồn, chấm điểm từng loài'],900);
  $('detSheet').classList.remove('hidden');
  const r=await waterSpecies(lat,lon,hab,name);const nf=r.list.filter(([,e])=>e.fresh).length;
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${HABS[hab].ic} ${HABS[hab].n}${kindLabel?' · '+esc(kindLabel):''} · ${WATERS[r.W].name} · nguồn hình học: OpenStreetMap</div>
  ${r.list.length?`<div class="freshsum"><b>${nf}</b>/${r.list.length} loài có ghi nhận trong 6 tháng · ${r.occ.i+r.occ.g} bản ghi cá trong ${r.R} km${r.occ.o?` (+${r.occ.o} loài khác ngoài danh sách app)`:''}</div><div class="list" style="margin-top:8px">${speciesRows(r.list)}</div>`:'<div class="tip">Chưa có nguồn nào ghi nhận loài phù hợp loại nước này quanh đây. Nếu bạn câu được, hãy ghi pha bắt – app sẽ nhớ cho vùng nước này.</div>'}
  <div class="hint" style="line-height:1.6">Suy luận cho đúng loại nước (${HABS[hab].n.toLowerCase()}) từ: ghi nhận iNaturalist/GBIF trong ${r.R} km, khảo sát khoa học, lưu vực (Tedesco 2017), tin thả cá tái tạo, pha bắt có ngày trong ${r.R} km, điểm câu, loài bạn đã đánh dấu. Loài không hợp loại nước bị loại. Càng nhiều nguồn độc lập cùng xác nhận càng đáng tin.</div>
  <div class="row" style="margin-top:10px"><button class="btn" style="margin:0" data-wgo="${lat},${lon}" data-whab="${hab}" data-wname="${esc(name||kindLabel||HABS[hab].n)}">📈 Dự báo tại đây</button><button class="btn ghost" style="margin:0" data-wlog="${lat},${lon}">🎣 Ghi pha bắt</button></div>`;
}
function openOccCell(cells,lat,lon){const m=mergeCells(cells);const ks=Object.entries(m.sp).sort((a,b)=>b[1][1].localeCompare(a[1][1])||b[1][0]-a[1][0]);
  $('detTitle').textContent='Ghi nhận cá quanh đây';
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${cells.length>1?`Gộp ${cells.length} ô ~2 km · `:'Ô ~2 km · '}${m.i} bản ghi iNaturalist · ${m.g} bản ghi GBIF${m.o?` · +${m.o} loài khác ngoài danh sách app`:''}</div>
  <div class="list" style="margin-top:8px">${ks.map(([k,[n,d]])=>{const t=dParse(d);return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card)">${fishArt(k,48)}<div style="min-width:0;flex:1"><b>${FISH[k].n}</b><div style="font-size:11.5px;color:var(--mute)">${n} bản ghi</div><div style="font-size:11.5px;margin-top:2px;color:${isFresh(t)?'var(--teal)':'#C9A86B'}">🕒 ${t?(d.length===4?'năm '+d:'gần nhất '+fmtD(t)):'không rõ ngày'}${isFresh(t)?'':' · cũ hơn 6 tháng'}</div></div></div>`}).join('')}</div>
  <div class="hint">Nguồn: <a href="https://www.inaturalist.org/observations?lat=${lat}&lng=${lon}&radius=3&iconic_taxa=Actinopterygii" target="_blank" rel="noopener">iNaturalist</a> (ảnh người dân, cộng đồng định danh) · GBIF (mẫu bảo tàng, giải trình tự DNA…). Ảnh chụp dữ liệu ${OCC.data.updated?fmtD(Date.parse(OCC.data.updated)):''}, cập nhật hằng tuần.</div>
  <div class="row" style="margin-top:10px"><button class="btn" style="margin:0" data-wgo="${lat},${lon}" data-whab="" data-wname="Ghi nhận cá ${lat.toFixed(3)}, ${lon.toFixed(3)}">📈 Dự báo tại đây</button></div>`;
  $('detSheet').classList.remove('hidden')}

// ---- vẽ ----
function occDraw(){if(!OCC.layer)return;OCC.layer.clearLayers();if(!OCC.on||!OCC.data||!(mapFilter==='all'||mapFilter==='occ'))return;
  const b=map.getBounds().pad(.2),z=map.getZoom(),g=z<8?.4:z<10?.12:z<12?.05:0;const groups=new Map();
  for(const c of OCC.data.cells){if(!Object.keys(c[2]).length||c[0]<b.getSouth()||c[0]>b.getNorth()||c[1]<b.getWest()||c[1]>b.getEast())continue;
    const k=g?Math.floor(c[0]/g)+','+Math.floor(c[1]/g):c[0]+','+c[1];const x=groups.get(k)||[];x.push(c);groups.set(k,x)}
  for(const cs of groups.values()){const la=cs.reduce((a,c)=>a+c[0],0)/cs.length,lo=cs.reduce((a,c)=>a+c[1],0)/cs.length;const m=mergeCells(cs);const n=Object.keys(m.sp).length;
    const fresh=Object.values(m.sp).some(([,d])=>isFresh(dParse(d)));
    L.marker([la,lo],{icon:L.divIcon({className:'',html:`<div class="occpin ${fresh?'fresh':''}">${n}</div>`,iconSize:[22,22],iconAnchor:[11,11]})}).on('click',()=>openOccCell(cs,la,lo)).addTo(OCC.layer)}}
function mapStat(t,onTap){let el=document.getElementById('mapStat');if(!el){el=document.createElement('div');el.id='mapStat';el.className='mapstat';$('mapBox').appendChild(el);L.DomEvent.disableClickPropagation(el)}
  el.innerHTML=/^Đang/.test(t)?`<span class="orb sm"><i></i><i></i><i></i></span><span class="tks">${esc(t)}</span>`:esc(t);el.style.display=t?'block':'none';const n=$('mapNote');el.style.bottom=(n&&!n.classList.contains('hidden')&&n.offsetHeight?n.offsetHeight+18:26)+'px';el.style.pointerEvents=onTap?'auto':'none';el.onclick=onTap?(()=>{onTap()}):null}
let wTimer=null;
let wSeq=0;
async function waterDraw(force){if(!WTR.layer)return;if(!WTR.on){WTR.layer.clearLayers();mapStat('');return}
  const z=map.getZoom();if(z<9){WTR.layer.clearLayers();WTR.box=null;mapStat('Phóng to để hiện sông, kênh, rạch, hồ, ao – chạm vào để xem có cá gì');return}
  // ô vector theo mức zoom: z9–10 sông lớn, z11–12 thêm kênh, ≥ z12 đủ rạch, mương (ô chi tiết hơn bản đồ 1 mức, tối đa z14)
  const tz=Math.min(14,Math.round(z)+1);
  const b=map.getBounds();if(!force&&WTR.box&&WTR.box.contains(b)&&WTR.tz===tz)return;
  const q=b.pad(.08),small=tz>=13,my=++wSeq;
  // nguồn chính: ô bản đồ vector OpenFreeMap (CDN tĩnh, nhanh, ổn định); Overpass chỉ bổ sung ao nuôi/hồ chứa khi rảnh
  mapStat(small?'Đang tải sông, kênh, rạch, ao…':'Đang tải sông, kênh… (phóng to thêm để thấy rạch, mương nhỏ)');
  let T;try{T=await vtWater(q.getSouth(),q.getWest(),q.getNorth(),q.getEast(),{big:!small,z:tz,fit:true,clip:true})}catch(e){if(my!==wSeq)return;WTR.box=null;
    mapStat('Không tải được vùng nước – bấm vào đây để thử lại. ('+e.message+')',()=>waterDraw(true));return}
  if(my!==wSeq)return;if(!WTR.attr&&map.attributionControl){map.attributionControl.addAttribution('Sông, kênh: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>');WTR.attr=1}WTR.layer.clearLayers();let n=0;const rd=WTR.rd||(WTR.rd=L.canvas({padding:.3,tolerance:8}));
  const add=(t,shape)=>{const hab=habFromTags(t);const kind=wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.water==='lake'?'Hồ':t.water==='river'?'Sông':'Mặt nước');
    shape.on('click',e=>{L.DomEvent.stopPropagation(e);openWaterAt(e.latlng.lat,e.latlng.lng,hab,t.name||'',kind)}).addTo(WTR.layer);n++};
  const k=z>=13?1:z>=11?.75:.55;const st=w=>({renderer:rd,color:'#5fb3ff',weight:Math.max(1.5,w*k),opacity:.85,fillColor:'#5fb3ff',fillOpacity:.25});
  // mặt nước: không viền (mép ô cắt thẳng sẽ lộ thành đường kẻ); đường tim sông nằm trong mặt nước thì không vẽ chồng lên
  for(const p of T.polys)add(p.tags,L.polygon(p.rings,{...st(1.5),stroke:false,fillOpacity:.3}));
  const LT=waterTopo(T.lines.map(l=>({g:l.g,ww:l.tags.waterway,name:l.tags.name,tags:l.tags})),T.polys);
  for(const l of LT){if(l.ip>=0){add(l.tags,L.polyline(l.g,{...st(5),opacity:0}));continue}   // vẫn chạm được (biết tên sông)
    const w=l.tags.waterway;add(l.tags,L.polyline(l.g,st(w==='river'?5:w==='canal'?4:w==='stream'?3:2.5)))}
  WTR.box=q;WTR.tz=tz;if(typeof cdFront==='function')cdFront();
  mapStat(n?`${n} đoạn sông, kênh, rạch, hồ, ao – chạm để xem có cá gì, bấm giữ để xem dòng chảy`+(T.bad?` (thiếu ${T.bad} ô – bấm để tải lại)`:''):'Không có vùng nước nào trên OpenStreetMap trong khung này',T.bad?()=>waterDraw(true):null)}
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||typeof L==='undefined')return;
  if(!WTR.layer){WTR.layer=L.layerGroup().addTo(map);OCC.layer=L.layerGroup().addTo(map);
    for(const [id,label,obj] of [['mapOcc','🐟 Ghi nhận cá',OCC],['mapWater','💧 Vùng nước',WTR]]){const btn=$('mapLayer').cloneNode(false);btn.id=id;btn.textContent=label;btn.classList.toggle('on',obj.on);btn.style.opacity=obj.on?1:.55;$('mapLayer').after(btn);
      btn.onclick=()=>{obj.on=!obj.on;btn.classList.toggle('on',obj.on);btn.style.opacity=obj.on?1:.55;if(obj===OCC){try{localStorage.setItem('connuoc_occLayer',String(OCC.on))}catch(e){}occDraw()}else{WTR.box=null;waterDraw()}}}
    map.on('moveend',()=>{clearTimeout(wTimer);wTimer=setTimeout(()=>{if(S.tab==='map'){occDraw();waterDraw()}},450)})}
  loadOcc().then(()=>{occDraw();if(mapFilter==='occ')$('spotList').innerHTML=occListHTML()});waterDraw()}})();
function occListHTML(){const D=OCC.data;if(!D)return'<div class="hint">Chưa tải được dữ liệu ghi nhận cá.</div>';const ref=S.loc||{lat:14.5,lon:107.5};
  const near=D.cells.filter(c=>Object.keys(c[2]).length).map(c=>[c,dist(ref.lat,ref.lon,c[0],c[1])]).sort((a,b)=>a[1]-b[1]).slice(0,30);
  return`<div class="list">${near.map(([c,d],i)=>{const ks=Object.entries(c[2]).sort((a,b)=>b[1][1].localeCompare(a[1][1]));return`<div class="item" data-occi="${c[0]},${c[1]}"><div class="ph">${satThumb(c[0],c[1],72,72,14)}</div><div style="min-width:0"><b>${ks.slice(0,3).map(([k])=>FISH[k].n).join(', ')}${ks.length>3?'…':''}</b><small>🐟 ${ks.length} loài · ${c[3]+c[4]} bản ghi · cách ${d<10?d.toFixed(1):Math.round(d)} km</small></div></div>`}).join('')}</div><div class="hint">${SAT_CREDIT}</div>`}
document.addEventListener('click',async e=>{
  const o=e.target.closest('[data-occi]');if(o){const [la,lo]=o.dataset.occi.split(',').map(Number);openOccCell(OCC.data.cells.filter(c=>c[0]===la&&c[1]===lo),la,lo);return}
  const g=e.target.closest('[data-wgo]');if(g){const [la,lo]=g.dataset.wgo.split(',').map(Number);const hab=g.dataset.whab;$('detSheet').classList.add('hidden');
    if(hab){S.water=habWater(hab);S.fish=S.fish.filter(k=>FISH[k].w.includes(S.water));saveSel()}
    await setLoc({lat:la,lon:lo,name:g.dataset.wname,src:'Bản đồ'});if(hab){const hp=store.get('habpick')||{};hp[habKey()]=hab;store.set('habpick',hp);renderFishHere()}return}
});
