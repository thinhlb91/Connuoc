// Đợt 3 lớp bằng chứng (26/11/2026) – đối chiếu Idea Book V2 / Deep Dive:
//  (1) giấy phép ảnh mẫu cá: bản THƯƠNG MẠI chỉ dùng ảnh CC0 / CC-BY + lớp phân loại học riêng (head_commercial.npz)
//  (3) nguồn gốc tin: đoạn trích ≤ 300 ký tự, SHA-256 thân bài, trạng thái trích nơi → documents / /v2/events
//  (4) hồ sơ sự cố: PDF (không thư viện ngoài), link chia sẻ có hạn (HMAC, không cần khoá), Sàng lọc / Lưu trữ, tài liệu đính kèm có SHA-256
const {check,summary}=require('./harness');const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto'),cp=require('child_process');
const {makeRouter}=require('../server/intel/routes'),{memDb}=require('../server/intel/db'),D=require('../server/intel/dossier'),P=require('../server/intel/pdf');
const S=require('../tools/intel_sync.js'),{provenance}=require('../tools/news_prov');
const ROOT=path.join(__dirname,'..'),PD=path.join(ROOT,'server/vision/protos');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const has=c=>{try{cp.execSync('command -v '+c,{stdio:'ignore'});return true}catch(e){return false}};
(async()=>{
  console.log('— (1) giấy phép ảnh mẫu cá');
  const meta=JSON.parse(fs.readFileSync(path.join(PD,'protos.json'),'utf8'));const names=JSON.parse(fs.readFileSync(path.join(PD,'names.json'),'utf8'));
  const COM=new Set(['cc0','cc-by']);const keys=[...new Set([...Object.keys(names),...meta.map(x=>x.key)])];
  check('mọi ảnh mẫu có giấy phép hợp lệ (cc0 / cc-by / cc-by-nc), không ảnh "mọi quyền"',meta.every(x=>['cc0','cc-by','cc-by-nc'].includes(x.license)),meta.length+' ảnh');
  const per={};for(const x of meta)if(COM.has(x.license))per[x.key]=(per[x.key]||0)+1;
  const nCom=Object.values(per).reduce((a,b)=>a+b,0),few=keys.filter(k=>(per[k]||0)<8);
  // 26/11/2026: 2.875 ảnh CC0/CC-BY; 22 loài hiếm ở VN (cá hô, cá linh, cá rồng…) gần như không có ảnh CC0/CC-BY trên iNaturalist
  //   → đo bản thương mại (LENS_COMMERCIAL=1, 354 ảnh kiểm tra): top-1 65,3%, top-3 81,4%, cá nóc 6/6, báo nhầm cá nóc 2,3% (bản đầy đủ 78,0% / 91,5%)
  check('bản thương mại đủ ảnh: ≥ 80% loài có ≥ 8 ảnh CC0/CC-BY',few.length<=keys.length*0.2,`${nCom} ảnh thương mại; ${few.length}/${keys.length} loài < 8 ảnh${few.length?': '+few.slice(0,12).join(', '):''}`);
  check('an toàn: cá nóc có ≥ 30 ảnh CC0/CC-BY (cảnh báo KHÔNG ĂN không phụ thuộc ảnh NC)',(per.noc||0)>=30,(per.noc||0)+' ảnh');
  const svc=fs.readFileSync(path.join(ROOT,'server/vision/service.py'),'utf8');
  check('service.py: LENS_COMMERCIAL=1 → chỉ nạp ảnh CC0/CC-BY + head_commercial.npz (không dùng lớp học từ ảnh NC)',
    /COMMERCIAL_LIC = \('cc0', 'cc-by'\)/.test(svc)&&/head_commercial\.npz' if com else 'head\.npz'/.test(svc)&&/x\.get\('license'\) in COMMERCIAL_LIC/.test(svc));
  check('có head_commercial.npz cạnh head.npz',fs.existsSync(path.join(PD,'head_commercial.npz'))&&fs.existsSync(path.join(PD,'head.npz')));
  const tool=fs.readFileSync(path.join(ROOT,'tools/lens_protos.py'),'utf8');
  check('lens_protos.py: LENS_LIC chọn giấy phép khi tải, mỗi lần học lại sinh cả head_commercial.npz',/LENS_LIC/.test(tool)&&/'head_commercial\.npz', 'c'/.test(tool)&&/'photo_license': ','\.join\(LIC\)/.test(tool));
  const lic=require('../server/intel/licenses').DATASETS.find(d=>d.id==='inaturalist');
  check('sổ giấy phép ghi rõ: ảnh NC không thương mại, bản thương mại dùng LENS_COMMERCIAL',lic&&/LENS_COMMERCIAL/.test(lic.notes||''),lic&&lic.notes);
  // đo thật (chỉ khi có kết quả tools/lens_protos_eval.py ở chế độ thương mại): cá nóc phải giữ ≥ 90%
  if(process.env.L7_COM_CACHE)console.log('  (đo chi tiết: L7_CACHE=$L7_COM_CACHE node tests/l7.test.js)');

  console.log('— (3) nguồn gốc tin');
  const main='Tin liên quan. '.repeat(30)+'Người dân phản ánh kênh Tham Lương đoạn qua phường Tân Thới Nhất bốc mùi hôi thối, cá chết trắng mặt nước. '+'Nội dung khác. '.repeat(60);
  const pv=provenance('Kênh Tham Lương bốc mùi',{pls:[{name:'kênh Tham Lương'}],prov:'TP.HCM',main},'<html>…');
  check('đoạn trích ≤ 300 ký tự, quanh tên nơi (không lưu toàn văn)',pv.excerpt.length<=300&&/kênh Tham Lương/.test(pv.excerpt)&&pv.excerpt.length<main.length/3,pv.excerpt.length+' ký tự');
  check('mã băm SHA-256 của nội dung chính',pv.body_sha===sha(main.trim()));
  check('trạng thái trích: nơi cụ thể / chỉ tỉnh / không nơi / không đọc được bài',pv.extract==='noi_cu_the'&&provenance('t',{pls:[],prov:'Hà Nội',main:'x'},'b').extract==='chi_tinh'&&
    provenance('t',{pls:[],prov:'',main:'x'},'b').extract==='khong_noi'&&provenance('t',{pls:[],prov:'Hà Nội',main:''},'').extract==='khong_doc_duoc'&&provenance('t',{pls:[],main:''},'').excerpt===null);
  const rss=fs.readFileSync(path.join(ROOT,'tools/stocking_rss.js'),'utf8');
  check('job tin ghi nguồn gốc cho tin mới và khi REEXTRACT=1',/read_body:!!body,\.\.\.provenance\(it\.title,X,body\)/.test(rss)&&/\.\.\.\(body\?provenance\(title,X,body\):\{\}\)/.test(rss));
  const n1={id:'t1',title:'Kênh A đen',date:'2026-11-20',province:'TP.HCM',place_text:'kênh A',read_body:true,raw:{excerpt:'…kênh A bốc mùi…',body_sha:'a'.repeat(64),extract:'noi_cu_the'},
    sources:[{url:'https://bao1.vn/a',name:'Báo 1',title:'Kênh A đen'},{url:'https://bao2.vn/a',name:'Báo 2',title:'Kênh A ô nhiễm'}]};
  const docs=S.newsToDocs(n1);
  check('tài liệu: đoạn trích + mã băm chỉ gắn vào bài gốc (nguồn trùng để trống)',docs[0].excerpt==='…kênh A bốc mùi…'&&docs[0].sha256==='a'.repeat(64)&&docs[1].excerpt===null&&docs[1].sha256===null);
  check('tin cũ chưa có trường extract → suy từ dữ liệu',S.extractStatus({province:'Hà Nội'})==='chi_tinh'&&S.extractStatus({place_text:'sông Tô Lịch'})==='noi_cu_the'&&S.extractStatus({read_body:false})==='khong_doc_duoc'&&S.extractStatus({})==='khong_noi');
  const sdb=memDb({documents:[{id:docs[0].id,url:'https://bao1.vn/a',excerpt:null,sha256:null,collected_at:'2026-11-20T00:00:00Z'}]});
  const st=await S.syncEvents(sdb,[n1]);const d0=(await sdb.get('documents',{id:docs[0].id}))[0];
  check('đồng bộ: tài liệu cũ được ĐIỀN đoạn trích / mã băm (upsert), giữ ngày thu thập',d0.excerpt==='…kênh A bốc mùi…'&&d0.sha256==='a'.repeat(64)&&d0.collected_at==='2026-11-20T00:00:00Z');
  // Postgres: 1 lệnh upsert không được sửa cùng 1 dòng 2 lần (lỗi 21000 – Oracle 26/11/2026: nhiều tin trỏ cùng 1 bài)
  const strict=memDb();const ins0=strict.insert.bind(strict);strict.insert=async(t,rows,o)=>{const a=Array.isArray(rows)?rows:[rows];
    if(o&&o.upsert){const ids=a.map(r=>r.id);if(new Set(ids).size!==ids.length)throw new Error('CSDL 500: ON CONFLICT DO UPDATE command cannot affect row a second time')}return ins0(t,rows,o)};
  const n2={...n1,id:'t2',title:'Kênh A đen (bài 2)',sources:[{url:'https://bao1.vn/a',name:'Báo 1',title:'Kênh A đen'}]};
  let e21=null;try{await S.syncEvents(strict,[n1,n2])}catch(e){e21=e.message}
  check('2 tin trỏ cùng 1 bài → gộp tài liệu, không lỗi 21000; vẫn nối cả 2 tin',!e21&&(await strict.get('documents',{})).length===2&&(await strict.get('event_documents',{document_id:docs[0].id})).length===2,e21);
  const dbs=fs.readFileSync(path.join(ROOT,'tools/db_sync.js'),'utf8');
  check('job tin KHÔNG ghi đè toạ độ thành rỗng (tin không có toạ độ: bỏ cột lat/lon/geo_via khỏi lệnh ghi)',/const noLoc=r=>\{const \{lat,lon,geo_via,\.\.\.rest\}=r;return rest\}/.test(dbs)&&/for\(const set of \[withLoc,without\]\)/.test(dbs));
  check('nhận dạng lại / dọn toạ độ KHÔNG xoá toạ độ M2 (tự định vị, duyệt tay)',/if\(!e\.place&&isM2\(keepPl\)\)e\.place=keepPl/.test(rss)&&/e\.geom\|\|isM2\(e\.place\)\)continue/.test(rss)&&
    ((rss.match(/const isM2=p=>!!p&&\/(.*?)\/i\.test/)||[])[1]||'').includes('M2|Duyệt tay|định vị bổ sung'));
  check('đồng bộ: thống kê trạng thái trích',st.extract&&st.extract.noi_cu_the===1&&st.excerpt===1,JSON.stringify(st));

  console.log('— (4) hồ sơ sự cố');
  const KEYS={c:'k_case_0000000000000001',r:'k_read_0000000000000001'};const fetched=[];
  const fakeFetch=async(u)=>{fetched.push(u);const b=Buffer.from('<html>bài báo gốc '+u+'</html>');return{ok:true,status:200,headers:{get:()=>'text/html; charset=utf-8'},arrayBuffer:async()=>b}};
  const env={INTEL_KEYS:`nhabao:${KEYS.c}:case,read;doc:${KEYS.r}:read`,INTEL_PER_MIN:'500',INTEL_SHARE_SECRET:'bi-mat-thu-nghiem',__fetch:fakeFetch};
  const FLOW={snap:[10.8264,106.6292],tidal:true,verdict:{label:'Cao'},up:[[[10.8264,106.6292],[10.81,106.61]]],down:[[[10.8264,106.6292],[10.835,106.64]]],
    sources:[{icon:'🏭',name:'KCN Tân Bình',side:'up',along:269,path:[[10.8243,106.6277],[10.8245,106.6278]]}]};
  const call=async fn=>fn==='flowAt'?FLOW:fn==='waterRisk'?{risk:{label:'Cao'},flow:true,news:[]}:null;
  const db=memDb({events:[{id:'ev1',title:'Kênh Tham Lương đen kịt, bốc mùi',kinds:['nước đen, hôi'],occurred_on:'2026-08-08',province:'TP.HCM',place_text:'kênh Tham Lương',lat:10.8264,lon:106.6292,loc_status:'approved'},
    {id:'ev2',title:'Cá chết ở hồ X',kinds:['cá chết'],occurred_on:'2026-11-01',province:'Hà Nội'}],
    cases:[{id:'cs_moi',event_id:'ev2',title:'Cá chết ở hồ X',state:'moi',owner:'nhabao',dossier:null}]});
  let NOW=Date.parse('2026-11-26T03:00:00Z');
  const route=makeRouter({db,call,overpass:async()=>({elements:[]}),env,now:()=>NOW});const srv=http.createServer((q,r)=>route(q,r,'1.2.3.4')).listen(0);await new Promise(r=>srv.once('listening',r));
  const B=`http://127.0.0.1:${srv.address().port}`;
  const req=async(method,p,key,body)=>{const r=await fetch(B+p,{method,headers:{...(key?{'x-api-key':key}:{}),'content-type':'application/json'},body:body==null?undefined:JSON.stringify(body)});
    const buf=Buffer.from(await r.arrayBuffer());const t=buf.toString('utf8');let j=null;try{j=JSON.parse(t)}catch(e){}return{s:r.status,j,t,buf,ct:r.headers.get('content-type'),cd:r.headers.get('content-disposition')}};
  const ev=await req('GET','/v2/events',KEYS.r);
  check('/v2/events trả trạng thái trích nơi',ev.j.events.find(e=>e.id==='ev1').extract==='noi_cu_the'&&ev.j.events.find(e=>e.id==='ev2').extract==='chi_tinh');
  const cs=await req('POST','/v2/cases',KEYS.c,{event_id:'ev1'});const id=cs.j.case.id;
  // vòng đời: Sàng lọc / Lưu trữ
  const t1=await req('POST','/v2/cases/cs_moi/state',KEYS.c,{to:'sang_loc'}),t2=await req('POST','/v2/cases/cs_moi/state',KEYS.c,{to:'dinh_vi'});
  check('vòng đời: Mới → Sàng lọc → Đang định vị',t1.s===200&&t2.s===200&&(await db.get('cases',{id:'cs_moi'}))[0].state==='dinh_vi',t1.t+t2.t);
  check('không nhảy cóc: Đang định vị → Lưu trữ bị từ chối',(await req('POST','/v2/cases/cs_moi/state',KEYS.c,{to:'luu_tru',note:'x'})).s===400);
  // tài liệu đính kèm
  const a1=await req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'url',url:'https://bao1.vn/bai-goc',title:'Bài gốc'});
  check('đính kèm liên kết: máy chủ tải & băm SHA-256',a1.s===200&&a1.j.item.sha256===sha(Buffer.from('<html>bài báo gốc https://bao1.vn/bai-goc</html>'))&&a1.j.item.bytes>0&&fetched.length===1,a1.t.slice(0,200));
  const priv=await Promise.all(['http://127.0.0.1:8787/x','http://10.0.0.5/a','http://192.168.1.1/','file:///etc/passwd','http://localhost/','http://[::1]/'].map(u=>req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'url',url:u})));
  check('chặn liên kết nội bộ / không phải http(s) (chống SSRF)',priv.every(r=>r.s===400)&&fetched.length===1,priv.map(r=>r.s).join(','));
  const file=Buffer.from('Biên bản lấy mẫu ngày 20/11/2026 – pH 6,8; DO 1,2 mg/L');
  const a2=await req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'file',name:'bien-ban.txt',data_base64:file.toString('base64'),mime:'text/plain'});
  check('đính kèm tệp: chỉ lưu tên + SHA-256 + kích thước (không lưu nội dung)',a2.s===200&&a2.j.item.sha256===sha(file)&&a2.j.item.bytes===file.length&&!JSON.stringify(await db.get('case_items',{})).includes('Biên bản lấy mẫu'));
  check('tệp > 380 KB → từ chối',(await req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'file',name:'lon.bin',data_base64:Buffer.alloc(390e3).toString('base64')})).s===400);
  check('ghi chú; loại lạ → 400',(await req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'note',note:'Đã gọi phường xác nhận'})).s===200&&(await req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'exe'})).s===400);
  check('mỗi lần đính kèm ghi nhật ký hồ sơ + audit',(await db.get('case_activity',{case_id:id,action:'item'})).length===3&&(await db.get('audit_log',{action:'case.item'})).length===3);
  // PDF
  const pdf=await req('GET',`/v2/cases/${id}.pdf`,KEYS.c);
  check('PDF: đúng loại, %PDF, có ToUnicode (chữ tiếng Việt chép được), < 400 KB',pdf.s===200&&/application\/pdf/.test(pdf.ct)&&pdf.buf.slice(0,5).toString()==='%PDF-'&&pdf.buf.includes('/ToUnicode')&&pdf.buf.length<400e3&&/ho-so-/.test(pdf.cd||''),pdf.buf.length+' byte');
  check('PDF cần khoá quyền case',(await req('GET',`/v2/cases/${id}.pdf`)).s===401&&(await req('GET',`/v2/cases/${id}.pdf`,KEYS.r)).s===403);
  if(has('pdftotext')){const f=path.join(require('os').tmpdir(),'cn-i10.pdf');fs.writeFileSync(f,pdf.buf);const txt=cp.execSync(`pdftotext -enc UTF-8 ${f} -`).toString();
    check('PDF đọc lại được: tiêu đề, "nguồn có khả năng liên quan", điều chưa biết, SHA-256 đính kèm, không có "thủ phạm"',
      /Kênh Tham Lương đen kịt/.test(txt)&&/Nguồn có khả năng liên quan/.test(txt)&&/Điều chưa biết/.test(txt)&&txt.includes(a2.j.item.sha256.slice(0,40))&&!/thủ phạm/i.test(txt),txt.slice(0,120).replace(/\n/g,' | '))}
  else console.log('  (bỏ qua đọc lại PDF: máy không có pdftotext)');
  check('PDF thuần: phông nhúng chỉ giữ glyph dùng (subset) – PDF 1 trang < 60 KB',P.makePDF([{t:'h1',text:'Thử – Ồ ạ ữ đ'}]).length<60e3);
  const html=await req('GET',`/v2/cases/${id}.html`,KEYS.c);
  check('HTML hồ sơ có mục Tài liệu đính kèm + SHA-256',/Tài liệu đính kèm/.test(html.t)&&html.t.includes(a2.j.item.sha256));
  // link chia sẻ
  const sh=await req('POST',`/v2/cases/${id}/share`,KEYS.c,{days:7});
  check('tạo link chia sẻ 7 ngày (ghi audit)',sh.s===200&&/^\/v2\/share\/cs_[0-9a-f]+\.\d+\.[\w-]{32}$/.test(sh.j.url)&&Date.parse(sh.j.expires)-NOW>6.9*864e5&&(await db.get('audit_log',{action:'case.share'})).length===1,sh.t);
  const pub=await req('GET',sh.j.url),pubPdf=await req('GET',sh.j.pdf);
  check('người nhận xem HTML / PDF KHÔNG cần khoá',pub.s===200&&/Kênh Tham Lương/.test(pub.t)&&/Link chia sẻ – hết hạn/.test(pub.t)&&pubPdf.s===200&&pubPdf.buf.slice(0,5).toString()==='%PDF-');
  check('bản chia sẻ KHÔNG kèm nhật ký nội bộ (người thao tác)',!/Nhật ký hồ sơ/.test(pub.t)&&!/nhabao/.test(pub.t));
  const bad=sh.j.url.slice(0,-3)+(sh.j.url.endsWith('aaa')?'bbb':'aaa');const other=sh.j.url.replace(id,'cs_moi');
  check('sửa chữ ký / đổi mã hồ sơ → 404',(await req('GET',bad)).s===404&&(await req('GET',other)).s===404);
  check('quá 30 ngày → giới hạn 30',(await req('POST',`/v2/cases/${id}/share`,KEYS.c,{days:365})).j.days===30);
  NOW+=8*864e5;check('hết hạn → 410',(await req('GET',sh.j.url)).s===410);NOW-=8*864e5;
  check('không có bí mật ký → không tạo được link (503)',(()=>{try{D.shareToken('cs_x',{env:{}});return false}catch(e){return e.code===503}})());
  // lưu trữ: chỉ đọc
  await req('POST',`/v2/cases/${id}/state`,KEYS.c,{to:'dong',note:'đã chuyển cơ quan chức năng'});
  const lt0=await req('POST',`/v2/cases/${id}/state`,KEYS.c,{to:'luu_tru'}),lt=await req('POST',`/v2/cases/${id}/state`,KEYS.c,{to:'luu_tru',note:'hết theo dõi'});
  check('Đóng → Lưu trữ (bắt buộc ghi lý do); lưu trữ rồi không chuyển tiếp / không thêm tài liệu',lt0.s===400&&lt.s===200&&
    (await req('POST',`/v2/cases/${id}/state`,KEYS.c,{to:'theo_doi'})).s===400&&(await req('POST',`/v2/cases/${id}/items`,KEYS.c,{kind:'note',note:'x'})).s===400);
  // CSDL chưa áp migration → thông báo rõ
  const db2=memDb({cases:[{id:'c9',event_id:'ev1',title:'x',state:'moi'}]});const ins=db2.insert.bind(db2);
  db2.insert=async(t,r,o)=>{if(t==='case_items')throw new Error('relation "public.case_items" does not exist');return ins(t,r,o)};
  db2.update=async()=>{throw new Error('new row for relation "cases" violates check constraint "cases_state_check"')};
  const route2=makeRouter({db:db2,call,env});const s2=http.createServer((q,r)=>route2(q,r,'5.5.5.5')).listen(0);await new Promise(r=>s2.once('listening',r));
  const r2=await fetch(`http://127.0.0.1:${s2.address().port}/v2/cases/c9/items`,{method:'POST',headers:{'x-api-key':KEYS.c},body:JSON.stringify({kind:'note',note:'a'})});
  const r3=await fetch(`http://127.0.0.1:${s2.address().port}/v2/cases/c9/state`,{method:'POST',headers:{'x-api-key':KEYS.c},body:JSON.stringify({to:'sang_loc'})});
  const g2=await fetch(`http://127.0.0.1:${s2.address().port}/v2/cases/c9`,{headers:{'x-api-key':KEYS.c}});
  check('CSDL chưa áp migration: đính kèm / trạng thái mới → 503 nêu tên migration; xem hồ sơ vẫn được',r2.status===503&&/20261126000000/.test(await r2.text())&&r3.status===503&&g2.status===200);
  const mig=fs.readFileSync(path.join(ROOT,'supabase/migrations/20261126000000_ho_so_sang_loc_dinh_kem.sql'),'utf8');
  check('migration: đủ 7 trạng thái, bảng case_items có RLS, sha256 đúng dạng',D.STATES.every(s=>mig.includes(`'${s}'`))&&/enable row level security/.test(mig)&&/\^\[0-9a-f\]\{64\}\$/.test(mig));
  const ui=require('../server/intel/ui').UI;
  check('/v2/ui: nút PDF, Chia sẻ, Đính kèm, chọn trạng thái hợp lệ',/id="pdf"/.test(ui)&&/id="shr"/.test(ui)&&/id="att"/.test(ui)&&/sang_loc:'Sàng lọc'/.test(ui)&&/luu_tru:'Lưu trữ'/.test(ui));
  srv.close();s2.close();summary()})().catch(e=>{console.error(e);process.exit(1)});
