#!/usr/bin/env node
// Ảnh chụp dữ liệu loài cá ≤ 6 tháng cho mọi điểm câu & vùng khảo sát → data/fresh.json
// Nguồn: iNaturalist (quan sát có định danh, 183 ngày gần nhất, kèm ngày) + GBIF (trừ iNat: GenBank, bảo tàng…) + Cộng đồng Con Nước (Supabase, 183 ngày).
// Chạy: node tools/fresh_species.js [--out data/fresh.json]   (GitHub Actions chạy hằng tuần: .github/workflows/fresh-species.yml)
const fs=require('fs'),vm=require('vm'),path=require('path');
const SRC=path.join(__dirname,'..','src')+'/',REFD=path.join(__dirname,'..','refdata')+'/';const DAYS=183;
const out=(process.argv.indexOf('--out')>0?process.argv[process.argv.indexOf('--out')+1]:'data/fresh.json');
const ctx={};vm.createContext(ctx);
vm.runInContext(['data.js','species2.js','sci.js','vnsrc.js'].map(f=>fs.readFileSync(REFD+f,'utf8')).join('\n')+';this.SPOTS=SPOTS;this.SURVEYS=SURVEYS;this.FISH=FISH;',ctx);
const w=fs.readFileSync(SRC+'where.js','utf8');vm.runInContext(w.slice(w.indexOf('const GENUS_ALIAS'),w.indexOf('// ---- Nhận diện môi trường'))+';this.speciesFor=speciesFor;',ctx);
const comm=fs.readFileSync(SRC+'datasrc.js','utf8').match(/url:'(https:[^']+)',key:'([^']*)'/);
// GBIF: lọc theo các bộ cá (taxonKey 204 không còn dùng được); bỏ bộ dữ liệu iNaturalist trên GBIF vì đã lấy trực tiếp
const GBIF_FISH=(fs.readFileSync(SRC+'app.js','utf8').match(/const GBIF_FISH='([^']+)'/)||[])[1];const INAT_GBIF='50c9509d-22c7-4a22-a47d-8c48425ef4a7';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function getJSON(u,headers={}){for(let i=0;i<5;i++){try{const r=await fetch(u,{headers:{'User-Agent':'ConNuoc-fresh/1.0',...headers}});
  if(r.status===429||r.status>=500){await sleep(3000*(i+1));continue}if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}catch(e){if(i===4)throw e;await sleep(3000*(i+1))}}}
const dist=(a,b,c,d)=>{const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
(async()=>{
  const now=new Date();const d1=new Date(now-DAYS*864e5).toISOString().slice(0,10);
  const places=[...ctx.SPOTS.map(s=>({id:'spot:'+s[0],n:s[0],lat:s[2],lon:s[3],r:10,salt:s[4]!=='ngot'})),
                ...Object.entries(ctx.SURVEYS).map(([k,v])=>({id:'survey:'+k,n:v.n,lat:v.lat,lon:v.lon,r:Math.min(v.r,30),salt:(v.habs||[]).some(h=>['rnm','cuasong'].includes(h))}))];
  const res={updated:now.toISOString(),window_days:DAYS,from:d1,sources:['iNaturalist (verifiable, observed_on ≥ from)','GBIF trừ iNaturalist (GenBank/INSDC, bảo tàng…; eventDate ≥ from)','Cộng đồng Con Nước (Supabase, caught_at ≥ from)'],places:{}};
  let withFresh=0,errs=0;
  for(const p of places){const sp={};const add=(k,t,src)=>{const e=sp[k]||(sp[k]={n:0,last:'',src:[]});e.n++;if(t>e.last)e.last=t;if(!e.src.includes(src))e.src.push(src)};let total=0;
    try{for(let page=1;page<=3;page++){
        const j=await getJSON(`https://api.inaturalist.org/v1/observations?lat=${p.lat}&lng=${p.lon}&radius=${p.r}&iconic_taxa=Actinopterygii${p.salt?',Mollusca':''}&verifiable=true&d1=${d1}&order_by=observed_on&order=desc&per_page=200&page=${page}`);
        total=j.total_results||0;for(const o of j.results||[]){const k=ctx.speciesFor(o.taxon&&o.taxon.name);if(k&&o.observed_on)add(k,o.observed_on,'inat')}
        await sleep(1100);if(page*200>=total)break}}catch(e){errs++;console.error(p.id,'iNat:',e.message)}
    try{const d=p.r/111,dl=d/Math.cos(p.lat*Math.PI/180);
        const g=await getJSON(`https://api.gbif.org/v1/occurrence/search?decimalLatitude=${(p.lat-d).toFixed(3)},${(p.lat+d).toFixed(3)}&decimalLongitude=${(p.lon-dl).toFixed(3)},${(p.lon+dl).toFixed(3)}&${GBIF_FISH}&eventDate=${d1},${now.toISOString().slice(0,10)}&hasCoordinate=true&hasGeospatialIssue=false&occurrenceStatus=PRESENT&limit=300`);
        for(const r of g.results||[]){if(r.datasetKey===INAT_GBIF)continue;const k=ctx.speciesFor(r.species||'')||(r.genus?ctx.speciesFor(r.genus+' sp'):null);const t=(r.eventDate||'').slice(0,10);if(k&&t>=d1&&dist(p.lat,p.lon,r.decimalLatitude,r.decimalLongitude)<=p.r)add(k,t,'gbif')}
        await sleep(300)}catch(e){console.error(p.id,'GBIF:',e.message)}
    if(comm&&comm[2]){try{const d=(p.r+3)/111,dl=d/Math.cos(p.lat*Math.PI/180);
        const rows=await getJSON(`${comm[1]}/rest/v1/shared_catches?select=fish,caught_at,lat,lon&caught_at=gte.${d1}&lat=gte.${(p.lat-d).toFixed(3)}&lat=lte.${(p.lat+d).toFixed(3)}&lon=gte.${(p.lon-dl).toFixed(3)}&lon=lte.${(p.lon+dl).toFixed(3)}&limit=1000`,{apikey:comm[2]});
        for(const x of rows||[])if(ctx.FISH[x.fish]&&dist(p.lat,p.lon,x.lat,x.lon)<=p.r)add(x.fish,x.caught_at.slice(0,10),'comm')}catch(e){console.error(p.id,'Cộng đồng:',e.message)}}
    if(Object.keys(sp).length)withFresh++;
    res.places[p.id]={n:p.n,lat:p.lat,lon:p.lon,r:p.r,inat_total:total,sp};
    console.log(`${p.id.padEnd(48)} ${String(Object.keys(sp).length).padStart(2)} loài ≤ 6 tháng (iNat ${total} lượt)`)}
  res.stats={places:places.length,with_fresh:withFresh,errors:errs};
  if(errs>places.length/2){console.error('Quá nhiều lỗi – không ghi đè file');process.exit(1)}
  fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(res));
  console.log(`\n${withFresh}/${places.length} nơi có ghi nhận ≤ 6 tháng → ${out}`);
})();
