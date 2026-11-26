// ỐNG KÍNH – ƯỚC LƯỢNG PHẢN CHIẾU MẶT NƯỚC (hàm thuần server/vision/reflect.py, ảnh tổng hợp – không cần mô hình).
// Cần python3 + numpy (máy AI có sẵn); thiếu thì bỏ qua. Kiểm định trên ảnh thật: server/vision/reflect_eval.py (docs/ONG_KINH.md).
// Testcase:
//  L9.1 nước phù sa xám sáng đồng đều [158,158,146], chụp chếch xuống không thấy trời → thấp (< 0,1; công thức cũ ≥ 0,7)
//  L9.2 nước nâu vàng sáng đồng đều [175,145,95] → thấp
//  L9.3 sông nâu, ảnh CÓ trời xám nhạt → vẫn thấp (màu nâu không giống trời)
//  L9.4 hồ chụp ngang: nửa xa phản chiếu trời xanh nhạt, nửa gần tối → cao (≥ 0,35)
//  L9.5 mặt hồ phẳng phản chiếu trời xám ĐỒNG ĐỀU (nước ≈ trời) → cao nhờ so với vùng trời
//  L9.6 nước đục có vệt lấp lánh ~10% → chỉ tính phần lấp lánh (0,05–0,2)
//  L9.7 ánh xanh trời trên mặt nước, ảnh không có vùng trời → cao
//  L9.8 không có điểm nước → reflect null
//  L9.9 vệt mây sáng phía xa (30% vùng nước) trên nước đục → bắt được phần mây (0,2–0,45)
//  L9.10 CLIPSeg gọi nhầm mảng nước nhạt màu là "trời" (nằm giữa vùng nước, không chạm mép trên ảnh) → không dùng làm trời, vẫn thấp
const {execFileSync}=require('child_process'),path=require('path');const {check,summary}=require('./harness');
const PY=process.env.L9_PY||'python3',DIR=path.join(__dirname,'..','server/vision');
try{execFileSync(PY,['-c','import numpy'],{stdio:'ignore'})}catch(e){console.log('  · bỏ qua: thiếu python3 + numpy');process.exit(0)}
const code=String.raw`
import sys, json; sys.path.insert(0, sys.argv[1])
import numpy as np
from reflect import reflect_score, reflect_old
rng = np.random.default_rng(3); H = W = 96
def img(c, sd=6): return np.clip(np.array(c, float) + rng.normal(0, sd, (H, W, 3)), 0, 255)
def rows(a, b): m = np.zeros((H, W), bool); m[a:b] = True; return m
out = {}
# 1) phù sa xám sáng, toàn ảnh là nước
a = img([158, 158, 146]); w = np.ones((H, W), bool)
out['phusa'] = [reflect_score(a, w)['reflect'], reflect_old(a, w)]
# 2) nâu vàng
a = img([175, 145, 95]); out['nau'] = [reflect_score(a, w)['reflect']]
# 3) sông nâu + trời xám nhạt phía trên
a = img([150, 125, 90]); a[:30] = img([205, 208, 212], 4)[:30]; w = rows(30, H); s = rows(0, 30)
out['nautroi'] = [reflect_score(a, w, s)['reflect']]
# 4) hồ ngang: trời xanh nhạt 0–25, nước xa 25–55 phản chiếu trời, nước gần 55–96 tối
a = img([70, 82, 76]); a[:25] = img([185, 205, 235], 4)[:25]; a[25:55] = img([175, 195, 225], 8)[25:55]
w = rows(25, H); s = rows(0, 25); out['ho'] = [reflect_score(a, w, s)['reflect']]
# 5) mặt hồ phẳng: nước ≈ trời xám, cả gần lẫn xa
a = img([200, 203, 208], 5); a[25:] = img([188, 191, 196], 5)[25:]; w = rows(25, H); s = rows(0, 25)
out['guong'] = [reflect_score(a, w, s)['reflect']]
# 6) nước đục + lấp lánh
a = img([120, 105, 80]); w = np.ones((H, W), bool); g = rng.random((H, W)) < 0.1; a[g] = 250
out['lap'] = [reflect_score(a, w)['reflect']]
# 7) ánh xanh trời, không thấy trời
a = img([120, 150, 190]); out['xanh'] = [reflect_score(a, w)['reflect']]
# 8) không có nước
out['rong'] = [reflect_score(a, np.zeros((H, W), bool))['reflect']]
# 9) vệt mây sáng phía xa trên nước đục
a = img([110, 100, 80]); a[:29] = img([215, 215, 218], 6)[:29]; out['may'] = [reflect_score(a, np.ones((H, W), bool))['reflect']]
# 10) "trời" nhầm: mảng nước nhạt giữa ảnh, toàn ảnh là nước đục sáng
a = img([170, 165, 150]); w = np.ones((H, W), bool); s = np.zeros((H, W), bool); s[30:60, 20:70] = True; w[s] = False
out['troinham'] = [reflect_score(a, w, s)['reflect']]
print(json.dumps(out))
`;
let r;try{r=JSON.parse(execFileSync(PY,['-c',code,DIR],{encoding:'utf8'}).trim())}catch(e){console.error('  reflect.py lỗi',e.message);process.exit(1)}
check('L9.1 phù sa xám sáng đồng đều → thấp (cũ cao)',r.phusa[0]<.1&&r.phusa[1]>=.7,`mới ${r.phusa[0]} · cũ ${r.phusa[1]}`);
check('L9.2 nâu vàng sáng đồng đều → thấp',r.nau[0]<.1,r.nau[0]);
check('L9.3 sông nâu, có trời xám → thấp',r.nautroi[0]<.1,r.nautroi[0]);
check('L9.4 hồ ngang phản chiếu trời phía xa → cao',r.ho[0]>=.35,r.ho[0]);
check('L9.5 mặt hồ phản chiếu trời đồng đều → cao',r.guong[0]>=.35,r.guong[0]);
check('L9.6 lấp lánh ~10% → chỉ tính phần lấp lánh',r.lap[0]>=.05&&r.lap[0]<=.2,r.lap[0]);
check('L9.7 ánh xanh trời, không thấy trời → cao',r.xanh[0]>=.35,r.xanh[0]);
check('L9.8 không có nước → null',r.rong[0]===null);
check('L9.9 vệt mây xa 30% → bắt phần mây',r.may[0]>=.2&&r.may[0]<=.45,r.may[0]);
check('L9.10 "trời" nhầm giữa vùng nước → bỏ qua, vẫn thấp',r.troinham[0]<.1,r.troinham[0]);
process.exit(summary()?1:0);
