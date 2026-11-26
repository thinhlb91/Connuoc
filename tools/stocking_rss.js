#!/usr/bin/env node
// Tin thả cá giống / tái tạo nguồn lợi thủy sản → data/stocking.json (GitHub Actions chạy hằng ngày).
// 1) Google News RSS (nhiều từ khoá, 180 ngày) → 2) giải mã link về bài gốc → 3) đọc thân bài
// 4) nhận dạng: ngày (pubDate), nơi thả (hồ/sông/đầm…), tỉnh, loài (tên trong app), số lượng
// 5) toạ độ: điểm câu/khảo sát trong app → bảng tay data/places_vn.json → Wikipedia tiếng Việt (cache data/geocache.json)
// 6) gộp với dữ liệu cũ (không trùng), giữ 2 năm. Chỉ lưu tiêu đề, link, nơi, loài, số lượng – không chép nội dung bài.
const fs=require('fs'),vm=require('vm'),path=require('path');
// TOPIC=onhiem: cùng quy trình cho tin cá chết / ô nhiễm kênh rạch → data/pollution.json
const TOPIC=process.env.TOPIC||'thaca';
const ROOT=path.join(__dirname,'..'),SRC=ROOT+'/src/',REFD=ROOT+'/refdata/',OUT=ROOT+(TOPIC==='onhiem'?'/data/pollution.json':'/data/stocking.json'),GEO=ROOT+'/data/geocache.json',PLACES=ROOT+'/data/places_vn.json';
const ctx={};vm.createContext(ctx);
vm.runInContext(['data.js','species2.js','vnsrc.js'].map(f=>fs.readFileSync(REFD+f,'utf8')).join('\n')+';this.SPOTS=SPOTS;this.SURVEYS=SURVEYS;this.FISH=FISH;',ctx);
const UA={'User-Agent':'Mozilla/5.0 (ConNuoc stocking-bot)'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(u,opt={},ms=20000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);try{return await fetch(u,{...opt,headers:{...UA,...(opt.headers||{})},signal:c.signal})}finally{clearTimeout(t)}}
const readJSON=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){return d}};
const norm=s=>s.normalize('NFC').toLowerCase();
const QUERIES=TOPIC==='onhiem'?['"cá chết" kênh','"cá chết hàng loạt"','"ô nhiễm" kênh rạch','"nước đen" kênh','"xả thải" sông','"cá chết" sông','"cá chết" hồ','"tảo nở hoa"','"chết hàng loạt" lồng bè','"cá nuôi" chết hàng loạt']:['"thả cá giống"','"tái tạo nguồn lợi thủy sản"','"thả cá" hồ thủy điện','"thả giống thủy sản"','"phóng sinh cá" hồ'];
// Tiêu đề phải nói việc THẢ cá/giống; loại hội thảo, rạn nhân tạo, nhuyễn thể…
const FISHDIE=/cá[^.,;:!?]{0,30}chết|chết (hàng loạt|bất thường|trắng|nổi)/i;   // "cá chết", "cá nuôi chết", "cá lồng bè chết", "tôm, cá nuôi chết hàng loạt"
// tin nước ngoài (cá chết ở Hàn Quốc, bãi biển Thái Lan…): tiêu đề nhắc nước khác → bỏ; thân bài nhắc nhiều mà không có tỉnh VN → bỏ (xem dưới)
// (không dùng "Mỹ", "Úc", "Nga": trùng Mỹ Đình, thẩm mỹ, Ngã ba…)
const FOREIGN=/Trung Quốc|Thái Lan|Hàn Quốc|Nhật Bản|Ấn Độ|Indonesia|Philippines|Malaysia|Australia|Hoa Kỳ|nước Mỹ|Brazil|châu Âu|Canada|Mexico/;
const RELEVANT=t=>TOPIC==='onhiem'?((FISHDIE.test(t)||/ô nhiễm|nước đen|xả thải|bốc mùi|tảo nở hoa|nước bẩn/i.test(t))&&/kênh|rạch|sông|hồ|ao|mương|suối|đầm|biển|vịnh|lồng bè|bè nuôi/i.test(t)&&!/không khí|bụi mịn|tiếng ồn|xét xử|tuyên án|bồi thường bảo hiểm/i.test(t)&&!FOREIGN.test(t)):/thả|phóng sinh/i.test(t)&&/cá|giống/i.test(t)&&!/hội thảo|rạn nhân tạo|khối rạn|ngao|nghêu|sò|hàu|tôm hùm|cá cảnh|koi|khuyến cáo|hiểm họa|hiểm hoạ|cảnh báo|không nên|không đặt mua/i.test(t);

// ---- loài: tên trong app → mẫu tìm (dài trước; tên 1 từ phải đi sau "cá ") ----
const PAT=[];{const base={};
  for(const [k,f] of Object.entries(ctx.FISH)){const n=norm(f.n);const alts=[n.replace(/\s*\(.*\)/,''),...((n.match(/\(([^)]+)\)/)||[])[1]||'').split(/[,/]/)].map(s=>s.trim().replace(/^cá\s+/,'')).filter(Boolean);
    for(const a of alts){PAT.push([a,k]);const w=a.split(' ')[0];(base[w]=base[w]||new Set()).add(k)}}
  for(const [w,ks] of Object.entries(base))if(ks.size===1&&!PAT.some(p=>p[0]===w))PAT.push([w,[...ks][0]]);
  PAT.sort((a,b)=>b[0].length-a[0].length)}
function speciesIn(text){let t=' '+norm(text)+' ';const out=new Set();
  for(const [p,k] of PAT){const re=new RegExp('(?:^|[^\\p{L}])(cá\\s+)?'+p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=[^\\p{L}])','gu');
    t=t.replace(re,(m,ca)=>{if(!ca&&!p.includes(' ')&&k!=='luon')return m;out.add(k);return ' '})}
  return[...out]}
// ---- nơi thả, tỉnh, số lượng ----
const PROV=['Hà Nội','Huế','Lai Châu','Điện Biên','Sơn La','Lạng Sơn','Quảng Ninh','Thanh Hóa','Nghệ An','Hà Tĩnh','Cao Bằng','Tuyên Quang','Lào Cai','Thái Nguyên','Phú Thọ','Bắc Ninh','Hưng Yên','Hải Phòng','Ninh Bình','Quảng Trị','Đà Nẵng','Quảng Ngãi','Gia Lai','Khánh Hòa','Lâm Đồng','Đắk Lắk','TP.HCM','Hồ Chí Minh','Đồng Nai','Tây Ninh','Cần Thơ','Vĩnh Long','Đồng Tháp','Cà Mau','An Giang'];
// "phá" chỉ nhận khi là tên phá thật (Tam Giang, Cầu Hai…) – "phá" đứng một mình thường là động từ (phá dỡ, khám phá, đột phá)
const WTYPE='hồ thủy điện|hồ chứa|lòng hồ|hồ điều hòa|hồ điều hoà|hồ|sông|đầm phá|đầm|phá(?=\\s+(?:Tam Giang|Cầu Hai|An Truyền|Thủy Tú|Hà Trung))|vịnh|vùng biển|kênh|kinh|rạch|mương|lạch|suối|cửa sông';
// tên: chữ hoa đầu (hoặc số ngay sau loại: kênh 28), tối đa 4 chữ; cho chữ số trong từ (hồ CV1)
const WRE=new RegExp(`(?:^|[^\\p{L}])(${WTYPE})\\s+((?:[A-ZĐ\\p{Lu}][\\p{L}\\d\\-]*|\\d+[\\p{L}\\d/]*)(?:\\s+[A-ZĐ\\p{Lu}][\\p{L}\\d\\-]*){0,3})`,'gu');
// chữ đầu tên không phải tên riêng (Hồ Chí Minh, Công viên, Nhà máy, Báo Tin tức, TPHCM, Video…)
const NOT_NAME=/^(Chí|Công|Nhà|Báo|Thủy|Thuỷ|Điều|Chứa|TP|Tp|TPHCM|HCM|Video|Clip|Ảnh|Xem|Tin|Hotline|Trang|Bài|Click|Facebook|Zalo)$/u;
// chữ thừa ở cuối (menu, chú thích ảnh, địa danh hành chính)
const TAIL=/\s+(Tỉnh|Thành|Huyện|Xã|Phường|Quận|Tại|Ở|Và|Của|Năm|Ngày|Thả|Nhằm|Xem|Video|Clip|Ảnh|Hotline|TPHCM|TP|Tp|HCM|Tin|Bài|Đến|Trên|Dưới|Gần|Thuộc|Đoạn|Khu|Đường)(\s.*)?$/u;
function placesIn(text){const out=[];text=ent(text).normalize('NFC').replace(/(^|[\s:,("'“])(Lòng hồ|Hồ|Sông|Đầm|Vịnh|Kênh|Kinh|Rạch|Mương|Lạch|Suối)\s/g,(m,a,b)=>a+b.toLowerCase()+' ');
  for(const m of text.matchAll(WRE)){const typ=m[1].toLowerCase().replace(/^(lòng hồ|hồ thủy điện|hồ chứa|hồ điều hòa|hồ điều hoà)$/,'hồ').replace(/^kinh$/,'kênh');
    const w=m[2].replace(TAIL,'').trim().split(/\s+/);
    // chữ cuối dính với chữ thường sau nó thành danh từ chung: "hồ Công viên", "hồ Nhà máy", "hồ Báo tin" → bỏ chữ đó
    const nx=text.slice(m.index+m[0].length).match(/^\s+(\S+)/);if(nx&&w.length&&/^(viên|máy|tin|lợi|điện|cầu)$/u.test(nx[1].replace(/[^\p{L}]/gu,''))&&/^(Công|Nhà|Báo|Thủy|Thuỷ|Yêu|Cấp)$/u.test(w[w.length-1]))w.pop();
    if(!w.length||!w[0]||NOT_NAME.test(w[0]))continue;const n=w.join(' ');
    if(n.length>1&&!out.some(o=>o.name===typ+' '+n))out.push({type:typ,name:typ+' '+n})}
  for(const m of text.matchAll(/(?:^|[^\p{L}])hồ(?: điều ho[àa])?\s+(?:công viên|Công viên|CV)\s+((?:[A-ZĐ\p{Lu}][\p{L}\d\-]*)(?:\s+[A-ZĐ\p{Lu}][\p{L}\d\-]*){0,2})/gu)){
    const w=m[1].replace(TAIL,'').trim();if(!w||NOT_NAME.test(w.split(' ')[0]))continue;const name='hồ công viên '+w;
    if(!out.some(o=>o.name===name))out.push({type:'hồ',name,park:w})}
  return out}
// thực thể HTML có tên (&ograve; &ecirc; …) – báo dùng trong tiêu đề RSS; trước đây "Xuy&ecirc;n Tâm" thành "rạch Xuy", "Ch&iacute; Minh" thành "hồ Ch"
const ENT={nbsp:' ',amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',ndash:'–',mdash:'—',hellip:'…',lsquo:'‘',rsquo:'’',ldquo:'“',rdquo:'”',laquo:'«',raquo:'»'};
{const V={a:'aàáâãåä',e:'eèéêë',i:'iìíîï',o:'oòóôõö',u:'uùúûü',y:'yỳýŷÿ'},N=['','grave','acute','circ','tilde','ring','uml'];
  for(const [b,ch] of Object.entries(V))[...ch].forEach((c,i)=>{if(i){ENT[b+N[i]]=c;ENT[b.toUpperCase()+N[i]]=c.toUpperCase()}})}
function ent(s){return String(s||'').replace(/&#x([0-9a-f]+);/gi,(m,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(m,n)=>String.fromCodePoint(+n)).replace(/&([a-zA-Z]+);/g,(m,k)=>k in ENT?ENT[k]:m)}
// bí danh tỉnh: TP HCM viết nhiều kiểu, tên tỉnh cũ, thành phố / quận lớn → tỉnh mới (sau sáp nhập 2025)
const PROV_ALIAS=[['TP.HCM',/TP\.? ?HCM|TPHCM|Tp\.? ?HCM|TP\.? ?Hồ Chí Minh|Thành phố Hồ Chí Minh|Sài Gòn|Thủ Đức|Bình Dương|Bà Rịa|Vũng Tàu/],
  ['Hà Nội',/Cầu Giấy|Hoàng Mai|Long Biên|Đống Đa|Thanh Xuân|Hà Đông|Gia Lâm|Thanh Trì|Hai Bà Trưng/],['Hưng Yên',/Thái Bình/],['Đắk Lắk',/Phú Yên|Tuy Hòa|Tuy Hoà|Buôn Ma Thuột/],
  ['Quảng Trị',/Quảng Bình|Đồng Hới/],['Gia Lai',/Bình Định|Quy Nhơn|Pleiku/],['Tây Ninh',/Long An|Tân An/],['Hải Phòng',/Hải Dương/],['Ninh Bình',/Nam Định|Hà Nam/],
  ['Bắc Ninh',/Bắc Giang/],['Phú Thọ',/Vĩnh Phúc|Hòa Bình|Hoà Bình/],['Thái Nguyên',/Bắc Kạn/],['Tuyên Quang',/Hà Giang/],['Lào Cai',/Yên Bái/],['Đà Nẵng',/Quảng Nam|Hội An|Tam Kỳ/],
  ['Quảng Ngãi',/Kon Tum/],['Khánh Hòa',/Ninh Thuận|Nha Trang|Cam Ranh|Khánh Hoà/],['Lâm Đồng',/Đắk Nông|Bình Thuận|Đà Lạt|Phan Thiết/],['Đồng Nai',/Bình Phước|Biên Hòa|Biên Hoà/],
  ['Đồng Tháp',/Tiền Giang|Mỹ Tho/],['Vĩnh Long',/Bến Tre|Trà Vinh/],['Cần Thơ',/Sóc Trăng|Hậu Giang/],['Cà Mau',/Bạc Liêu/],['An Giang',/Kiên Giang|Rạch Giá|Phú Quốc/],
  ['Thanh Hóa',/Thanh Hoá|Sầm Sơn/],['Nghệ An',/TP\.? Vinh|thành phố Vinh|phường Vinh/]];
// mọi lần nhắc tỉnh trong t (cả tên cũ / thành phố): [[vị trí, tỉnh mới]]
function provHits(t){const out=[];for(const p of PROV){let i=t.indexOf(p);while(i>=0){out.push([i,p==='Hồ Chí Minh'?'TP.HCM':p]);i=t.indexOf(p,i+1)}}
  for(const [p,re] of PROV_ALIAS)for(const m of t.matchAll(new RegExp(re.source,'g')))out.push([m.index,p]);return out.sort((a,b)=>a[0]-b[0])}
// Tỉnh: tiêu đề → tỉnh nhắc GẦN chỗ nhắc nơi nhất (±600 ký tự) → tỉnh nhắc nhiều nhất (≥ 3 lần, gấp đôi tỉnh thứ hai – tránh tên tỉnh ở menu / chân trang báo)
function provIn(title,body,place){const f=t=>(provHits(t)[0]||[])[1];
  let p=f(title);if(p)return p;const i=place?body.indexOf(place.replace(/^\S+\s+/,'')):-1;if(i>=0){const a=Math.max(0,i-600);
    const h=provHits(body.slice(a,i+600)).map(([j,q])=>[Math.abs(a+j-i),q]).sort((x,y)=>x[0]-y[0]);if(h.length)return h[0][1]}
  const c={};for(const [,q] of provHits(body))c[q]=(c[q]||0)+1;const r=Object.entries(c).sort((x,y)=>y[1]-x[1]);
  return r.length&&r[0][1]>=3&&(!r[1]||r[0][1]>=2*r[1][1])?r[0][0]:''}
function countIn(t){const m=norm(t).match(/(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(vạn|nghìn|ngàn|triệu)?\s*(con|kg|tấn|cá)/);if(!m)return null;if(m[3]==='cá')m[3]='con';
  let v=parseFloat(m[1].replace(/[.,](?=\d{3}\b)/g,'').replace(',','.'));v*=({vạn:1e4,nghìn:1e3,ngàn:1e3,triệu:1e6})[m[2]]||1;return{v:Math.round(v),u:m[3]}}
// ---- toạ độ ----
const geocache=readJSON(GEO,{}),manual=readJSON(PLACES,{});
const fold=s=>norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
async function locate(pl,prov){const key=fold(pl.name+'|'+prov);
  if(manual[pl.name])return{...manual[pl.name],via:'bảng tay'};
  const bare=fold(pl.name.replace(/^\S+\s+/,''));const W=new RegExp('(^|[^a-z0-9])'+bare.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)');const typ=fold(pl.type);
  const river=['sông','kênh','rạch','mương','lạch'].includes(pl.type);
  for(const s of ctx.SPOTS)if(W.test(fold(s[0]))&&fold(s[0]).includes(typ)&&bare.length>=3&&(!river||(prov&&fold(s[1]).includes(fold(prov)))))return{lat:s[2],lon:s[3],via:'điểm câu '+s[0]};
  if(!river)for(const v of Object.values(ctx.SURVEYS))if(W.test(fold(v.n))&&fold(v.n).includes(typ)&&bare.length>=3)return{lat:v.lat,lon:v.lon,via:'vùng khảo sát '+v.n};
  if(river)return null; // sông dài: không đoán toạ độ một điểm
  if(key in geocache)return geocache[key];
  let r=null;for(const qs of [pl.name,pl.name+(prov?' '+prov:'')]){if(r)break;try{
    const j=await (await get(`https://vi.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch=${encodeURIComponent(qs)}&gsrlimit=5&prop=coordinates`)).json();
    const ps=Object.values((j.query||{}).pages||{}).sort((a,b)=>a.index-b.index);
    for(const p of ps){const c=(p.coordinates||[])[0];if(c&&W.test(fold(p.title))&&fold(p.title).includes(typ)&&c.lat>8&&c.lat<23.5&&c.lon>102&&c.lon<110){r={lat:+c.lat.toFixed(4),lon:+c.lon.toFixed(4),via:'Wikipedia: '+p.title};break}}
  }catch(e){}await sleep(300)}
  geocache[key]=r;await sleep(500);return r}
// ---- kênh/rạch: tự tìm toạ độ + hình dạng trên OpenStreetMap (Nominatim tìm tên → Overpass lấy mọi đoạn cùng tên) ----
// Lưu vào geocache (không hỏi lại); tên trùng ở nhiều nơi mà bài không nói tỉnh → bỏ (không đoán).
const CANAL=/^(kênh|kinh|rạch|mương|lạch)$/;
// tỉnh mới (sau sáp nhập 2025) → tên tỉnh cũ còn có thể xuất hiện trong địa chỉ OSM
const PROV_OLD={'TP.HCM':['Hồ Chí Minh','Bình Dương','Bà Rịa'],'Hồ Chí Minh':['Hồ Chí Minh','Bình Dương','Bà Rịa'],'Cần Thơ':['Cần Thơ','Sóc Trăng','Hậu Giang'],'Vĩnh Long':['Vĩnh Long','Bến Tre','Trà Vinh'],
  'Đồng Tháp':['Đồng Tháp','Tiền Giang'],'An Giang':['An Giang','Kiên Giang'],'Cà Mau':['Cà Mau','Bạc Liêu'],'Tây Ninh':['Tây Ninh','Long An'],'Đồng Nai':['Đồng Nai','Bình Phước'],
  'Hải Phòng':['Hải Phòng','Hải Dương'],'Hưng Yên':['Hưng Yên','Thái Bình'],'Ninh Bình':['Ninh Bình','Hà Nam','Nam Định'],'Bắc Ninh':['Bắc Ninh','Bắc Giang'],'Phú Thọ':['Phú Thọ','Vĩnh Phúc','Hòa Bình'],
  'Thái Nguyên':['Thái Nguyên','Bắc Kạn'],'Tuyên Quang':['Tuyên Quang','Hà Giang'],'Lào Cai':['Lào Cai','Yên Bái'],'Quảng Trị':['Quảng Trị','Quảng Bình'],'Đà Nẵng':['Đà Nẵng','Quảng Nam'],
  'Quảng Ngãi':['Quảng Ngãi','Kon Tum'],'Gia Lai':['Gia Lai','Bình Định'],'Khánh Hòa':['Khánh Hòa','Ninh Thuận'],'Lâm Đồng':['Lâm Đồng','Đắk Nông','Bình Thuận'],'Đắk Lắk':['Đắk Lắk','Phú Yên']};
const provAll=p=>p?(PROV_OLD[p]||[p]).map(fold):[];
const core=n=>fold(n).replace(/^(ho dieu hoa|ho|song|kenh|kinh|rach|muong|lach|suoi|dam|vinh|pha|cua song)\s+/,'').trim();
const kmD=(a,b)=>{const R=6371,r=Math.PI/180,x=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const OSMH={headers:{'User-Agent':'ConNuoc-pollution-job/1.0'}};
// mỏng hoá: giữ đỉnh cách đỉnh trước ≥ 150 m, tối đa 300 điểm, 5 chữ số thập phân (~1 m)
function thin(lines){const out=[];for(const g of lines){let last=null;g.forEach((q,i)=>{if(!last||i===g.length-1||kmD(last,q)>=.15){out.push([+q[0].toFixed(5),+q[1].toFixed(5)]);last=q}})}
  if(out.length<=300)return out;const st=out.length/300;return Array.from({length:300},(_,i)=>out[Math.floor(i*st)])}
let OVP_FAIL=0;   // Overpass bận/ngắt 2 lần liền → thôi hỏi trong lượt này (giữ hình từ Nominatim, 7 ngày sau thử lại)
async function overpassLines(name,bb){if(OVP_FAIL>=2)return null;const nm=name.replace(/^\S+\s+/,'');const typ=fold(name.split(' ')[0]);
  const v=typ==='kenh'||typ==='kinh'?'Kênh|kênh|Kinh|kinh':typ==='rach'?'Rạch|rạch':typ==='muong'?'Mương|mương':'Lạch|lạch';
  const f=`["waterway"]["name"~"^(${v}) ${nm.replace(/[.*+?^${}()|[\]\\"]/g,'\\$&')}( |$|-|–)"](${bb.join(',')})`;
  const q=`[out:json][timeout:25];(way${f};relation${f};);out geom 400;`;
  for(const h of ['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter']){
    try{const r=await get(h,{method:'POST',headers:{...OSMH.headers,'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)},30000);if(!r.ok)continue;
      const j=await r.json();OVP_FAIL=0;const L=[];for(const e of j.elements||[]){if(e.geometry)L.push(e.geometry.map(p=>[p.lat,p.lon]));for(const m of e.members||[])if(m.geometry)L.push(m.geometry.map(p=>[p.lat,p.lon]))}return L}catch(e){}}
  OVP_FAIL++;return null}
async function waterGeom(pl,prov){const key='w|'+fold(pl.name)+'|'+fold(prov||'');const c=geocache[key];
  const weakDue=c&&c.pts&&/Nominatim/.test(c.via||'')&&(!c.retry||Date.now()>Date.parse(c.retry));
  if(c&&((c.pts&&!weakDue)||(!c.pts&&Date.now()-Date.parse(c.miss||0)<30*864e5)))return c.pts?c:null;
  const want=core(pl.name),pv=provAll(prov);let hits=[],why='';
  for(const q of prov?[pl.name+', '+(prov==='TP.HCM'?'Hồ Chí Minh':prov),pl.name]:[pl.name]){
    try{const j=await (await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=10&polygon_geojson=1&polygon_threshold=0.0002&q=${encodeURIComponent(q)}`,OSMH)).json();
      hits=j.filter(r=>(r.category==='waterway'||r.type==='water'||r.type==='canal')&&core(r.name||'')===want&&(!pv.length||pv.some(p=>fold(r.display_name).includes(p))))}catch(e){why='lỗi Nominatim'}
    await sleep(1100);if(hits.length)break}
  if(!hits.length){if(!why)geocache[key]={miss:new Date().toISOString(),why:'không thấy trên OSM'};return c&&c.pts?c:null}
  const P0=[+hits[0].lat,+hits[0].lon];if(!pv.length&&hits.some(h=>kmD(P0,[+h.lat,+h.lon])>40)){geocache[key]={miss:new Date().toISOString(),why:'trùng tên nhiều nơi, bài không nói tỉnh'};return null}
  hits=hits.filter(h=>kmD(P0,[+h.lat,+h.lon])<=40);
  // hình từ Nominatim (đoạn khớp tên) → Overpass bổ sung mọi đoạn cùng tên quanh đó
  let lines=hits.flatMap(h=>{const g=h.geojson||{};return g.type==='LineString'?[g.coordinates.map(([x,y])=>[y,x])]:g.type==='MultiLineString'?g.coordinates.map(l=>l.map(([x,y])=>[y,x])):[[[+h.lat,+h.lon]]]});
  const la=hits.flatMap(h=>[+h.boundingbox[0],+h.boundingbox[1]]),lo=hits.flatMap(h=>[+h.boundingbox[2],+h.boundingbox[3]]);
  const bb=[Math.min(...la)-.08,Math.min(...lo)-.08,Math.max(...la)+.08,Math.max(...lo)+.08].map(v=>+v.toFixed(4));
  const ov=await overpassLines(pl.name,bb);let via='OpenStreetMap (Nominatim)';if(ov&&ov.length){lines=ov;via='OpenStreetMap (Overpass, '+ov.length+' đoạn)'}
  const pts=thin(lines);const lat=pts.map(p=>p[0]),lon=pts.map(p=>p[1]);
  if(kmD([Math.min(...lat),Math.min(...lon)],[Math.max(...lat),Math.max(...lon)])>80){geocache[key]={miss:new Date().toISOString(),why:'quá dài/rải rác'};return null}
  if(c&&c.pts&&c.pts.length>pts.length){c.retry=new Date(Date.now()+7*864e5).toISOString();return c}
  const mid=pts[Math.floor(pts.length/2)];const r={pts,lat:mid[0],lon:mid[1],via};if(!(ov&&ov.length)||pts.length<=2)r.retry=new Date(Date.now()+7*864e5).toISOString();geocache[key]=r;
  console.log(`   📍 ${pl.name}${prov?' ('+prov+')':''}: ${pts.length} điểm – ${via}`);return r}
// hồ / hồ điều hoà: Nominatim (mặt nước hoặc công viên chứa hồ) – BẮT BUỘC đúng tỉnh; cache geocache 'l|…'
async function lakeGeo(pl,prov){if(!prov)return null;const key='l|'+fold(pl.name)+'|'+fold(prov);const c=geocache[key];
  if(c&&(c.lat!=null||Date.now()-Date.parse(c.miss||0)<30*864e5))return c.lat!=null?c:null;
  const want=pl.park?fold(pl.park):core(pl.name),pv=provAll(prov);let r=null;
  for(const q of pl.park?['Công viên '+pl.park,'Hồ '+pl.park]:[pl.name.replace(/^hồ/,'Hồ')]){try{
      const j=await (await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=10&q=${encodeURIComponent(q+', '+(prov==='TP.HCM'?'Hồ Chí Minh':prov))}`,OSMH)).json();
      const h=j.find(x=>(x.type==='water'||x.type==='lake'||x.type==='reservoir'||x.type==='pond'||x.type==='park'||x.category==='water')&&core(x.name||'').replace(/^cong vien\s+/,'')===want&&pv.some(p=>fold(x.display_name).includes(p)));
      if(h){r={lat:+(+h.lat).toFixed(5),lon:+(+h.lon).toFixed(5),via:'OpenStreetMap (Nominatim, '+(h.type==='park'?'công viên':'mặt hồ')+')'};break}}catch(e){}await sleep(1100)}
  geocache[key]=r||{miss:new Date().toISOString()};if(r)console.log(`   📍 ${pl.name} (${prov}): ${r.via}`);return r}
// ---- Google News ----
async function rss(q){const u=`https://news.google.com/rss/search?q=${encodeURIComponent(q+' when:180d')}&hl=vi&gl=VN&ceid=VN:vi`;const x=await (await get(u)).text();
  return[...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>{const g=t=>((m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))||[])[1]||'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').trim();
    return{title:ent(g('title').replace(/\s+-\s+[^-]+$/,'')),source:g('source'),date:new Date(g('pubDate')).toISOString().slice(0,10),gn:g('link')}})}
// Báo Việt Nam có RSS riêng (mục thời sự / môi trường) – link là bài gốc, không cần giải mã Google News
const FEEDS=TOPIC==='onhiem'?[['VnExpress','https://vnexpress.net/rss/thoi-su.rss'],['Tuổi Trẻ','https://tuoitre.vn/rss/thoi-su.rss'],['Thanh Niên','https://thanhnien.vn/rss/thoi-su.rss'],
  ['Dân trí','https://dantri.com.vn/rss/xa-hoi.rss'],['Người Lao Động','https://nld.com.vn/rss/thoi-su.rss'],['VietNamNet','https://vietnamnet.vn/rss/thoi-su.rss'],
  ['VnExpress','https://vnexpress.net/rss/khoa-hoc.rss']]:[];
async function feed(name,u){const x=await (await get(u)).text();
  return[...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>{const g=t=>((m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))||[])[1]||'').replace(/<!\[CDATA\[|\]\]>/g,'').replace(/&amp;/g,'&').replace(/&#(\d+);/g,(a,n)=>String.fromCharCode(n)).trim();
    const d=new Date(g('pubDate'));return{title:ent(g('title')),source:name,date:isNaN(d)?new Date().toISOString().slice(0,10):d.toISOString().slice(0,10),direct:g('link')}}).filter(it=>it.title&&it.direct)}
async function decode(gn){try{const id=gn.split('/articles/')[1].split('?')[0];const h=await (await get(`https://news.google.com/rss/articles/${id}?oc=5&hl=vi&gl=VN&ceid=VN:vi`)).text();
    const sg=(h.match(/data-n-a-sg="([^"]+)"/)||[])[1],ts=(h.match(/data-n-a-ts="([^"]+)"/)||[])[1];if(!sg||!ts)return null;
    const inner=JSON.stringify(["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],"X","X",1,[1,1,1],1,1,null,0,0,null,0],id,+ts,sg]);
    const r=await (await get('https://news.google.com/_/DotsSplashUi/data/batchexecute',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body:'f.req='+encodeURIComponent(JSON.stringify([[["Fbv4je",inner,null,"generic"]]]))})).text();
    return(r.match(/https?:[^"\\]+/g)||[]).find(u=>!/google\./.test(u))||null}catch(e){return null}}
async function article(u){try{const h=await (await get(u,{},15000)).text();
    return h.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(n)).replace(/&#x[0-9a-f]+;|&[a-zA-Z]+;/gi,m=>ent(m)).replace(/\s+/g,' ').slice(0,30000)}catch(e){return''}}

// nhận dạng 1 tin: nơi, tỉnh, toạ độ (điểm câu → hồ/công viên → hình kênh OSM), loại sự việc. foreign: tin nước ngoài (bỏ)
async function extract(title,body){
  const text=title+' . '+body;// tin ô nhiễm: nơi trong thân bài chỉ tin khi nhắc ≥ 3 lần và cùng loại vùng nước với tiêu đề (mục "tin liên quan" của trang báo nhắc tên 1–2 lần)
  // phần nội dung chính: từ chỗ tiêu đề xuất hiện trong trang, ~8.000 ký tự (mục tin liên quan / menu nằm ngoài)
  const h=body.indexOf(title.slice(0,30)),main=TOPIC==='onhiem'&&h>=0?body.slice(h+title.length,h+8000):body;
  const cnt=n=>norm(main).split(norm(n)).length-1;
  const tw=norm(title),inTitle=p=>p.type==='hồ'?/hồ|đầm|ao/.test(tw):/kênh|kinh|rạch|mương|lạch/.test(p.type)?/kênh|kinh|rạch|mương|lạch/.test(tw):tw.includes(p.type);
  const pls=placesIn(title).concat(placesIn(main).filter(p=>TOPIC!=='onhiem'||(cnt(p.name)>=(h>=0?2:3)&&inTitle(p))).slice(0,3));const prov=provIn(title,main,pls[0]?pls[0].name:'');
  let place=null;for(const p of pls){const c=await locate(p,prov);if(c){place={name:p.name,type:p.type,...c};break}}
  if(TOPIC==='onhiem'&&!place)for(const p of pls){if(p.type!=='hồ')continue;const g=await lakeGeo(p,prov);if(g){place={name:p.name,type:p.type,...g};break}}
  let geom=null;if(TOPIC==='onhiem'&&!place)for(const p of pls){if(!CANAL.test(p.type))continue;const g=await waterGeom(p,prov);if(g){place={name:p.name,type:p.type,lat:g.lat,lon:g.lon,via:g.via};geom=g.pts;break}}
  const kind=TOPIC==='onhiem'?[['cá chết',FISHDIE],['xả thải',/xả thải|xả trộm|nước thải/i],['nước đen, hôi',/nước đen|bốc mùi|hôi thối/i],['tảo nở hoa',/tảo nở hoa|tảo độc/i],['rác, ô nhiễm',/rác|ô nhiễm/i]].filter(([,r])=>r.test(text)).map(([k])=>k):undefined;
  // tin nước ngoài: không nhận ra tỉnh VN mà thân bài nhắc nước khác ≥ 3 lần (cá chết ở Thái Lan, sông ở Trung Quốc…)
  const foreign=TOPIC==='onhiem'&&!prov&&!place&&!placesIn(title).length&&(body.match(new RegExp(FOREIGN.source,'g'))||[]).length>=3;
  // nơi chỉ thấy trong thân bài mà không định vị được (đúng tỉnh) → không dùng làm nơi chính / khoá tên (hay là tên ở mục tin liên quan:
  // "hồ Trị An" trong tin hồ điều hoà Hà Tĩnh, "hồ Ea Trum" trong tin Tuy Hòa…) – vẫn giữ nơi trong tiêu đề
  const nT=placesIn(title).length;const plsK=place?pls:pls.slice(0,nT);
  return{pls:plsK,prov,place,geom,kind,foreign,prov_only:!plsK.length&&!!prov,main}}
const {provenance}=require('./news_prov');
// toạ độ do lớp bằng chứng (M2 tự định vị / người duyệt) ghi vào CSDL – job tin KHÔNG được xoá
const isM2=p=>!!p&&/^(M2|Duyệt tay|định vị bổ sung)/i.test(p.via||'');   // nguồn gốc tin: đoạn trích, mã băm, trạng thái trích (lớp bằng chứng M1)

(async()=>{
  const old=readJSON(OUT,{events:[]});const byKey=new Map(old.events.map(e=>[e.id,e]));for(const d of old.seen||[])byKey.set(d,{id:d,dup:1});
  const seen=new Set();let items=[];
  const RUN={feeds_ok:0,feeds_fail:0};const take=it=>{const k=fold(it.title).replace(/\W+/g,' ').trim();if(seen.has(k)||!RELEVANT(it.title))return;seen.add(k);items.push(it)};
  for(const q of QUERIES){try{(await rss(q)).forEach(take);RUN.feeds_ok++}catch(e){RUN.feeds_fail++;console.error('RSS',q,e.message)}await sleep(1500)}
  for(const [n,u] of FEEDS){try{const a=await feed(n,u);a.forEach(take);RUN.feeds_ok++;console.log('RSS',n,a.length,'tin')}catch(e){RUN.feeds_fail++;console.error('RSS',n,u,e.message)}await sleep(500)}
  console.log(items.length,'bài liên quan');let added=0,located=0;
  for(const it of items){const id=fold(it.title).replace(/\W+/g,'').slice(0,80);const prev=byKey.get(id);
    if(prev&&(prev.dup||prev.read_body)&&!process.env.REPROCESS)continue;   // tin chưa đọc được thân bài thì đọc lại
    if(prev)byKey.delete(id);
    const url=it.direct||await decode(it.gn);if(!it.direct)await sleep(800);const body=url?await article(url):'';
    const X=await extract(it.title,body);if(X.foreign){console.log('   ✗ tin nước ngoài: '+it.title.slice(0,70));continue}
    const {pls,prov,place,geom,kind}=X;
    const ev={id,kind,geom:geom||undefined,date:it.date,title:it.title,source:it.source,url:url||it.gn,places:pls.slice(0,5).map(p=>p.name),province:prov,place,place_text:pls[0]?pls[0].name:'',species:speciesIn(it.title+' . '+body),count:countIn(it.title)||countIn(body),read_body:!!body,...provenance(it.title,X,body)};
    ev.sources=[{name:it.source,url:ev.url,title:it.title}];
    const dup=ev.place_text&&[...byKey.values()].find(e=>e.place_text===ev.place_text&&Math.abs(Date.parse(e.date)-Date.parse(ev.date))<=4*864e5);
    if(dup){dup.sources=(dup.sources||[{name:dup.source,url:dup.url,title:dup.title}]).concat(ev.sources);dup.species=[...new Set([...dup.species,...ev.species])];dup.count=dup.count||ev.count;dup.place=dup.place||ev.place;dup.read_body=dup.read_body||ev.read_body;byKey.set(id,{id,dup:dup.id});continue}
    byKey.set(id,ev);added++;if(place)located++;
    console.log(`${ev.date} ${place?'📍':'  '} ${ev.species.length?'🐟'+ev.species.length:'   '} ${it.title.slice(0,90)}`)}
  // REEXTRACT=1: nhận dạng lại MỌI tin đã lưu bằng quy tắc hiện tại (đọc lại bài gốc) – dùng sau khi sửa cách trích nơi/tỉnh
  if(TOPIC==='onhiem'&&process.env.REEXTRACT){let n=0,drop=0;for(const [id,e] of [...byKey.entries()]){if(e.dup)continue;const title=ent(e.title);
      const body=e.url&&!/news\.google\./.test(e.url)?await article(e.url):'';await sleep(300);
      if(!RELEVANT(title)){console.log('   ✗ không còn liên quan: '+title.slice(0,70));byKey.delete(id);drop++;continue}
      const X=await extract(title,body);if(X.foreign){console.log('   ✗ tin nước ngoài: '+title.slice(0,70));byKey.delete(id);drop++;continue}
      const keepPl=e.place;Object.assign(e,{title,kind:X.kind,places:X.pls.slice(0,5).map(p=>p.name),province:X.prov,place:X.place||undefined,geom:X.geom||undefined,place_text:X.pls[0]?X.pls[0].name:'',read_body:e.read_body||!!body,...(body?provenance(title,X,body):{})});
      if(!e.place&&isM2(keepPl))e.place=keepPl;   // toạ độ do lớp bằng chứng định vị / người duyệt: giữ (nhận dạng lại không tìm ra ≠ sai)
      if(!e.place)delete e.place;if(!e.geom)delete e.geom;n++;console.log(`   ↻ ${e.place?'📍':'  '} ${e.place_text||'–'} | ${e.province||'–'} | ${title.slice(0,60)}`)}
    console.log(`Nhận dạng lại ${n} tin, bỏ ${drop} tin`)}
  // dọn toạ độ cũ không đáng tin: chỉ giữ khi tên nơi có trong tiêu đề (hoặc là hình kênh tìm từ OSM)
  if(TOPIC==='onhiem'){let dropped=0;for(const e of byKey.values()){if(e.dup||!e.place||e.geom||isM2(e.place))continue;const nm=core(e.place.name||'');
    if(!nm||!fold(e.title).includes(nm)||/^chi minh/.test(nm)){console.log(`   ✗ bỏ toạ độ "${e.place.name}" (${e.place.via}) – không có trong tiêu đề: ${e.title.slice(0,60)}`);delete e.place;dropped++}}
    if(dropped)console.log(`Bỏ ${dropped} toạ độ không đáng tin`)}
  // bổ sung toạ độ kênh/rạch cho tin cũ chưa có (tối đa 60 lần tìm mỗi lượt, có cache)
  if(TOPIC==='onhiem'){let n=0,ok=0;for(const e of byKey.values()){if(e.dup||e.place||n>=60)continue;
    for(const nm of [...new Set([...(e.places||[]),e.place_text,...placesIn(e.title).map(p=>p.name)])].filter(Boolean)){const m=nm.match(/^(kênh|kinh|rạch|mương|lạch)\s+(.+)$/i);if(!m)continue;
      const k='w|'+fold(nm)+'|'+fold(e.province||'');if(!(k in geocache))n++;const g=await waterGeom({type:m[1].toLowerCase(),name:nm},e.province);
      if(g){e.place={name:nm,type:m[1].toLowerCase(),lat:g.lat,lon:g.lon,via:g.via};e.geom=g.pts;ok++;break}}}
    console.log(`Toạ độ kênh/rạch cho tin cũ: ${ok} tin (tìm mới ${n} tên)`)}
  const cut=new Date(Date.now()-730*864e5).toISOString().slice(0,10);
  const events=[...byKey.values()].filter(e=>!e.dup&&e.date>=cut).sort((a,b)=>b.date.localeCompare(a.date));
  fs.mkdirSync(path.dirname(OUT),{recursive:true});
  const dupIds=[...byKey.values()].filter(e=>e.dup).map(e=>e.id);
  fs.writeFileSync(OUT,JSON.stringify({updated:new Date().toISOString(),source:'Google News RSS (tin báo chí Việt Nam), đọc bài gốc'+(TOPIC==='onhiem'?' – tin cá chết, ô nhiễm kênh rạch':''),events,seen:[...new Set([...(old.seen||[]),...dupIds])]},null,0));
  fs.writeFileSync(GEO,JSON.stringify(geocache));if(!fs.existsSync(PLACES))fs.writeFileSync(PLACES,'{}');
  console.log(`\nThêm ${added} sự kiện (${located} có toạ độ). Tổng ${events.length} sự kiện trong 2 năm → ${path.relative(ROOT,OUT)}`);
  if(TOPIC==='onhiem')await logRun({...RUN,items:items.length,added,total:events.length})
})();
// Tin được ghi vào CSDL bởi bước "node tools/db_sync.js push pollution" của workflow; RSS sinh từ CSDL (hàm pollution_rss).
// Ở đây chỉ ghi nhật ký lần chạy (bảng pollution_runs).
async function logRun(run){const key=process.env.SUPABASE_SERVICE_ROLE_KEY,base=require('../server/config').load().db;if(!key)return;
  const H={apikey:key,'Content-Type':'application/json',Prefer:'return=minimal','User-Agent':'connuoc-pollution-job/1.0 (GitHub Actions)'};if(!key.startsWith('sb_'))H.Authorization='Bearer '+key;
  try{await fetch(base+'/rest/v1/pollution_runs',{method:'POST',headers:H,body:JSON.stringify({...run,note:'GitHub Actions'})})}catch(e){}}
