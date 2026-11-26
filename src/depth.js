// ================= ĐỘ SÂU DÒ ĐÁY (CÂU ĐÀI) =================
const fmtM=x=>(Math.round(x*10)/10).toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:1});
function depthKey(){return'depth:'+placeKey()}
function getDepthRec(){return (store.get('depth')||{})[depthKey()]||null}
function tideAt(t){if(!hasTide())return null;return at(series(S.mar,'sea_level_height_msl'),t)}
// độ sâu tại thời điểm t (điều chỉnh theo triều nếu có)
function depthAt(t){const r=getDepthRec();if(!r)return null;const h0=r.h0,h=tideAt(t);
  let d=r.d;if(h0!=null&&h!=null)d=Math.max(0.2,r.d+(h-h0));return d}
function layerRanges(D){const top=Math.max(0.3,Math.min(1,D*0.25)),bot=Math.max(top+0.2,D*0.7);
  return[[0,Math.min(top,D)],[Math.min(top,D),Math.min(bot,D)],[Math.min(bot,D),D]]}
// gợi ý độ sâu thả mồi (khoảng cách phao → lưỡi) theo tầng & kiểu ăn
function baitSetting(k,i,D){const R=layerRanges(D);const bt=BITE[k];
  if(i===2){if(bt==='hut'||bt==='gam'||bt==='loc')return{m:D,txt:`câu <b>chạm đáy</b>: lưỡi dưới chạm đáy, phao cách lưỡi ≈ <b>${fmtM(D)} m</b>`};
    if(bt==='nuot')return{m:D,txt:`mồi <b>nằm đáy</b> (cá đáy ngậm mồi rồi chạy): phao cách lưỡi ≈ <b>${fmtM(D)} m</b>, để dây hơi chùng`};
    const m=Math.max(R[2][0],D-0.15);return{m,txt:`thả <b>sát đáy, cách đáy 10–20 cm</b>: phao cách lưỡi ≈ <b>${fmtM(m)} m</b>`}}
  if(i===1){const m=(R[1][0]+R[1][1])/2;return{m,txt:`câu <b>lơ lửng tầng giữa</b>: phao cách lưỡi ≈ <b>${fmtM(m)} m</b> (dò thêm ±0,3 m theo đàn cá)`}}
  const m=Math.min(Math.max(0.3,R[0][1]*0.6),D);return{m,txt:`câu <b>tầng mặt</b>: phao cách lưỡi ≈ <b>${fmtM(m)} m</b>`}}
function layerRangeText(i,D){const r=layerRanges(D)[i];return`${fmtM(r[0])}–${fmtM(r[1])} m`}
// mô tả tầng nước cho 1 loài tại thời điểm t (dùng chung ở mọi nơi)
function layerInfo(k,lay,t){const D=depthAt(t);if(!D)return{range:lay.range,set:null,D:null};
  const s=baitSetting(k,lay.i,D);return{range:`${layerRangeText(lay.i,D)} (đáy ${fmtM(D)} m)`,set:s,D}}
function selT(){const d0=dayStart(Date.now())+S.day*DAY;return S.hour!=null&&S.hourDay===S.day?d0+S.hour*H+30*MIN:Date.now()}
function selLabel(){const t=selT();return`${pad(new Date(t).getHours())}:00${S.day?` · ${WD[new Date(t).getDay()]} ${fmtDate(t)}`:''}`}
// MỘT nguồn dữ liệu tầng nước cho mọi nơi
function speciesLayerAt(k,t){const e=evalFish(k,t);const li=layerInfo(k,e.layer,t);return{e,layer:e.layer,range:li.range,set:li.set,D:li.D}}
function parseDepth(v){const d=parseFloat(String(v).trim().replace(/\s/g,'').replace(',','.'));return d>0.1&&d<100?Math.round(d*10)/10:null}
function saveDepth(d){const all=store.get('depth')||{};all[depthKey()]={d,at:Date.now(),h0:tideAt(Date.now())};store.set('depth',all);renderDash()}
function renderDepthCard(){
  const el=$('depthCard');if(!el||!S.loc)return;const r=getDepthRec();const now=selT();const Dn=depthAt(now);
  const keep=document.activeElement&&document.activeElement.id==='depthIn';if(keep)return; // đang gõ thì không vẽ lại
  let h=`<div class="card" style="padding:14px 16px"><div class="row" style="justify-content:space-between"><b style="font-size:14px">📏 Độ sâu đáy dò được</b><span style="font-size:12px;color:var(--mute)">${r?(hasTide()&&r.h0!=null?'tự chỉnh theo triều':'lưu cho điểm này'):'câu đài / câu phao'}</span></div>
  <div class="row" style="margin-top:10px"><button class="dstep" data-dstep="-0.1" aria-label="Giảm 0,1 m">−</button><input type="text" id="depthIn" inputmode="decimal" autocomplete="off" placeholder="vd: 2,4" value="${r?fmtM(r.d):''}" style="flex:1;text-align:center;font-size:20px!important;font-weight:800"><button class="dstep" data-dstep="0.1" aria-label="Tăng 0,1 m">+</button><button class="btn sm" id="depthSave" style="padding:12px 14px">Lưu</button></div>
  <div class="chips" style="margin-top:8px">${[0.5,1,1.5,2,2.5,3,4,5,7,10].map(v=>`<button class="chip sm ${r&&Math.abs(r.d-v)<0.05?'on':''}" data-dq="${v}">${fmtM(v)} m</button>`).join('')}${r?'<button class="chip sm" id="depthClear">Xoá</button>':''}</div>`;
  if(r&&Dn){const R=layerRanges(Dn);
    h+=`<div class="kv" style="margin-top:12px;grid-template-columns:repeat(3,minmax(0,1fr))"><div><small>⬆️ Mặt</small><b style="font-size:15px">${fmtM(R[0][0])}–${fmtM(R[0][1])} m</b></div><div><small>↔️ Giữa</small><b style="font-size:15px">${fmtM(R[1][0])}–${fmtM(R[1][1])} m</b></div><div><small>⬇️ Đáy</small><b style="font-size:15px">${fmtM(R[2][0])}–${fmtM(R[2][1])} m</b></div></div>`;
    if(r.h0!=null&&Math.abs(Dn-r.d)>=0.1)h+=`<div class="hint">Lúc này ≈ <b>${fmtM(Dn)} m</b> (dò ${fmtM(r.d)} m lúc ${hm(r.at)}, nước đã ${Dn>r.d?'lên':'rút'} ${fmtM(Math.abs(Dn-r.d))} m).</div>`;
    h+=`<div style="margin-top:12px;font-size:13px;font-weight:800">Chỉnh phao lúc ${selLabel()} <span style="font-weight:500;color:var(--mute)">· chạm giờ khác trên biểu đồ để đổi</span></div>`;
    h+=S.fish.map(k=>{const x=speciesLayerAt(k,now);return`<div style="display:flex;gap:10px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">${fishArt(k,48)}<div style="min-width:0;font-size:13.5px"><b>${FISH[k].n}</b> · ${LAYIC[x.layer.i]} ${x.layer.name}: ${esc(x.range)}<br>🎯 ${x.set.txt}<br><span style="color:var(--mute);font-size:12px">${esc(x.layer.why)}</span></div></div>`}).join('');
    if(Dn<1.2)h+=`<div class="tip warn" style="font-size:13px">Nước nông (&lt;1,2 m): trưa nắng cá dồn về chỗ sâu/bóng râm – dò tìm hố sâu hơn hoặc câu sáng sớm, chiều tối.</div>`;
  }else h+=`<div class="hint">Nhập độ sâu tại ổ câu để app tính tầng nước theo mét thật và gợi ý chỉnh phao cho từng loài.</div>`;
  el.innerHTML=h+'</div>';
  const inp=$('depthIn');
  $('depthSave').onclick=()=>{const d=parseDepth(inp.value);if(!d){toast('Nhập độ sâu hợp lệ, vd: 2,4');return}inp.blur();saveDepth(d);toast('Đã lưu '+fmtM(d)+' m')};
  inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('depthSave').click()}};
  inp.oninput=()=>{inp.value=inp.value.replace(/[^0-9.,]/g,'')};
  el.querySelectorAll('[data-dstep]').forEach(b=>b.onclick=()=>{const cur=parseDepth(inp.value)||(r?r.d:1);const d=Math.max(0.2,Math.round((cur+parseFloat(b.dataset.dstep))*10)/10);saveDepth(d)});
  el.querySelectorAll('[data-dq]').forEach(b=>b.onclick=()=>saveDepth(parseFloat(b.dataset.dq)));
  const cl=$('depthClear');if(cl)cl.onclick=()=>{const all=store.get('depth')||{};delete all[depthKey()];store.set('depth',all);renderDash()};
}
