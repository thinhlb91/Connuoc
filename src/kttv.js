// ================= THUỶ TRIỀU KTTV (bản tin chính thức) =================
// tides/kttv.json do GitHub Actions tạo mỗi ngày từ "Bản tin dự báo thủy triều 10 ngày" (PDF) của
// Trung tâm Dự báo KTTV Quốc gia – xem tools/kttv_tide.py và .github/workflows/kttv-tide.yml.
const KTTV={data:null,at:0};
const KTTV_FAR=150, KTTV_NEAR=50;   // km: xa hơn thì không hiện; xa hơn NEAR thì cảnh báo lệch giờ
async function loadKTTV(){
  if(KTTV.data&&Date.now()-KTTV.at<H)return KTTV.data;
  try{const r=await fetch('tides/kttv.json',{cache:'no-cache'});if(r.ok){const j=await r.json();if(j&&Array.isArray(j.stations)){KTTV.data=j;KTTV.at=Date.now();store.set('kttv',j)}}}catch(e){}
  if(!KTTV.data){const c=store.get('kttv');if(c&&Array.isArray(c.stations)){KTTV.data=c;KTTV.at=Date.now()}}
  return KTTV.data;
}
function kttvNear(lat,lon){const D=KTTV.data;if(!D)return null;let b=null;
  for(const s of D.stations){if(s.lat==null)continue;const d=dist(lat,lon,s.lat,s.lon);if(!b||d<b.d)b={s,d}}return b}
const kttvT=(d,t)=>Date.parse(`${d}T${t}:00+07:00`);
function kttvEvents(s){const out=[];for(const day of s.days)for(const [k,hi] of [['hi',true],['lo',false]]){const e=day[k];out.push({t:kttvT(day.d,e.t),hi,h:e.h,edge:!!e.edge,d:day.d})}return out.sort((a,b)=>a.t-b.t)}
const kttvM=cm=>(cm/100).toFixed(2).replace('.',',')+' m';
const kttvDay=t=>{const x=new Date(t);return pad(x.getDate())+'/'+pad(x.getMonth()+1)};
function kttvHTML(d0){
  const D=KTTV.data;if(!D||!S.loc||!tideShow())return'';const n=kttvNear(S.loc.lat,S.loc.lon);if(!n||n.d>KTTV_FAR)return'';
  const ev=kttvEvents(n.s);const day=ev.filter(e=>e.t>=d0&&e.t<d0+DAY);const issued=D.issued?new Date(D.issued):null;
  const row=e=>`<div>${e.hi?'Nước lớn':'Nước ròng'}<b>${e.edge?'~':''}${hm(e.t)}</b><span style="color:var(--mute);font-size:11.5px">${kttvM(e.h)}${e.edge?' · biên ngày':''}</span></div>`;
  const next=[];for(let i=1;i<=3;i++){const a=d0+i*DAY;const es=ev.filter(e=>e.t>=a&&e.t<a+DAY);if(es.length)next.push(`<div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px;padding:3px 0"><span style="color:var(--mute)">${kttvDay(a)}</span><span>${es.map(e=>`${e.hi?'↑':'↓'} ${e.edge?'~':''}${hm(e.t)} · ${kttvM(e.h)}`).join('&nbsp;&nbsp;')}</span></div>`)}
  const stale=issued&&Date.now()-issued>2*DAY;
  return`<div class="kttvbox"><div class="row" style="justify-content:space-between;align-items:baseline"><b>Bản tin KTTV · trạm ${esc(n.s.name)}</b><small style="color:var(--mute)">cách ${n.d<10?n.d.toFixed(1):Math.round(n.d)} km</small></div>
  ${day.length?`<div class="tlist" style="margin-top:8px">${day.map(row).join('')}</div>`:`<div class="hint">Bản tin hiện có chưa gồm ngày này (từ ${kttvDay(kttvT(D.start,'00:00'))}, 10 ngày).</div>`}
  ${next.length?`<div style="margin-top:8px">${next.join('')}</div>`:''}
  ${n.d>KTTV_NEAR?`<div class="tip warn" style="font-size:12.5px">Trạm cách ~${Math.round(n.d)} km – giờ triều tại chỗ bạn có thể lệch đáng kể.</div>`:''}
  ${stale?`<div class="tip warn" style="font-size:12.5px">Bản tin đã cũ (phát ${hm(issued)} ${kttvDay(issued)}) – chưa cập nhật được bản mới.</div>`:''}
  <div class="hint" style="line-height:1.55">Nguồn: <a href="${esc(D.url)}" target="_blank" rel="noopener">Bản tin dự báo thủy triều 10 ngày</a> – Trung tâm Dự báo KTTV Quốc gia${issued?`, phát ${hm(issued)} ${kttvDay(issued)}`:''}. Độ cao tính từ số 0 của trạm (khác mốc của đồ thị). Mỗi ngày bản tin chỉ nêu nước lớn cao nhất và nước ròng thấp nhất; nơi có 2 lần triều/ngày, đỉnh/đáy phụ xem ở đồ thị. “~ · biên ngày”: đỉnh/đáy thật rơi sát nửa đêm.</div></div>`;
}
// ---- Hiệu chỉnh giờ đường triều mô hình theo KTTV ----
// So nước lớn/ròng của KTTV với cực trị của Open-Meteo NGAY TẠI TOẠ ĐỘ TRẠM → độ lệch của mô hình ở vùng đó.
// Chỉ áp dụng khi bạn cách trạm ≤ KTTV_NEAR km, có ≥ 6 cặp so được và độ lệch ổn định (lệch chuẩn ≤ 35 phút).
function omExtremes(T,V){const ex=[];for(let i=1;i<V.length-1;i++){if(V[i-1]==null||V[i]==null||V[i+1]==null)continue;const hi=V[i]>V[i-1]&&V[i]>=V[i+1],lo=V[i]<V[i-1]&&V[i]<=V[i+1];if(!hi&&!lo)continue;
  const den=V[i-1]-2*V[i]+V[i+1];const off=den?.5*(V[i-1]-V[i+1])/den:0;ex.push({t:(T[i]+off*3600)*1000,hi})}return ex}
function kttvCalibFrom(s,T,V){const ex=omExtremes(T,V);const offs=[];
  for(const e of kttvEvents(s)){if(e.edge)continue;let best=null;for(const x of ex)if(x.hi===e.hi&&Math.abs(x.t-e.t)<6*H&&(!best||Math.abs(x.t-e.t)<Math.abs(best.t-e.t)))best=x;if(best)offs.push((e.t-best.t)/MIN)}
  if(offs.length<6)return{n:offs.length,ok:false};offs.sort((a,b)=>a-b);const med=offs[offs.length>>1];const mean=offs.reduce((a,b)=>a+b,0)/offs.length;
  const sd=Math.sqrt(offs.reduce((a,b)=>a+(b-mean)**2,0)/offs.length);return{n:offs.length,med:Math.round(med/5)*5,sd:Math.round(sd),ok:sd<=35}}
async function kttvCalib(s){const D=KTTV.data;const key=s.name+'|'+D.issued;const c=store.get('kttvcal');if(c&&c.key===key)return c.v;
  const last=s.days[s.days.length-1].d;
  const j=await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${s.lat}&longitude=${s.lon}&hourly=sea_level_height_msl&timeformat=unixtime&timezone=Asia%2FBangkok&start_date=${D.start}&end_date=${last}&cell_selection=sea`,15000);
  if(!j||!j.hourly||!(j.hourly.sea_level_height_msl||[]).some(v=>v!=null))return null;
  const v=kttvCalibFrom(s,j.hourly.time,j.hourly.sea_level_height_msl);store.set('kttvcal',{key,v});return v}
async function kttvApplyShift(){
  const prev=S.tideShift||0;S.tideShift=0;S.tideCal=null;
  if(S.loc&&S.mar&&KTTV.data&&S.water!=='ngot'){const n=kttvNear(S.loc.lat,S.loc.lon);
    if(n&&n.d<=KTTV_NEAR){try{const v=await kttvCalib(n.s);if(v){S.tideCal={...v,st:n.s.name};if(v.ok)S.tideShift=v.med*MIN}}catch(e){}}}
  if(S.tideShift!==prev){for(const c of [condCache,dayCache,serCache,rateCache])for(const k in c)delete c[k];if(S.tab==='dash'&&S.loc)renderDash()}
}
// app iOS (headless): không bắt chờ KTTV – dự báo hiện ngay, đường triều tự dời khi bản tin về (renderDash báo vẽ lại)
(function(){const f=fetchData;fetchData=async function(){await f();const k=(async()=>{await loadKTTV();await kttvApplyShift()})();if(typeof CN_HEADLESS==='undefined')await k}})();
function kttvCalNote(){const c=S.tideCal;if(!c)return'';
  if(c.ok)return`<div class="tip" style="font-size:12.5px">Đồ thị đã <b>dời ${c.med>0?'+':''}${c.med} phút</b> theo KTTV: so ${c.n} lần nước lớn/ròng tại trạm ${esc(c.st)}, mô hình Open-Meteo ${c.med>0?'sớm':'muộn'} hơn ổn định (lệch chuẩn ${c.sd} phút).</div>`;
  return`<div class="tip warn" style="font-size:12.5px">Không dời đồ thị: tại trạm ${esc(c.st)} mô hình và KTTV lệch không ổn định (${c.n} lần so${c.sd!=null?`, lệch chuẩn ${c.sd} phút`:''}). Ưu tiên giờ trong bản tin KTTV.</div>`}

// Gắn vào thẻ thuỷ triều (app.js renderTide)
(function(){const f=renderTide;renderTide=function(now,d0){f(now,d0);const h=kttvHTML(d0);if(!h)return;const el=$('tideBody');if(!el)return;
  el.querySelectorAll('.tip.sun').forEach(t=>{if(/Nguồn chính thức Việt Nam/.test(t.textContent))t.remove()});
  el.insertAdjacentHTML('beforeend',h.replace('<div class="hint" style="line-height:1.55">',(hasTide()?kttvCalNote():'')+'<div class="hint" style="line-height:1.55">'));if(!hasTide())$('tideTag').textContent='bản tin KTTV'}})();
document.addEventListener('DOMContentLoaded',()=>{loadKTTV().then(d=>{if(d&&S.tab==='dash'&&S.loc)renderDash()})});
(function(){const f=refresh;refresh=async function(m){await loadKTTV();return f(m)}})();
