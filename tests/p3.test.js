// Giai đoạn 3: kiểm định với các vùng nước đã được báo chí / cơ quan môi trường nêu là ô nhiễm nặng, so với điểm sạch hơn.
// Mỗi điểm được định vị theo TÊN vùng nước (tìm trong dữ liệu bản đồ quanh toạ độ gần đúng).
// (Rạch Xuyên Tâm, kênh Ba Bò: không có tên trên OpenStreetMap quanh đó → không đưa vào, tránh đoán nhầm con rạch khác.)
const {load,check,summary}=require('./harness');
const SITES=[
 ['Kênh Tân Hoá – Lò Gốm','Tân Hóa',10.760,106.638,'kenh',1],
 ['Kênh Tàu Hủ – Bến Nghé','Tàu Hủ',10.750,106.670,'kenh',1],
 ['Kênh Đôi','Kênh Đôi',10.744,106.670,'kenh',1],
 ['Kênh Tham Lương – Bến Cát','Tham Lương',10.828,106.625,'kenh',1],
 ['Kênh Nhiêu Lộc – Thị Nghè','Nhiêu Lộc',10.790,106.690,'kenh',1],
 ['Sông Sài Gòn – Hoà Phú (lấy nước sinh hoạt)','Sài Gòn',11.000,106.620,'song',0],
 ['Sông Đồng Nai – Hoá An (lấy nước sinh hoạt)','Đồng Nai',10.940,106.800,'song',0],
 ['Rạch rừng ngập mặn Cần Giờ','',10.500,106.880,'rnm',0],
];
(async()=>{const E=load();const js=E.js;await E.call('prefetch');const out=[];
 const ps=await js(`wqAppData('ps_meta').then(m=>m&&m.tiles?m.tiles.length:0)`);check('nguồn thải tính sẵn có trong CSDL',ps>0,ps+' ô');
 for(const [label,key,la,lo,hab,dirty] of SITES){
   const ws=JSON.parse(await E.call('watersNear',la,lo,key?6:3));const w=key?ws.find(x=>(x.name||'').includes(key)):ws[0];
   if(!w){check('định vị '+label,false,'không tìm thấy vùng nước tên "'+key+'"');continue}
   const t=Date.now();const r=JSON.parse(await E.call('waterRisk',w.lat,w.lon,w.hab||hab,w.name,w.kind));const ms=Date.now()-t;
   const m=r.risk&&r.risk.model;out.push({label,dirty,lvl:r.risk?['Thấp','Trung bình','Cao'].indexOf(r.risk.label):-1,Id:m?m.Id:0,Ip:m?m.Ip:0,ms,r,w});
   console.log(`   ${dirty?'✱ bẩn':'○ sạch'} ${label} [${w.name} ${w.lat.toFixed(4)},${w.lon.toFixed(4)}]: ${r.risk&&r.risk.label} · Id ${m?m.Id.toFixed(2):'–'} Ip ${m?m.Ip.toFixed(2):'–'} · Q ${m?m.Q.toFixed(1):'–'} (${m?m.qsrc:''}) · ${ms} ms\n        ${(r.risk&&r.risk.why||[]).slice(0,3).join(' | ')}`)}
 const D=out.filter(x=>x.dirty),C=out.filter(x=>!x.dirty);
 check('mọi điểm ô nhiễm ≥ Trung bình',D.length&&D.every(x=>x.lvl>=1),D.map(x=>x.r.risk&&x.r.risk.label).join(', '));
 check('mọi điểm sạch ≤ Trung bình',C.length&&C.every(x=>x.lvl<=1),C.map(x=>x.r.risk&&x.r.risk.label).join(', '));
 const sc=x=>x.Id+x.Ip;check('xếp hạng: điểm sạch nhất bẩn < điểm ô nhiễm ít nhất',Math.max(...C.map(sc))<Math.min(...D.map(sc)),`max sạch ${Math.max(...C.map(sc)).toFixed(2)} < min bẩn ${Math.min(...D.map(sc)).toFixed(2)}`);
 // hồi quy 23/11/2026: OSM gắn kênh đô thị là waterway=river → xét như sông, bắt Q sông Sài Gòn (40–80 m³/s), kênh bẩn ra "Thấp"
 const ww=JSON.parse(await js(`JSON.stringify([wqWw({waterway:'river',name:'Kênh Thị Nghè'}),wqWw({waterway:'river',name:'Rạch Bến Nghé'}),wqWw({waterway:'river',name:'Sông Sài Gòn'}),wqWw({waterway:'river',name:'R.Bà Cua'}),wqWw({waterway:'river',name:'K. Xáng'}),wqCls({waterway:'river',name:'Kênh Nhiêu Lộc'}).n])`));
 check('kênh / rạch gắn nhầm waterway=river → xét theo tên (kênh, rạch triều); sông giữ nguyên',ww[0]==='canal'&&ww[1]==='tidal_channel'&&ww[2]==='river'&&ww[3]==='tidal_channel'&&ww[4]==='canal'&&ww[5]==='kênh',ww.join(', '));
 const tn=JSON.parse(await js(`flowFor(10.788,106.695,true).then(F=>{flowRisk(F);return JSON.stringify({Q:F.fa.wq.Q,lvl:F.fa.wq.lvl,name:F.det.el.tags.name})})`));
 check('Kênh Thị Nghè gần cửa sông: không lấy lưu lượng sông Sài Gòn (Q ≤ 30), mức ≥ Trung bình',tn.Q<=30&&tn.lvl>=1,`${tn.name} Q ${(+tn.Q).toFixed(1)} · mức ${tn.lvl}`);
 // 3b (24/11/2026): ghép sông OSM ↔ đoạn HydroRIVERS chạy dọc (wqConflate) thay "Q lớn nhất trong 1,5 km"
 const cf=JSON.parse(await js(`(()=>{const line=(a,b)=>(la,lo)=>{const r=segDist([la,lo],a,b);return{d:r.d,dir:[b[0]-a[0],b[1]-a[1]]}};
   // sông nhánh chảy Bắc→Nam đổ vào sông lớn chảy Đông→Tây ở vĩ độ 10.000; điểm mẫu dọc sông nhánh (10.000–10.013)
   const trib=[{p:[10.0005,105.7],dir:[-1,0]}];for(let i=1;i<9;i++)trib.push({p:[10+i*.0015,105.7],dir:[-1,0]});
   const big={q:8000,up:770000,d0:60,near:line([10,105.6],[10,105.8])},own={q:2.2,up:83,d0:40,near:line([10.02,105.7004],[9.999,105.7004])};
   // sông lớn Đông→Tây; đường HydroRIVERS dòng chính lệch 700 m; 1 nhánh nhỏ song song lệch 500 m chỉ 1 đoạn ngắn
   const main=[];for(let i=0;i<8;i++)main.push({p:[10.5,106+i*.002],dir:[0,1]});
   const ms={q:1257,up:29066,d0:700,near:line([10.5063,105.99],[10.5063,106.03])},tiny={q:.3,up:10,d0:500,near:line([10.4955,105.999],[10.4955,106.006])};
   return JSON.stringify([wqConflate([big,own],trib),wqConflate([tiny,ms],main),wqConflate([big],trib)])})()`));
 check('ghép sông: sông nhánh ở ngã ba lấy đúng đoạn của nó (không lấy Q sông lớn); sông lớn lấy dòng chính lệch 700 m (không lấy nhánh nhỏ); chỉ có sông lớn cắt ngang → không ghép',
   cf[0]&&cf[0].q===2.2&&cf[1]&&cf[1].q===1257&&cf[2]===null,cf.map(x=>x?x.q:'null').join(' · '));
 const real=[];for(const [la,lo] of [[10.035,105.788],[10.685,106.76],[11.0001,106.6204]]){real.push(JSON.parse(await js(`flowFor(${la},${lo},true).then(F=>{flowRisk(F);return JSON.stringify({n:F.det.el.tags.name,Q:F.fa.wq.Q})})`)))}
 check('Q thật: sông Cần Thơ ≤ 50 (không lấy 8.165 của sông Hậu); sông Nhà Bè ≥ 500; sông Sài Gòn – Hoà Phú 100–400',real[0].Q<=50&&real[1].Q>=500&&real[2].Q>=100&&real[2].Q<=400,real.map(x=>`${x.n} ${(+x.Q).toFixed(1)}`).join(' · '));
 const mx=Math.max(...out.map(x=>x.ms));check('mỗi điểm ≤ 6000 ms',mx<=6000,mx+' ms');
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
