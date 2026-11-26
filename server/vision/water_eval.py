#!/usr/bin/env python3
# Ống kính – chấm bước TÁCH MẶT NƯỚC của dịch vụ AI (service.water_mask) trên bộ ATLANTIS (ảnh Flickr Creative Commons,
# nhãn từng điểm ảnh – https://github.com/smhassanerfani/atlantis). Dùng cho tests/l8.test.js.
#   python3 water_eval.py <thư mục atlantis/adk/dataset> [số ảnh mỗi loại=…]  → in 1 dòng JSON
# Lấy ảnh các loại kênh / mương / sông / lũ / vũng nước (giống kênh rạch nơi câu); điểm ảnh nhãn 0 (chưa gán) bỏ qua.
# Chỉ số: IoU trung bình (phần chung / phần gộp vùng nước), tỉ lệ ảnh hỏng (IoU < 0,3), thời gian / ảnh.
import os, sys, json, glob, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import service as S

WATER_IDS = [7, 13, 16, 17, 19, 20, 32, 33, 34, 35, 36, 38, 45, 55]   # canal, ditch, fjord, flood, hot spring, lake, puddle, rapids, reservoir, river, delta, sea, pool, waterfall
CATS = {'canal': 40, 'river': 30, 'ditch': 20, 'flood': 15, 'puddle': 10}

def main():
    root = sys.argv[1]; k = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    import torch
    th = int(os.environ.get('THREADS', '0') or 0)
    if th: torch.set_num_threads(th)
    S.load_clipseg()
    rows = []
    for cat, n in CATS.items():
        fs = sorted(glob.glob(os.path.join(root, '*', cat, 'images', '*.jpg'))); random.seed(5); random.shuffle(fs)
        for f in fs[:max(1, int(n * k))]:
            mf = f.replace('/images/', '/masks/')[:-4] + '.png'
            if not os.path.exists(mf): continue
            im = Image.open(f).convert('RGB'); sc = 768 / max(im.size); im = im.resize((round(im.size[0] * sc), round(im.size[1] * sc)))
            lab = np.array(Image.open(mf).resize(im.size, Image.NEAREST)); gt = np.isin(lab, WATER_IDS); valid = lab != 0
            t = time.time(); pm = np.array(S.water_mask(im)) > 127; ms = (time.time() - t) * 1000
            p, g = pm & valid, gt & valid; u = (p | g).sum()
            rows.append({'cat': cat, 'iou': float((p & g).sum() / u) if u else 1.0, 'ms': ms})
    iou = [r['iou'] for r in rows]
    out = {'n': len(rows), 'iou': round(float(np.mean(iou)), 3), 'fail': round(float(np.mean([x < 0.3 for x in iou])), 3),
           'ms': round(float(np.mean([r['ms'] for r in rows]))), 'byCat': {c: round(float(np.mean([r['iou'] for r in rows if r['cat'] == c])), 3) for c in CATS if any(r['cat'] == c for r in rows)}}
    print(json.dumps(out))

if __name__ == '__main__':
    main()
