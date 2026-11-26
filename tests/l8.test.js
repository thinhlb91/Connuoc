// ỐNG KÍNH – CHẤM TÁCH MẶT NƯỚC bằng mô hình thật (CLIPSeg trong server/vision/service.py) trên bộ ATLANTIS có nhãn.
// Chỉ chạy khi có dữ liệu + Python có torch/transformers:
//   L8_ATLANTIS=<…/atlantis/adk/dataset> [L8_PY=python3] [L8_K=1 (tỉ lệ số ảnh, 0.2 = chạy nhanh)] node tests/l8.test.js
// Lấy dữ liệu: git clone --depth 1 --filter=blob:none --sparse https://github.com/smhassanerfani/atlantis
//   rồi git sparse-checkout set adk/dataset/s1a/canal adk/dataset/s1a/ditch adk/dataset/s1n/river adk/dataset/s1n/flood adk/dataset/s1n/puddle
// Testcase:
//  L8.1 IoU vùng nước trung bình ≥ 0,65 (đo 23/11/2026: CLIPSeg 0,74 · Florence-2 cũ 0,33)
//  L8.2 ảnh tách hỏng (IoU < 0,3) ≤ 10% (CLIPSeg 5% · Florence-2 cũ 66%)
//  L8.3 thời gian tách nước ≤ 2 s / ảnh trên máy này (CLIPSeg ~0,4 s x86)
const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path');const {check,summary}=require('./harness');
const D=process.env.L8_ATLANTIS;
if(!D||!fs.existsSync(D)){console.log('  · bỏ qua: chưa đặt L8_ATLANTIS (thư mục adk/dataset của ATLANTIS)');process.exit(0)}
let out;
try{out=execFileSync(process.env.L8_PY||'python3',[path.join(__dirname,'..','server/vision/water_eval.py'),D,process.env.L8_K||'1'],{encoding:'utf8',stdio:['ignore','pipe','inherit'],maxBuffer:1<<20,env:{...process.env,HF_HUB_DISABLE_XET:'1'}})}
catch(e){console.error('  water_eval.py lỗi',e.message);process.exit(1)}
const r=JSON.parse(out.trim().split('\n').pop());
console.log('  theo loại:',Object.entries(r.byCat).map(([k,v])=>`${k} ${v}`).join(' · '));
check('L8.1 IoU vùng nước trung bình ≥ 0,65',r.iou>=.65,`${r.iou} trên ${r.n} ảnh`);
check('L8.2 ảnh tách hỏng ≤ 10%',r.fail<=.10,`${(r.fail*100).toFixed(0)}%`);
check('L8.3 thời gian ≤ 2 s / ảnh',r.ms<=2000,`${r.ms} ms`);
process.exit(summary()?1:0);
