// ỐNG KÍNH – TÁCH NƯỚC / TRỜI 1 LƯỢT LÕI (service.seg_probs): lõi CLIP chạy 1 lần cho ảnh, phần giải mã theo từng cụm từ.
// Chỉ chạy khi có Python với torch + transformers + CLIPSeg đã tải:  L12_PY=<python> node tests/l12.test.js  (không đặt → bỏ qua)
// Testcase:
//  L12.1 "water", "sky" giống HỆT cách cũ (gọi cả mô hình cho từng cụm từ): sai khác tối đa < 0,01
//  L12.2 nhanh hơn cách cũ (2 cụm từ: lõi chạy 1 lần thay vì 2)
const {execFileSync}=require('child_process'),path=require('path');const {check,summary}=require('./harness');
const PY=process.env.L12_PY;if(!PY){console.log('  · bỏ qua: chưa đặt L12_PY (python có torch + transformers + CLIPSeg)');process.exit(0)}
const out=execFileSync(PY,['-c',String.raw`
import sys, json, time, numpy as np, torch
sys.path.insert(0, sys.argv[1]); import service as S
from PIL import Image
S.load_clipseg(); model, proc = S.STATE['clipseg']
rng = np.random.default_rng(2); a = np.zeros((480, 640, 3), 'uint8'); a[:200] = [180, 200, 230]; a[200:] = [120, 105, 80]
im = Image.fromarray(np.clip(a + rng.normal(0, 10, a.shape), 0, 255).astype('uint8'))
S.seg_probs(im, ['water', 'sky'])                       # khởi động (nạp vector cụm từ)
t = time.time(); new = S.seg_probs(im, ['water', 'sky']); tn = time.time() - t
t = time.time(); old = []
for txt in ('water', 'sky'):
    inp = proc(text=[txt], images=[im], padding=True, return_tensors='pt')
    with torch.inference_mode(): lg = model(**inp).logits
    old.append(Image.fromarray((torch.sigmoid(lg.reshape(352, 352)).numpy() * 255).astype('uint8')).resize(im.size, Image.BILINEAR))
to = time.time() - t
d = max(float(np.abs(np.array(x, float) - np.array(y, float)).max()) / 255 for x, y in zip(new, old))
print(json.dumps({'d': d, 'tn': tn, 'to': to}))
`,path.join(__dirname,'..','server/vision')],{encoding:'utf8',env:{...process.env,HF_HUB_DISABLE_XET:'1'},stdio:['ignore','pipe','ignore']}).trim().split('\n').pop();
const r=JSON.parse(out);
check('L12.1 nước / trời giống hệt cách cũ',r.d<.01,`sai khác tối đa ${r.d.toFixed(4)}`);
check('L12.2 nhanh hơn cách cũ',r.tn<r.to,`${Math.round(r.tn*1000)} ms (cũ ${Math.round(r.to*1000)} ms)`);
process.exit(summary()?1:0);
