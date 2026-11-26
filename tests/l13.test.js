// ỐNG KÍNH – MỨC Ô NHIỄM NHÌN THẤY (24/11/2026): 1 lần bấm, giám khảo Qwen3-VL chấm + quy tắc src/lens.js gộp thành 1 kết luận.
// Bối cảnh: ảnh người dùng chụp kênh đen hôi thối (nước đen, váng bùn xám, rác xốp) → app cũ báo "chưa thấy dấu hiệu ô nhiễm",
// khuyên câu "Hợp" ngay chỗ rác, phân tích sâu lại nói chung chung.
// Testcase:
//  L13.1 hợp đồng: khoá dấu hiệu / chỗ câu / màu nước của service.py (JUDGE_*) khớp src/lensdata.js (LENS_JUDGE_*), chỗ câu là khoá LENS_FEATS
//  L13.2 rác nổi là DẤU HIỆU Ô NHIỄM (nguy cơ), không còn là chỗ câu "Hợp"
//  L13.3 bảng chấm thật của Qwen3-VL 4B cho 2 ảnh người dùng (đo 24/11/2026, tests/fixtures/judge_cases.json) → "Ô nhiễm rất nặng (4/4)",
//        không ăn, có mùi, chỗ câu "Chỉ câu giải trí"; mọi ảnh "sạch" trong tệp → mức ≤ 1
//  L13.4 chỉ có đo ảnh (Qwen bận/lỗi): mô hình rác 0% + màu "phản chiếu" nhưng điểm CLIP cao → vẫn báo ≥ vừa; ảnh sạch điểm CLIP thấp → 0
//  L13.5 giám khảo chấm 4 mà không nêu dấu hiệu nào → hạ còn 2; người dùng báo "đen, hôi" → ≥ nặng; báo "không mùi" → ≤ nặng
//  L13.6 cùng loại chỗ câu chỉ 1 thẻ (trước: 2 thẻ "Rác, bọt gom ở khúc cua" y hệt)
//  L13.7 mô hình thấy nước đen sát bờ khi ảnh phản chiếu → thẻ màu nước theo mô hình (ghi "AI")
//  L13.8 dữ liệu bản đồ không còn câu "chưa thấy dấu hiệu ô nhiễm" (dễ hiểu nhầm là đã xem ảnh)
const fs=require('fs'),path=require('path');
const {load,check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..');
(async()=>{
 const E=load();await E.call('boot');
 const J=code=>JSON.parse(E.js(`JSON.stringify(${code})`));
 // L13.1
 const py=fs.readFileSync(path.join(ROOT,'server/vision/service.py'),'utf8');
 const pyList=n=>JSON.parse(py.match(new RegExp(n+" = (\\[[^\\]]*\\])"))[1].replace(/'/g,'"'));
 const sg=pyList('JUDGE_SIGNS'),sp=pyList('JUDGE_SPOTS'),co=pyList('JUDGE_COLORS');
 const js=J(`({sg:Object.keys(LENS_JUDGE_SIGNS),sp:LENS_JUDGE_SPOTS,co:Object.keys(LENS_JUDGE_COLOR),feats:Object.keys(LENS_FEATS)})`);
 const spq=Object.keys(JSON.parse(py.match(/JUDGE_SPOT_Q = (\{[\s\S]*?\})\n/)[1].replace(/'/g,'"')));
 check('L13.1 hợp đồng dấu hiệu / chỗ câu / màu nước: service.py ↔ lensdata.js',sg.every(k=>js.sg.includes(k))&&sp.join()===js.sp.join()&&sp.every(k=>js.feats.includes(k))&&co.filter(c=>c!=='unsure').every(c=>js.co.includes(c))&&spq.join()===sp.join(),
   `${sg.length} dấu hiệu · ${sp.length} chỗ câu · ${co.length} màu`);
 // L13.2
 const rn=J(`LENS_FEATS.rac_noi`);const z2=J(`lensZones([{k:'rac_noi',box:[.1,.5,.5,.9],p:.7,water:null}],{},'ngot',{})`);
 check('L13.2 rác nổi = nguy cơ (dấu hiệu ô nhiễm), không thành chỗ câu',rn.risk===1&&rn.w===0&&!z2.zones.length&&z2.risks.length===1,z2.risks.map(x=>x.n).join());
 // L13.3
 const C=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/judge_cases.json'),'utf8'));
 const res=C.cases.map(c=>({c,r:J(`lensSpotResult(${JSON.stringify(c.raw)},{},'ngot',{})`)}));
 const dirty=res.filter(x=>x.c.truth>=3),clean=res.filter(x=>x.c.truth<=1);
 check('L13.3 ảnh người dùng (bảng chấm Qwen3-VL thật) → Ô nhiễm rất nặng (4/4), không ăn, có mùi',dirty.length>=2&&dirty.every(x=>x.r.pol.lv>=x.c.truth&&x.r.pol.eat.lv===2&&/mùi hôi/.test(x.r.pol.smell||'')),
   dirty.map(x=>`${x.c.id}: ${x.r.pol.n} (${x.r.pol.lv}/4) · ${x.r.pol.signs.map(s=>s.k).join(',')}`).join(' | '));
 check('L13.3 chỗ câu ở kênh ô nhiễm nặng → "Chỉ câu giải trí"',dirty.every(x=>x.r.zones.every(z=>z.fit==='Chỉ câu giải trí')));
 check('L13.3 ảnh sạch trong tệp kiểm tra → mức ≤ 1',clean.every(x=>x.r.pol.lv<=1),clean.map(x=>`${x.c.id}: ${x.r.pol.lv}`).join(' · ')||'(chưa có ảnh sạch)');
 const acc=res.filter(x=>Math.abs(x.r.pol.lv-x.c.truth)<=1).length;
 check('L13.3 lệch ≤ 1 mức so với nhãn tay',acc===res.length,`${acc}/${res.length} ảnh`);
 // L13.4
 const fast=J(`lensSpotResult({waterRgb:[38,40,44],reflect:.5,waterFrac:.5,trashPct:0,trashBoxes:[],polClip:.99},{},'ngot',{pending:true})`);
 const fastC=J(`lensSpotResult({waterRgb:[150,115,70],reflect:.1,waterFrac:.5,trashPct:0,trashBoxes:[],polClip:.12},{},'ngot',{pending:true})`);
 check('L13.4 chưa có giám khảo: rác 0% + "phản chiếu" nhưng CLIP 0,99 → ≥ vừa, đang chờ AI; ảnh sạch → 0',fast.pol.lv>=2&&fast.pol.pending&&fast.water.k==='phanchieu'&&fastC.pol.lv===0,`${fast.pol.n} · ${fastC.pol.n}`);
 // L13.5
 const lone=J(`lensPollution({judge:{color:'brown',signs:[],level:4,spots:[],note:''}})`);
 const den=J(`lensPollution({judge:{color:'brown',signs:[],level:0},user:'den'})`),ok=J(`lensPollution({judge:{color:'black',signs:['black_water','sludge','trash_dense'],level:4},user:'ok'})`);
 check('L13.5 chấm 4 không lý do → 2; bạn báo "đen, hôi" → ≥ 3; bạn báo "không mùi" → 3',lone.lv===2&&den.lv>=3&&den.eat.lv===2&&ok.lv===3,`${lone.lv} · ${den.lv} · ${ok.lv}`);
 // L13.6
 const z6=J(`lensZones([{k:'co_bo',box:[0,.5,.2,.9],p:.7,water:.6},{k:'co_bo',box:[.7,.5,.95,.9],p:.7,water:.6},{k:'cay_nga',box:[.4,.4,.6,.7],p:.7,water:.6}],{},'ngot',{})`);
 check('L13.6 cùng loại chỗ câu chỉ 1 thẻ',z6.zones.length===2&&new Set(z6.zones.map(z=>z.k)).size===2,z6.zones.map(z=>z.n).join(' | '));
 // L13.7
 const w7=J(`lensSpotResult({waterRgb:[90,95,100],reflect:.6,waterFrac:.5,judge:{color:'black',signs:['black_water'],level:3,spots:[],note:'x'}},{},'ngot',{})`);
 check('L13.7 ảnh phản chiếu, mô hình thấy nước đen sát bờ → "Nước đen sẫm" (AI)',w7.water.k==='den'&&w7.water.ai===1,w7.water.n);
 // L13.8
 check('L13.8 dữ liệu bản đồ không còn câu "chưa thấy dấu hiệu ô nhiễm"',!/chưa thấy dấu hiệu ô nhiễm/.test(fs.readFileSync(path.join(ROOT,'src/waterq.js'),'utf8')));
 process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
