// ================= ẢNH THẬT =================
// Nguồn chính: FPHOTO (src/fishphotos.js, sinh bằng tools/photo_build.js) – ảnh iNaturalist giấy phép Creative Commons, link ảnh tĩnh,
// không phải gọi API lúc chạy (Wikimedia hay trả 429 và từ chối ảnh thu nhỏ khác kích thước chuẩn).
// Dự phòng: Wikipedia (tiếng Anh) theo PHOTO_Q – thử lần lượt.
const PHOTO_Q={
  bangchai:['Halichoeres','Wrasse'],sonda:['Sargocentron','Squirrelfish'],lich:['Gymnothorax','Moray_eel'],moi:['Synodus_variegatus','Lizardfish'],chimdoi:['Platax_teira','Platax'],
  loc:['Channa_striata'],bong:['Channa_micropeltes'],rophi:['Nile_tilapia'],chep:['Common_carp'],tram:['Grass_carp'],me:['Silver_carp','Bighead_carp'],
  thatlat:['Notopterus_notopterus','Chitala_ornata'],tre:['Clarias_batrachus','Clarias_macrocephalus'],rodong:['Climbing_perch','Anabas_testudineus'],diec:['Carassius_auratus','Crucian_carp'],
  lang:['Hemibagrus_nemurus','Hemibagrus_wyckioides','Mystus_wolffii'],chien:['Bagarius_yarrelli','Bagarius_bagarius'],tra:['Iridescent_shark','Pangasius_bocourti'],bongtuong:['Marble_goby','Oxyeleotris_marmorata'],
  tramden:['Black_carp'],troi:['Cirrhinus_cirrhosus','Labeo_rohita'],chay:['Squaliobarbus_curriculus'],muong:['Hemiculter_leucisculus'],ngao:['Chanodichthys_erythropterus','Culter_alburnus'],
  sacran:['Snakeskin_gourami'],tren:['Ompok_bimaculatus','Kryptopterus_bicirrhis'],leo:['Wallago_attu'],linh:['Henicorhynchus_siamensis','Henicorhynchus'],he:['Tinfoil_barb','Barbonymus_schwanenfeldii'],
  mevinh:['Barbonymus_gonionotus','Silver_barb'],chach:['Mastacembelus_armatus','Macrognathus_siamensis'],luon:['Asian_swamp_eel','Monopterus_albus'],dieuhong:['Red_tilapia','Oreochromis_mossambicus'],
  chimtrang:['Piaractus_brachypomus'],nganh:['Cranoglanis_bouderius','Cranoglanis'],bongcat:['Glossogobius_giuris','Glossogobius_aureus'],taituong:['Giant_gourami'],hoivan:['Rainbow_trout'],
  tomcang:['Macrobrachium_rosenbergii'],chinh:['Anguilla_marmorata','Anguilla_bicolor'],
  chem:['Barramundi'],doi:['Flathead_grey_mullet','Mugil_cephalus'],dia:['Siganus_guttatus','Siganus_fuscescens'],keo:['Pseudapocryptes_elongatus','Pseudapocryptes'],
  hong_lo:['Mangrove_red_snapper','Lutjanus_argentimaculatus'],cang:['Terapon_jarbua'],du:['Johnius_belangerii','Nibea_albiflora'],mangsua:['Milkfish'],nau:['Spotted_scat'],
  dua:['Pangasius_krempfi','Pangasius_polyuranodon'],ngat:['Plotosus_canius','Plotosus_lineatus'],uc:['Arius_maculatus','Arius_arius'],chet:['Eleutheronema_tetradactylum','Fourfinger_threadfin'],
  liet:['Leiognathus_equula','Leiognathus_equulus'],mom:['Gerres_filamentosus','Gerres_oyena'],trap:['Acanthopagrus_latus','Acanthopagrus_berda'],
  mu:['Orange-spotted_grouper','Epinephelus_coioides'],hong:['Lutjanus_erythropterus','Lutjanus_malabaricus'],thu:['Narrow-barred_Spanish_mackerel'],ngu:['Mackerel_tuna','Euthynnus_affinis'],
  be:['Giant_trevally'],nhong:['Great_barracuda','Sphyraena_obtusata'],song:['Decapterus_macrosoma','Decapterus_maruadsi','Selar_crumenophthalmus'],muc:['Uroteuthis_duvaucelii','Loliginidae'],
  bop:['Cobia'],cam:['Greater_amberjack'],thungang:['Wahoo'],co:['Indo-Pacific_sailfish','Sailfish'],nucheo:['Mahi-mahi'],khe:['Golden_trevally'],he_bien:['Lethrinus_nebulosus','Spangled_emperor'],
  phen:['Upeneus_sulphureus','Parupeneus_indicus'],dong:['Nemipterus_japonicus','Nemipterus_virgatus'],trac:['Priacanthus_macracanthus','Priacanthus_tayenus'],bo:['Abalistes_stellatus','Balistidae'],
  chim:['Silver_pomfret','Pampus_argenteus'],ho:['Largehead_hairtail'],kem:['Plectorhinchus_lineatus','Plectorhinchus_gibbosus'],mo:['Scarus_ghobban','Blue-barred_parrotfish'],
  chivang:['Yellowstripe_scad','Selaroides_leptolepis'],sao:['Pomadasys_argenteus','Pomadasys_kaakan'],mucla:['Bigfin_reef_squid'],mucong:['Uroteuthis_duvaucelii','Uroteuthis_chinensis']
};
const PH={mem:{},pending:{}};
const strip=h=>{try{return(new DOMParser().parseFromString(h||'','text/html').body.textContent||'').trim().replace(/\s+/g,' ')}catch(e){return''}};
// Wikimedia giới hạn tần suất (429): gọi tối đa 3 yêu cầu cùng lúc, thử lại 2 lần khi 429/5xx.
try{localStorage.removeItem('connuoc_photos');localStorage.removeItem('connuoc_photos2')}catch(e){} // bản cũ có thể nhớ link ảnh 800px bị Wikimedia từ chối // bộ nhớ ảnh cũ (bản lỗi ?utm_ nhớ nhầm "không có ảnh")
const PQ={n:0,q:[]};
function pslot(fn){return new Promise((res,rej)=>{const go=()=>{PQ.n++;fn().then(res,rej).finally(()=>{PQ.n--;const nx=PQ.q.shift();if(nx)nx()})};PQ.n<3?go():PQ.q.push(go)})}
const pwait=ms=>new Promise(r=>setTimeout(r,ms));
async function wfetch(u){for(let i=0;;i++){const r=await pslot(()=>fetch(u));if((r.status===429||r.status>=500)&&i<2){await pwait(1500*(i+1)*(i+1));continue}return r}}
// Tên file Commons từ URL ảnh (bỏ ?utm_… và tiền tố 330px-), nhận cả upload. lẫn thumb.wikimedia.org
function commonsFile(src){try{const u=new URL(src);if(!/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)||!u.pathname.startsWith('/wikipedia/commons/'))return null;return decodeURIComponent(u.pathname.split('/').pop()).replace(/^\d+px-/,'')}catch(e){return null}}
async function loadPhoto(k){
  if(PH.mem[k]!==undefined)return PH.mem[k];
  const fp=typeof FPHOTO!=='undefined'&&FPHOTO[k];
  if(fp){const lic=fp[2]==='cc0'?'CC0':'CC '+fp[2].slice(3).toUpperCase();
    return PH.mem[k]={thumb:fp[0],page:'https://www.inaturalist.org/taxa/'+fp[3],artist:fp[1],license:lic,lurl:fp[2]==='cc0'?'https://creativecommons.org/publicdomain/zero/1.0/':`https://creativecommons.org/licenses/${fp[2].replace(/^cc-/,'')}/4.0/`,src:'iNaturalist'}}
  if(PH.pending[k])return PH.pending[k];
  const c=(store.get('photos3')||{})[k];if(c&&Date.now()-c.at<(c.v?30:7)*DAY){PH.mem[k]=c.v;return c.v}
  PH.pending[k]=(async()=>{let v=null,transient=false;
    for(const t of (PHOTO_Q[k]||[])){
      try{const r=await wfetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t)}`);if(!r.ok){if(r.status!==404)transient=true;continue}const j=await r.json();
        const src=(j.originalimage&&j.originalimage.source)||(j.thumbnail&&j.thumbnail.source)||'';
        const file=commonsFile(src);if(!file)continue; // chỉ ảnh trên Commons (giấy phép tự do)
        const qr=await wfetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&titles=${encodeURIComponent('File:'+file)}`);if(!qr.ok){transient=true;continue}
        const q=await qr.json();const pg=Object.values(q.query.pages)[0];const ii=pg.imageinfo&&pg.imageinfo[0];if(!ii)continue;const m=ii.extmetadata||{};
        const lic=(m.LicenseShortName&&m.LicenseShortName.value)||'';if(!/CC|Public domain|PD|GFDL|^Attribution$/i.test(lic))continue; // Attribution = tự do, chỉ cần ghi tên tác giả
        v={thumb:(j.thumbnail&&j.thumbnail.source)||src,src:'Wikimedia Commons',page:ii.descriptionurl,artist:strip(m.Artist&&m.Artist.value)||'Không rõ',license:lic,lurl:m.LicenseUrl&&m.LicenseUrl.value||'',wiki:'https://en.wikipedia.org/wiki/'+t};break;
      }catch(e){transient=true}
    }
    delete PH.pending[k];
    // Lỗi mạng/429 thì không nhớ "không có ảnh" – lần sau thử lại.
    if(v||!transient){PH.mem[k]=v;const all=store.get('photos3')||{};all[k]={at:Date.now(),v};store.set('photos3',all)}
    return v})();
  return PH.pending[k];
}
function fishArt(k,w=120){return`<span class="pimg" data-pimg="${k}" style="width:${w}px;height:${Math.round(w*0.62)}px"></span>`}
function photoCredit(k){return`<div class="pcredit" data-pcredit="${k}"></div>`}
async function hydratePhotos(root){
  for(const el of (root||document).querySelectorAll('.pimg:not([data-done])')){el.dataset.done='1';const k=el.dataset.pimg;
    loadPhoto(k).then(v=>{if(v){el.innerHTML=`<img src="${v.thumb}" alt="Ảnh ${esc(FISH[k]?FISH[k].n:'')}" loading="lazy" referrerpolicy="no-referrer">`;el.classList.add('ok');el.firstChild.onerror=()=>{el.classList.remove('ok');el.innerHTML='<span class="pfb">🐟</span>'}}else if(el.parentElement&&el.parentElement.classList.contains('ph'))el.outerHTML='🐟';else el.remove()})}
  for(const el of (root||document).querySelectorAll('.pcredit:not([data-done])')){el.dataset.done='1';const k=el.dataset.pcredit;
    loadPhoto(k).then(v=>{el.innerHTML=v?`Ảnh: ${esc(v.artist)} · <a href="${v.lurl||v.page}" target="_blank" rel="noopener">${esc(v.license)}</a> · <a href="${v.page}" target="_blank" rel="noopener">${v.src||'Wikimedia Commons'}</a>`:''})}
}
(function(){let q=false;const run=()=>{q=false;hydratePhotos(document)};new MutationObserver(()=>{if(!q){q=true;requestAnimationFrame(run)}}).observe(document.documentElement,{childList:true,subtree:true})})();
