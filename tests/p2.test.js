// Giai đoạn 2: lưu lượng thật (GloFAS + HydroRIVERS), chọn đúng theo loại sông/kênh, kiểm tra hướng chảy, hiệu năng
const {load,check,summary}=require('./harness');
(async()=>{const E=load();const js=E.js;
 console.log('1) GloFAS & HydroRIVERS');
 const g=await js(`wqGlofas(10.775,106.725)`);check('GloFAS trả lưu lượng sông Sài Gòn',g>50,g+' m³/s');
 const tiles=await js(`wqHrTile(10,106).then(t=>t&&t.r?t.r.length:0)`);check('HydroRIVERS có trong CSDL (ô 10,106)',tiles>100,tiles+' đoạn');
 console.log('\n2) Chọn lưu lượng theo loại đường nước');
 const sg=JSON.parse(await js(`wqFlow(10.775,106.725,{waterway:'river',name:'Sông Sài Gòn'}).then(JSON.stringify)`));
 check('sông Sài Gòn: dùng số liệu thật, không phải ước lượng',!/ước lượng/.test(sg.src),`${sg.Q.toFixed(0)} m³/s · ${sg.src}`);
 const cg=JSON.parse(await js(`wqFlow(10.689127,106.628559,{waterway:'river',name:'Sông Cần Giuộc'}).then(JSON.stringify)`));
 check('sông Cần Giuộc: lưu lượng nhỏ hơn sông Sài Gòn nhiều',cg.Q<sg.Q/5,`${cg.Q.toFixed(2)} m³/s · ${cg.src}`);
 const kn=JSON.parse(await js(`wqFlow(10.7969,106.6857,{waterway:'canal',name:'Kênh Thị Nghè'}).then(JSON.stringify)`));
 check('kênh: không lấy GloFAS (ô 5 km = sông lớn), có giới hạn',kn.Q<=30&&kn.glofas==null,`${kn.Q.toFixed(2)} m³/s · ${kn.src}`);
 console.log('\n3) Ảnh hưởng của lưu lượng lên kết quả');
 const a=await js(`(()=>{const fa={found:[{kind:'industrial',ha:50,side:'up',along:5000,t:5000/0.4}],here:[]};const r1=wqAssess({...fa,flow:{Q:600,src:'x'}},true,[10,106],{waterway:'river'});const r2=wqAssess({...fa,flow:{Q:2.5,src:'x'}},true,[10,106],{waterway:'river'});return JSON.stringify([r1.Id,r2.Id])})()`);
 const [big,small]=JSON.parse(a);check('cùng nguồn: sông nhỏ (2,5 m³/s) nặng hơn sông lớn (600 m³/s) đúng tỉ lệ pha loãng',Math.abs(small/big-240)<1e-6,`${small.toFixed(2)} vs ${big.toFixed(4)}`);
 const dd=await js(`wqAssess({found:[{kind:'industrial',ha:50,side:'down',along:1000,t:0}],here:[],flow:{Q:10,src:'x',dirDoubt:true}},false,[10,106],{waterway:'river'}).Id`);
 check('hướng chảy không chắc → xét cả nguồn phía hạ lưu',dd>0,dd.toFixed(3));
 console.log('\n4) Dữ liệu thật + hiệu năng (3 điểm Cần Giuộc)');await E.call('prefetch');const res=[];
 for(const [la,lo] of [[10.6948,106.6390],[10.6849,106.6420],[10.6839,106.6403]]){const t=Date.now();const r=JSON.parse(await E.call('waterRisk',la,lo,'song','','Mặt nước'));const ms=Date.now()-t;
   const f=JSON.parse(await js(`flowFor(${la},${lo},true).then(F=>JSON.stringify(F.fa&&F.fa.flow))`));res.push({r,ms});console.log(`   ${la},${lo}: ${r.risk&&r.risk.label} · Q ${f&&f.Q.toFixed(2)} m³/s (${f&&f.src}) · ${ms} ms`)}
 check('cả 3 điểm cùng mức',new Set(res.map(x=>x.r.risk&&x.r.risk.label)).size===1,res.map(x=>x.r.risk&&x.r.risk.label).join(', '));
 check('mỗi điểm ≤ 6000 ms',Math.max(...res.map(x=>x.ms))<=6000,Math.max(...res.map(x=>x.ms))+' ms');
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
