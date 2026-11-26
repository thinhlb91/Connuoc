// ================= ĐỘ MỚI DỮ LIỆU LOÀI (≤ 6 tháng) =================
// Mỗi bằng chứng "loài X có ở đây" mang ngày ghi nhận gần nhất. Chỉ ghi nhận trong FRESH_DAYS ngày mới được coi
// là dữ liệu hiện tại; khảo sát khoa học, GBIF và danh sách tổng hợp là dữ liệu cũ (vẫn hiện, ghi rõ năm).
const FRESH_DAYS=183;
const freshCut=()=>Date.now()-FRESH_DAYS*DAY;
const isFresh=t=>t&&t>=freshCut();
const fmtD=t=>{const d=new Date(t);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()};
const isoDay=t=>new Date(t).toISOString().slice(0,10);

// ---- iNaturalist 6 tháng gần nhất: số lượt & ngày quan sát gần nhất cho từng loài ----
async function fetchINatFresh(){
  const L=S.loc;if(!L)return;const key=S.water+'|'+L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const c=(store.get('inatfresh')||{})[key];if(c&&Date.now()-c.at<DAY){S.inatFresh=c;renderFishHere();return}
  S.inatFresh={status:'loading'};
  try{const rad=12;const sp={};let total=0;
    for(let page=1;page<=3;page++){
      const j=await getJSON(`https://api.inaturalist.org/v1/observations?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii${S.water!=='ngot'?',Mollusca':''}&verifiable=true&d1=${isoDay(freshCut())}&order_by=observed_on&order=desc&per_page=200&page=${page}`,15000);
      total=j.total_results||0;
      for(const o of j.results||[]){const k=speciesFor(o.taxon&&o.taxon.name);const t=Date.parse(o.observed_on||o.time_observed_at||'');if(!k||!t)continue;const e=sp[k]||(sp[k]={n:0,last:0});e.n++;if(t>e.last)e.last=t}
      if(page*200>=total)break}
    S.inatFresh={status:'ok',at:Date.now(),rad,total,sp,url:`https://www.inaturalist.org/observations?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii&d1=${isoDay(freshCut())}&subview=grid`};
    const all=store.get('inatfresh')||{};all[key]=S.inatFresh;store.set('inatfresh',all);
  }catch(e){S.inatFresh={status:'err'}}
  renderFishHere();
}
(function(){const f=fetchGBIF;fetchGBIF=function(){S.inatFresh=null;fetchINatFresh();return f()}})();

// ---- Ảnh chụp hằng tuần (data/fresh.json – GitHub Actions, tools/fresh_species.js) ----
const FRESH={snap:null};
async function loadFreshSnap(){
  try{const r=await fetch('data/fresh.json',{cache:'no-cache'});if(r.ok){const j=await r.json();if(j&&j.places){FRESH.snap=j;store.set('freshsnap',j)}}}catch(e){}
  if(!FRESH.snap){const c=store.get('freshsnap');if(c&&c.places)FRESH.snap=c}
  return FRESH.snap;
}
// Nơi trong ảnh chụp bao phủ vị trí (điểm câu ≤ r km, vùng khảo sát ≤ r km); ưu tiên nơi gần nhất
function snapHere(lat,lon){const D=FRESH.snap;if(!D)return null;let b=null;
  for(const [id,p] of Object.entries(D.places)){const d=dist(lat,lon,p.lat,p.lon);if(d<=p.r&&(!b||d<b.d))b={id,p,d}}return b}
function snapAge(){const D=FRESH.snap;return D&&D.updated?Date.now()-Date.parse(D.updated):null}
document.addEventListener('DOMContentLoaded',()=>{loadFreshSnap().then(d=>{if(d&&S.tab==='dash'&&S.loc)renderFishHere()})});
