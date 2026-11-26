#!/usr/bin/env python3
# Ống kính – chấm MÔ HÌNH TÁCH RÁC NỔI (server/vision/trashseg/) trên tập test giữ riêng theo ĐỊA ĐIỂM / VIDEO. Dùng cho tests/l11.
#   python3 trash_eval.py <thư mục dữ liệu: index.json + img/ + mask/> [test|val]   → in 1 dòng JSON
# IoU chỉ tính TRONG VÙNG MẶT NƯỚC (như app: rác / vật trên bờ không tính).
# Dữ liệu (dựng bằng tools/trash_data.py, huấn luyện tools/trash_train.py): RIPTSeg loc6 + RiSID video riêng (có rác, mặt nạ từng điểm ảnh);
#   ATLANTIS nước sạch + Banjarmasin bèo/cỏ (không rác); Banjarmasin test (nhãn KHUNG rác / bèo).
# % rác thật và % rác mô hình tính CÙNG vùng nước (CLIPSeg) bằng trash.trash_stats – đúng như máy chủ.
# Mức: không (< LV0 %) / ít / nhiều (≥ LV1 %), LV = src/lens.js LENS_TRASH_LV.
# Báo nhầm (falseAlarm) chỉ tính trên ảnh KHÔNG RÁC ĐÃ KIỂM (ATLANTIS nước sạch; RIPT/RiSID mặt nạ trống).
import os, sys, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
import service as S
from trash import trash_stats, water_zone, _resize_bool, G

LV = tuple(float(x) for x in os.environ.get('TRASH_LV', '0.1,5').split(','))   # = src/lens.js LENS_TRASH_LV
def lvl(p): return None if p is None else (0 if p < LV[0] else 1 if p < LV[1] else 2)

def main():
    D = sys.argv[1]; rows = json.load(open(os.path.join(D, 'index.json')))
    import torch
    th = int(os.environ.get('THREADS', '0') or 0)
    if th: torch.set_num_threads(th)
    S.load_clipseg(); S.load_trash()
    if S.STATE.get('trash') is None: sys.exit('thiếu mô hình tách rác')
    sp = sys.argv[2] if len(sys.argv) > 2 else 'test'
    test = [r for r in rows if r['split'] == sp or (sp == 'test' and r['split'] == 'bjmtest')]
    I = U = 0; nlv = ok = 0; neg = fa = 0; nb = hit = 0; bn = bf = 0; ms = []; by = {}; dump = []
    for r in test:
        im = Image.open(os.path.join(D, 'img', r['id'] + '.jpg')).convert('RGB')
        t = time.time(); p = S.trash_prob(im); ms.append((time.time() - t) * 1000)
        wm = np.array(S.water_mask(im).resize((p.shape[1], p.shape[0]))) > 127
        st = trash_stats(p, wm, S.TRASH_TH); pp = st['pct'] if st else None
        if os.environ.get('DUMP'): dump.append({'id': r['id'], 'src': r['src'], 'split': r['split'], 'pp': pp, 'hasTrash': r.get('hasTrash'), 'veg': r.get('veg'), 'trash': r['trash']})
        if r['split'] == 'bjmtest':
            if r.get('hasTrash'):
                nb += 1; hit += int(pp is not None and pp >= LV[0])
            else:   # ảnh 'không rác' của Banjarmasin: nhiều ảnh thực ra CÓ rác nhỏ chưa gán nhãn → chỉ báo riêng, không tính báo nhầm
                bn += 1; bf += int(pp is not None and pp >= LV[0])
            continue
        g = np.array(Image.open(os.path.join(D, 'mask', r['id'] + '.png')).resize((p.shape[1], p.shape[0]), Image.NEAREST)) == 1
        gs = trash_stats(g.astype(float), wm, 0.5); gp = gs['pct'] if gs else None
        b = by.setdefault(r['src'], {'I': 0, 'U': 0, 'n': 0, 'ok': 0})
        if r['trash'] > 0:
            z = water_zone(_resize_bool(wm, G)); yi = np.arange(p.shape[0]) * G // p.shape[0]; xi = np.arange(p.shape[1]) * G // p.shape[1]
            z = z[yi][:, xi]; g = g & z
            pm = (p >= S.TRASH_TH) & z; i_ = int((pm & g).sum()); u_ = int((pm | g).sum()); I += i_; U += u_; b['I'] += i_; b['U'] += u_
        else:
            neg += 1; fa += int(pp is not None and pp >= LV[0])
        if dump: dump[-1]['gp'] = gp
        if gp is not None and pp is not None:
            nlv += 1; b['n'] += 1; c = int(lvl(gp) == lvl(pp)); ok += c; b['ok'] += c
    out = {'iou': round(I / max(U, 1), 3), 'nPos': sum(1 for r in test if r['split'] == sp and r['trash'] > 0),
           'lvAcc': round(ok / max(nlv, 1), 3), 'nLv': nlv, 'falseAlarm': round(fa / max(neg, 1), 3), 'nNeg': neg,
           'bjmRecall': round(hit / max(nb, 1), 3), 'nBjm': nb, 'bjmNegFlag': round(bf / max(bn, 1), 3), 'nBjmNeg': bn, 'ms': round(float(np.mean(ms))),
           'bySrc': {k: {'iou': round(v['I'] / max(v['U'], 1), 3), 'lv': round(v['ok'] / max(v['n'], 1), 3)} for k, v in by.items()}}
    if os.environ.get('DUMP'): json.dump(dump, open(os.environ['DUMP'], 'w'))
    print(json.dumps(out))

if __name__ == '__main__':
    main()
