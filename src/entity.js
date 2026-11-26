// ================= M2 – NHẬN DẠNG THỰC THỂ ĐỊA DANH (dùng chung app, máy chủ, job) =================
// Vấn đề: tên vùng nước trùng tên đơn vị hành chính ("sông Đồng Nai" ↔ "TP. Đồng Nai", "sông Cần Thơ" ↔ "TP Cần Thơ",
// "hồ Tây Ninh"…) → tin cá chết ở hồ thuỷ điện "lớn nhất TP.Đồng Nai" bị gán cho sông Đồng Nai (phát hiện 24/11/2026).
// Quy tắc: một lần xuất hiện tên được tính là VÙNG NƯỚC khi đứng sau từ chỉ loại nước (sông, kênh, rạch, hồ…);
// là ĐƠN VỊ HÀNH CHÍNH khi đứng sau tp/tỉnh/huyện/xã/phường… HOẶC là tên tỉnh/thành mà không có từ chỉ loại nước đứng trước.
// Không phụ thuộc mô-đun khác (chạy được trong trình duyệt, engine máy chủ và Node: require('src/entity.js')).
const ENT_FOLD=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
// từ chỉ loại vùng nước (đã bỏ dấu) → nhóm
const ENT_WATER={'song':'song','kenh':'kenh','kinh':'kenh','rach':'rach','ho':'ho','ho dieu hoa':'ho','ho thuy dien':'ho','ho chua':'ho','ao':'ao','muong':'muong',
  'suoi':'suoi','dam':'dam','vinh':'vinh','pha':'pha','lach':'lach','bau':'ho','vung':'vinh','cua song':'song','nhanh song':'song','k.':'kenh','r.':'rach'};
// dạng CÓ DẤU của từ chỉ loại nước – bỏ dấu thì "Vĩnh Long" = "vinh long" = "vịnh Long", "vùng" = "vũng", "hộ/họ" = "hồ" → phải soát dấu gốc
const ENT_WATER_VI={'song':['sông'],'kenh':['kênh'],'kinh':['kinh'],'rach':['rạch'],'ho':['hồ'],'ho dieu hoa':['hồ điều hòa','hồ điều hoà'],'ho thuy dien':['hồ thủy điện','hồ thuỷ điện'],
  'ho chua':['hồ chứa'],'ao':['ao'],'muong':['mương'],'suoi':['suối'],'dam':['đầm'],'vinh':['vịnh'],'pha':['phá'],'lach':['lạch'],'bau':['bàu','bầu'],'vung':['vũng'],
  'cua song':['cửa sông'],'nhanh song':['nhánh sông'],'k.':['k.'],'r.':['r.']};
// từ chỉ đơn vị hành chính
const ENT_ADMIN=['thanh pho','tp.','tp','t.p.','t.p','tinh','huyen','quan','thi xa','thi tran','xa','phuong','dac khu','tx.','tt.'];
// 34 tỉnh/thành sau sắp xếp 2025 (tên đã bỏ dấu) – một tên trơ (không có loại nước đứng trước) trùng tên này coi là hành chính
const ENT_PROVINCES=['ha noi','hue','lai chau','dien bien','son la','lang son','quang ninh','thanh hoa','nghe an','ha tinh','cao bang','tuyen quang','lao cai',
  'thai nguyen','phu tho','bac ninh','hung yen','hai phong','ninh binh','quang tri','da nang','quang ngai','gia lai','khanh hoa','lam dong','dak lak',
  'ho chi minh','dong nai','tay ninh','can tho','vinh long','dong thap','ca mau','an giang'];
const entEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const ENT_WRE=Object.keys(ENT_WATER).sort((a,b)=>b.length-a.length).map(entEsc).join('|');
const ENT_ARE=ENT_ADMIN.slice().sort((a,b)=>b.length-a.length).map(entEsc).join('|');

// Mọi lần xuất hiện tên lõi q (đã bỏ dấu, chữ thường) trong văn bản s → [{at, role:'water'|'admin'|'bare', type}]
function entOccurrences(s,q){const t=ENT_FOLD(s);q=ENT_FOLD(q).trim();if(!q)return[];const out=[];
  const re=new RegExp('(^|[^a-z0-9])('+entEsc(q)+')(?=[^a-z0-9]|$)','g');let m;
  while((m=re.exec(t))){const at=m.index+m[1].length;const before=t.slice(Math.max(0,at-24),at);
    const w=before.match(new RegExp('(?:^|[^a-z0-9.])('+ENT_WRE+')\\s*$'));
    const a=before.match(new RegExp('(?:^|[^a-z0-9])('+ENT_ARE+')\\s*$'));
    if(w)out.push({at,role:'water',type:ENT_WATER[w[1]]});
    else if(a)out.push({at,role:'admin'});
    else out.push({at,role:ENT_PROVINCES.includes(q)?'admin':'bare'})}
  return out}

// Tên vùng nước (vd "Sông Đồng Nai") → {core:'dong nai', type:'song'}
function entParseWater(name){const f=ENT_FOLD(name).split(/\s+[–—-]\s+|[,(]/)[0].trim();
  const m=f.match(new RegExp('^('+ENT_WRE+')\\s+(.+)$'));return m?{core:m[2].trim(),type:ENT_WATER[m[1]]}:{core:f,type:null}}

// Văn bản tin có nói về VÙNG NƯỚC tên này không (không phải đơn vị hành chính cùng tên)?
// → {ok, why}. Loại nước khác nhau (hồ X ≠ sông X) cũng không khớp.
function entMatchWater(text,name){const w=entParseWater(name);if(!w.core||w.core.length<2)return{ok:false,why:'tên quá ngắn'};
  const occ=entOccurrences(text,w.core);if(!occ.length)return{ok:false,why:'không nhắc tên'};
  const water=occ.filter(o=>o.role==='water');
  if(water.length){const same=water.filter(o=>!w.type||o.type===w.type||(w.type==='kenh'&&o.type==='rach')||(w.type==='rach'&&o.type==='kenh'));
    return same.length?{ok:true,why:'nhắc '+(same[0].type||'vùng nước')+' cùng tên'}:{ok:false,why:'nhắc vùng nước khác loại ('+water[0].type+')'}}
  if(occ.some(o=>o.role==='bare'))return{ok:true,why:'nhắc tên (không rõ loại)'};
  return{ok:false,why:'tên chỉ dùng như đơn vị hành chính'}}

// Trích các vùng nước được nhắc trong văn bản: [{type, core, text}] – loại nước + 1–4 từ viết hoa theo sau (văn bản gốc có dấu)
function entWaterMentions(s){const out=[];if(!s)return out;const f=ENT_FOLD(s);
  const re=new RegExp('(^|[^a-z0-9])('+ENT_WRE+')\\s+','g');let m;
  while((m=re.exec(f))){const st=m.index+m[0].length;const rest=s.slice(st);
    const word=s.slice(m.index+m[1].length,st).trim().toLowerCase();
    if(!(ENT_WATER_VI[m[2]]||[]).some(v=>word===v.normalize('NFC')))continue;   // "Vĩnh Long" không phải "vịnh Long"; "vùng biển" không phải "vũng"
    const NM=String.raw`((?:[\p{Lu}0-9][\p{L}\d.'-]*)(?:\s+[\p{Lu}0-9][\p{L}\d.'-]*){0,3})`;
    if(/^ho/.test(m[2])){
      // hồ (điều hoà) [trong/tại/ở] công viên X → hồ trong công viên X (OSM thường chỉ có tên công viên)
      const pk=rest.match(new RegExp(String.raw`^(?:(?:trong|tại|ở)\s+)?(?:[Cc]ông [Vv]iên|[Cc][Vv]\.?)\s+`+NM,'u'));
      if(pk){out.push({type:'ho',core:'cong vien '+ENT_FOLD(pk[1]).trim(),text:'hồ công viên '+pk[1],park:pk[1]});continue}
      // hồ chứa / hồ (Nhà máy) Thủy điện X → hồ thuỷ điện X
      const hy=rest.match(new RegExp(String.raw`^(?:(?:của\s+)?[Nn]hà [Mm]áy\s+)?[Tt]h(?:ủy|uỷ|uy) [Đđ]iện\s+`+NM,'u'));
      if(hy){out.push({type:'ho',core:ENT_FOLD(hy[1]).trim(),text:'hồ thủy điện '+hy[1],hydro:hy[1]});continue}}
    const nm=rest.replace(/^hào\s+/,'').match(new RegExp('^'+NM,'u'));   // "kênh hào Thành cổ Vinh"; chữ HOA đầu từ (\p{Lu} – không nuốt chữ thường có dấu)
    if(!nm)continue;const core=ENT_FOLD(nm[1]).replace(/[.]+$/,'').trim();if(core.length<2)continue;
    if(ENT_ADMIN.includes(core))continue;
    // "TP Hồ Chí Minh", "thành phố Hồ Chí Minh": chữ "Hồ" là tên người, không phải hồ nước
    if(m[2]==='ho'&&/^chi minh\b/.test(core))continue;
    if(new RegExp('(?:^|[^a-z0-9])('+ENT_ARE+')\\s*$').test(f.slice(Math.max(0,m.index+m[1].length-14),m.index+m[1].length)))continue;
    out.push({type:ENT_WATER[m[2]],core,text:s.slice(m.index+m[1].length,st)+nm[1]})}
  const seen=new Set();return out.filter(x=>{const k=x.type+'|'+x.core;if(seen.has(k))return false;seen.add(k);return true})}

// Khu vực hành chính / bờ biển được nhắc (dùng khi tin KHÔNG nêu tên vùng nước): xã/phường/thị trấn/đặc khu X, bãi biển/bãi tắm X,
// (vùng) biển X → [{kind:'admin'|'beach', name, text}]. Vị trí suy từ khu vực luôn phải qua người duyệt (không tự nhận).
function entAreaMentions(s){const out=[];if(!s)return out;const NM=String.raw`((?:\p{Lu}[\p{L}'-]*)(?:\s+\p{Lu}[\p{L}'-]*){0,2})`;   // không dấu chấm / số: "xã Đông Trạch. Theo", "biển Quảng Trị 03-10" 
  const re=new RegExp(String.raw`(^|[^\p{L}])([Xx]ã|[Pp]hường|[Tt]hị trấn|[Đđ]ặc khu|[Bb]ãi biển|[Bb]ãi tắm|[Vv]ùng biển|[Bb]iển)\s+(?:(xã|phường)\s+)?`+NM,'gu');let m;
  // "bờ biển xã X", "vùng biển phường X" → là XÃ / PHƯỜNG X (hỏi Nominatim theo địa giới)
  while((m=re.exec(s))){const w=(m[3]||m[2]).toLowerCase(),name=m[4];const f=ENT_FOLD(name);
    if(!/^(xã|phường|thị trấn|đặc khu)$/.test(w)&&ENT_PROVINCES.some(p=>f===p||f.startsWith(p+' ')))continue;   // "biển Quảng Trị (Cơ…)": cả tỉnh   // "biển Quảng Trị", "bãi biển Khánh Hòa": cả tỉnh – quá rộng
    if(/^(xa|phuong|thi tran|dac khu|tinh|thanh pho|tp)$/.test(f))continue;
    out.push({kind:/^(xã|phường|thị trấn|đặc khu)$/.test(w)?'admin':'beach',name,text:m[2]+' '+name,word:w})}
  const seen=new Set();return out.filter(x=>{const k=x.kind+'|'+ENT_FOLD(x.name);if(seen.has(k))return false;seen.add(k);return true})}

// Điểm tin cậy cho 1 vị trí ứng viên (0–1) – quy tắc minh bạch, không học máy:
//  tên khớp (0,45) · đúng loại nước (0,2) · đúng tỉnh (0,2) · duy nhất trong tỉnh (0,1) · có hình dạng đường/mặt nước (0,05)
function entScore(c){let s=0;const why=[];
  if(c.nameExact){s+=.45;why.push('trùng tên')}else if(c.nameSim>=.85){s+=.3;why.push('tên gần giống')}
  if(c.typeOk){s+=.2;why.push('đúng loại nước')}else if(c.typeOk===false){s-=.2;why.push('khác loại nước')}
  if(c.provOk){s+=.2;why.push('đúng tỉnh')}else if(c.provOk===false){s-=.3;why.push('khác tỉnh')}
  if(c.unique){s+=.1;why.push('duy nhất trong tỉnh')}
  if(c.hasGeom){s+=.05;why.push('có hình dạng')}
  return{score:Math.max(0,Math.min(1,+s.toFixed(2))),why}}
const ENT_AUTO=.85,ENT_REVIEW=.4;   // ≥ 0,85 tự nhận (gắn "suy luận"); 0,4–0,85 chờ người duyệt; < 0,4 bỏ
function entDecide(cands){const s=cands.slice().sort((a,b)=>b.score-a.score);const top=s[0];
  if(!top||top.score<ENT_REVIEW)return{status:'none',best:null};
  const close=s[1]&&s[1].score>=top.score-.1;
  return{status:top.score>=ENT_AUTO&&!close?'auto':'review',best:top}}

// độ giống tên (Dice trên cặp ký tự) – dùng khi không có pg_trgm
function entSim(a,b){a=ENT_FOLD(a).replace(/\s+/g,' ').trim();b=ENT_FOLD(b).replace(/\s+/g,' ').trim();if(a===b)return 1;if(a.length<2||b.length<2)return 0;
  const g=s=>{const m=new Map();for(let i=0;i<s.length-1;i++){const k=s.slice(i,i+2);m.set(k,(m.get(k)||0)+1)}return m};const A=g(a),B=g(b);let n=0;
  for(const [k,v] of A)n+=Math.min(v,B.get(k)||0);return 2*n/(a.length-1+b.length-1)}

if(typeof module!=='undefined'&&module.exports)module.exports={ENT_FOLD,ENT_PROVINCES,entOccurrences,entParseWater,entMatchWater,entWaterMentions,entAreaMentions,entScore,entDecide,entSim,ENT_AUTO,ENT_REVIEW};
