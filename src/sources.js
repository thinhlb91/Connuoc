// ================= NGUỒN BỔ SUNG & GỘP NGUỒN =================
// • Lưu vực: data/basins.json – Tedesco et al. 2017 (CC0), loài theo lưu vực sông (dữ liệu cũ, lớp nền)
// • Thả giống: data/stocking.json – tin thả cá tái tạo nguồn lợi (GitHub Actions đọc RSS hằng ngày)
// • Gộp nguồn: mỗi nhóm nguồn độc lập xác nhận cùng một loài → cộng điểm; hiện "✔ N nguồn độc lập".
const XSRC={basins:null,stock:null};
async function loadXSrc(){
  for(const [k,f] of [['basins','data/basins.json'],['stock','data/stocking.json']]){
    try{const r=await fetch(f,{cache:'no-cache'});if(r.ok){XSRC[k]=await r.json();store.set('x_'+k,XSRC[k])}}catch(e){}
    if(!XSRC[k])XSRC[k]=store.get('x_'+k)}
}
// điểm trong đa giác (ray casting); poly: [[ [lon,lat],… ]] (vòng ngoài)
function inRing(lon,lat,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))c=!c}return c}
function basinsAt(lat,lon){const B=XSRC.basins;if(!B)return[];return B.basins.filter(b=>b.poly.some(p=>inRing(lon,lat,p[0])))}
const STOCK_R={hồ:15,'vịnh':20,'đầm':15,'đầm phá':20,'phá':20,'vùng biển':20};
function stockNear(lat,lon,days=730){const D=XSRC.stock;if(!D)return[];const cut=Date.now()-days*DAY;
  return D.events.filter(e=>e.place&&e.place.lat!=null&&Date.parse(e.date)>=cut&&dist(lat,lon,e.place.lat,e.place.lon)<=(STOCK_R[e.place.type]||15))}
// tin thả cá trên một con sông/hồ cùng tên với điểm câu (không có toạ độ chính xác)
function stockSameWater(name){const D=XSRC.stock;if(!D)return[];const f=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();const n=f(name);
  return D.events.filter(e=>!e.place&&e.place_text&&n.includes(f(e.place_text)))}
const stockLabel=e=>`🐟 Thả giống ${fmtD(Date.parse(e.date))}${e.count?` (${e.count.v.toLocaleString('vi-VN')} ${e.count.u})`:''}`;

// Bằng chứng cho "Ở đây có cá gì?" (gọi từ where.js evidence)
function srcEvidence(add,pond){if(!S.loc)return;
  for(const b of basinsAt(S.loc.lat,S.loc.lon))for(const [k,st] of Object.entries(b.sp))add(k,10,`📚 Lưu vực ${b.n} – ${st} (Tedesco 2017)`,0,0,2017);
  for(const e of stockNear(S.loc.lat,S.loc.lon))for(const k of e.species)add(k,isFresh(Date.parse(e.date))?30:12,`${stockLabel(e)} – ${e.place.name}`,0,Date.parse(e.date));
}
// Gộp: số nhóm nguồn độc lập (theo biểu tượng đầu nhãn) → cộng điểm
const SRC_CAT={'🎣':'Bạn','📷':'iNaturalist','🔬':'Khảo sát','🌐':'GBIF/OBIS','📍':'Điểm câu','🐠':'Pha bắt','🐟':'Thả giống','📚':'Lưu vực'};
function srcCats(tags){return[...new Set(tags.map(t=>[...t.trim()][0]).filter(c=>SRC_CAT[c]))]}
function fuseEvidence(ev){for(const k in ev){const e=ev[k];const c=srcCats(e.t);e.n=c.length;e.cats=c.map(x=>SRC_CAT[x]);if(c.length>1)e.s+=Math.min(36,(c.length-1)*12)}}
const fuseNote=e=>e.n>=2?`<span style="color:var(--teal);font-weight:700"> · ✔ ${e.n} nguồn độc lập</span>`:'';
function stockCard(){if(!S.loc)return'';const ev=stockNear(S.loc.lat,S.loc.lon,365);const sp=nearestSpot(S.loc.lat,S.loc.lon);const same=sp&&sp.d<5?stockSameWater(sp.s[0]):[];
  const all=[...ev,...same.filter(x=>!ev.includes(x))].slice(0,4);if(!all.length)return'';
  return`<div class="tip" style="font-size:12.5px;margin-top:10px"><b>🐟 Thả cá tái tạo gần đây</b>${all.map(e=>`<div style="margin-top:4px">${fmtD(Date.parse(e.date))} · ${esc(e.place?e.place.name:e.place_text)}${e.province?' ('+esc(e.province)+')':''}${e.count?` · ${e.count.v.toLocaleString('vi-VN')} ${e.count.u}`:''}${e.species.length?' · '+e.species.map(k=>FISH[k].n).join(', '):''} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source||'nguồn')}</a>${e.place?'':' <span style="color:var(--mute)">(cùng tên sông/hồ, chưa rõ đoạn)</span>'}</div>`).join('')}<div style="color:var(--mute);margin-top:4px">Nguồn: tin báo chí, tự động đọc hằng ngày. Cá giống thả cần 1–2 năm mới đạt cỡ câu.</div></div>`}
document.addEventListener('DOMContentLoaded',()=>{loadXSrc().then(()=>{if(S.tab==='dash'&&S.loc)renderFishHere()})});
