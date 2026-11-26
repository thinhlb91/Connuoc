// ================= M5 – HỒ SƠ SỰ CỐ: phân tích ban đầu từ nguồn mở (không phải điều phối ứng cứu) =================
// Vòng đời nhẹ: moi → dinh_vi → can_xac_minh → theo_doi → dong (mọi bước ghi case_activity + audit_log).
// Hồ sơ tự sinh: dòng thời gian tin liên quan · vị trí (ứng viên / đã chốt) · nguồn PHÍA TRÊN và đối tượng PHÍA DƯỚI (M3) ·
// số đo gần nhất (M6) · đánh giá v2 (M4) · việc cần xác minh · điểm lấy mẫu đề xuất · điều chưa biết.
// Ngôn ngữ: "nguồn có khả năng liên quan", KHÔNG BAO GIỜ "thủ phạm / gây ra" (guardText chặn).
'use strict';
const crypto=require('crypto');
const {audit}=require('./keys');
const {summarize,CLASS_TXT}=require('./measure');
// + sang_loc (Sàng lọc: có đáng mở hồ sơ không, tin trùng / tin cũ?) và luu_tru (Lưu trữ: đóng hẳn, chỉ đọc) – 25/11/2026,
//   cần migration 20261126000000_ho_so_sang_loc_dinh_kem.sql (ràng buộc trạng thái + bảng case_items)
const STATES=['moi','sang_loc','dinh_vi','can_xac_minh','theo_doi','dong','luu_tru'];
const STATE_TXT={moi:'Mới',sang_loc:'Sàng lọc',dinh_vi:'Đang định vị',can_xac_minh:'Cần xác minh',theo_doi:'Theo dõi',dong:'Đóng',luu_tru:'Lưu trữ'};
const NEXT={moi:['sang_loc','dinh_vi','dong'],sang_loc:['dinh_vi','can_xac_minh','dong'],dinh_vi:['can_xac_minh','dong'],can_xac_minh:['theo_doi','dinh_vi','dong'],
  theo_doi:['can_xac_minh','dong'],dong:['theo_doi','luu_tru'],luu_tru:[]};
// cụm từ cáo buộc → cách nói trung tính
const BANNED=[[/thủ phạm/gi,'nguồn có khả năng liên quan'],[/gây ra ô nhiễm/gi,'có khả năng liên quan tới ô nhiễm'],[/gây ô nhiễm/gi,'có khả năng liên quan tới ô nhiễm'],
  [/xả trộm/gi,'xả thải (theo tin báo, chưa xác minh)'],[/là nguyên nhân/gi,'có thể là một yếu tố'],[/chắc chắn (do|bởi)/gi,'có khả năng $1']];
function guardText(s){let t=String(s==null?'':s);for(const [re,rep] of BANNED)t=t.replace(re,rep);return t}
const guardDeep=o=>typeof o==='string'?guardText(o):Array.isArray(o)?o.map(guardDeep):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,guardDeep(v)])):o;
const isRes=s=>s.kind==='residential'||s.icon==='🏘️'||/khu dân cư/i.test(s.name||'');   // CN.flowAt không có 'kind', chỉ biểu tượng + tên
// mã loại OSM → tiếng Việt (công trình, đối tượng hạ lưu)
const KIND_VI={dam:'đập',weir:'đập dâng',sluice_gate:'cống',lock_gate:'âu thuyền',pumping_station:'trạm bơm',hydropower:'thủy điện',
  aquaculture:'ao / vùng nuôi',water_intake:'điểm lấy nước',bathing:'bãi tắm',fishing:'điểm câu',other:'khác'};
const kindVi=k=>KIND_VI[k]||k||'';
const km=m=>m==null?'?':m<1000?Math.round(m)+' m':(m/1000).toFixed(1).replace('.',',')+' km';

// điểm lấy mẫu đề xuất (thiết kế thượng lưu – gần nguồn – hạ lưu – điểm nền), lấy trên chính đường nước đã lần
function samplingPlan(flow,annot){const out=[];const P=flow&&flow.snap;if(!P)return out;
  const up=(flow.up||[]).filter(s=>Array.isArray(s)&&s.length===2),down=(flow.down||[]).filter(s=>Array.isArray(s)&&s.length===2);
  const far=(segs,tgt)=>{let best=null,bd=-1;for(const [,b] of segs){const d=Math.hypot((b[0]-P[0])*110.5,(b[1]-P[1])*109);if(Math.abs(d-tgt)<Math.abs(bd-tgt)||bd<0){bd=d;best=b}}return best};
  out.push({role:'tai_cho',name:'Tại điểm sự cố',lat:P[0],lon:P[1],why:'đối chiếu trực tiếp với tin / quan sát'});
  const src=(flow.sources||[]).find(s=>s.side==='up'&&!isRes(s));
  if(src&&src.path&&src.path.length>1){const q=src.path[1];out.push({role:'gan_nguon',name:'Hạ lưu sát '+(src.name||'nguồn').slice(0,60),lat:q[0],lon:q[1],why:'phân biệt đóng góp của nguồn có khả năng liên quan gần nhất'})}
  const u=far(up,2);if(u)out.push({role:'thuong_luu',name:'Thượng lưu ~2 km',lat:u[0],lon:u[1],why:'nước "trước khi" tới khu vực sự cố'});
  const d=far(down,1.5);if(d)out.push({role:'ha_luu',name:'Hạ lưu ~1,5 km',lat:d[0],lon:d[1],why:'mức lan xuống hạ lưu'+(flow.tidal?' (vùng triều: lấy cả lúc triều lên và triều rút)':'')});
  const rc=(annot&&annot.downstream||[])[0];if(rc)out.push({role:'doi_tuong',name:'Gần '+(rc.name||rc.kind),lat:rc.lat,lon:rc.lon,why:'đối tượng có thể chịu ảnh hưởng'});
  const b=far(up,5);if(b)out.push({role:'diem_nen',name:'Điểm nền ~5 km thượng lưu',lat:b[0],lon:b[1],why:'mức nền của dòng nước khi không có sự cố'});
  return out.map(x=>({...x,lat:+(+x.lat).toFixed(5),lon:+(+x.lon).toFixed(5),params:'pH, DO, BOD5, COD, NH4+, Coliform (+ kim loại nếu nghi xả công nghiệp)'}))}

// dựng hồ sơ (thuần – không gọi mạng). ctx do routes gom: related, candidates, flow (CN.flowAt), annot (M3), measurements, assessment (M4), salinity
function buildDossier({event,related=[],candidates=[],flow=null,annot=null,measurements=[],assessment=null,salinity=null,now=Date.now()}){
  const located=event.lat!=null;const unknowns=[],checklist=[];
  const timeline=[event,...related].filter(Boolean).map(e=>({date:String(e.occurred_on||e.date||'').slice(0,10),kinds:e.kinds||e.kind||[],title:e.title,url:e.url||null,source:e.source||null,
    where:e.lat!=null?'có toạ độ':'chưa định vị',id:e.id})).sort((a,b)=>b.date.localeCompare(a.date));
  const blk=new Map(((annot&&annot.blocked)||[]).map(b=>[b.name,b]));
  const ups=((flow&&flow.sources)||[]).filter(s=>s.side==='up'&&!isRes(s)).slice(0,6).map(s=>{const b=blk.get(s.name);
    return{name:s.name,kind:s.kind||s.icon||null,dist:km(s.along),label:b?(b.effect==='bi_chan'?'ít khả năng liên quan (sau đập)':'nguồn có khả năng liên quan (dòng bị điều tiết)'):'nguồn có khả năng liên quan',blocked:b?b.text:null}});
  const downs=(annot&&annot.downstream||[]).slice(0,8).map(r=>({name:r.name||r.kind,kind:r.kind,dist:km(r.distM)}));
  const samples=summarize(measurements||[]);
  // việc cần xác minh
  checklist.push({k:'vi_tri',t:'Xác nhận vị trí sự cố',done:event.loc_status==='approved',hint:located?`đang dùng ${event.loc_status==='auto'?'vị trí tự định vị (suy luận)':'vị trí đã duyệt'}`:`${candidates.length} ứng viên chờ chọn`});
  checklist.push({k:'nguon',t:'Kiểm tra nguồn gốc tin (bài gốc, ngày, cơ quan nêu)',done:false,hint:`${timeline.length} tin liên quan`});
  checklist.push({k:'tram',t:'Tìm trạm quan trắc / số đo gần nhất',done:samples.length>0,hint:samples.length?`${samples.length} mẫu đã duyệt gần đó`:'chưa có số đo trong CSDL'});
  checklist.push({k:'dong_chay',t:'Đối chiếu hướng dòng chảy và công trình (đập, cống)',done:false,hint:annot&&annot.note||(flow?'đã lần dòng chảy':'chưa lần được dòng chảy')});
  checklist.push({k:'doi_tuong',t:'Xác định đối tượng có thể chịu ảnh hưởng ở hạ lưu',done:downs.length>0,hint:downs.length?`${downs.length} đối tượng`:'không thấy điểm lấy nước / ao nuôi trên OSM'});
  checklist.push({k:'lay_mau',t:'Đề xuất và thực hiện lấy mẫu',done:false,hint:'xem danh sách điểm lấy mẫu'});
  if(!located)unknowns.push('Chưa có vị trí chắc chắn – mọi phân tích dòng chảy là tạm.');
  if(!samples.length)unknowns.push('Chưa có số đo hoá học / vi sinh tại khu vực – mức ô nhiễm là SUY LUẬN.');
  if(!flow)unknowns.push('Chưa lần được dòng chảy (thiếu dữ liệu đường nước quanh điểm).');
  if(annot&&annot.structures&&annot.structures.length)unknowns.push('Trạng thái vận hành đập/cống không rõ – nước có thể bị chặn hoặc điều tiết.');
  unknowns.push('Lưu lượng dùng giá trị trung bình nhiều năm, không phải lưu lượng ngày xảy ra sự cố.');
  const d={version:'dossier-1.0',generated:new Date(now).toISOString(),
    event:{id:event.id,title:event.title,kinds:event.kinds||[],date:String(event.occurred_on||'').slice(0,10),province:event.province||null,
      location:located?{lat:event.lat,lon:event.lon,status:event.loc_status||'none',confidence:event.loc_confidence??null}:null},
    candidates:candidates.slice(0,5).map(c=>({id:c.id,lat:c.lat,lon:c.lon,label:c.label,score:c.score,why:c.why})),
    timeline,upstream:ups,downstream:downs,structures:(annot&&annot.structures||[]).map(s=>({kind:s.kind,name:s.name,dist:km(s.distM)})),
    flow:flow?{tidal:!!flow.tidal,upKm:flow.upKm??null,downKm:flow.downKm??null,verdict:flow.verdict?flow.verdict.label:null,confidence:annot?annot.confidence:null,
      flags:annot?annot.flags:[],flag_text:annot?annot.flag_text||[]:[]}:null,
    hypotheses:suggestHypotheses(event,flow,ups,downs,annot),
    measurements:samples.slice(0,10).map(s=>({at:String(s.at).slice(0,10),class:s.class?CLASS_TXT[s.class]:null,health:s.health.ok?'đạt Bảng 1':s.health.exceed.map(x=>x.name).join(', ')+' vượt Bảng 1',values:s.values})),
    salinity:salinity||null,assessment,checklist,sampling:samplingPlan(flow,annot),unknowns,
    disclaimer:'Hồ sơ phân tích ban đầu từ nguồn mở và mô hình. Không phải kết luận về nguyên nhân hay trách nhiệm; "nguồn có khả năng liên quan" chỉ là quan hệ không gian / dòng chảy, cần xác minh bằng số đo và cơ quan có thẩm quyền.'};
  return guardDeep(d)}

// ---------- giả thuyết cạnh tranh (tự sinh – người dùng đánh giá ủng hộ / bác bỏ) ----------
// Luôn ≥ 2 giả thuyết, gồm cả giả thuyết "không do nguồn thải" – tránh dồn kết luận vào 1 nguồn gần nhất.
function suggestHypotheses(event,flow,ups,downs,annot){const H=[];const kinds=(event.kinds||[]).join(' ');let n=0;const id=()=>'h'+(++n);
  for(const u of ups.filter(u=>!u.blocked).slice(0,2))H.push({id:id(),text:`Nước thải từ ${u.name} (cách ${u.dist} ngược dòng) có khả năng liên quan`,
    basis:['quan hệ dòng chảy (mô hình)','khoảng cách '+u.dist],test:'Lấy mẫu sát hạ lưu nguồn này và ở thượng lưu nguồn; so BOD5, COD, NH4+ (và kim loại nếu là khu công nghiệp).'});
  const res=((flow&&flow.sources)||[]).some(s=>s.side==='up'&&isRes(s));
  if(res)H.push({id:id(),text:'Nước thải sinh hoạt từ khu dân cư phía trên (chưa qua xử lý)',basis:['khu dân cư trên đường nước'],test:'Coliform, NH4+, BOD5 tăng dần theo hướng khu dân cư.'});
  if(/cá chết/.test(kinds))H.push({id:id(),text:'Cá chết do thiếu ôxy hoà tan (thời tiết, tảo nở hoa, mật độ nuôi) – không do xả thải',basis:['tin nêu cá chết'],
    test:'Đo DO lúc sáng sớm; hỏi thời tiết 3 ngày trước; xem có lồng bè / ao nuôi dày đặc không.'});
  if((annot&&annot.blocked||[]).length)H.push({id:id(),text:'Nguồn phía sau đập/cống – chỉ liên quan khi công trình xả nước',basis:annot.blocked.slice(0,2).map(b=>b.text),test:'Hỏi lịch vận hành đập/cống quanh ngày xảy ra sự cố.'});
  H.push({id:id(),text:'Nguồn khác chưa có trên bản đồ (cống xả, ghe tàu, nước mưa chảy tràn, đổ thải tự phát)',basis:['dữ liệu nguồn thải OSM chưa đầy đủ'],test:'Khảo sát dọc bờ 1–2 km thượng lưu; hỏi người dân địa phương.'});
  return H.map(h=>({...h,status:'mo',auto:true}))}
const HYP_STATUS={mo:'Đang mở',ung_ho:'Được ủng hộ',bac_bo:'Bị bác bỏ',chua_ro:'Chưa rõ'};
// ghép phần tự sinh (dossier) với phần người dùng sửa (cases.extra)
function caseView(dossier,extra){const x=extra||{};const hx=x.hypotheses||{},tx=x.tasks||{};
  const hyps=[...((dossier&&dossier.hypotheses)||[]),...(x.custom_hypotheses||[])].map(h=>{const e=hx[h.id]||{};return{...h,status:e.status||h.status||'mo',status_text:HYP_STATUS[e.status||h.status||'mo'],notes:e.notes||[]}});
  const tasks=[...((dossier&&dossier.checklist)||[]).map(c=>({k:c.k,t:c.t,hint:c.hint,auto_done:!!c.done,custom:false})),...(x.custom_tasks||[]).map(c=>({k:c.k,t:c.t,hint:c.hint||'',auto_done:false,custom:true}))]
    .map(c=>{const e=tx[c.k]||{};return{...c,done:e.done!=null?!!e.done:c.auto_done,note:e.note||null,assignee:e.assignee||null,due:e.due||null,by:e.by||null,at:e.at||null}});
  return{hypotheses:hyps,tasks}}
async function updateHypothesis(db,c,q,{actor}){const x={...(c.extra||{})};x.hypotheses={...(x.hypotheses||{})};x.custom_hypotheses=[...(x.custom_hypotheses||[])];let id=q.id;
  if(!id){const text=guardText(String(q.text||'').trim()).slice(0,300);if(!text)throw new Error('cần nội dung giả thuyết');if(x.custom_hypotheses.length>=20)throw new Error('tối đa 20 giả thuyết tự thêm');
    id='u'+crypto.randomBytes(3).toString('hex');x.custom_hypotheses.push({id,text,basis:[],test:q.test?guardText(String(q.test)).slice(0,300):'',auto:false,status:'mo'})}
  else if(!caseView(c.dossier,c.extra).hypotheses.some(h=>h.id===id))throw new Error('không có giả thuyết '+id);
  const e={...(x.hypotheses[id]||{})};if(q.status!=null){if(!HYP_STATUS[q.status])throw new Error('trạng thái giả thuyết không hợp lệ');e.status=q.status}
  if(q.note){e.notes=[...(e.notes||[]),{at:new Date().toISOString(),by:actor,side:q.side==='phan_bac'?'phan_bac':'ung_ho',text:guardText(String(q.note)).slice(0,500)}].slice(-30)}
  x.hypotheses[id]=e;await db.update('cases',{id:c.id},{extra:x,updated_at:new Date().toISOString()});
  await db.insert('case_activity',{case_id:c.id,actor,action:'hypothesis',from_state:null,to_state:null,note:`${id}${q.status?' → '+HYP_STATUS[q.status]:''}${q.note?': '+guardText(String(q.note)).slice(0,120):''}`});
  await audit(db,{actor,action:'case.hypothesis',entity:'cases',entity_id:c.id,detail:{id,status:q.status||null}});return caseView(c.dossier,x)}
async function updateTask(db,c,q,{actor}){const x={...(c.extra||{})};x.tasks={...(x.tasks||{})};x.custom_tasks=[...(x.custom_tasks||[])];let k=q.k;
  if(!k){const t=guardText(String(q.text||'').trim()).slice(0,200);if(!t)throw new Error('cần nội dung việc');if(x.custom_tasks.length>=30)throw new Error('tối đa 30 việc tự thêm');
    k='t'+crypto.randomBytes(3).toString('hex');x.custom_tasks.push({k,t})}
  else if(!caseView(c.dossier,c.extra).tasks.some(t=>t.k===k))throw new Error('không có việc '+k);
  const e={...(x.tasks[k]||{})};if(q.done!=null)e.done=!!q.done;if(q.note!=null)e.note=guardText(String(q.note)).slice(0,300)||null;if(q.assignee!=null)e.assignee=String(q.assignee).slice(0,60)||null;
  if(q.due!=null){const d=String(q.due).slice(0,10);if(d&&!/^\d{4}-\d{2}-\d{2}$/.test(d))throw new Error('hạn dạng YYYY-MM-DD');e.due=d||null}
  e.by=actor;e.at=new Date().toISOString();x.tasks[k]=e;await db.update('cases',{id:c.id},{extra:x,updated_at:new Date().toISOString()});
  await db.insert('case_activity',{case_id:c.id,actor,action:'task',from_state:null,to_state:null,note:`${k}${q.done!=null?(q.done?' ✓ xong':' ☐ mở lại'):''}${q.note?': '+String(q.note).slice(0,120):''}`});
  await audit(db,{actor,action:'case.task',entity:'cases',entity_id:c.id,detail:{k,done:q.done??null}});return caseView(c.dossier,x)}

// ---------- vòng đời ----------
async function createCase(db,event,{actor,dossier}){const id='cs_'+crypto.randomBytes(6).toString('hex');
  const st=event.lat!=null?'can_xac_minh':'dinh_vi';
  const row=(await db.insert('cases',{id,event_id:event.id,title:guardText(event.title).slice(0,200),state:st,owner:actor,dossier:dossier||null}))[0];
  await db.insert('case_activity',{case_id:id,actor,action:'create',from_state:null,to_state:st,note:'tạo hồ sơ từ sự kiện '+event.id});
  await audit(db,{actor,action:'case.create',entity:'cases',entity_id:id,detail:{event:event.id}});return row}
async function transition(db,caseId,to,{actor,note}){const c=(await db.get('cases',{id:caseId}))[0];if(!c)throw new Error('không có hồ sơ '+caseId);
  if(!STATES.includes(to))throw new Error('trạng thái không hợp lệ');if(!(NEXT[c.state]||[]).includes(to))throw new Error(`không chuyển được ${STATE_TXT[c.state]} → ${STATE_TXT[to]}`);
  if(to==='dong'&&!note)throw new Error('đóng hồ sơ phải ghi lý do');
  if(to==='luu_tru'&&!note)throw new Error('lưu trữ hồ sơ phải ghi lý do');
  await db.update('cases',{id:caseId},{state:to,updated_at:new Date().toISOString()});
  await db.insert('case_activity',{case_id:caseId,actor,action:'state',from_state:c.state,to_state:to,note:guardText(note||'')});
  await audit(db,{actor,action:'case.state',entity:'cases',entity_id:caseId,detail:{from:c.state,to,note:note||null}});return{id:caseId,from:c.state,to}}

// ---------- xuất ----------
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function renderHTML(d,{state='moi',activity=[],items=[],view=null}={}){const HY=view?view.hypotheses:(d.hypotheses||[]);const L=(a,f)=>a&&a.length?`<ul>${a.map(f).join('')}</ul>`:'<p class="m">Không có.</p>';const ev=d.event;
  const A=d.assessment;const ass=A?`<p><b>${esc(A.label)}</b> · trạng thái: ${esc(A.state)}${A.needsEvidence?' · cần xác minh':''}</p>${L(A.notes,n=>`<li>${esc(n)}</li>`)}`:'<p class="m">Chưa đánh giá.</p>';
  return`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hồ sơ sự cố – ${esc(ev.title).slice(0,60)}</title>
<style>:root{--bg:#fff;--fg:#1b1f24;--m:#5b6570;--ln:#d9e0e4;--ac:#0b6e63}@media(prefers-color-scheme:dark){:root{--bg:#0f1418;--fg:#e8edf0;--m:#9aa6af;--ln:#26313a;--ac:#4fd1b5}}
body{background:var(--bg);color:var(--fg);font:15px/1.55 system-ui,sans-serif;margin:0 auto;max-width:860px;padding:16px}h1{font-size:21px;margin:.2em 0}h2{font-size:16px;color:var(--ac);border-bottom:1px solid var(--ln);padding-bottom:3px;margin-top:1.4em}
.m{color:var(--m)}table{border-collapse:collapse;width:100%;font-size:13.5px}td,th{border:1px solid var(--ln);padding:4px 6px;text-align:left;vertical-align:top}.b{display:inline-block;padding:2px 8px;border:1px solid var(--ac);border-radius:10px;font-size:12.5px}
.disc{border-left:3px solid var(--ac);padding:6px 10px;color:var(--m);font-size:13px}</style></head><body>
<p class="m">Hồ sơ sự cố · ${esc(d.generated.slice(0,16).replace('T',' '))} UTC · <span class="b">${esc(STATE_TXT[state]||state)}</span></p>
<h1>${esc(ev.title)}</h1><p class="m">${esc(ev.date)} · ${esc((ev.kinds||[]).join(', '))}${ev.province?' · '+esc(ev.province):''}</p>
<p class="disc">${esc(d.disclaimer)}</p>
<h2>Vị trí</h2>${ev.location?`<p>${ev.location.lat}, ${ev.location.lon} · ${esc(ev.location.status==='auto'?'tự định vị (suy luận, tin cậy '+ev.location.confidence+')':ev.location.status==='approved'?'đã duyệt':ev.location.status)}</p>`:'<p class="m">Chưa định vị.</p>'}
${d.candidates.length?`<table><tr><th>Ứng viên</th><th>Điểm</th><th>Lý do</th></tr>${d.candidates.map(c=>`<tr><td>${esc(c.label)}<br><span class="m">${c.lat}, ${c.lon}</span></td><td>${c.score}</td><td>${esc((c.why||[]).join(', '))}</td></tr>`).join('')}</table>`:''}
<h2>Đánh giá (v2)</h2>${ass}
<h2>Dòng thời gian</h2>${L(d.timeline,t=>`<li>${esc(t.date)} · ${esc((t.kinds||[]).join(', '))} – ${t.url?`<a href="${esc(t.url)}" rel="noopener">${esc(t.title)}</a>`:esc(t.title)}${t.source?' <span class="m">('+esc(t.source)+')</span>':''}</li>`)}
<h2>Nguồn có khả năng liên quan (phía thượng lưu)</h2>${L(d.upstream,u=>`<li>${esc(u.name)} · ${esc(u.dist)} ngược dòng</li>`)}
<h2>Đối tượng có thể chịu ảnh hưởng (phía hạ lưu)</h2>${L(d.downstream,u=>`<li>${esc(u.name)} (${esc(kindVi(u.kind))}) · ${esc(u.dist)}</li>`)}
${d.structures.length?`<h2>Công trình trên đường nước</h2>${L(d.structures,s=>`<li>${esc(kindVi(s.kind))}${s.name?' – '+esc(s.name):''} · ${esc(s.dist)}</li>`)}`:''}
<h2>Số đo đã duyệt gần đó</h2>${L(d.measurements,m=>`<li>${esc(m.at)} · ${esc(m.class||'chưa phân loại')} · ${esc(m.health)}</li>`)}
<h2>Việc cần xác minh</h2>${L(d.checklist,c=>`<li>${c.done?'☑':'☐'} ${esc(c.t)} <span class="m">– ${esc(c.hint)}</span></li>`)}
<h2>Điểm lấy mẫu đề xuất</h2>${d.sampling.length?`<table><tr><th>Vai trò</th><th>Vị trí</th><th>Vì sao</th></tr>${d.sampling.map(s=>`<tr><td>${esc(s.name)}</td><td>${s.lat}, ${s.lon}</td><td>${esc(s.why)}<br><span class="m">${esc(s.params)}</span></td></tr>`).join('')}</table>`:'<p class="m">Cần vị trí và đường nước để đề xuất.</p>'}
${HY.length?`<h2>Giả thuyết cạnh tranh</h2>${L(HY,h=>`<li><b>${esc(HYP_STATUS[h.status]||h.status||'Đang mở')}</b> – ${esc(h.text)}${h.test?` <span class="m">· kiểm chứng: ${esc(h.test)}</span>`:''}${(h.notes||[]).map(n=>`<br><span class="m">${n.side==='phan_bac'?'✗':'✓'} ${esc(n.text)}</span>`).join('')}</li>`)}`:''}
<h2>Điều chưa biết</h2>${L(d.unknowns,u=>`<li>${esc(u)}</li>`)}
${items.length?`<h2>Tài liệu đính kèm</h2>${L(items,it=>`<li>${esc(ITEM_TXT[it.kind]||it.kind)} · ${it.url?`<a href="${esc(it.url)}" rel="noopener">${esc(it.title||it.url)}</a>`:esc(it.title||'')}${it.sha256?` <span class="m">SHA-256 ${esc(it.sha256)}${it.bytes!=null?' · '+it.bytes+' byte':''}</span>`:''}${it.note?' – '+esc(it.note):''}</li>`)}`:''}
${activity.length?`<h2>Nhật ký hồ sơ</h2>${L(activity,a=>`<li>${esc(String(a.at).slice(0,16).replace('T',' '))} · ${esc(a.actor)} · ${esc(a.action)}${a.to_state?' → '+esc(STATE_TXT[a.to_state]):''}${a.note?' – '+esc(a.note):''}</li>`)}`:''}
<p class="m" style="margin-top:2em;font-size:12px">Nguồn bản đồ: © OpenStreetMap contributors (ODbL). Lưu lượng: HydroRIVERS. Tin: các cơ quan báo chí (liên kết bài gốc). Phiên bản ${esc(d.version)}${A?' · '+esc(A.version):''}.</p>
</body></html>`}
function toCSV(d){const q=v=>{const s=String(v==null?'':v);return/[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};const rows=[['loai','ngay','noi_dung','lat','lon','nguon_url']];
  for(const t of d.timeline)rows.push(['tin',t.date,t.title,'','',t.url||'']);
  for(const u of d.upstream)rows.push(['nguon_co_kha_nang_lien_quan','',`${u.name} (${u.dist} ngược dòng)`,'','','']);
  for(const r of d.downstream)rows.push(['doi_tuong_ha_luu','',`${r.name} (${r.dist})`,'','','']);
  for(const s of d.sampling)rows.push(['diem_lay_mau','',s.name,s.lat,s.lon,'']);
  return'﻿'+rows.map(r=>r.map(q).join(',')).join('\n')}
// ---------- PDF (server/intel/pdf.js – không thư viện ngoài) ----------
function toPDF(d,{state='moi',items=[],activity=[]}={}){const {makePDF}=require('./pdf');const ev=d.event,A=d.assessment,B=[];
  const P=(t,text,x)=>B.push({t,text:String(text==null?'':text),...x});const list=(a,f)=>a&&a.length?a.forEach(x=>P('li',f(x))):P('small','Không có.');
  P('small',`Hồ sơ sự cố · tạo ${d.generated.slice(0,16).replace('T',' ')} UTC · trạng thái: ${STATE_TXT[state]||state}`);
  P('h1',ev.title);P('small',[ev.date,(ev.kinds||[]).join(', '),ev.province].filter(Boolean).join(' · '));P('disc',d.disclaimer);
  P('h2','Vị trí');P('p',ev.location?`${ev.location.lat}, ${ev.location.lon} · ${ev.location.status==='auto'?'tự định vị (suy luận, tin cậy '+ev.location.confidence+')':ev.location.status==='approved'?'đã duyệt':ev.location.status}`:'Chưa định vị.');
  if(d.candidates.length){B.push({t:'row',head:1,cols:['Ứng viên','Điểm','Lý do'],w:[.45,.12,.43]});for(const c of d.candidates)B.push({t:'row',cols:[`${c.label} (${c.lat}, ${c.lon})`,c.score,(c.why||[]).join(', ')],w:[.45,.12,.43]})}
  P('h2','Đánh giá (v2)');if(A){P('p',`${A.label} · trạng thái: ${A.state}${A.needsEvidence?' · cần xác minh':''}`);list(A.notes,n=>n)}else P('small','Chưa đánh giá.');
  P('h2','Dòng thời gian');list(d.timeline,t=>`${t.date} · ${(t.kinds||[]).join(', ')} – ${t.title}${t.source?' ('+t.source+')':''}${t.url?'\n'+t.url:''}`);
  P('h2','Nguồn có khả năng liên quan (phía thượng lưu)');list(d.upstream,u=>`${u.name} · ${u.dist} ngược dòng`);
  P('h2','Đối tượng có thể chịu ảnh hưởng (phía hạ lưu)');list(d.downstream,u=>`${u.name} (${kindVi(u.kind)}) · ${u.dist}`);
  if(d.structures.length){P('h2','Công trình trên đường nước');list(d.structures,x=>`${kindVi(x.kind)}${x.name?' – '+x.name:''} · ${x.dist}`)}
  P('h2','Số đo đã duyệt gần đó');list(d.measurements,m=>`${m.at} · ${m.class||'chưa phân loại'} · ${m.health}`);
  P('h2','Việc cần xác minh');list(d.checklist,c=>`${c.done?'☑':'☐'} ${c.t} – ${c.hint}`);
  P('h2','Điểm lấy mẫu đề xuất');if(d.sampling.length){const w=[.3,.22,.48];B.push({t:'row',head:1,cols:['Vai trò','Vị trí','Vì sao'],w});for(const x of d.sampling)B.push({t:'row',cols:[x.name,`${x.lat}, ${x.lon}`,`${x.why}. Chỉ tiêu: ${x.params}`],w})}else P('small','Không có.');
  P('h2','Điều chưa biết');list(d.unknowns,u=>u);
  if(items.length){P('h2','Tài liệu đính kèm');list(items,it=>`${ITEM_TXT[it.kind]||it.kind} · ${it.title||it.url||''}${it.url&&it.title?'\n'+it.url:''}${it.sha256?'\nSHA-256 '+it.sha256+(it.bytes!=null?' · '+it.bytes+' byte':''):''}${it.note?'\n'+it.note:''}`)}
  if(activity.length){P('h2','Nhật ký hồ sơ');list(activity,a=>`${String(a.at).slice(0,16).replace('T',' ')} · ${a.actor} · ${a.action}${a.to_state?' → '+(STATE_TXT[a.to_state]||a.to_state):''}${a.note?' – '+a.note:''}`)}
  P('small',`Nguồn bản đồ: © OpenStreetMap contributors (ODbL). Lưu lượng: HydroRIVERS. Tin: các cơ quan báo chí (liên kết bài gốc). Phiên bản ${d.version}${A?' · '+A.version:''}.`,{});
  return makePDF(B.map(b=>b.text!=null?{...b,text:guardText(b.text)}:b),{title:'Hồ sơ sự cố – '+String(ev.title).slice(0,80),footer:'Con Nước · hồ sơ '+(ev.id||'').slice(0,24)})}

// ---------- link chia sẻ CÓ THỜI HẠN (không cần khoá API, không lưu CSDL): mã = caseId.hạn.chữ ký HMAC-SHA256 ----------
// Bí mật: INTEL_SHARE_SECRET, không có thì suy từ SUPABASE_SERVICE_ROLE_KEY (đổi khoá đó = mọi link cũ hết hiệu lực).
const SHARE_MAX_DAYS=30;
function shareSecret(env=process.env){const s=env.INTEL_SHARE_SECRET||(env.SUPABASE_SERVICE_ROLE_KEY||env.INTEL_DB_KEY?crypto.createHash('sha256').update('cn-share|'+(env.SUPABASE_SERVICE_ROLE_KEY||env.INTEL_DB_KEY)).digest('hex'):'');
  if(!s)throw Object.assign(new Error('máy chủ chưa có bí mật ký link chia sẻ (INTEL_SHARE_SECRET)'),{code:503});return s}
const b64u=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function shareToken(caseId,{days=7,now=Date.now(),env}={}){days=Math.max(1,Math.min(SHARE_MAX_DAYS,Math.round(+days||7)));
  if(!/^[\w-]{1,64}$/.test(caseId))throw new Error('mã hồ sơ không hợp lệ');const exp=Math.floor(now/1000)+days*86400;
  const sig=b64u(crypto.createHmac('sha256',shareSecret(env)).update(caseId+'.'+exp).digest()).slice(0,32);
  return{token:`${caseId}.${exp}.${sig}`,expires:new Date(exp*1000).toISOString(),days}}
function verifyShare(token,{now=Date.now(),env}={}){const m=/^([\w-]{1,64})\.(\d{9,11})\.([\w-]{32})$/.exec(String(token||''));if(!m)return null;
  const sig=b64u(crypto.createHmac('sha256',shareSecret(env)).update(m[1]+'.'+m[2]).digest()).slice(0,32);
  if(sig.length!==m[3].length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(m[3])))return null;
  if(+m[2]*1000<now)return{expired:true,caseId:m[1]};return{caseId:m[1],expires:new Date(+m[2]*1000).toISOString()}}

// ---------- tài liệu đính kèm (case_items): KHÔNG lưu nội dung tệp – chỉ tên, nguồn, SHA-256, kích thước (chứng minh không bị sửa) ----------
const ITEM_TXT={url:'Liên kết',file:'Tệp',note:'Ghi chú'};
const ITEM_MAX_FILE=380e3,ITEM_MAX_URL=10e6;
const okUrl=u=>{try{const x=new URL(String(u));if(x.protocol!=='https:'&&x.protocol!=='http:')return null;
  if(/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i.test(x.hostname)||/\.(local|internal)$/i.test(x.hostname))return null;return x.href}catch(e){return null}};
async function fetchHash(url,{fetchFn=globalThis.fetch,max=ITEM_MAX_URL}={}){const r=await fetchFn(url,{redirect:'follow',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'ConNuoc-evidence/1.0'}});
  if(!r.ok)throw new Error('không tải được liên kết (HTTP '+r.status+')');const h=crypto.createHash('sha256');let n=0;
  if(r.body&&r.body.getReader){const rd=r.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;n+=value.length;if(n>max){try{rd.cancel()}catch(e){}throw new Error('liên kết quá lớn (tối đa 10 MB)')}h.update(value)}}
  else{const b=Buffer.from(await r.arrayBuffer());n=b.length;if(n>max)throw new Error('liên kết quá lớn (tối đa 10 MB)');h.update(b)}
  return{sha256:h.digest('hex'),bytes:n,mime:String(r.headers.get('content-type')||'').split(';')[0].slice(0,80)||null}}
async function addItem(db,caseId,q,{actor,fetchFn}={}){const c=(await db.get('cases',{id:caseId}))[0];if(!c)throw Object.assign(new Error('không có hồ sơ '+caseId),{code:404});
  if(c.state==='luu_tru')throw new Error('hồ sơ đã lưu trữ – không thêm tài liệu được');
  const kind=String(q.kind||'');const row={case_id:caseId,kind,title:guardText(String(q.title||'')).slice(0,200)||null,note:guardText(String(q.note||'')).slice(0,1000)||null,added_by:actor};
  if(kind==='url'){const u=okUrl(q.url);if(!u)throw new Error('liên kết phải là http(s) công khai');row.url=u;Object.assign(row,await fetchHash(u,{fetchFn}))}
  else if(kind==='file'){const b64=String(q.data_base64||'');if(!b64)throw new Error('cần nội dung tệp (data_base64)');const b=Buffer.from(b64,'base64');
    if(!b.length||b.length>ITEM_MAX_FILE)throw new Error('tệp tối đa 380 KB (tệp lớn: đưa lên nơi lưu trữ rồi đính kèm liên kết)');
    row.title=row.title||String(q.name||'tệp').slice(0,200);row.sha256=crypto.createHash('sha256').update(b).digest('hex');row.bytes=b.length;row.mime=String(q.mime||'').slice(0,80)||null}
  else if(kind==='note'){if(!row.note)throw new Error('ghi chú trống')}
  else throw new Error('loại tài liệu phải là url, file hoặc note');
  const r=(await db.insert('case_items',row))[0]||row;
  await db.insert('case_activity',{case_id:caseId,actor,action:'item',note:`${ITEM_TXT[kind]}: ${row.title||row.url||''}`.slice(0,300)});
  await audit(db,{actor,action:'case.item',entity:'cases',entity_id:caseId,detail:{kind,sha256:row.sha256||null}});return r}

module.exports={suggestHypotheses,caseView,updateHypothesis,updateTask,HYP_STATUS,buildDossier,createCase,transition,renderHTML,toCSV,toPDF,shareToken,verifyShare,addItem,okUrl,fetchHash,guardText,samplingPlan,STATES,STATE_TXT,NEXT,BANNED,ITEM_TXT,SHARE_MAX_DAYS};
