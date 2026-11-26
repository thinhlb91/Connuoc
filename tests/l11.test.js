// ỐNG KÍNH – RÁC NỔI.
// Phần 1 (luôn chạy khi có python3 + numpy): hàm thuần server/vision/trash.py trên ảnh tổng hợp.
// Phần 2 (chỉ khi có dữ liệu + torch): chấm mô hình tách rác thật (server/vision/trash_eval.py) trên tập test giữ riêng theo
//   ĐỊA ĐIỂM / VIDEO: L11_DATA=<thư mục index.json + img/ + mask/> [L11_PY=python có torch] node tests/l11.test.js
// Testcase:
//  L11.1 rác giữa mặt nước → % đúng (±1,5 điểm) và có khung
//  L11.2 rác TRÊN BỜ (ngoài vùng nước) → không tính
//  L11.3 mặt nạ nước thủng lỗ đúng chỗ rác (CLIPSeg khoét rác ra khỏi "nước") → vẫn tính, % không vượt 100
//  L11.4 lấm tấm 1 điểm (lấp lánh / bọt li ti) → bỏ
//  L11.5 gần như không có nước → None
//  L11.6 (mô hình thật) IoU vùng RÁC NỔI RỜI (RiSID, video riêng) ≥ 0,35 (dùng ngay CLIPSeg / Florence-2: ≤ 0,20).
//        Thảm rác phủ kín lòng sông cạn (RIPTSeg loc6) chỉ in ra để theo dõi – cảnh người câu hầu như không chụp.
//  L11.7 (mô hình thật) xếp đúng mức không / ít / nhiều ≥ 70%
//  L11.8 (mô hình thật) báo "có rác" trên ảnh không rác ĐÃ KIỂM (ATLANTIS nước sạch…) ≤ 15%
//        (ảnh 'không rác' của Banjarmasin chỉ in ra: nhiều ảnh thực ra có rác nhỏ chưa gán nhãn)
//  L11.9 (mô hình thật) ảnh sông đục Banjarmasin có rác → báo có rác ≥ 70%
//  L11.10 (mô hình thật) thời gian tách rác ≤ 2 s / ảnh trên máy này
const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path');const {check,summary}=require('./harness');
const PY=process.env.L11_PY||'python3',DIR=path.join(__dirname,'..','server/vision');
try{execFileSync(PY,['-c','import numpy'],{stdio:'ignore'})}catch(e){console.log('  · bỏ qua: thiếu python3 + numpy');process.exit(0)}
const code=String.raw`
import sys, json; sys.path.insert(0, sys.argv[1])
import numpy as np
from trash import trash_stats
H = W = 192
def rect(m, y0, y1, x0, x1, v=1.0): m[y0:y1, x0:x1] = v; return m
water = np.zeros((H, W), bool); water[64:] = True                    # 2/3 dưới ảnh là nước, trên là bờ
out = {}
p = rect(np.zeros((H, W)), 100, 124, 40, 88)                         # 24×48 = 1152 điểm rác giữa nước
out['mid'] = trash_stats(p, water)
out['mid_true'] = 100 * 1152 / water.sum()
p = rect(np.zeros((H, W)), 10, 40, 40, 120)                          # rác trên bờ
out['bank'] = trash_stats(p, water)
w2 = water.copy(); w2[100:124, 40:88] = False                        # nước thủng lỗ đúng chỗ rác
out['hole'] = trash_stats(rect(np.zeros((H, W)), 100, 124, 40, 88), w2)
p = np.zeros((H, W)); p[150, 150] = 1.0                              # 1 điểm lấp lánh
out['speck'] = trash_stats(p, water)
out['dry'] = trash_stats(rect(np.zeros((H, W)), 0, 10, 0, 10), rect(np.zeros((H, W), bool), 0, 3, 0, 3, True))
print(json.dumps(out))
`;
const o=JSON.parse(execFileSync(PY,['-c',code,DIR],{encoding:'utf8'}));
check('L11.1 rác giữa mặt nước → % đúng (±1,5) và có khung',o.mid&&Math.abs(o.mid.pct-o.mid_true)<=1.5&&o.mid.boxes.length===1,`${o.mid&&o.mid.pct}% (thật ${o.mid_true.toFixed(1)}%)`);
check('L11.2 rác trên bờ → không tính',o.bank&&o.bank.pct===0&&!o.bank.boxes.length,o.bank&&o.bank.pct+'%');
check('L11.3 nước thủng lỗ chỗ rác → vẫn tính, ≤ 100%',o.hole&&Math.abs(o.hole.pct-o.mid_true)<=2&&o.hole.pct<=100,o.hole&&o.hole.pct+'%');
check('L11.4 lấm tấm 1 điểm → bỏ',o.speck&&o.speck.pct===0,o.speck&&o.speck.pct+'%');
check('L11.5 gần như không có nước → None',o.dry===null);
const D=process.env.L11_DATA;
if(D&&fs.existsSync(path.join(D,'index.json'))){
  let r;try{r=JSON.parse(execFileSync(process.env.L11_PY||'python3',[path.join(DIR,'trash_eval.py'),D],{encoding:'utf8',stdio:['ignore','pipe','inherit'],maxBuffer:1<<22,env:{...process.env,HF_HUB_DISABLE_XET:'1'}}).trim().split('\n').pop())}
  catch(e){console.error('  trash_eval.py lỗi',e.message);process.exit(1)}
  console.log('  theo nguồn:',Object.entries(r.bySrc).map(([k,v])=>`${k} IoU ${v.iou} · đúng mức ${(v.lv*100).toFixed(0)}%`).join(' · '));
  const rs=r.bySrc.risid||{iou:0};console.log(`  IoU mọi ảnh có rác ${r.iou} (${r.nPos} ảnh) · thảm rác RIPTSeg ${(r.bySrc.ript||{}).iou} · Banjarmasin 'không rác' bị báo ${(r.bjmNegFlag*100).toFixed(0)}% / ${r.nBjmNeg} ảnh`);
  check('L11.6 IoU rác nổi rời (RiSID) ≥ 0,35',rs.iou>=.35,`${rs.iou}`);
  check('L11.7 xếp đúng mức không / ít / nhiều ≥ 70%',r.lvAcc>=.7,`${(r.lvAcc*100).toFixed(0)}% trên ${r.nLv} ảnh`);
  check('L11.8 báo rác nhầm trên ảnh không rác ≤ 15%',r.falseAlarm<=.15,`${(r.falseAlarm*100).toFixed(1)}% trên ${r.nNeg} ảnh không rác đã kiểm`);
  check('L11.9 sông đục Banjarmasin có rác → báo có rác ≥ 70%',r.bjmRecall>=.7,`${(r.bjmRecall*100).toFixed(0)}% trên ${r.nBjm} ảnh`);
  check('L11.10 thời gian ≤ 2 s / ảnh',r.ms<=2000,`${r.ms} ms`);
}else console.log('  · L11.6–10 bỏ qua: chưa đặt L11_DATA (dữ liệu test rác nổi)');
process.exit(summary()?1:0);
