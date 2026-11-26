// ================= "Ở ĐÂY CÓ CÁ GÌ?" – KẾT HỢP NHIỀU BẰNG CHỨNG =================
const HABS={
  hocau:{n:'Hồ câu dịch vụ',ic:'🎣',w:'ngot',d:'Cá do chủ hồ thả – loài phụ thuộc hồ, hỏi chủ hồ là chính xác nhất.'},
  ao:{n:'Ao, ruộng, mương',ic:'🌾',w:'ngot'},kenh:{n:'Kênh rạch, sông nhỏ',ic:'〰️',w:'ngot'},song:{n:'Sông lớn',ic:'🏞️',w:'ngot'},
  hochua:{n:'Hồ chứa, hồ lớn',ic:'💧',w:'ngot'},suoi:{n:'Suối, sông miền núi',ic:'⛰️',w:'ngot'},
  rnm:{n:'Rừng ngập mặn, kênh lợ',ic:'🌿',w:'lo'},cuasong:{n:'Cửa sông, đầm phá, cầu cảng',ic:'⚓',w:'lo'},
  baicat:{n:'Bãi biển cát',ic:'🏖️',w:'man'},ghenh:{n:'Ghềnh đá, kè đá biển',ic:'🪨',w:'man'},dao:{n:'Đảo, rạn (đi ghe)',ic:'🏝️',w:'man'},xakhoi:{n:'Xa bờ',ic:'🌊',w:'man'}
};
const HAB={bexuoc:'cuasong ghenh dao',thoiloi:'rnm',trich:'cuasong dao',bacma:'dao xakhoi',thonbon:'cuasong baicat',
  coc:'song kenh hochua',hoangde:'hocau hochua',danh:'song kenh hochua',laukinh:'kenh song ao',muonghoa:'suoi',mangsong:'song hochua',ngua:'song suoi hochua',romo:'suoi song hochua hocau',chaydat:'suoi song hochua',chot:'song kenh hochua cuasong',hosiam:'hocau',longtong:'kenh ao song',mehoi:'song kenh hochua',ven:'song hochua',caho:'song kenh',son:'kenh ao rnm',hongvi:'hocau',heo:'suoi song',nguaxam:'suoi song hochua',tam:'hocau',duc:'baicat cuasong',robien:'cuasong rnm dao',maoech:'cuasong rnm ghenh',nhoi:'cuasong ghenh dao baicat',map:'xakhoi dao cuasong',duoi:'baicat cuasong dao',chai:'cuasong rnm baicat',mangro:'rnm cuasong kenh',noc:'cuasong rnm ghenh kenh',lac:'dao cuasong xakhoi',chimvang:'baicat ghenh dao',
  bangchai:'dao ghenh',sonda:'dao ghenh',lich:'ghenh dao',moi:'baicat dao cuasong',chimdoi:'dao ghenh cuasong',loc:'ao kenh song hochua hocau',bong:'hochua song kenh',rophi:'ao kenh song hochua hocau cuasong',chep:'ao song hochua hocau',tram:'ao hochua hocau song',me:'hochua ao hocau song',
  thatlat:'kenh song hochua ao',tre:'ao kenh hocau song',rodong:'ao kenh',diec:'ao hochua song',lang:'song hochua hocau',chien:'song suoi hochua',tra:'song hocau kenh',bongtuong:'song kenh hochua hocau',
  tramden:'hochua song hocau',troi:'ao hochua song hocau',chay:'song suoi hochua',muong:'hochua song',ngao:'hochua song',sacran:'ao kenh',tren:'song kenh hochua',leo:'song hochua',linh:'song kenh',
  he:'song kenh hochua hocau',mevinh:'kenh song ao hochua hocau',chach:'song suoi kenh hochua',luon:'ao kenh',dieuhong:'hocau ao song',chimtrang:'hocau ao',nganh:'song suoi',bongcat:'song cuasong kenh',
  taituong:'ao hocau kenh',hoivan:'hocau suoi',tomcang:'song kenh cuasong hocau',chinh:'song suoi cuasong',
  chem:'cuasong rnm ghenh baicat',doi:'cuasong rnm baicat',dia:'ghenh cuasong dao',keo:'rnm cuasong',hong_lo:'rnm cuasong ghenh',cang:'cuasong baicat rnm',du:'cuasong baicat',mangsua:'cuasong rnm',
  nau:'cuasong rnm ghenh',dua:'cuasong song',ngat:'rnm cuasong',uc:'cuasong rnm baicat',chet:'cuasong baicat',liet:'cuasong baicat',mom:'cuasong baicat',trap:'cuasong ghenh',
  mu:'ghenh dao',hong:'dao',thu:'dao xakhoi',ngu:'xakhoi dao',be:'ghenh dao',nhong:'dao ghenh',song:'dao ghenh cuasong',muc:'dao ghenh xakhoi',bop:'dao xakhoi',cam:'dao xakhoi',thungang:'xakhoi',co:'xakhoi',
  nucheo:'xakhoi',khe:'ghenh dao baicat',he_bien:'dao ghenh',phen:'baicat dao',dong:'dao xakhoi',trac:'dao',bo:'dao ghenh',chim:'xakhoi dao',ho:'dao cuasong xakhoi',kem:'dao ghenh',mo:'dao ghenh',
  chivang:'dao cuasong',sao:'ghenh cuasong baicat',mucla:'ghenh dao',mucong:'xakhoi dao'};
const STOCKED=['chimtrang','rophi','dieuhong','tra','chep','tram','me','lang','taituong','tre','loc','troi','mevinh','he','bongtuong','tramden','diec','hoivan','hoangde','hongvi','hosiam','tam'];
const REGION={mangsong:'N',romo:'N',chaydat:'N',ven:'N',coc:'S',danh:'S',hosiam:'S',caho:'S',mehoi:'S',tramden:'N',chay:'N',muong:'N',ngao:'N',chien:'N',diec:'N',linh:'S',he:'S',sacran:'S',tren:'S',leo:'S',bong:'S',dua:'S',keo:'S',tra:'S',bongtuong:'S',thatlat:'S',taituong:'S'};
const GENUS_ALIAS={tra:['Helicophagus'],sacran:['Trichopodus','Trichogaster','Trichopsis'],be:['Alectis'],thatlat:['Chitala'],bangchai:['Halichoeres','Cheilinus','Thalassoma','Coris','Bodianus','Choerodon','Stethojulis','Anampses','Hemigymnus','Oxycheilinus'],sonda:['Sargocentron','Myripristis','Neoniphon'],doi:['Mugil','Planiliza','Chelon','Crenimugil','Osteomugil','Moolgarda','Liza'],du:['Johnius','Nibea','Otolithes','Pennahia','Umbrina','Protonibea','Dendrophysa','Larimichthys'],
  uc:['Arius','Netuma','Osteogeneiosus','Plicofollis','Cephalocassis','Hexanematichthys','Hemipimelodus','Cryptarius'],chet:['Eleutheronema','Polynemus','Polydactylus'],liet:['Leiognathus','Secutor','Equulites','Photopectoralis','Nuchequula','Gazza','Karalla','Eubleekeria'],
  muc:['Uroteuthis','Loligo','Sepia','Sepioteuthis','Photololigo'],co:['Istiophorus','Makaira','Istiompax'],phen:['Upeneus','Parupeneus','Mulloidichthys'],bo:['Abalistes','Sufflamen','Balistapus','Balistoides','Monacanthus','Aluterus','Stephanolepis'],
  mo:['Scarus','Chlorurus','Leptoscarus'],ngu:['Thunnus','Euthynnus','Auxis','Katsuwonus'],hong:['Lutjanus','Pristipomoides'],mu:['Epinephelus','Cephalopholis','Plectropomus','Aethaloperca'],song:['Decapterus','Selar','Trachurus','Atule','Megalaspis'],
  cang:['Terapon','Pelates'],mom:['Gerres'],nhong:['Sphyraena'],trap:['Acanthopagrus'],sao:['Pomadasys'],kem:['Plectorhinchus'],dia:['Siganus'],tre:['Clarias'],lang:['Hemibagrus','Mystus'],
  tren:['Ompok','Kryptopterus','Belodontichthys'],chach:['Mastacembelus','Macrognathus'],me:['Hypophthalmichthys','Aristichthys'],troi:['Cirrhinus','Labeo','Morulius','Prochilodus','Catla'],ngao:['Culter','Chanodichthys','Cultrichthys'],linh:['Henicorhynchus','Labiobarbus'],
  bongcat:['Glossogobius','Butis','Eleotris'],chinh:['Anguilla'],cam:['Seriola','Elagatis'],khe:['Gnathanodon','Carangoides','Uraspis'],he_bien:['Lethrinus'],dong:['Nemipterus','Scolopsis'],trac:['Priacanthus'],chim:['Pampus'],ho:['Trichiurus'],chien:['Bagarius'],nganh:['Cranoglanis']};
function speciesFor(name){if(!name)return null;const g=name.split(' ')[0];
  for(const k in SCI){if(SCI[k][2].includes(name))return k}
  for(const k in GENUS_ALIAS)if(GENUS_ALIAS[k].includes(g))return k;
  for(const k in SCI){const s=SCI[k];if(s[1]==='genus'&&s[2].includes(g))return k}
  return null}

// ---- Overpass (OpenStreetMap): nhiều máy chủ công cộng, tự chuyển khi lỗi / quá giờ; nhớ máy chủ chạy được gần nhất ----
const OVP_HOSTS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
// race=true: hỏi song song 2 máy chủ đầu, lấy kết quả về trước; hỏng cả hai thì thử lần lượt các máy chủ còn lại.
// OVP_DIAG: lỗi từng máy chủ của lần gọi gần nhất (hiện cho người dùng để biết vì sao không tải được)
let OVP_DIAG=[];
async function ovpOne(h,q,ms){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(h,{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:c.signal});
    if(!r.ok)throw new Error(r.status===429?'quá tải (429)':r.status===504?'quá giờ (504)':'HTTP '+r.status);
    const j=await r.json();if(j.remark&&/runtime error|timed out|out of memory/i.test(j.remark)&&!(j.elements||[]).length)throw new Error('máy chủ báo quá giờ');store.set('ovp_ok',h);return j}
  catch(e){throw new Error(new URL(h).host+': '+(e.name==='AbortError'?'hết '+Math.round(ms/1000)+' s':e.message||'lỗi mạng'))}finally{clearTimeout(t)}}
async function overpass(q,ms=12000,race=false){let order=[...OVP_HOSTS];const ok=store.get('ovp_ok');if(ok&&order.includes(ok))order=[ok,...order.filter(h=>h!==ok)];OVP_DIAG=[];
  if(race){try{return await Promise.any(order.slice(0,2).map(h=>ovpOne(h,q,ms)))}catch(e){(e.errors||[e]).forEach(x=>OVP_DIAG.push(x.message))}order=order.slice(2)}
  for(const h of order){try{return await ovpOne(h,q,ms)}catch(e){OVP_DIAG.push(e.message)}}
  throw new Error(OVP_DIAG.join(' · ')||'Overpass')}
// ---- Nhận diện môi trường bằng OpenStreetMap (Overpass) ----
async function fetchHabitat(){
  const L=S.loc;if(!L)return;const key=L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const c=(store.get('osmhab')||{})[key];if(c){S.osm=c;renderFishHere();return}
  S.osm={status:'loading'};
  const q=`[out:json][timeout:20];(nwr(around:600,${L.lat},${L.lon})["leisure"="fishing"];nwr(around:500,${L.lat},${L.lon})["name"~"[Hh]ồ câu|[Cc]âu cá|[Cc]âu [Cc]á"];nwr(around:400,${L.lat},${L.lon})["natural"="water"];nwr(around:400,${L.lat},${L.lon})["waterway"~"^(river|canal|stream|ditch|drain)$"];nwr(around:600,${L.lat},${L.lon})["landuse"="aquaculture"];nwr(around:1500,${L.lat},${L.lon})["wetland"="mangrove"];nwr(around:1500,${L.lat},${L.lon})["natural"~"^(beach|bare_rock|cliff)$"];way(around:4000,${L.lat},${L.lon})["natural"="coastline"];);out tags center 80;`;
  try{const j=await overpass(q);
    const els=j.elements||[];const has=f=>els.find(e=>f(e.tags||{}));let hab=null,why='',name='';
    const fishing=has(t=>t.leisure==='fishing'||/hồ câu|câu cá/i.test(t.name||''));
    const mangrove=has(t=>t.wetland==='mangrove');const coast=has(t=>t.natural==='coastline');
    const beach=has(t=>t.natural==='beach'),rock=has(t=>t.natural==='bare_rock'||t.natural==='cliff');
    const river=has(t=>t.waterway==='river'||t.water==='river'),canal=has(t=>/canal|ditch|drain|stream/.test(t.waterway||'')||t.water==='canal');
    const lake=has(t=>t.water==='reservoir'||t.water==='lake'||t.landuse==='reservoir'),pond=has(t=>t.water==='pond'||t.water==='fishpond'||t.landuse==='aquaculture');
    if(fishing){hab='hocau';name=fishing.tags.name||'';why=`OSM ghi nhận điểm câu cá${name?` "${name}"`:''} trong 600 m`}
    else if(mangrove){hab=coast?'rnm':'rnm';why='Có rừng ngập mặn trong 1,5 km'}
    else if(coast&&rock){hab='ghenh';why='Bờ biển có ghềnh đá/vách đá gần đây'}
    else if(coast&&river){hab='cuasong';why='Gần bờ biển và có sông chảy ra'}
    else if(coast){hab=beach?'baicat':'baicat';why='Cách bờ biển dưới 4 km'}
    else if(lake){hab='hochua';name=lake.tags.name||'';why=`Hồ${name?` "${name}"`:''} trong 400 m`}
    else if(river){hab='song';name=river.tags.name||'';why=`Sông${name?` "${name}"`:''} trong 400 m`}
    else if(pond){hab='ao';why='Ao/hồ nhỏ/khu nuôi thuỷ sản trong 400–600 m'}
    else if(canal){hab='kenh';name=canal.tags.name||'';why=`Kênh rạch${name?` "${name}"`:''} trong 400 m`}
    S.osm={status:'ok',hab,why,name};const all=store.get('osmhab')||{};all[key]=S.osm;store.set('osmhab',all);
  }catch(e){S.osm={status:'err'}}
  renderFishHere();
}
function habKey(){return 'hab:'+placeKey()}
function effWater(){return S.coastal===false?'ngot':S.water}
function currentHab(){const u=(store.get('habpick')||{})[habKey()];if(u)return{hab:u,src:'user'};if(S.osm&&S.osm.hab&&!(S.coastal===false&&HABS[S.osm.hab].w!=='ngot'))return{hab:S.osm.hab,src:'osm'};return{hab:null,src:null}}

// ---- iNaturalist: ảnh cộng đồng gần đây ----
async function fetchINat(){
  const L=S.loc;if(!L)return;const key=S.water+'|'+L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const c=(store.get('inat')||{})[key];if(c&&Date.now()-c.at<3*DAY){S.inat=c;renderFishHere();return}
  S.inat={status:'loading'};
  try{const go=async rad=>{const u=`https://api.inaturalist.org/v1/observations/species_counts?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii${S.water!=='ngot'?',Mollusca':''}&verifiable=true&locale=vi&per_page=200`;const j=await getJSON(u,15000);return j.results||[]};
    let rad=5,res=await go(5);if(res.length<5){rad=12;res=await go(12)}
    const matched={},others=[];
    for(const r of res){const t=r.taxon||{};const k=speciesFor(t.name);
      if(k){matched[k]=(matched[k]||0)+r.count}
      else if(t.iconic_taxon_name==='Actinopterygii'||/Sepi|Loligin|Teuth/i.test(t.name||''))others.push({n:t.name,v:t.preferred_common_name||'',c:r.count,img:t.default_photo&&t.default_photo.square_url,att:t.default_photo&&t.default_photo.attribution,id:t.id})}
    S.inat={status:'ok',at:Date.now(),rad,matched,others:others.slice(0,12),url:`https://www.inaturalist.org/observations?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii&subview=grid`};
    const all=store.get('inat')||{};all[key]=S.inat;store.set('inat',all);
  }catch(e){S.inat={status:'err'}}
  renderFishHere();
}
(function(){const f=fetchGBIF;fetchGBIF=function(){S.osm=null;S.inat=null;fetchHabitat();fetchINat();return f()}})();

// ---- Chấm điểm & hiển thị ----
function evidence(){
  const ev={};const add=(k,pts,tag,u,last,old)=>{if(!FISH[k])return;const e=ev[k]||(ev[k]={s:0,t:[],last:0,oldY:0});e.s+=pts;e.t.push(tag);if(u)e.u=1;if(last&&last>e.last)e.last=last;if(old&&old>e.oldY)e.oldY=old};
  const yr=s=>{const m=(s.src||'').match(/\((\d{4})\)/);return m?+m[1]:0};
  const H=currentHab().hab;const lat=S.loc.lat;
  myPlaceFish().forEach(k=>add(k,100,'🎣 Bạn đã đánh dấu',1));
  const pond=H==='hocau';// hồ câu: cá do chủ hồ thả – dữ liệu cá tự nhiên quanh đó ít liên quan
  const fr=S.inatFresh&&S.inatFresh.status==='ok'?S.inatFresh.sp:null;
  if(fr)Object.entries(fr).forEach(([k,v])=>add(k,pond?15:60,`📷 ${v.n} ảnh iNaturalist ≤ 6 tháng (${S.inatFresh.rad} km)`,0,v.last));
  else{const sh=typeof snapHere==='function'&&snapHere(S.loc.lat,S.loc.lon);if(sh)Object.entries(sh.p.sp||{}).forEach(([k,v])=>{const t=Date.parse(v.last);if(isFresh(t))add(k,pond?15:50,`📷 ${v.n} ghi nhận ≤ 6 tháng (${sh.p.n}, ảnh chụp ${fmtD(Date.parse(FRESH.snap.updated))})`,0,t)})}
  if(S.inat&&S.inat.status==='ok')Object.entries(S.inat.matched).forEach(([k,n])=>{if(fr&&fr[k])return;add(k,pond?5:20,`📷 ${n} ảnh iNaturalist cũ hơn 6 tháng`,0,0,1)});
  surveysHere().filter(s=>!H||(s.habs||[]).includes(H)).forEach(s=>s.sp.forEach(k=>add(k,40,`🔬 Khảo sát ${s.n}${yr(s)?' ('+yr(s)+')':''}`,0,0,yr(s)||1)));
  if(S.gbif&&S.gbif.status==='ok')Object.entries(S.gbif.matched).forEach(([k,n])=>{const y=(S.gbif.ylast||{})[k];add(k,pond?5:25,`🌐 ${n} bản ghi GBIF/OBIS${y?' (mới nhất '+y+')':''}`,0,0,y||1)});
  if(typeof srcEvidence==='function')srcEvidence(add,pond);
  if(typeof cdEvidence==='function')cdEvidence(add,S.loc.lat,S.loc.lon,5,pond,S.loc.name);
  const sp=nearestSpot(S.loc.lat,S.loc.lon);if(sp&&sp.d<5)(typeof cdOwnSp==='function'?cdOwnSp(sp.s):sp.s[5]).forEach(k=>add(k,15,`📍 Điểm câu ${sp.s[0]} (tổng hợp, không ghi ngày)`,0,0,1));
  if(pond)STOCKED.forEach((k,i)=>add(k,i<4?85:60,'🎣 Thường được thả ở hồ câu dịch vụ'));
  // môi trường: cộng nhẹ cho loài hợp, loại loài không hợp (trừ khi bạn đã câu được)
  for(const k in FISH){const hs=(HAB[k]||'').split(' ');const reg=REGION[k];const regOk=!reg||(reg==='N'?lat>=15.5:lat<16.5);
    const okW=FISH[k].w.includes(effWater());const okH=H?hs.includes(H):okW;
    if(ev[k]&&ev[k].u)continue;
    if(!okH||!okW){delete ev[k];continue}
    if(k==='hoivan'&&H!=='hocau'&&H!=='suoi'){delete ev[k];continue}
    if(!regOk){if(ev[k])ev[k].s-=20;continue}
    if(H&&!ev[k])add(k,8,`${HABS[H].ic} Hợp môi trường ${HABS[H].n.toLowerCase()}`);
    else if(H&&ev[k])ev[k].s+=8;}
  if(typeof fuseEvidence==='function')fuseEvidence(ev);
  for(const k in ev)ev[k].fresh=isFresh(ev[k].last);
  return Object.entries(ev).filter(([,e])=>e.s>0).sort((a,b)=>(b[1].u||0)-(a[1].u||0)||(b[1].fresh-a[1].fresh)||b[1].s-a[1].s);
}
const CONF=e=>e.u?['Chắc chắn','#4FE3C1']:e.fresh&&e.s>=90?['Rất có thể','#7CC8FF']:e.s>=45?(e.fresh?['Có thể','#FFC36B']:['Có thể · dữ liệu cũ','#C9A86B']):e.t.some(t=>!/Hợp môi trường/.test(t))?['Ít bằng chứng','#8C97B2']:['Hợp môi trường','#8C97B2'];
function renderFishHere(){
  const el=$('fishHere');if(!el||!S.loc)return;const {hab:H,src}=currentHab();
  const loading=[S.osm,S.inat,S.inatFresh,S.gbif].some(x=>x&&x.status==='loading');
  let h=`<div class="card"><h3>Ở đây có cá gì? <span class="tag">${loading?'đang phân tích…':esc(S.loc.name)}</span></h3>`;
  // môi trường
  h+=`<div style="font-size:13px;color:var(--mute)">Bạn đang câu ở đâu? ${src==='osm'?`<span style="color:var(--text)">Tự nhận diện: ${esc(S.osm.why)}</span>`:src==='user'?'<span style="color:var(--text)">Theo lựa chọn của bạn</span>':S.osm&&S.osm.status==='loading'?'đang dò bản đồ…':'chưa xác định – hãy chọn'}</div>
  <div class="chips" style="margin-top:8px">${Object.entries(HABS).filter(([,v])=>v.w===effWater()).map(([k,v])=>`<button class="chip sm ${H===k?'on':''}" data-hab="${k}">${v.ic} ${v.n}</button>`).join('')}</div>`;
  if(S.coastal===false&&S.water!=='ngot')h+=`<div class="tip warn" style="font-size:13px">📍 Vị trí này nằm <b>trong đất liền, không giáp biển</b> (mô hình biển không có dữ liệu ở đây) – nên chỉ hiện cá nước ngọt. Bạn đang chọn ${WATERS[S.water].name.toLowerCase()}: <a href="#" data-setwater="ngot">chuyển sang nước ngọt</a> để dự báo đúng loài.</div>`;
  const osmW=S.osm&&S.osm.hab&&HABS[S.osm.hab].w;
  if(osmW&&osmW!==S.water&&src!=='user'&&S.coastal!==false)h+=`<div class="tip warn" style="font-size:13px">Vị trí này có vẻ là <b>${WATERS[osmW].name.toLowerCase()}</b> (${esc(S.osm.why)}) nhưng bạn đang chọn ${WATERS[S.water].name.toLowerCase()}. <a href="#" data-setwater="${osmW}">Chuyển sang ${WATERS[osmW].name.toLowerCase()}</a></div>`;
  if(H&&HABS[H].d)h+=`<div class="tip sun" style="font-size:13px">${HABS[H].d}</div>`;
  // danh sách
  const list=evidence();
  if(list.length){const nf=list.filter(([,e])=>e.fresh).length;h+=`<div class="freshsum"><b>${nf}</b> loài có ghi nhận trong 6 tháng qua · ${list.length-nf} loài chỉ có dữ liệu cũ${snapNote()}</div>`}
  if(!list.length)h+=`<div class="hint">Chưa đủ dữ liệu – chọn loại nơi câu ở trên, hoặc đánh dấu loài bạn câu được.</div>`;
  else{h+=`<div class="list" style="margin-top:12px">${list.slice(0,14).map(([k,e])=>{const [cl,cc]=CONF(e);
    return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card2)">${fishArt(k,64)}<div style="min-width:0;flex:1"><div class="row" style="justify-content:space-between"><b style="font-size:15px">${FISH[k].n}</b><span style="font-size:12px;font-weight:800;color:${cc};white-space:nowrap">${cl}</span></div><div style="font-size:11.5px;color:var(--mute);margin-top:3px;line-height:1.5">${[...new Set(e.t)].slice(0,3).map(esc).join(' · ')}</div>${freshLine(e)}</div></div>`}).join('')}</div>`;
    if(list.length>14)h+=`<div class="hint">+${list.length-14} loài khác ít bằng chứng hơn.</div>`}
  if(typeof stockCard==='function')h+=stockCard();
  h+=`<button class="btn ghost sm" data-editplace="1" style="margin-top:12px">✏️ ${myPlaceFish().length?'Sửa':'Đánh dấu'} loài bạn câu được ở đây</button>`;
  // iNat khác
  if(S.inat&&S.inat.status==='ok'&&S.inat.others.length)h+=`<details style="margin-top:12px"><summary style="font-size:13px;font-weight:700;cursor:pointer">Loài khác người dân chụp được gần đây (${S.inat.others.length})</summary><div class="list" style="margin-top:8px">${S.inat.others.map(o=>`<a class="item" style="padding:8px;text-decoration:none;color:inherit;align-items:center" href="https://www.inaturalist.org/taxa/${o.id}" target="_blank" rel="noopener">${o.img?`<img src="${o.img}" alt="" style="width:48px;height:48px;border-radius:10px;object-fit:cover;flex:none" referrerpolicy="no-referrer">`:''}<div style="min-width:0"><b style="font-size:13.5px">${esc(o.v||o.n)}</b><small><i>${esc(o.n)}</i> · ${o.c} ảnh</small></div></a>`).join('')}</div></details>`;
  // nguồn
  const src2=[];
  src2.push('🎣 <b>Bạn</b>: loài bạn đã đánh dấu ở đây (ưu tiên cao nhất)');
  if(S.inatFresh&&S.inatFresh.status==='ok')src2.push(`📷 <a href="${S.inatFresh.url}" target="_blank" rel="noopener">iNaturalist 6 tháng gần nhất</a>: ${S.inatFresh.total} lượt quan sát cá trong ${S.inatFresh.rad} km (tính từ ${fmtD(freshCut())})`);
  if(S.inat&&S.inat.status==='ok')src2.push(`📷 <a href="${S.inat.url}" target="_blank" rel="noopener">iNaturalist</a>: ảnh người dân/người câu chụp & cộng đồng định danh trong ${S.inat.rad} km`);
  if(surveysHere().length)src2.push(...surveysHere().filter(s=>!currentHab().hab||(s.habs||[]).includes(currentHab().hab)).map(s=>`🔬 <a href="${s.url}" target="_blank" rel="noopener">${esc(s.src)}</a>`));
  if(S.gbif&&S.gbif.status==='ok')src2.push(`🌐 <a href="${S.gbif.url}" target="_blank" rel="noopener">GBIF</a>${S.gbif.obis?' + OBIS':''}: mẫu bảo tàng & khảo sát quốc tế`);
  if(typeof cdNear==='function'){const m=cdNear(S.loc.lat,S.loc.lon,5,S.loc.name),n=Object.values(m).reduce((a,e)=>a+e.n,0);if(n)src2.push(`🐠 <b>Pha bắt</b>: ${n} pha bắt có ngày giờ trong 5 km, ${Object.values(m).reduce((a,e)=>a+e.nf,0)} pha trong 6 tháng qua (dữ liệu câu cá cộng đồng)`)}
  if(typeof basinsAt==='function'){const bs=basinsAt(S.loc.lat,S.loc.lon);if(bs.length)src2.push(`📚 <a href="${XSRC.basins.url}" target="_blank" rel="noopener">Lưu vực ${bs.map(b=>esc(b.n)).join(', ')}</a>: ${esc(XSRC.basins.source)} – CC0, dữ liệu cũ (cấp lưu vực)`)}
  if(typeof stockNear==='function'&&stockNear(S.loc.lat,S.loc.lon).length)src2.push('🐟 Thả giống: tin báo chí về thả cá tái tạo nguồn lợi trong 15–20 km, 2 năm (tự động đọc RSS hằng ngày)');
  src2.push('✔ Gộp nguồn: mỗi nhóm nguồn độc lập cùng xác nhận một loài được cộng điểm');
  src2.push('🗺️ Môi trường: <a href="https://www.openstreetmap.org/#map=16/'+S.loc.lat+'/'+S.loc.lon+'" target="_blank" rel="noopener">OpenStreetMap</a> + đặc điểm sống của loài (FishBase, Con Nước tổng hợp)');
  h+=`<details style="margin-top:12px"><summary style="font-size:12.5px;color:var(--mute);cursor:pointer">Cách xác định & nguồn dữ liệu</summary><div class="hint" style="line-height:1.6">Mức độ: <b style="color:#4FE3C1">Chắc chắn</b> = bạn đã câu/đánh dấu · <b style="color:#7CC8FF">Rất có thể</b> = nhiều nguồn cùng xác nhận (ảnh gần đây, khảo sát, hồ câu thả) + hợp môi trường · <b style="color:#FFC36B">Có thể</b> = có ghi nhận trong vùng · <b>Hợp môi trường</b> = chỉ suy từ loại nơi câu. Loài không hợp môi trường (vd: mực ở ao) bị loại.<br>${src2.join('<br>')}</div></details>`;
  el.innerHTML=h+'</div>';
}
document.addEventListener('click',e=>{
  const hb=e.target.closest('[data-hab]');if(hb){const m=store.get('habpick')||{};const k=habKey();m[k]=m[k]===hb.dataset.hab?null:hb.dataset.hab;if(!m[k])delete m[k];store.set('habpick',m);renderFishHere();return}
  const sw=e.target.closest('[data-setwater]');if(sw){e.preventDefault();S.water=sw.dataset.setwater;S.fish=S.fish.filter(k=>FISH[k].w.includes(S.water));saveSel();renderSetup();setLoc(S.loc)}
});

function freshLine(e){const fz=typeof fuseNote==='function'?fuseNote(e):'';if(e.fresh)return`<div style="font-size:11.5px;margin-top:2px;color:var(--teal)">🕒 Ghi nhận gần nhất ${fmtD(e.last)}${fz}</div>`;
  return`<div style="font-size:11.5px;margin-top:2px;color:#C9A86B">🕒 Chưa có ghi nhận trong 6 tháng${e.oldY>1?` · nguồn gần nhất năm ${e.oldY}`:''}${e.last?` · lần cuối ${fmtD(e.last)}`:''}${fz}</div>`}
function snapNote(){const a=typeof snapAge==='function'?snapAge():null;if(a==null)return'';
  return a>FRESH_DAYS*DAY?` · <span style="color:var(--coral)">ảnh chụp dữ liệu quá 6 tháng – cần cập nhật</span>`:` · ảnh chụp tuần cập nhật ${fmtD(Date.parse(FRESH.snap.updated))}`}
