// M1 – Kho bằng chứng (25/11/2026): lược đồ CSDL (migration), lịch sử không ghi đè, chuỗi mặn, đồng bộ tin → sự kiện,
// và db_sync GIỮ toạ độ do lớp bằng chứng định vị (trước đây lượt push sau sẽ xoá).
const {check,summary}=require('./harness');const fs=require('fs'),path=require('path'),vm=require('vm');const ROOT=path.join(__dirname,'..');
const {memDb}=require('../server/intel/db'),H=require('../server/intel/history'),S=require('../tools/intel_sync.js'),Mz=require('../server/intel/measure');
(async()=>{
  console.log('— migration');
  const sql=fs.readFileSync(ROOT+'/supabase/migrations/20261125000000_kho_bang_chung.sql','utf8');
  const T=['datasets','api_keys','audit_log','documents','events','event_documents','event_locations','entities','structures','receptors','sources','observations','standards','measurements','assessments','cases','case_activity','watches'];
  check('đủ 18 bảng',T.every(t=>new RegExp(`create table if not exists public\\.${t}\\(`).test(sql)),T.filter(t=>!sql.includes(`public.${t}(`)).join());
  const rls=sql.match(/foreach t in array array\[([^\]]+)\] loop\s+execute format\('alter table public\.%I enable row level security'/);
  check('bật RLS cho MỌI bảng mới',rls&&T.every(t=>rls[1].includes(`'${t}'`)));
  const pols=[...sql.matchAll(/create policy (\w+) on public\.(\w+) for (\w+)/g)].map(m=>m[2]+':'+m[3]);
  check('công khai chỉ được ĐỌC datasets, standards (không có chính sách ghi / đọc bảng khác)',pols.sort().join()==='datasets:select,standards:select',pols.join());
  check('hàm truy vấn bán kính không mở cho anon',/revoke execute on function public\.intel_events_near[^;]+from anon, authenticated/.test(sql)&&/revoke execute on function public\.intel_measurements_near[^;]+from anon/.test(sql));
  check('PostGIS + toạ độ → geography tự động (trigger) + chỉ mục GIST',/create extension if not exists postgis/.test(sql)&&/intel_set_geom/.test(sql)&&/using gist\(geom\)/.test(sql));
  check('trạng thái bằng chứng 5 loại; quan sát bắt buộc consent; đoạn trích tin ≤ 500 ký tự',/'observed','inferred','verified','disputed','unknown'/.test(sql)&&/consent boolean not null check \(consent\)/.test(sql)&&/char_length\(excerpt\)<=500/.test(sql));
  check('số đo không trùng (sample_id, param); khoá API chỉ lưu mã băm',/unique\(sample_id,param\)/.test(sql)&&/key_hash text unique not null/.test(sql)&&!/\bkey text\b/.test(sql));
  // ngưỡng QCVN trong SQL = trong measure.js
  const rows=[...sql.matchAll(/\('(\w+)','[^']+','[^']+','(song|ho|all)','([ABCD]|LIMIT)','(\w+)',([\d.]+|null),([\d.]+|null)/g)].map(m=>({code:m[1],w:m[2],c:m[3],op:m[4],v1:m[5]==='null'?null:+m[5],v2:m[6]==='null'?null:+m[6]}));
  let bad=[];for(const [w,tab] of [['song',Mz.T2],['ho',Mz.T3]])for(const [code,,,op,A,B,C] of tab)for(const [cl,v] of [['A',A],['B',B],['C',C]]){if(v==null)continue;const r=rows.find(x=>x.code===code&&x.w===w&&x.c===cl);
    const ok=r&&(op==='range'?r.v1===v[0]&&r.v2===v[1]:r.v1===v);if(!ok)bad.push(`${w}/${code}/${cl}`)}
  for(const [code,[, ,lim]] of Object.entries(Mz.T1)){const r=rows.find(x=>x.code===code&&x.c==='LIMIT');if(!r||r.v1!==lim)bad.push('B1/'+code)}
  check('ngưỡng QCVN 08:2023 trong CSDL trùng khớp với mã phân loại (Bảng 1, 2, 3)',!bad.length&&rows.length>=80,bad.join()+' · '+rows.length+' dòng');
  console.log('— CSDL bộ nhớ (cùng giao diện với PostgREST)');
  const db=memDb({t:[{id:1,a:5,s:'x'},{id:2,a:9,s:'y'},{id:3,a:7,s:'x'}]});
  check('lọc gte/lte/in/eq, sắp xếp, giới hạn',(await db.get('t',{a:['gte',6],s:['in',['x','y']]},{order:'a.desc',limit:1}))[0].id===2&&(await db.get('t',{s:'x'})).length===2);
  check('nhiều điều kiện trên 1 cột (khung bao 2 đầu) – lọc ngay trên CSDL',(await db.get('t',{a:[['gte',6],['lte',8]]})).map(r=>r.id).join()==='3');
  let url='';const rest=require('../server/intel/db').restDb({url:'https://x.co',key:'sb_x',fetchFn:async u=>{url=u;return{ok:true,text:async()=>'[]'}}});
  await rest.get('t',{lat:[['gte',1],['lte',2]],s:['in',['a','b']]},{order:'at.desc',limit:5});
  check('PostgREST: lặp tham số cho AND, in.(…), order, limit',url==='https://x.co/rest/v1/t?lat=gte.1&lat=lte.2&s=in.(%22a%22,%22b%22)&order=at.desc&limit=5'||url==='https://x.co/rest/v1/t?lat=gte.1&lat=lte.2&s=in.("a","b")&order=at.desc&limit=5',url);
  await db.insert('t',[{id:1,a:100}],{onConflict:'id'});check('trùng khoá không upsert → bỏ qua (như PostgREST ignore-duplicates)',(await db.get('t',{id:1}))[0].a===5);
  await db.insert('t',[{id:1,a:100}],{onConflict:'id',upsert:true});check('upsert → gộp',(await db.get('t',{id:1}))[0].a===100);
  console.log('— lịch sử bản đồ ô nhiễm (không ghi đè)');
  const tile=v=>({v:1,src:[['i','KCN A',10.8,106.6],['r','Khu dân cư',10.8,106.61]],z:[
    [v,30,3,2,2,1,'Kênh A','canal',[1082870,10662620,10,10],[[0,300,0,60,0.2]]],
    [2,12,0.1,1,0,1,'Rạch B','stream',[1081000,10660000,5,5],[[1,100,0,80,0.1]]]]});
  const s1=H.snapshot([tile(2)]);const segs=[...s1.values()];
  check('khoá đoạn ổn định (loại|tên|điểm đầu); đọc mức, nguồn góp, vùng triều',segs[0].key==='canal|Kênh A|10.8287,106.6262'&&segs[0].level===2&&segs[0].kinds[0]==='industrial'&&segs[0].tidal);
  check('đoạn "Cao" chỉ do khu dân cư được đánh dấu resOnly (chống đỏ hoá)',segs[1].resOnly===true&&segs[0].resOnly===false);
  const hdb=memDb();const r1=await H.recordPz(hdb,[tile(2)],{version:'pz-test'});
  check('lần đầu: ghi toàn bộ làm mốc + 1 bản ghi toàn quốc',r1.written===2&&(await hdb.get('assessments',{subject_type:'national'})).length===1);
  const r2=await H.recordPz(hdb,[tile(2)],{version:'pz-test',prev:r1.snap});
  check('lần sau KHÔNG đổi → không ghi đoạn nào (chỉ thống kê)',r2.written===0);
  const r3=await H.recordPz(hdb,[tile(1)],{version:'pz-test',prev:H.unpackSnap(H.packSnap(r2.snap))});
  const hist=await hdb.get('assessments',{subject_type:'segment',subject_key:'canal|Kênh A|10.8287,106.6262'},{order:'valid_from.asc'});
  check('đổi mức Cao → Trung bình: thêm 1 bản ghi, bản cũ GIỮ NGUYÊN',r3.written===1&&hist.length===2&&hist[0].level===2&&hist[1].level===1&&hist[1].inputs.from===2);
  const r4=await H.recordPz(hdb,[],{version:'pz-test',prev:r3.snap});check('đoạn biến mất khỏi vùng ô nhiễm → ghi "không còn" (level null)',r4.written===2);
  const st=H.nationalStats(s1);check('thống kê toàn quốc: số đoạn Cao chỉ do khu dân cư',st.high===2&&st.highResOnly===1&&st.highResOnlyPct===50);
  console.log('— chuỗi mặn theo mùa');
  const sal={issued:'2026-03-20',table:'Bảng 1',stations:[{station:'Cát Lái',river:'Sài Gòn',smax_gl:1.5,loc:{lat:10.77,lon:106.78}},{station:'X',smax_gl:3,loc:null}]};
  const sr=H.salinityRows(sal);check('bản tin → số đo "đã công bố" (bỏ trạm chưa có toạ độ)',sr.length===1&&sr[0].param==='salinity'&&sr[0].status==='published'&&sr[0].sample_id==='kttv-2026-03-20-Cát Lái');
  const sdb=memDb();await H.recordSalinity(sdb,sal);await H.recordSalinity(sdb,sal);await H.recordSalinity(sdb,{...sal,issued:'2026-03-31'});
  check('chạy lại cùng bản tin không nhân đôi; bản tin mới thêm vào chuỗi',(await sdb.get('measurements',{})).length===2);
  console.log('— tin → sự kiện');
  const news=[{id:'n1',date:'2026-11-21',title:'Kênh Chín Tế vẫn đen kịt',url:'https://x.vn/a',source:'Lao Động',kinds:['nước đen, hôi'],province:'TP.HCM',place_text:'kênh Chín Tế',lat:null,lon:null},
    {id:'n2',date:'2026-11-14',title:'Sông Sài Gòn',url:'https://y.vn/b',source:'Y',kinds:['xả thải'],province:'TP.HCM',lat:10.8,lon:106.7,sources:[{url:'https://y.vn/b',name:'Y'},{url:'https://z.vn/c',name:'Z'}]}];
  check('tin có toạ độ → sự kiện đã định vị; chưa có → loc_status none',S.newsToEvent(news[1]).loc_status==='approved'&&S.newsToEvent(news[0]).loc_status==='none');
  check('mỗi nguồn báo → 1 tài liệu (không lưu toàn văn)',S.newsToDocs(news[1]).length===2&&S.newsToDocs(news[1]).every(d=>d.excerpt===null));
  const edb=memDb();await S.syncEvents(edb,news);await edb.update('events',{id:'n1'},{lat:10.75,lon:106.64,loc_status:'approved'});await S.syncEvents(edb,news);
  const e1=(await edb.get('events',{id:'n1'}))[0];check('đồng bộ lại KHÔNG xoá vị trí đã duyệt của sự kiện',e1.lat===10.75&&e1.loc_status==='approved');
  check('liên kết sự kiện ↔ tài liệu, không trùng',(await edb.get('event_documents',{})).length===3);
  console.log('— db_sync giữ toạ độ định vị bổ sung');
  const ds=fs.readFileSync(ROOT+'/tools/db_sync.js','utf8');const fn=ds.match(/function polFromRow\(r\)\{[\s\S]*?\n\n/)[0];const C={};vm.createContext(C);vm.runInContext(fn+';this.f=polFromRow',C);
  const back=C.f({raw:{id:'n1',title:'t',place:null},lat:10.75,lon:106.64,place_text:'kênh Chín Tế',geo_via:'Duyệt tay'});
  check('cột lat/lon (định vị M2 / duyệt tay) được đưa lại vào bản tin → lượt push sau không xoá',back.place&&back.place.lat===10.75&&back.place.via==='Duyệt tay');
  check('tin vốn có toạ độ giữ nguyên',C.f({raw:{id:'a',place:{lat:1,lon:2}},lat:9,lon:9}).place.lat===1);
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
