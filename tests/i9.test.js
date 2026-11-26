// Đợt 2 lớp bằng chứng (25/11/2026): M1 nạp công trình / đối tượng / nguồn thải / danh bạ tên từ OSM (tools/intel_load.js),
// M2 danh bạ khi Nominatim không có, M3 hồ sơ lấy công trình từ CSDL, M7 gửi bản tin (ntfy / webhook), B9 /v2/changes,
// app: gộp lý do trùng ("KCN Tân Bình" 2 lần) + nhãn "chủ yếu do nước thải sinh hoạt" (không hạ mức an toàn).
const {load,check,summary}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),http=require('http');
const L=require('../tools/intel_load.js'),G=require('../server/intel/geocode'),W=require('../server/intel/watch'),{memDb}=require('../server/intel/db'),{makeRouter}=require('../server/intel/routes');
(async()=>{
  console.log('— M1: nạp dữ liệu nền từ OSM');
  const d=fs.mkdtempSync(path.join(os.tmpdir(),'il-'));
  const F=(id,tags,geom)=>JSON.stringify({type:'Feature',properties:{'@type':id[0]==='n'?'node':'way','@id':+id.slice(1),...tags},geometry:geom});
  const P=(lo,la)=>({type:'Point',coordinates:[lo,la]}),A=(lo,la)=>({type:'Polygon',coordinates:[[[lo,la],[lo+.01,la],[lo+.01,la+.01],[lo,la]]]});
  fs.writeFileSync(path.join(d,'fx.geojsonseq'),[F('n1',{waterway:'dam',name:'Đập Trị An'},P(107.03,11.1)),F('n2',{waterway:'sluice_gate',name:'Cống X'},P(106.7,10.7)),
    F('w3',{power:'plant','plant:source':'hydro',name:'Nhà máy thủy điện Trị An'},A(106.98,11.1)),F('w4',{power:'plant','plant:source':'coal',name:'Nhiệt điện Y'},A(106.5,10.5)),
    F('w5',{man_made:'water_works',name:'Nhà máy nước Thủ Đức'},A(106.8,10.86)),F('w6',{landuse:'aquaculture'},A(106.5,9.9)),F('n7',{man_made:'pumping_station'},P(106.6,10.6))].map(x=>'\x1e'+x).join('\n'));
  fs.writeFileSync(path.join(d,'src.geojsonseq'),[F('w10',{landuse:'industrial',name:'KCN Tân Bình'},A(106.62,10.82)),F('w11',{landuse:'industrial',name:'Nhà máy thủy điện Z'},A(107,11)),
    F('w12',{landuse:'residential'},A(106.6,10.8)),F('n13',{man_made:'outfall'},P(106.6,10.8)),F('w14',{landuse:'landfill',name:'Bãi rác Đa Phước'},A(106.6,10.6))].join('\n'));
  // OPL của osmium: ký tự đặc biệt mã hoá %<mã hex Unicode>% (vd. "ầ" = %1ea7%, khoảng trắng = %20%)
  const opl=t=>[...t].map(c=>/[A-Za-z0-9]/.test(c)?c:'%'+c.codePointAt(0).toString(16)+'%').join('');
  fs.writeFileSync(path.join(d,'ways.opl'),['w100 v1 Twaterway=river,name='+opl('Sông Cần Giuộc')+' Nn1x106.70y10.65,n2x106.71y10.66,n3x106.72y10.67',
    'w101 v1 Twaterway=river,name='+opl('Sông Cần Giuộc')+' Nn4x106.73y10.68,n5x106.74y10.69',
    'w102 v1 Twaterway=canal,name='+opl('Kênh Ba Bò')+' Nn6x106.6y10.7,n7x106.61y10.71','w103 v1 Twaterway=canal,name='+opl('Kênh Ba Bò')+' Nn8x105.6y9.7,n9x105.61y9.71',
    'w104 v1 Twaterway=stream Nn10x106y10,n11x106.1y10.1'].join('\n'));
  const mdb=memDb();const st=await L.load(d,{db:mdb,log:()=>{}});
  check('công trình: đập, cống, trạm bơm, THUỶ ĐIỆN (không lấy nhiệt điện)',st.structures===4&&(await mdb.get('structures',{kind:'hydropower'})).length===1&&!(await mdb.get('structures',{name:'Nhiệt điện Y'})).length,JSON.stringify(st));
  check('đối tượng chịu ảnh hưởng: nhà máy nước, ao nuôi',(await mdb.get('receptors',{kind:'water_intake'})).length===1&&(await mdb.get('receptors',{kind:'aquaculture'})).length===1);
  check('nguồn thải: KCN, điểm xả, bãi rác – BỎ nhà máy thuỷ điện gắn landuse=industrial, bỏ khu dân cư',st.sources===3&&!(await mdb.get('sources',{name:'Nhà máy thủy điện Z'})).length);
  check('mọi hàng có osm_id (upsert không nhân đôi khi chạy lại)',[...(await mdb.get('structures',{})),...(await mdb.get('sources',{}))].every(r=>/^(node|way)\/\d+$/.test(r.osm_id)));
  await L.load(d,{db:mdb,log:()=>{}});check('chạy lại cùng dữ liệu không nhân đôi',(await mdb.get('structures',{})).length===4&&(await mdb.get('sources',{})).length===3);
  const ents=await mdb.get('entities',{});
  check('danh bạ tên: 2 đoạn sông Cần Giuộc gần nhau → 1; 2 kênh Ba Bò cách 150 km → 2 thực thể; bỏ đường nước không tên',ents.length===3&&ents.filter(e=>e.name_fold==='song can giuoc').length===1&&ents.filter(e=>e.name_fold==='kenh ba bo').length===2,ents.map(e=>e.name_fold).join(','));
  const prep=fs.readFileSync(path.join(__dirname,'..','tools','pollution_zones_prep.sh'),'utf8'),job=fs.readFileSync(path.join(__dirname,'..','ops','oracle','run-job.sh'),'utf8');
  check('prep trích fx.geojsonseq có mã OSM; job nạp sau vùng ô nhiễm, tải lại OSM khi thiếu fx',/fx\.geojsonseq/.test(prep)&&/-a type,id/.test(prep)&&/intel_load\.js "\$OSM"/.test(job)&&/! -s "\$OSM\/fx\.geojsonseq"/.test(job));
  console.log('— M2: danh bạ khi Nominatim không có');
  const gdb=memDb({entities:[{kind:'kenh',name:'Kênh Ba Bò',name_fold:'kenh ba bo',lat:10.7,lon:106.6,osm_id:'way/102'}]});
  const r=await G.candidatesFor({id:'x',title:'Ô nhiễm kênh Ba Bò bốc mùi',province:'TP.HCM'},{nominatim:async()=>[],lookup:G.dbLookup(gdb)});
  check('Nominatim trống → lấy ứng viên từ danh bạ (ghi nguồn, không cộng/trừ điểm tỉnh)',r.cands.length===1&&r.cands[0].source==='danh bạ OSM'&&!r.cands[0].why.some(w=>/đúng tỉnh|khác tỉnh/.test(w)));
  check('danh bạ: chưa đủ tin cậy để tự nhận (không có tỉnh) → chờ duyệt',r.decision.status==='review',r.decision.status+' '+r.cands[0].score);
  console.log('— M7: gửi bản tin');
  check('đường dẫn nhận: chỉ https công khai',W.okNotify('https://ntfy.sh/abc')==='https://ntfy.sh/abc'&&W.okNotify('http://x.vn')===false&&W.okNotify('https://127.0.0.1/x')===false&&W.okNotify('https://192.168.1.2/')===false&&W.okNotify(null)===null);
  const wdb=memDb();let err='';try{await W.addWatch(wdb,{owner:'a',label:'x',lat:10,lon:106,notify_url:'http://evil.local'})}catch(e){err=e.message}check('thêm điểm với đường dẫn http → từ chối',/https/.test(err));
  const sent=[];const fake=async(u,o)=>{sent.push({u,o});return{ok:true,status:200}};const w={label:'Ao tôm Hòa',notify_url:'https://ntfy.sh/t'};
  const quiet={items:[{pri:0,t:'không có gì',where:'',check:'-'}],summary:'Không có thay đổi đáng chú ý',watch:{label:'x'},since:'2026-11-01',note:'n'};
  check('không có gì mới → KHÔNG gửi (tránh làm phiền)',!(await W.sendDigest(w,quiet,{fetchFn:fake})).sent&&!sent.length);
  const loud={...quiet,items:[{pri:2,t:'Xả thải ra kênh X',where:'thượng lưu',check:'đo pH/DO'}],summary:'Có điều cần chú ý'};
  const rs=await W.sendDigest(w,loud,{fetchFn:fake});check('có điều cần chú ý → gửi POST chữ, tiêu đề không dấu, ưu tiên cao',rs.sent&&sent[0].o.method==='POST'&&/Xả thải/.test(sent[0].o.body)&&sent[0].o.headers.Title==='Con Nuoc - Ao tom Hoa'&&sent[0].o.headers.Priority==='high');
  console.log('— B9 + M3 qua /v2');
  const KEY='k_read_case_00000000001';
  const db=memDb({assessments:[{subject_type:'national',subject_key:'VN',valid_from:'2026-11-25T04:53:00Z',dims:{high:16135,mid:6061,highResOnly:10426,highResOnlyPct:64.6},model_version:'pz-1',state:'inferred'},
      {subject_type:'segment',subject_key:'a',level:2,valid_from:'2026-11-25T04:53:00Z',inputs:{name:'Mốc',from:null},lat:10.8,lon:106.6,model_version:'pz-1',state:'inferred'},
      {subject_type:'national',subject_key:'VN',valid_from:'2026-11-25T11:20:00Z',dims:{high:16100,mid:6070,highResOnly:10400,highResOnlyPct:64.6},model_version:'pz-1',state:'inferred'},
      {subject_type:'segment',subject_key:'b',level:1,valid_from:'2026-11-25T11:20:00Z',inputs:{name:'Kênh Đổi',from:2,cls:'canal'},lat:10.81,lon:106.61,model_version:'pz-1',state:'inferred'}],
    events:[{id:'e1',title:'Kênh Tham Lương đen',kinds:['nước đen, hôi'],occurred_on:'2026-11-20',province:'TP.HCM',lat:10.8264,lon:106.6292,loc_status:'approved'}],
    structures:[{kind:'sluice_gate',name:'Cống CSDL',lat:10.8252,lon:106.6285,osm_id:'node/1'}],receptors:[{kind:'water_intake',name:'Trạm nước CSDL',lat:10.833,lon:106.6335,osm_id:'way/2'}]});
  let ovp=0;const route=makeRouter({db,env:{INTEL_KEYS:`t:${KEY}:read,case`},overpass:async()=>{ovp++;return{elements:[]}},
    call:async fn=>fn==='flowAt'?{snap:[10.8264,106.6292],tidal:false,up:[[[10.8264,106.6292],[10.8250,106.6284]]],down:[[[10.8264,106.6292],[10.834,106.634]]],sources:[]}:fn==='waterRisk'?{risk:{label:'Cao',model:{parts:[]}}}:null});
  const srv=http.createServer((q,s)=>route(q,s,'1.1.1.1')).listen(0);await new Promise(x=>srv.once('listening',x));const B='http://127.0.0.1:'+srv.address().port;
  const ch=await (await fetch(B+'/v2/changes?since=2026-11-01',{headers:{'x-api-key':KEY}})).json();
  check('/v2/changes: bỏ MỐC ĐẦU, chỉ đoạn đổi mức sau đó (Cao → Trung bình), kèm chuỗi toàn quốc',ch.changes.length===1&&ch.changes[0].name==='Kênh Đổi'&&ch.changes[0].from==='Cao'&&ch.changes[0].to==='Trung bình'&&ch.changes[0].up===false&&ch.national.length===2,JSON.stringify(ch.changes));
  const cs=await (await fetch(B+'/v2/cases',{method:'POST',headers:{'x-api-key':KEY,'content-type':'application/json'},body:JSON.stringify({event_id:'e1'})})).json();
  check('hồ sơ lấy công trình + đối tượng từ CSDL (không cần hỏi Overpass)',ovp===0&&cs.dossier.structures.some(s=>s.name==='Cống CSDL')&&cs.dossier.downstream.some(x=>x.name==='Trạm nước CSDL'),`overpass ${ovp} lần`);
  srv.close();
  const ui=require('../server/intel/ui').UI;check('/v2/ui: thẻ "Thay đổi" + ô nhận bản tin ntfy',/thaydoi:'Thay đổi'/.test(ui)&&/ntfy/.test(ui)&&/notify_url/.test(ui));
  console.log('— app: lý do không lặp, nhãn nước thải sinh hoạt (engine thật)');
  const X=load();let tl=null;try{tl=JSON.parse(await X.call('waterRisk',21.0005,105.8135,'song','Sông Tô Lịch',null,true))}catch(e){}
  if(tl&&tl.risk){check('lý do không trùng nhau',new Set(tl.risk.why).size===tl.risk.why.length,tl.risk.why.join(' | '));
    if(tl.risk.label==='Cao'&&tl.risk.model&&tl.risk.model.parts.every(p=>p.kind==='residential'))check('Cao chỉ do khu dân cư → GIỮ mức Cao, thêm nhãn "nước thải sinh hoạt – ước tính"',tl.risk.resOnly===true&&tl.risk.why.some(w=>/nước thải sinh hoạt/.test(w)));
    else console.log('  · Tô Lịch không còn "Cao chỉ do khu dân cư" – bỏ qua nhãn')}
  else console.log('  · bỏ qua (không tải được dữ liệu)');
  const tl2=JSON.parse(await X.call('waterRisk',10.8287,106.6262,'kenh','Kênh Tham Lương',null,true)).risk;
  check('Kênh Tham Lương: "khu/cụm công nghiệp cách 140 m…" không còn hiện 2 lần',tl2&&new Set(tl2.why).size===tl2.why.length&&tl2.why.filter(w=>/công nghiệp cách 140 m/.test(w)).length<=1,tl2&&tl2.why.join(' | '));
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
