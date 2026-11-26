// Sinh refdata/fishphotos.js: mỗi loài của app → 1 ảnh iNaturalist (giấy phép Creative Commons, link ảnh tĩnh).
// Chạy: node tools/photo_build.js        (giữ ảnh đã có; thêm --all để tra lại toàn bộ)
// Tên tra: PHOTO_SCI (ghi đè) → các tên khoa học trong SCI của loài (loài trước, rồi chi/họ).
const fs=require('fs'),path=require('path'),{execSync}=require('child_process');
const OUT=path.join(__dirname,'../refdata/fishphotos.js');   // xong thì chạy tools/ref_build.js để đẩy lên CSDL
const app=JSON.parse(execSync('node '+path.join(__dirname,'fishkeys.js')));
// ảnh đẹp/đúng loài hơn tên đầu tiên trong SCI
const PHOTO_SCI={me:['Hypophthalmichthys molitrix'],tre:['Clarias batrachus'],lang:['Hemibagrus wyckioides','Hemibagrus nemurus'],chien:['Bagarius yarrelli'],doi:['Mugil cephalus'],
  dia:['Siganus guttatus'],du:['Johnius belangerii'],mu:['Epinephelus coioides'],hong:['Lutjanus erythropterus'],ngu:['Euthynnus affinis'],nhong:['Sphyraena barracuda'],song:['Decapterus macrosoma'],
  muc:['Uroteuthis duvaucelii'],bangchai:['Halichoeres hortulanus'],sonda:['Sargocentron rubrum'],lich:['Gymnothorax javanicus'],moi:['Synodus variegatus'],chimdoi:['Platax teira'],troi:['Cirrhinus cirrhosus'],
  ngao:['Chanodichthys erythropterus'],linh:['Henicorhynchus siamensis'],chach:['Mastacembelus armatus'],uc:['Arius maculatus'],chet:['Eleutheronema tetradactylum'],liet:['Leiognathus equula'],
  mom:['Gerres filamentosus'],trap:['Acanthopagrus latus'],be:['Caranx ignobilis'],bo:['Abalistes stellatus'],mo:['Scarus ghobban'],kem:['Plectorhinchus gibbosus'],sao:['Pomadasys argenteus'],
  phen:['Upeneus sulphureus'],dong:['Nemipterus japonicus'],trac:['Priacanthus macracanthus'],ho:['Trichiurus lepturus'],chim:['Pampus argenteus'],khe:['Gnathanodon speciosus'],he_bien:['Lethrinus nebulosus'],
  cam:['Seriola dumerili'],co:['Istiophorus platypterus'],ngat:['Plotosus canius'],dua:['Pangasius krempfi'],tren:['Ompok bimaculatus'],bongcat:['Glossogobius giuris'],chinh:['Anguilla marmorata'],
  thatlat:['Chitala ornata'],danh:['Puntioplites proctozysron','Puntioplites falcifer','Puntioplites waandersi'],caho:['Datnioides pulcher','Datnioides undecimradiatus','Datnioides microlepis','Datnioides polota'],coc:['Cyclocheilichthys enoplos'],hoangde:['Cichla ocellaris','Cichla temensis'],laukinh:['Pterygoplichthys disjunctivus','Pterygoplichthys pardalis'],muonghoa:['Opsariichthys bidens'],ngua:['Hampala macrolepidota'],romo:['Siniperca chuatsi'],chaydat:['Spinibarbus denticulatus','Spinibarbus caldwelli'],chot:['Tachysurus fulvidraco','Pseudomystus siamensis'],longtong:['Rasbora tornieri','Luciosoma bleekeri'],mehoi:['Osteochilus melanopleurus','Osteochilus vittatus'],ven:['Megalobrama terminalis','Abramis brama'],son:['Parambassis wolffii','Parambassis ranga','Parambassis siamensis'],heo:['Botia modesta','Yasuhikotakia modesta'],nguaxam:['Tor tambroides','Neolissochilus stracheyi'],tam:['Acipenser baerii'],duc:['Sillago sihama'],maoech:['Allenbatrachus grunniens'],nhoi:['Tylosurus crocodilus'],map:['Carcharhinus sorrah','Chiloscyllium punctatum'],duoi:['Hemitrygon akajei','Neotrygon kuhlii'],mangro:['Toxotes chatareus','Toxotes jaculatrix'],noc:['Takifugu oblongus','Lagocephalus lunaris'],lac:['Muraenesox cinereus','Congresox talabonoides'],chimvang:['Trachinotus blochii'],bexuoc:['Scomberoides commersonnianus'],thoiloi:['Periophthalmodon schlosseri'],trich:['Sardinella gibbosa','Sardinella fimbriata'],thonbon:['Psettodes erumei','Cynoglossus'],tra:['Pangasianodon hypophthalmus'],mucla:['Sepioteuthis lessoniana'],mucong:['Uroteuthis duvaucelii'],chivang:['Selaroides leptolepis'],
  ...(()=>{try{return require('./photo_sci.json')}catch(e){return{}}})()};
const OK=new Set(['cc0','cc-by','cc-by-sa','cc-by-nc','cc-by-nc-sa','cc-by-nd','cc-by-nc-nd']);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function taxon(name){for(let i=0;i<4;i++){const r=await fetch('https://api.inaturalist.org/v1/taxa?per_page=10&is_active=true&q='+encodeURIComponent(name));
  if(r.status===429){await sleep(5000*(i+1));continue}if(!r.ok)return null;const j=await r.json();
  const t=(j.results||[]).find(x=>x.name.toLowerCase()===name.toLowerCase());if(!t)return null;
  let p=t.default_photo;if(!p||!OK.has(p.license_code)){const r2=await fetch('https://api.inaturalist.org/v1/taxa/'+t.id);const j2=await r2.json();
    p=((j2.results[0]||{}).taxon_photos||[]).map(x=>x.photo).find(x=>OK.has(x.license_code));}
  return p?[p.medium_url,p.attribution,p.license_code,t.id,t.name]:null}return null}
(async()=>{const all=process.argv.includes('--all');let old={};try{old=eval('('+fs.readFileSync(OUT,'utf8').match(/const FPHOTO=([\s\S]*);/)[1]+')')}catch(e){}
  const out={},miss=[];
  for(const k of Object.keys(app.FISH)){if(!all&&old[k]){out[k]=old[k];continue}
    const names=[...(PHOTO_SCI[k]||[]),...((app.SCI[k]||[])[2]||[])];let v=null;
    for(const n of names){v=await taxon(n.trim());await sleep(1100);if(v)break}
    if(v)out[k]=v;else miss.push(k+' ('+names.join(', ')+')');process.stdout.write(v?'.':'x')}
  fs.writeFileSync(OUT,'// Sinh tự động bằng tools/photo_build.js – ảnh iNaturalist (Creative Commons): [ảnh, ghi công, giấy phép, mã taxon, tên taxon]\nconst FPHOTO='+JSON.stringify(out,null,0).replace(/\],"/g,'],\n"')+';\n');
  console.log('\n'+Object.keys(out).length+' loài có ảnh; thiếu '+miss.length+(miss.length?':\n'+miss.join('\n'):''))})();
