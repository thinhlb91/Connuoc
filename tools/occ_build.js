#!/usr/bin/env node
// Lớp "Ghi nhận cá" cho bản đồ: gom MỌI bản ghi cá có toạ độ ở Việt Nam → data/occ_vn.json (GitHub Actions hằng tuần)
//  • iNaturalist: quan sát có thể kiểm chứng (verifiable) trong place Vietnam (6847), bỏ toạ độ bị che (obscured)
//  • GBIF: country=VN, các bộ cá (xem GBIF_FISH trong src/app.js), bỏ bộ dữ liệu iNaturalist (đã lấy trực tiếp),
//    bỏ toạ độ sai số > 5 km
// Gộp theo ô 0,02° (~2 km): mỗi ô có loài (theo mã loài app) → [số bản ghi, ngày gần nhất], số bản ghi theo nguồn, số loài khác.
const fs=require('fs'),vm=require('vm'),path=require('path');
const ROOT=path.join(__dirname,'..'),SRC=ROOT+'/src/',REFD=ROOT+'/refdata/',OUT=ROOT+'/data/occ_vn.json',CELL=0.02;
const ctx={};vm.createContext(ctx);
vm.runInContext(['data.js','species2.js','sci.js'].map(f=>fs.readFileSync(REFD+f,'utf8')).join('\n')+';this.FISH=FISH;',ctx);
const w=fs.readFileSync(SRC+'where.js','utf8');vm.runInContext(w.slice(w.indexOf('const GENUS_ALIAS'),w.indexOf('// ---- Nhận diện môi trường'))+';this.speciesFor=speciesFor;',ctx);
const GBIF_FISH=(fs.readFileSync(SRC+'app.js','utf8').match(/const GBIF_FISH='([^']+)'/)||[])[1];const INAT_GBIF='50c9509d-22c7-4a22-a47d-8c48425ef4a7';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function getJSON(u){for(let i=0;i<6;i++){try{const r=await fetch(u,{headers:{'User-Agent':'ConNuoc-occ/1.0'}});
  if(r.status===429||r.status>=500){await sleep(4000*(i+1));continue}if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}catch(e){if(i===5)throw e;await sleep(4000*(i+1))}}}
// GBIF Download API (SIMPLE_CSV): https://techdocs.gbif.org/en/openapi/v1/occurrence#/Searching%20occurrences
async function gbifDownload(each){const {GBIF_USER:u,GBIF_PWD:pw,GBIF_EMAIL:em}=process.env;if(!u||!pw)return false;
  const orders=GBIF_FISH.match(/\d+/g);const auth='Basic '+Buffer.from(u+':'+pw).toString('base64');
  const body={creator:u,notificationAddresses:em?[em]:[],sendNotification:false,format:'SIMPLE_CSV',predicate:{type:'and',predicates:[
    {type:'equals',key:'COUNTRY',value:'VN'},{type:'in',key:'TAXON_KEY',values:orders},{type:'equals',key:'HAS_COORDINATE',value:'true'},
    {type:'equals',key:'HAS_GEOSPATIAL_ISSUE',value:'false'},{type:'equals',key:'OCCURRENCE_STATUS',value:'PRESENT'},
    {type:'not',predicate:{type:'equals',key:'DATASET_KEY',value:INAT_GBIF}}]}};
  const r=await fetch('https://api.gbif.org/v1/occurrence/download/request',{method:'POST',headers:{'Content-Type':'application/json',Authorization:auth},body:JSON.stringify(body)});
  if(!r.ok)throw new Error('yêu cầu '+r.status+' '+(await r.text()).slice(0,120));const key=(await r.text()).trim();console.log('\nGBIF download',key);
  let d;for(let i=0;i<120;i++){await sleep(15000);d=await getJSON('https://api.gbif.org/v1/occurrence/download/'+key);process.stdout.write(`\r  trạng thái ${d.status} (${(i+1)*15}s)`);
    if(d.status==='SUCCEEDED')break;if(['FAILED','KILLED','CANCELLED'].includes(d.status))throw new Error(d.status)}
  if(!d||d.status!=='SUCCEEDED')throw new Error('quá 30 phút');
  const zip=path.join(require('os').tmpdir(),'gbif_'+key+'.zip');fs.writeFileSync(zip,Buffer.from(await (await fetch(d.downloadLink)).arrayBuffer()));
  const txt=require('child_process').execFileSync('unzip',['-p',zip],{maxBuffer:1<<30}).toString('utf8');const lines=txt.split('\n');const H=lines[0].split('\t');
  for(let i=1;i<lines.length;i++){if(!lines[i])continue;const v=lines[i].split('\t');const r={};H.forEach((h,j)=>r[h]=v[j]);each(r)}
  console.log(`\n  ${lines.length-1} dòng · trích dẫn: https://doi.org/${d.doi}`);GBIF_DOI=d.doi;return true}
let GBIF_DOI='';
const cells=new Map();let nI=0,nG=0,skipped=0;
// điểm gốc (chỉ loài có trong app, toạ độ sai số ≤ 1 km) → data/occ_points.json cho bước ghép vùng nước (tools/water_match.js)
const PTS=[];
function put(lat,lon,sci,date,src,acc){if(!(lat>6&&lat<24&&lon>102&&lon<118)){skipped++;return}
  {const k0=ctx.speciesFor(sci||'');if(k0&&!(acc>1000))PTS.push([+lat.toFixed(5),+lon.toFixed(5),k0,date||'',src])}
  const key=Math.floor(lat/CELL)+','+Math.floor(lon/CELL);let c=cells.get(key);if(!c){c={la:0,lo:0,n:0,sp:{},i:0,g:0,ox:new Set()};cells.set(key,c)}
  c.la+=lat;c.lo+=lon;c.n++;c[src]++;const k=ctx.speciesFor(sci||'');
  if(k){const e=c.sp[k]||(c.sp[k]=[0,'']);e[0]++;if(date&&date>e[1])e[1]=date}else if(sci)c.ox.add(sci)}
(async()=>{
  // iNaturalist – phân trang theo id_above
  let above=0;for(;;){const j=await getJSON(`https://api.inaturalist.org/v1/observations?place_id=6847&iconic_taxa=Actinopterygii&verifiable=true&order_by=id&order=asc&per_page=200&id_above=${above}`);
    const rs=j.results||[];if(!rs.length)break;
    for(const o of rs){above=Math.max(above,o.id);if(o.obscured||!o.location)continue;const [la,lo]=o.location.split(',').map(Number);put(la,lo,o.taxon&&o.taxon.name,o.observed_on||'','i',o.positional_accuracy||0);nI++}
    process.stdout.write(`\riNat ${nI}`);await sleep(1100)}
  console.log('');
  // GBIF – ưu tiên API tải hàng loạt (cần GBIF_USER/GBIF_PWD/GBIF_EMAIL), lỗi thì phân trang song song 6 luồng
  const gr=r=>{if(r.datasetKey===INAT_GBIF)return;if(+r.coordinateUncertaintyInMeters>5000)return;
    put(+r.decimalLatitude,+r.decimalLongitude,r.species||(r.genus?r.genus+' sp':''),(r.eventDate||'').slice(0,10)||(r.year?String(r.year):''),'g',+r.coordinateUncertaintyInMeters||0);nG++};
  let mode='';try{if(await gbifDownload(gr))mode='tải hàng loạt'}catch(e){console.error('\nGBIF tải hàng loạt lỗi:',e.message,'→ chuyển sang phân trang');nG=0}
  if(!mode){mode='phân trang song song';const Q=`https://api.gbif.org/v1/occurrence/search?country=VN&${GBIF_FISH}&hasCoordinate=true&hasGeospatialIssue=false&occurrenceStatus=PRESENT&limit=300`;
    const total=Math.min(+process.env.GBIF_LIMIT||100000,(await getJSON(Q+'&offset=0')).count);const offs=[];for(let o=0;o<total;o+=300)offs.push(o);let done=0;
    await Promise.all([...Array(6)].map(async()=>{while(offs.length){const o=offs.shift();const j=await getJSON(Q+'&offset='+o);(j.results||[]).forEach(gr);done++;process.stdout.write(`\rGBIF ${nG} (${done}/${Math.ceil(total/300)} trang)`)}}))}
  console.log(`\nGBIF: ${mode}`);
  console.log('');
  const out=[...cells.values()].map(c=>[+(c.la/c.n).toFixed(4),+(c.lo/c.n).toFixed(4),c.sp,c.i,c.g,c.ox.size]);
  fs.mkdirSync(path.dirname(OUT),{recursive:true});
  fs.writeFileSync(OUT,JSON.stringify({updated:new Date().toISOString(),cell_deg:CELL,format:'[lat,lon,{loài:[số bản ghi,ngày gần nhất]},số bản ghi iNat,số bản ghi GBIF,số loài khác ngoài app]',
    sources:['iNaturalist (verifiable, place Vietnam)','GBIF (country VN, trừ iNaturalist)'+(GBIF_DOI?' – https://doi.org/'+GBIF_DOI:'')],cells:out}));
  fs.writeFileSync(ROOT+'/data/occ_points.json',JSON.stringify({updated:new Date().toISOString(),format:'[lat,lon,loài,ngày,nguồn i|g]',points:PTS}));
  console.log(`${PTS.length} điểm loài-trong-app (sai số ≤ 1 km) → data/occ_points.json`);
  console.log(`${nI} iNat + ${nG} GBIF (${skipped} ngoài VN) → ${out.length} ô, ${out.filter(c=>Object.keys(c[2]).length).length} ô có loài trong app → ${OUT} (${(fs.statSync(OUT).size/1024)|0} KB)`);
})();
