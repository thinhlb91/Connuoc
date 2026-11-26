// ================= M2 – ĐỊNH VỊ SỰ KIỆN: ứng viên + độ tin cậy + hàng chờ duyệt =================
// Trước: chỉ 29/200 tin (15%) có toạ độ; tên trùng đơn vị hành chính gây khớp nhầm. Quy trình mới cho mỗi sự kiện chưa có vị trí:
//  1) trích vùng nước được nhắc (src/entity.js: loại nước + tên viết hoa; bỏ tên đi sau tp/tỉnh/huyện…)
//  2) hỏi Nominatim "<loại> <tên>, <tỉnh>" → chỉ nhận đối tượng NƯỚC (waterway, natural=water…)
//  3) chấm điểm minh bạch: trùng tên · đúng loại nước · đúng tỉnh · duy nhất · có hình dạng (entScore)
//  4) ≥ 0,85 và không có ứng viên sát nút → tự nhận (loc_status 'auto', vẫn là "suy luận"); 0,4–0,85 → chờ người duyệt
// Người duyệt (điện thoại): chọn 1 ứng viên hoặc nhập toạ độ → 'approved', ghi nhật ký.
'use strict';
const E=require('../../src/entity.js');
const {audit}=require('./keys');
const TYPE_WORD={song:'sông',kenh:'kênh',rach:'rạch',ho:'hồ',ao:'ao',muong:'mương',suoi:'suối',dam:'đầm',vinh:'vịnh',pha:'phá',lach:'lạch'};
// loại đối tượng OSM (Nominatim category/type) → nhóm loại nước của entity.js
function osmWaterType(h){const c=h.category||h.class,t=h.type;
  if(c==='waterway')return t==='river'?'song':t==='canal'?'kenh':/^(stream|drain|ditch|tidal_channel)$/.test(t)?'rach':null;
  if((c==='natural'&&t==='water')||t==='reservoir'||t==='lake'||t==='pond'||(c==='water'))return'ho';
  if(c==='natural'&&(t==='bay'||t==='strait'))return'vinh';if(c==='natural'&&t==='wetland')return'dam';return null}
const typeCompat=(want,got)=>!!got&&(want===got||(want==='kenh'&&got==='rach')||(want==='rach'&&got==='kenh')||(['muong','suoi'].includes(want)&&got==='rach')||
  (['ao','dam','ho'].includes(want)&&got==='ho')||(want==='lach'&&['song','rach'].includes(got)));
const provFold=p=>E.ENT_FOLD(p==='TP.HCM'||/ho chi minh|tp\.?hcm/i.test(E.ENT_FOLD(p||''))?'Hồ Chí Minh':p||'');
const nomiURL=q=>`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=10&q=${encodeURIComponent(q)}`;

// ứng viên cho 1 sự kiện. nominatim(url) → mảng kết quả (tiêm vào để test / để tôn trọng giới hạn 1 yêu cầu/giây)
// lookup(core, type) → [{name, kind, lat, lon, osm_id}] từ bảng entities (danh bạ OSM) – dùng khi Nominatim không trả đối tượng nước nào
async function candidatesFor(ev,{nominatim,lookup=null,maxMentions=2}={}){
  // tên nơi: tiêu đề + nơi job tin đã trích; không có gì thì dùng đoạn trích thân bài (documents.excerpt)
  let text=[ev.title,ev.place_text].filter(Boolean).join(' | ');let mentions=E.entWaterMentions(text);
  if(!mentions.length&&ev.excerpt){mentions=E.entWaterMentions(ev.excerpt);text+=' | '+ev.excerpt}
  mentions=mentions.slice(0,maxMentions);const out=[];const pv=ev.province?provFold(ev.province):'';const pvName=ev.province?(pv==='ho chi minh'?'Hồ Chí Minh':ev.province):'';
  // lỗi Nominatim (bị chặn / giới hạn lượt) ĐẾM riêng – không coi là "không có vị trí" (geocodeEvents không đánh dấu đã thử)
  let errors=0;const ask=async q=>{try{return(await nominatim(nomiURL(q)))||[]}catch(e){errors++;return[]}};
  for(const m of mentions){const name=m.park||m.hydro||m.text.replace(/^(hồ điều hòa|hồ điều hoà|hồ thủy điện|hồ thuỷ điện|hồ chứa|cửa sông|nhánh sông|\S+)\s+/i,'');
    // thử lần lượt: "<loại> <tên>, <tỉnh>" → "<loại> <tên>" → riêng tên; hồ công viên: tên công viên; hồ thuỷ điện: "thủy điện <tên>"
    const qs=m.park?[`công viên ${name}${pvName?', '+pvName:''}`,`công viên ${name}`]:m.hydro?[`hồ thủy điện ${name}`,`thủy điện ${name}`]:
      [`${TYPE_WORD[m.type]||''} ${name}${pvName?', '+pvName:''}`.trim(),...(pvName?[`${TYPE_WORD[m.type]||''} ${name}`.trim()]:[]),name];
    let water=[],roads=[];for(const q of [...new Set(qs)]){const hits=await ask(q);
      water=hits.map(h=>({h,wt:osmWaterType(h)||(m.park&&isPark(h)?'ho':null)||(m.hydro&&isHydro(h)?'ho':null)})).filter(x=>x.wt);if(water.length)break;
      // OSM không có đường nước mà có ĐƯỜNG PHỐ mang đúng tên kênh/rạch ("Kênh Chín Tế") – đường ven kênh → ứng viên khu vực (chờ duyệt)
      if(!roads.length&&/^(kenh|rach)$/.test(m.type))roads=hits.filter(h=>h.category==='highway'&&E.entParseWater(h.name||'').core===m.core&&/^(kenh|kinh|rach)\s/.test(E.ENT_FOLD(h.name||'')))}
    if(!water.length&&roads.length){const pvOk=h=>pv?E.ENT_FOLD(h.display_name).includes(pv)||oldProv(h.display_name,pv):null;const rs=roads.filter(h=>pvOk(h)!==false);
      if(rs.length){const h=rs[0];out.push({lat:+(+h.lat).toFixed(5),lon:+(+h.lon).toFixed(5),label:String(h.display_name||'').split(',').slice(0,3).join(',')+' – đường ven kênh (chưa rõ vị trí lòng kênh)',
        water_type:'area',score:pvOk(h)?.55:.45,why:['đường phố cùng tên kênh',...(pvOk(h)?['đúng tỉnh']:[]),'chỉ là khu vực – cần chạm đúng lòng kênh khi duyệt'],source:'nominatim (đường ven kênh)',mention:m.text,osm:`${h.osm_type||''}/${h.osm_id||''}`})}}
    if(!water.length&&lookup){let ents=[];try{ents=await lookup(m.core,m.type)}catch(e){}
      // danh bạ không có tỉnh → provOk = null (không cộng, không trừ); nhiều cụm cùng tên → không "duy nhất" → chờ duyệt
      water=ents.map(x=>({h:{name:x.name,lat:x.lat,lon:x.lon,display_name:x.name+' (danh bạ OSM)',osm_type:'way',osm_id:String(x.osm_id||'').replace(/^way\//,''),__gaz:true},wt:x.kind==='muong'?'rach':x.kind}))}
    const feats=water.map(({h,wt})=>{let core=E.entParseWater(h.name||'').core;
      if(m.park)core='cong vien '+E.ENT_FOLD(h.name||'').replace(/^(cong vien|ho)\s+/,'').trim();
      if(m.hydro)core=E.ENT_FOLD(h.name||'').replace(/^(nha may\s+)?(ho\s+)?(thuy dien|ho chua)\s+/,'').trim();
      const exact=core===m.core;
      return{h,wt,exact,sim:E.entSim(core,m.core),typeOk:typeCompat(m.type,wt),provOk:h.__gaz?null:pv?E.ENT_FOLD(h.display_name).includes(pv)||oldProv(h.display_name,pv):null}});
    const uniq=feats.filter(f=>f.exact&&f.provOk!==false).length===1;
    for(const f of feats){const sc=E.entScore({nameExact:f.exact,nameSim:f.sim,typeOk:f.typeOk,provOk:f.provOk,unique:uniq&&f.exact,hasGeom:/way|relation/.test(f.h.osm_type||'')});
      out.push({lat:+(+f.h.lat).toFixed(5),lon:+(+f.h.lon).toFixed(5),label:String(f.h.display_name||'').split(',').slice(0,3).join(','),water_type:f.wt,
        score:sc.score,why:sc.why,source:f.h.__gaz?'danh bạ OSM':'nominatim',mention:m.text,osm:`${f.h.osm_type||''}/${f.h.osm_id||''}`})}}
  // KHÔNG có vùng nước nào: thử KHU VỰC (xã/phường/bãi biển) – điểm trần 0,6 → luôn chờ người duyệt, ghi rõ "chưa rõ vùng nước"
  let areas=[];
  if(!out.length){areas=E.entAreaMentions(text).slice(0,2);
    for(const a of areas){const q=`${a.kind==='admin'?a.word:''} ${a.name}${pvName?', '+pvName:''}`.trim();const hits=await ask(q);
      for(const h of hits){const isAdm=(h.category==='boundary'&&h.type==='administrative')||h.category==='place';const isBeach=h.category==='natural'&&/beach|coastline|bay/.test(h.type);
        if(!(a.kind==='admin'?isAdm:isAdm||isBeach))continue;const core=E.ENT_FOLD(h.name||'').replace(/^(xa|phuong|thi tran|dac khu|bai bien|bai tam)\s+/,'').trim();
        const exact=core===E.ENT_FOLD(a.name);const provOk=pv?E.ENT_FOLD(h.display_name).includes(pv)||oldProv(h.display_name,pv):null;if(!exact||provOk===false)continue;
        const sc=Math.min(.6,(exact?.35:0)+(provOk?.2:0)+.05);
        out.push({lat:+(+h.lat).toFixed(5),lon:+(+h.lon).toFixed(5),label:String(h.display_name||'').split(',').slice(0,3).join(',')+' – khu vực (chưa rõ vùng nước)',water_type:'area',
          score:+sc.toFixed(2),why:['khớp tên '+(a.kind==='admin'?'xã/phường':'bờ biển'),...(provOk?['đúng tỉnh']:[]),'chỉ là khu vực – cần chọn vùng nước khi duyệt'],source:'nominatim (khu vực)',mention:a.text,osm:`${h.osm_type||''}/${h.osm_id||''}`})}}}
  // trùng toạ độ (cùng đối tượng qua 2 lần hỏi) → giữ điểm cao
  const seen=new Map();for(const c of out){const k=c.osm||c.lat+','+c.lon;const o=seen.get(k);if(!o||c.score>o.score)seen.set(k,c)}
  const cands=[...seen.values()].sort((a,b)=>b.score-a.score).slice(0,5);
  const decision=E.entDecide(cands);if(decision.status==='auto'&&decision.best.water_type==='area')decision.status='review';
  return{mentions,areas,cands,decision,errors}}
const isPark=h=>(h.category==='leisure'&&h.type==='park')||h.type==='park';
const isHydro=h=>(h.category==='power'&&/plant|generator/.test(h.type))||h.type==='reservoir'||h.type==='dam';
// Nominatim còn ghi tỉnh CŨ (trước sáp nhập 2025): Thái Bình → Hưng Yên, Phú Yên → Đắk Lắk, Quảng Bình → Quảng Trị…
const PROV_OLD={'hung yen':['thai binh'],'dak lak':['phu yen'],'quang tri':['quang binh'],'ninh binh':['ha nam','nam dinh'],'phu tho':['vinh phuc','hoa binh'],
  'bac ninh':['bac giang'],'thai nguyen':['bac kan'],'tuyen quang':['ha giang'],'lao cai':['yen bai'],'hai phong':['hai duong'],'hue':['thua thien hue'],
  'da nang':['quang nam'],'quang ngai':['kon tum'],'gia lai':['binh dinh'],'khanh hoa':['ninh thuan'],'lam dong':['dak nong','binh thuan'],'dong nai':['binh phuoc'],
  'ho chi minh':['binh duong','ba ria'],'tay ninh':['long an'],'dong thap':['tien giang'],'vinh long':['ben tre','tra vinh'],'can tho':['soc trang','hau giang'],
  'ca mau':['bac lieu'],'an giang':['kien giang']};
const oldProv=(disp,pv)=>(PROV_OLD[pv]||[]).some(o=>E.ENT_FOLD(disp).includes(o))||null;

// Nominatim: ≤ 1 yêu cầu/giây, thử lại khi bị giới hạn (429 / trang lỗi không phải JSON); lỗi hẳn → ném lỗi (không coi là "không có")
function politeNominatim(fetchJson,{minMs=1100,retries=3}={}){let last=0;
  const f=async url=>{for(let i=0;;i++){const w=minMs*(i?2**i:1)-(Date.now()-last);if(w>0)await new Promise(r=>setTimeout(r,w));last=Date.now();
    try{return await fetchJson(url)}catch(e){if(i>=retries)throw e}}};f.__polite=true;return f}

// chạy cho danh sách sự kiện, ghi ứng viên + trạng thái. sleepMs: Nominatim yêu cầu ≤ 1 yêu cầu/giây
// tra danh bạ entities theo tên (đủ loại từ chỉ loại nước đồng nghĩa: kênh/kinh, rạch/suối/mương)
function dbLookup(db){const VAR={song:['song'],kenh:['kenh','kinh'],rach:['rach','suoi','muong','lach'],ho:['ho'],muong:['muong','rach'],suoi:['suoi','rach']};
  return async(core,type)=>{const names=(VAR[type]||[type]).map(t=>t+' '+core);return db.get('entities',{name_fold:['in',names]},{limit:20})}}
async function geocodeEvents(db,events,{nominatim,sleepMs=1100,actor='job:geocode',propagate=false,gazetteer=true}={}){const st={n:0,auto:0,review:0,none:0};
  const lookup=gazetteer?dbLookup(db):null;
  for(const ev of events){if(ev.lat!=null||['approved','rejected','auto'].includes(ev.loc_status))continue;st.n++;
    if(ev.excerpt===undefined)ev.excerpt=await excerptOf(db,ev.id);
    let r;try{r=await candidatesFor(ev,{nominatim,lookup})}catch(e){st.err=(st.err||0)+1;continue}
    if(sleepMs&&!nominatim.__polite)await new Promise(x=>setTimeout(x,sleepMs*Math.max(1,r.mentions.length+r.areas.length)));
    if(r.errors&&!r.cands.length){st.loi_nominatim=(st.loi_nominatim||0)+1;continue}   // để lượt sau thử lại
    // tin đang CHỜ DUYỆT (chưa ai duyệt) được tính lại: không ra gì → giữ nguyên ứng viên cũ; ra ứng viên → thay ứng viên cũ
    if(ev.loc_status==='review'){if(!r.cands.length){st.giu_cu=(st.giu_cu||0)+1;continue}
      try{await db.remove('event_locations',{event_id:ev.id,status:'candidate'})}catch(e){}st.tinh_lai=(st.tinh_lai||0)+1}
    const status=r.decision.status;st[status]++;
    if(r.cands.length)await db.insert('event_locations',r.cands.map(c=>({event_id:ev.id,lat:c.lat,lon:c.lon,label:c.label,water_type:c.water_type,score:c.score,why:c.why,source:c.source,
      status:status==='auto'&&c===r.decision.best?'auto':'candidate'})));
    // loc_confidence 0 = ĐÃ THỬ mà không ra (lượt sau ưu tiên tin chưa thử; --retry thử lại hết khi quy tắc đổi)
    const patch={loc_status:status,loc_confidence:r.decision.best?r.decision.best.score:0,updated_at:new Date().toISOString()};
    if(status==='auto'){patch.lat=r.decision.best.lat;patch.lon=r.decision.best.lon;patch.status='inferred'}
    await db.update('events',{id:ev.id},patch);
    if(status==='auto'){await audit(db,{actor,action:'geocode.auto',entity:'events',entity_id:ev.id,detail:{score:r.decision.best.score,why:r.decision.best.why,label:r.decision.best.label}});
      if(propagate)await propagateNews(db,ev.id,r.decision.best,'M2 tự định vị');}}
  return st}
// đoạn trích thân bài của tin (documents.excerpt, M1) – để tìm tên nơi khi tiêu đề không có
async function excerptOf(db,id){try{const l=await db.get('event_documents',{event_id:id},{limit:3});if(!l.length)return null;
    const d=await db.get('documents',{id:['in',l.map(x=>x.document_id)]},{limit:3});return d.map(x=>x.excerpt).filter(Boolean).join(' ')||null}catch(e){return null}}
// đưa toạ độ đã chốt về bảng tin app đang đọc (pollution_news) để app dùng ngay
async function propagateNews(db,id,c,via){try{await db.update('pollution_news',{id,lat:['is',null]},{lat:c.lat,lon:c.lon,geo_via:`${via} (${c.label||''}; tin cậy ${c.score??'duyệt tay'})`.slice(0,200)})}catch(e){}}

async function pendingReview(db,{limit=30}={}){const evs=await db.get('events',{loc_status:'review'},{order:'occurred_on.desc',limit});
  // ứng viên của mọi tin: 1 truy vấn (trước: 1 truy vấn / tin)
  const all=evs.length?await db.get('event_locations',{event_id:['in',evs.map(e=>e.id)]},{order:'score.desc'}):[];
  return evs.map(e=>({...e,candidates:all.filter(c=>String(c.event_id)===String(e.id)).map(c=>({id:c.id,lat:c.lat,lon:c.lon,label:c.label,water_type:c.water_type,score:c.score,why:c.why}))}))}
// duyệt: {pick: id ứng viên} | {lat,lon} | {reject:true}
async function review(db,eventId,{pick,lat,lon,reject,reviewer,note},{propagate=false}={}){if(!reviewer)throw new Error('cần người duyệt');
  const ev=(await db.get('events',{id:eventId}))[0];if(!ev)throw new Error('không có sự kiện '+eventId);const now=new Date().toISOString();
  const cands=await db.get('event_locations',{event_id:eventId});
  if(reject){if(cands.length)await db.update('event_locations',{event_id:eventId},{status:'rejected',reviewer,reviewed_at:now});
    await db.update('events',{id:eventId},{loc_status:'rejected',updated_at:now});await audit(db,{actor:reviewer,action:'geocode.reject',entity:'events',entity_id:eventId,detail:{note:note||null}});return{status:'rejected'}}
  let c=null;if(pick!=null){c=cands.find(x=>String(x.id)===String(pick));if(!c)throw new Error('không có ứng viên '+pick)}
  else if(isFinite(lat)&&isFinite(lon)&&lat>=6&&lat<=24&&lon>=102&&lon<=118){c=(await db.insert('event_locations',{event_id:eventId,lat:+lat,lon:+lon,label:'nhập tay',score:1,why:['người duyệt nhập'],source:'manual',status:'approved',reviewer,reviewed_at:now}))[0]}
  else throw new Error('cần chọn ứng viên hoặc nhập toạ độ trong Việt Nam');
  // 2 lệnh cập nhật thay vì 1 lệnh / ứng viên: ứng viên khác → loại, ứng viên chọn → duyệt
  if(cands.some(x=>String(x.id)!==String(c.id)))await db.update('event_locations',{event_id:eventId,id:['neq',c.id]},{status:'rejected',reviewer,reviewed_at:now});
  await db.update('event_locations',{id:c.id},{status:'approved',reviewer,reviewed_at:now});
  await db.update('events',{id:eventId},{lat:c.lat,lon:c.lon,loc_status:'approved',loc_confidence:1,status:'observed',updated_at:now});
  await audit(db,{actor:reviewer,action:'geocode.approve',entity:'events',entity_id:eventId,detail:{lat:c.lat,lon:c.lon,label:c.label,note:note||null}});
  if(propagate)await propagateNews(db,eventId,{...c,score:null},'Duyệt tay');
  return{status:'approved',lat:c.lat,lon:c.lon}}
module.exports={politeNominatim,excerptOf,entAreaMentions:E.entAreaMentions,dbLookup,candidatesFor,geocodeEvents,pendingReview,review,osmWaterType,typeCompat,nomiURL};
