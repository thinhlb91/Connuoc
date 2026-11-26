// M3 – Thuỷ văn v2 (25/11/2026). Lỗi gốc (24/11/2026): hồ Trị An bị coi là "vùng triều, triều đẩy lên"; "Nhà máy thủy điện Trị An"
// bị coi là khu công nghiệp xả thải. Kiểm: vùng trên đập không triều, nhà máy điện không phải nguồn thải (app + job dùng chung),
// công trình (đập/cống) + đối tượng chịu ảnh hưởng (điểm lấy nước, ao nuôi) dọc đường nước; kiểm trên engine thật.
const {load,check,summary,MF}=require('./harness');const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..');
const Hy=require('../server/intel/hydro');
(async()=>{
  const X=load();
  console.log('— vùng triều: trên đập hồ chứa không có triều');
  const tid=(la,lo,t={})=>X.js(`tidalAt(${la},${lo},${JSON.stringify(t)})`);
  check('hồ Trị An (11,12; 107,05) KHÔNG chịu triều (trước: có)',tid(11.12,107.05)===false);
  check('hồ Dầu Tiếng không chịu triều',tid(11.30,106.36)===false);
  check('mặt nước OSM gắn water=reservoir không chịu triều',tid(10.9,106.7,{water:'reservoir'})===false);
  check('kênh Tham Lương (TP.HCM), sông Đồng Nai dưới đập (Biên Hòa) VẪN chịu triều',tid(10.8287,106.6262)===true&&tid(10.94,106.83)===true);
  check('rạch OSM gắn tidal_channel luôn chịu triều',tid(11.12,107.05,{waterway:'tidal_channel'})===true);
  console.log('— nhà máy điện không phải nguồn nước thải');
  const pw=(n,t)=>X.js(`wqIsPowerPlant(${JSON.stringify(n)},${JSON.stringify(t||{})})`);
  check('"Nhà máy thủy điện Trị An", power=plant, plant:source=hydro → nhà máy điện',pw('Nhà máy thủy điện Trị An')&&pw('',{power:'plant'})&&pw('X',{'plant:source':'hydro'}));
  check('KCN Tân Bình, Casumina, nhà máy XLNT → không phải nhà máy điện',!pw('Khu công nghiệp Tân Bình')&&!pw('Xí nghiệp Cao su Hóc Môn - Casumina')&&!pw('Nhà máy xử lý nước thải Bình Hưng Hòa'));
  const job=fs.readFileSync(ROOT+'/tools/pollution_zones_build.js','utf8'),fl=fs.readFileSync(ROOT+'/src/flow.js','utf8');
  check('job vùng ô nhiễm dùng CÙNG hàm của app (bỏ nhà máy điện, loại vùng trên đập)',/M\.wqIsPowerPlant\(t\.name,t\)/.test(job)&&/!M\.wqTidalExcluded\(lat,lon,\{\}\)/.test(job)&&/wqTidalExcluded,wqIsPowerPlant\}/.test(job));
  check('app: lọc nhà máy điện cả ở nguồn tính sẵn (ps_*) lẫn ô bản đồ',/x\.kind==='industrial'&&pwr\(x\.n\)/.test(fl)&&/z\.cls==='industrial'&&!pwr\(z\.name\)/.test(fl));
  console.log('— công trình + đối tượng dọc đường nước (giả lập)');
  check('phân loại OSM: đập, cống, trạm bơm, thuỷ điện = công trình; nhà máy nước, ao nuôi, bãi tắm = đối tượng',
    Hy.classify({type:'node',id:1,lat:1,lon:2,tags:{waterway:'dam'}}).cat==='structure'&&Hy.classify({type:'way',id:2,center:{lat:1,lon:2},tags:{man_made:'water_works'}}).kind==='water_intake'&&
    Hy.classify({type:'way',id:3,center:{lat:1,lon:2},tags:{landuse:'aquaculture'}}).kind==='aquaculture'&&Hy.classify({type:'node',id:4,lat:1,lon:2,tags:{highway:'x'}})===null);
  const P=[10.80,106.60];const flow={snap:P,tidal:false,up:[[[10.80,106.60],[10.81,106.60]],[[10.81,106.60],[10.82,106.60]]],down:[[[10.80,106.60],[10.79,106.60]],[[10.79,106.60],[10.78,106.60]]]};
  const feats=[{cat:'structure',kind:'sluice_gate',name:'Cống A',lat:10.785,lon:106.6002},{cat:'receptor',kind:'water_intake',name:'Nhà máy nước B',lat:10.782,lon:106.601},
    {cat:'receptor',kind:'aquaculture',name:'Ao nuôi xa',lat:10.70,lon:106.70},{cat:'receptor',kind:'aquaculture',name:'Ao thượng lưu',lat:10.815,lon:106.6015}];
  const an=Hy.annotateFlow(flow,feats);
  check('cống sát đường nước → cờ "qua công trình", độ tin cậy hạ "trung bình", có ghi chú',an.structures.length===1&&an.flags.includes('qua_cong_trinh')&&an.confidence==='trung_binh'&&/công trình/.test(an.note));
  check('nhà máy nước ở HẠ LƯU được liệt kê; ao xa (> 300 m) bị bỏ',an.downstream.length===1&&an.downstream[0].name==='Nhà máy nước B'&&!an.receptors.some(r=>r.name==='Ao nuôi xa'));
  check('ao ở thượng lưu: là đối tượng gần đường nước nhưng không vào "hạ lưu" (không triều)',an.receptors.some(r=>r.name==='Ao thượng lưu'&&r.side==='up')&&!an.downstream.some(r=>r.name==='Ao thượng lưu'));
  const anT=Hy.annotateFlow({...flow,tidal:true},feats);check('vùng triều: đối tượng cả 2 phía đều có thể chịu ảnh hưởng',anT.downstream.length===2&&anT.flags.includes('vung_trieu'));
  check('không có đường nước → độ tin cậy thấp',Hy.annotateFlow({snap:P,up:[],down:[]},feats).confidence==='thap');
  check('truy vấn Overpass gồm đập/cống, nhà máy nước, ao nuôi',/dam\|weir\|sluice_gate/.test(Hy.overpassQL(1,2,3,4))&&/water_works/.test(Hy.overpassQL(1,2,3,4))&&/aquaculture/.test(Hy.overpassQL(1,2,3,4)));
  console.log('— engine thật: lần dòng chảy ở hồ Trị An');
  MF.patchGlobalFetch&&MF.patchGlobalFetch();
  let F=null;try{F=JSON.parse(await X.call('flowAt',11.12,107.05,true))}catch(e){}
  if(F&&F.verdict){check('Trị An: lần dòng chảy KHÔNG còn "vùng triều"',F.tidal===false,'tidal='+F.tidal);
    check('Trị An: không còn "Nhà máy thủy điện … – Khu/cụm công nghiệp" trong nguồn',!(F.sources||[]).some(s=>/thủy điện|thuỷ điện/i.test(s.name)),(F.sources||[]).map(s=>s.name).join(' | ').slice(0,200))}
  else console.log('  · bỏ qua (không tải được ô bản đồ / mạng)');
  console.log('— ghép lưu lượng HydroRIVERS dọc sông (sửa 25/11/2026: p1/p2 "3 điểm Cần Giuộc cùng mức")');
  const wqm=fs.readFileSync(ROOT+'/src/wqmodel.js','utf8');
  check('wqConflate chấm cả đoạn riêng lẻ lẫn nhóm (nhóm song song lệch hướng không loại mất đoạn chính)',/cands=\[\.\.\.cands,\.\.\.G\.filter\(g=>g\.length>1\)/.test(wqm));
  check('job + app: không ghép được → mượn Q đoạn cùng sông gần nhất (≤ 5 km) thay vì ước lượng 40 m³/s',/1\|16\|/.test(job)&&/confAt\(x\)/.test(job)&&/mượn đoạn cùng sông gần nhất/.test(fl));
  // đường tính TRỰC TIẾP (chặn dữ liệu tính sẵn pz_* – dữ liệu đó do job Oracle tạo, chỉ đổi sau lượt job chạy mã mới)
  const Y=load({block:['key=eq.pz_meta']});await Y.call('prefetch');const CG=[[10.6948,106.6390],[10.6849,106.6420],[10.6839,106.6403]],rs=[];
  for(const [la,lo] of CG){try{rs.push(JSON.parse(await Y.call('waterRisk',la,lo,'song','','Mặt nước')))}catch(e){rs.push(null)}}
  if(rs.every(r=>r&&r.risk&&!r.risk.pre)){
    check('3 điểm sông Cần Giuộc (đường tính trực tiếp, mã mới): CÙNG mức',new Set(rs.map(r=>r.risk.label)).size===1,rs.map(r=>r.risk.label).join(', '));
    check('… và CÙNG lưu lượng (đoạn chính HydroRIVERS, không còn nhánh 0,75 hay ước lượng 40)',new Set(rs.map(r=>r.risk.model.Q)).size===1&&rs[0].risk.model.Q>5,rs.map(r=>r.risk.model.Q+' '+(/mượn/.test(r.risk.model.qsrc)?'(mượn)':'')).join(', '))}
  else console.log('  · bỏ qua (không tải được dữ liệu)');
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
