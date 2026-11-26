#!/usr/bin/env python3
# Ống kính – kiểm định ƯỚC LƯỢNG PHẢN CHIẾU (reflect.py) bằng mô hình thật (CLIPSeg nước + trời của service.py).
#   python3 reflect_eval.py <nhãn>=<thư mục ảnh> [<nhãn>=<thư mục>…] [--n 40]  → in 1 dòng JSON
# Nhãn "thap" = ảnh phải ra phản chiếu thấp (vd. bộ Mendeley "Floating Waste and Aquatic Vegetation Image Dataset
# from Turbid Rivers", DOI 10.17632/j26w4m645z.2, CC BY 4.0 – nước sông đục Banjarmasin, gần như không thấy trời);
# "cao" = phải ra cao (vd. ATLANTIS lake / sea đã chọn tay là ảnh chụp ngang có trời phản chiếu).
# Thư mục có thể chứa tệp list.txt (mỗi dòng 1 tên ảnh) để chỉ lấy ảnh đã chọn.
# Ảnh ATLANTIS đã chọn tay (reflect_sets.json): <nhãn>=atlantis:<thư mục adk/dataset> với nhãn "cao" hoặc "thaptroi".
# REFLECT_CACHE=<thư mục> lưu mặt nạ nước/trời đã tách → chỉnh reflect.py rồi chạy lại không cần CLIPSeg.
import os, sys, json, glob, random, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import service as S
CACHE = os.environ.get('REFLECT_CACHE')
from reflect import reflect_score, reflect_old

def files(d, n, lab=''):
    if d.startswith('atlantis:'):
        sets = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reflect_sets.json')))
        root = d[9:]; return [os.path.join(root, *x.split('/')[:2], 'images', x.split('/')[2] + '.jpg') for x in sets[lab]][:n]
    lst = os.path.join(d, 'list.txt')
    if os.path.exists(lst): fs = [os.path.join(d, x.strip()) for x in open(lst) if x.strip()]
    else:
        fs = sorted(glob.glob(os.path.join(d, '**', '*.jpg'), recursive=True) + glob.glob(os.path.join(d, '**', '*.png'), recursive=True))
        random.seed(7); random.shuffle(fs)
    return fs[:n]

def main():
    args = sys.argv[1:]; n = 40
    if '--n' in args: i = args.index('--n'); n = int(args[i + 1]); del args[i:i + 2]
    import torch
    th = int(os.environ.get('THREADS', '0') or 0)
    if th: torch.set_num_threads(th)
    out = {}
    for a in args:
        lab, d = a.split('=', 1); rows = []
        for f in files(d, n, lab):
            im = Image.open(f).convert('RGB'); sc = 768 / max(im.size); im = im.resize((round(im.size[0] * sc), round(im.size[1] * sc)))
            g = 128; A = np.array(im.resize((g, g))); cf = CACHE and os.path.join(CACHE, lab + '_' + os.path.basename(f) + '.npz')
            if cf and os.path.exists(cf): z = np.load(cf); W, K, ms = z['W'], z['K'], 0
            else:
                if S.STATE['clipseg'] is None: S.load_clipseg()
                t = time.time(); wm, sm = S.water_sky(im); ms = (time.time() - t) * 1000
                W = np.array(wm.resize((g, g))) > 127; K = np.array(sm.resize((g, g))) > 127
                if cf: np.savez_compressed(cf, W=W, K=K)
            if W.mean() < 0.01: continue
            r = reflect_score(A, W, K)
            rows.append({'f': os.path.basename(f), 'new': r['reflect'], 'old': reflect_old(A, W), 'parts': r['parts'], 'ms': round(ms)})
        nv = [x['new'] for x in rows]; ov = [x['old'] for x in rows]
        out[lab] = {'n': len(rows), 'newMean': round(float(np.mean(nv)), 3), 'oldMean': round(float(np.mean(ov)), 3),
                    'newHigh': round(float(np.mean([v >= 0.35 for v in nv])), 3), 'oldHigh': round(float(np.mean([v >= 0.35 for v in ov])), 3),
                    'rows': rows}
    print(json.dumps(out))

if __name__ == '__main__':
    main()
