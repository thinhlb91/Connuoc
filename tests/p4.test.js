// Chế độ "An toàn ăn cá" trên bản đồ (CN.eatAt): cùng kết luận với bảng vùng nước, có cache, chạy song song nhiều điểm mẫu.
const {load,check,summary}=require('./harness');
const SITES=[['Tân Hóa',10.760,106.638,'kenh',2],['Nhiêu Lộc',10.790,106.690,'kenh',2],['Tham Lương',10.828,106.625,'kenh',2],
 ['Sài Gòn',11.000,106.620,'song',-1],['Đồng Nai',10.940,106.800,'song',-1]];
(async()=>{const E=load();await E.call('prefetch');const pts=[];
 for(const [key,la,lo,hab,want] of SITES){const ws=JSON.parse(await E.call('watersNear',la,lo,6));const w=ws.find(x=>(x.name||'').includes(key));if(w)pts.push({key,want,w:{...w,hab:w.hab||hab}})}
 check('định vị đủ điểm mẫu',pts.length===SITES.length,pts.map(p=>p.key).join(', '));
 // 1) nhiều điểm cùng lúc (như bản đồ chạy 4 luồng)
 let t=Date.now();const R=await Promise.all(pts.map(p=>E.call('eatAt',p.w.lat,p.w.lon,p.w.hab,p.w.name,p.w.kind).then(JSON.parse)));const par=Date.now()-t;
 pts.forEach((p,i)=>console.log(`   ${p.key}: mức ăn ${R[i].lv} · nguy cơ ${R[i].risk}`));
 check('kênh ô nhiễm → "Không nên ăn"',pts.every((p,i)=>p.want!==2||R[i].lv===2),R.map(r=>r.lv).join(','));
 check('sông lấy nước sinh hoạt không bị "Không nên ăn"',pts.every((p,i)=>p.want!==-1||R[i].lv<2));
 check(`${pts.length} điểm song song ≤ 15000 ms`,par<=15000,par+' ms');
 // 2) khớp với bảng vùng nước (cùng điểm)
 const W=await Promise.all(pts.map(p=>E.call('waterRisk',p.w.lat,p.w.lon,p.w.hab,p.w.name,p.w.kind).then(JSON.parse)));
 check('màu bản đồ = kết luận "Có nên ăn" trong bảng',W.every((w,i)=>w.eat.level===R[i].lv),W.map(w=>w.eat.level).join(',')+' vs '+R.map(r=>r.lv).join(','));
 // 3) cache
 t=Date.now();const C=await Promise.all(pts.map(p=>E.call('eatAt',p.w.lat,p.w.lon,p.w.hab,p.w.name,p.w.kind).then(JSON.parse)));const cm=Date.now()-t;
 check('lần sau lấy từ cache ≤ 100 ms',cm<=100&&C.every((c,i)=>c.lv===R[i].lv),cm+' ms');
 // 4) bấm giữ ngoài vùng nước (ruộng cạnh sông Cần Giuộc): không lấy con mương cách ~850 m; trên sông thì có ghim nguồn thải
 const off=JSON.parse(await E.call('flowAt',10.6962,106.6394,false));check('bấm ngoài vùng nước → không có kênh (≤ 300 m)',!!off.none);
 const on=JSON.parse(await E.call('flowAt',10.6948,106.639,true));check('trên sông → có ghim nguồn thải kèm toạ độ',(on.marks||[]).length>0&&on.marks.every(m=>m.lat&&m.lon&&m.pct>=1),(on.marks||[]).length+' ghim');
 const r2=JSON.parse(await E.call('waterRisk',10.6948,106.639,'song','Sông Cần Giuộc','Sông',true));check('bảng & dòng chảy cùng 1 lần tính (cùng mức)',r2.risk&&on.verdict&&r2.risk.label===on.verdict.label,(r2.risk&&r2.risk.label)+' / '+(on.verdict&&on.verdict.label));
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
