// Giai đoạn 1: mô hình cân bằng khối lượng (pha loãng, phân huỷ, triều) – toán học, nhất quán, xa 10 km, hiệu năng
const {load,check,summary}=require('./harness');
(async()=>{const E=load({block:(process.env.BLOCK||'').split(',').filter(Boolean)});const js=E.js;
 console.log('1) Toán học của mô hình (so với lời giải giải tích)');
 const k=js('WQM.K_DEG'),c=js('WQM.CLS.river');
 check('không triều, nguồn thượng nguồn: suy giảm = e^(−k·t)',Math.abs(js(`wqAtten(WQM.K_DEG,10000,86400,'up',false,WQM.CLS.river)`)-Math.exp(-0.35))<1e-9);
 check('không triều, nguồn hạ nguồn: không ảnh hưởng',js(`wqAtten(WQM.K_DEG,500,0,'down',false,WQM.CLS.river)`)===0);
 const per10=js(`wqAtten(0,10000,0,'up',true,WQM.CLS.river)`),per1=js(`wqAtten(0,1000,0,'up',true,WQM.CLS.river)`);
 check('vùng triều, chất bền, xuôi dòng: KHÔNG giảm theo khoảng cách (1 km ≈ 10 km)',Math.abs(per10-1)<1e-9&&Math.abs(per1-1)<1e-9,`${per1.toFixed(3)} / ${per10.toFixed(3)}`);
 const L=c.E/c.Ur;check('vùng triều, chất bền, nguồn hạ nguồn: giảm e lần sau E/U',Math.abs(js(`wqAtten(0,${L},0,'down',true,WQM.CLS.river)`)-Math.exp(-1))<1e-9,`E/U = ${L} m`);
 const m=Math.sqrt(1+4*k*c.E/c.Ur**2),j2=c.Ur/(2*c.E)*(1-m);
 check('vùng triều, phân huỷ, xuôi dòng: đúng nghiệm cửa sông W/(Qm)·e^(j2·x)',Math.abs(js(`wqAtten(WQM.K_DEG,5000,0,'up',true,WQM.CLS.river)`)-Math.exp(j2*5000)/m)<1e-12);
 // pha loãng: cùng nguồn, Q gấp đôi → chỉ số giảm một nửa
 const fa=`{found:[{kind:'industrial',ha:50,side:'up',along:3000,t:3000/0.4}],here:[]}`;
 const a1=js(`wqAssess(${fa},false,[10,106],{waterway:'canal'}).Id`);js(`WQM.CLS.canal.Q*=2`);const a2=js(`wqAssess(${fa},false,[10,106],{waterway:'canal'}).Id`);js(`WQM.CLS.canal.Q/=2`);
 check('pha loãng: lưu lượng gấp đôi → chỉ số giảm một nửa',Math.abs(a1/a2-2)<1e-9,`${a1.toFixed(3)} → ${a2.toFixed(3)}`);
 const n0=js(`wqLoad({kind:'news',ev:{kind:['xả thải'],date:new Date().toISOString()}}).Ld`),n45=js(`wqLoad({kind:'news',ev:{kind:['xả thải'],date:new Date(Date.now()-45*864e5).toISOString()}}).Ld`);
 check('tin xả thải là 1 đợt: sau 45 ngày còn 1/e',Math.abs(n45/n0-Math.exp(-1))<1e-3);
 const ind=js(`wqAssess({found:[{kind:'industrial',ha:50,side:'up',along:10000,t:10000/0.4}],here:[]},true,[10,106],{waterway:'river'})`);
 const ind1=js(`wqAssess({found:[{kind:'industrial',ha:50,side:'up',along:1000,t:1000/0.4}],here:[]},true,[10,106],{waterway:'river'})`);
 check('nguồn 10 km ngược dòng vẫn được tính (không bị cắt)',ind.Id>0&&ind.Ip>0,`10 km: ${ind.Id.toFixed(3)} · 1 km: ${ind1.Id.toFixed(3)}`);

 console.log('\n2) Dữ liệu thật: 3 điểm sông Cần Giuộc phải cùng kết luận');
 await E.call('prefetch');const P=[[10.6948,106.6390],[10.6849,106.6420],[10.6839,106.6403]];const res=[];
 for(const [la,lo] of P){const t=Date.now();const r=JSON.parse(await E.call('waterRisk',la,lo,'song','','Mặt nước'));const ms=Date.now()-t;
   const m=await js(`flowFor(${la},${lo},true).then(F=>JSON.stringify({up:F.fa&&F.fa.upKm,n:F.fa&&F.fa.found.length,model:F.fa&&F.fa.wq&&{Id:F.fa.wq.Id,Ip:F.fa.wq.Ip,Q:F.fa.wq.Q}}))`);
   res.push({r,ms,m:JSON.parse(m)});console.log(`   ${la},${lo}: ${r.risk&&r.risk.label} · ăn: ${r.eat.label} · ${ms} ms · lần ${(JSON.parse(m).up||0).toFixed(1)} km, ${JSON.parse(m).n} nguồn · ${r.risk&&r.risk.why.slice(0,2).join(' | ')}`)}
 check('cả 3 điểm lần được dòng chảy',res.every(x=>x.r.flow));
 check('cả 3 điểm cùng mức rủi ro',new Set(res.map(x=>x.r.risk&&x.r.risk.label)).size===1,res.map(x=>x.r.risk&&x.r.risk.label).join(', '));
 check('lần được ≥ 10 km ngược dòng',res.every(x=>x.m.up>=10),res.map(x=>(x.m.up||0).toFixed(1)).join(', '));
 console.log('\n3) Hiệu năng');
 const mx=Math.max(...res.map(x=>x.ms));check('mỗi điểm ≤ '+(process.env.BUDGET||15000)+' ms (gồm tải ô bản đồ)',mx<=(+process.env.BUDGET||15000),mx+' ms');
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
