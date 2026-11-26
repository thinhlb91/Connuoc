// ================= NGUỒN DỮ LIỆU: CSDL SUPABASE (GitHub chỉ giữ code) =================
// Mọi chỗ trong app vẫn gọi fetch('data/….json') / fetch('tides/kttv.json') như cũ; đoạn này trả dữ liệu từ CSDL
// (khoá publishable, chỉ đọc). CSDL lỗi / mất mạng → thử tệp cũ (bản đóng gói trong app) → các module tự dùng bản lưu trên máy.
(function(){const SB={url:CN_CFG.db,key:CN_CFG.key};
  const SNAP={'data/fresh.json':'fresh','data/occ_vn.json':'occ_vn','data/basins.json':'basins','data/salinity.json':'salinity','tides/kttv.json':'kttv','data/water_species.json':'water_species','data/congdong.json':'congdong'};
  const f0=window.fetch.bind(window);
  const q=async(p,ms=9000)=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
    try{const r=await f0(SB.url+'/rest/v1/'+p,{headers:{apikey:SB.key},signal:c.signal,cache:'no-store'});if(!r.ok)throw new Error('CSDL '+r.status);return await r.json()}finally{clearTimeout(t)}};
  const polEv=r=>r.raw||{id:r.id,kind:r.kinds||[],date:r.date,title:r.title,source:r.source,url:r.url,province:r.province||'',place_text:r.place_text||'',
    place:r.lat!=null?{name:r.place_text,lat:r.lat,lon:r.lon,via:r.geo_via}:null,species:r.species||[],sources:r.sources||[],geom:r.geom||undefined};
  async function fromDB(rel){
    if(SNAP[rel]){const j=await q(`app_data?key=eq.${SNAP[rel]}&select=data`);if(!j[0])throw new Error('trống');return j[0].data}
    if(rel==='data/stocking.json'){const j=await q('stocking_news?select=raw&order=date.desc&limit=2000');if(!j.length)throw new Error('trống');
      return{updated:new Date().toISOString(),source:'CSDL Con Nước – tin thả cá tái tạo (job RSS hằng ngày)',events:j.map(r=>r.raw)}}
    if(rel==='data/pollution.json'){const j=await q('pollution_news?select=raw,id,kinds,date,title,source,url,province,place_text,lat,lon,geo_via,species,sources,geom&order=date.desc&limit=2000');
      if(!j.length)throw new Error('trống');return{updated:new Date().toISOString(),source:'CSDL Con Nước – tin ô nhiễm nguồn nước (job RSS 2 lần/ngày)',events:j.map(polEv)}}
    return null}
  // Nguồn dữ liệu công cộng (thời tiết, iNaturalist, GBIF, OBIS, Overpass) đi QUA máy chủ Con Nước (bộ đệm dùng chung, nhanh hơn);
  // máy chủ lỗi → gọi thẳng như cũ. Không áp dụng trong engine chạy trên máy chủ (có __nativeFetch) để khỏi tự gọi vòng.
  const PROXY=/^https:\/\/((api|marine-api|flood-api)\.open-meteo\.com|api\.inaturalist\.org|api\.gbif\.org|api\.obis\.org|overpass-api\.de|overpass\.private\.coffee|overpass\.kumi\.systems)\//;
  const viaApi=typeof __nativeFetch==='undefined';let API=null;try{API=JSON.parse(localStorage.getItem('connuoc_api'))}catch(e){}API=API||CN_CFG.api;
  // chỉ đi qua máy chủ khi nó trả lời /health (≤ 3 s) – máy chủ chưa chạy / bị chặn thì gọi thẳng, không bắt người dùng chờ
  let apiOk=false;const ping=()=>{const c=new AbortController();setTimeout(()=>c.abort(),3000);return f0(API+'/health',{signal:c.signal,cache:'no-store'}).then(r=>{apiOk=r.ok},()=>{apiOk=false})};
  if(viaApi)ping();
  if(viaApi)setTimeout(()=>q('app_data?key=eq.cfg&select=data').then(j=>{if(j[0]&&j[0].data&&j[0].data.api){API=j[0].data.api.replace(/\/$/,'');try{localStorage.setItem('connuoc_api',JSON.stringify(API))}catch(e){}ping()}}).catch(()=>{}),1500);
  window.fetch=function(u,o){if(typeof u==='string'){if(viaApi&&apiOk&&PROXY.test(u))return f0(API+'/v1/fetch?u='+encodeURIComponent(u),o).then(r=>r.status>=500?f0(u,o):r,()=>f0(u,o));const rel=u.replace(/^\.\//,'').split('?')[0];
      if(SNAP[rel]||rel==='data/stocking.json'||rel==='data/pollution.json')
        return fromDB(rel).then(d=>new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}})).catch(()=>f0(u,o))}
    return f0(u,o)};
})();
// Cấu hình CSDL dùng chung cho các mô-đun đọc dữ liệu (khoá publishable, chỉ đọc – quyền do RLS quyết định)
const COMM=Object.assign({url:CN_CFG.db,key:CN_CFG.key},window.CONNUOC_COMM||{});
function commH(){return{apikey:COMM.key,'Content-Type':'application/json'}}
