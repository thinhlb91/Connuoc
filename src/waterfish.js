// ================= CÁ THEO VÙNG NƯỚC: bản ghi thật ghép vào đúng sông/kênh/rạch/hồ (job water_match, CSDL app_data.water_species) =================
// • Bảng vùng nước: mục "Ghi nhận ngay tại đây" + đối chiếu với danh sách app dự đoán (theo sinh cảnh, khảo sát, lưu vực, ô lân cận).
const WF={data:null};
async function loadWF(){if(WF.data)return WF.data;try{const r=await fetch('data/water_species.json',{cache:'no-cache'});if(r.ok){WF.data=await r.json();store.set('wf',WF.data)}}catch(e){}
  if(!WF.data)WF.data=store.get('wf');return WF.data}
const wfFold=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
// vùng nước trong dữ liệu ứng với chỗ bấm: cùng tên ≤ 30 km, hoặc khung bao (nới ~300 m) chứa điểm, hoặc tâm ≤ 300 m
function wfAt(lat,lon,name){const D=WF.data;if(!D)return[];const n=wfFold(name).split(/\s+[–—-]\s+/)[0];
  return D.waters.filter(w=>(n&&w.name&&wfFold(w.name)===n&&dist(lat,lon,w.lat,w.lon)<=30)||
    (!w.name||!n?(lat>=w.bbox[0]-.003&&lat<=w.bbox[2]+.003&&lon>=w.bbox[1]-.003&&lon<=w.bbox[3]+.003&&dist(lat,lon,w.lat,w.lon)<=3):false)||dist(lat,lon,w.lat,w.lon)<=.3)}
function wfMerge(ws){const sp={},src={i:0,g:0};let n=0;for(const w of ws){n+=w.n;src.i+=w.src.i||0;src.g+=w.src.g||0;
    for(const [k,[c,d]] of Object.entries(w.sp)){const e=sp[k]||(sp[k]=[0,'']);e[0]+=c;if(d>e[1])e[1]=d}}return{sp,src,n}}
// giữ kết quả dự đoán gần nhất để đối chiếu
(function(){const f=waterSpecies;waterSpecies=async function(...a){const r=await f(...a);window._wsLast=r;return r}})();
(function(){const f=openWaterAt;openWaterAt=async function(lat,lon,hab,name,kind){await f(lat,lon,hab,name,kind);await loadWF();
  const ws=wfAt(lat,lon,name);const body=$('detBody');if(!ws.length||!body)return;const m=wfMerge(ws);
  const pred=new Set(((window._wsLast&&window._wsLast.list)||[]).filter(([,e])=>(e.t||[]).length).map(([k])=>k));
  const rows=Object.entries(m.sp).filter(([k])=>FISH[k]).sort((a,b)=>b[1][0]-a[1][0]);
  const ok=rows.filter(([k])=>pred.has(k)).length,nw=rows.length-ok;
  const box=document.createElement('div');box.className='wqbox';box.id='wfBox';
  box.innerHTML=`<div class="row" style="justify-content:space-between"><b>🎣 Ghi nhận cá ngay tại đây</b><small style="color:var(--mute)">${m.n} bản ghi</small></div>
    <div style="font-size:12.5px;margin-top:4px">${rows.length} loài có bản ghi thật nằm trên/ sát ${esc(name||kind||'vùng nước này')}: <b style="color:var(--teal)">${ok} khớp danh sách dự đoán</b>${nw?` · <b style="color:#FF8A65">${nw} loài mới</b> (chỉ biết nhờ bản ghi này)`:''}.</div>
    <div style="margin-top:6px">${rows.slice(0,15).map(([k,[c,d]])=>`<div style="font-size:13px;margin-top:3px">${pred.has(k)?'✔':'＋'} <b>${esc(FISH[k].n)}</b> · ${c} bản ghi${d?` · gần nhất ${esc(d.slice(0,7).split('-').reverse().join('/'))}`:''}</div>`).join('')}${rows.length>15?`<div class="hint">… và ${rows.length-15} loài khác</div>`:''}</div>
    <div style="font-size:11.5px;color:var(--mute);margin-top:6px">Nguồn: iNaturalist ${m.src.i} · GBIF ${m.src.g} bản ghi (sai số toạ độ ≤ 1 km), ghép vào sông/kênh trong 150 m hoặc hồ/ao chứa điểm theo OpenStreetMap. ✔ = app cũng dự đoán từ nguồn khác · ＋ = chỉ có nhờ bản ghi tại chỗ.</div>`;
  const anchor=body.querySelector('.freshsum');if(anchor)anchor.before(box);else body.appendChild(box)}})();
