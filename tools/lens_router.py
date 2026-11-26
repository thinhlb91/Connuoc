#!/usr/bin/env python3
# Ống kính – học BỘ PHÂN BIỆT "ảnh có thuộc ~125 loài của app không" (server/vision/taxa/router.json) → chọn tầng 1 (125 loài, ảnh mẫu)
# hay tầng 2 (mọi loài cá, so theo tên). Hồi quy logistic (numpy, không cần scikit-learn) trên 9 đặc trưng chuẩn hoá:
#   tầng 1: simMax, knnMax, knnMargin, p1, headMax · tầng 2: inP, openTop, openFamTop, logInP   (service.fish_feats / open_fish)
# Dữ liệu: ảnh TRONG danh sách = protos/eval.json (người chụp khác ảnh mẫu); NGOÀI danh sách = taxa/out_eval.json (1 ảnh / loài iNaturalist).
# In đánh giá chéo 5 phần (đúng tầng 1 sau khi chuyển nhầm, % ảnh ngoài danh sách bắt được) rồi ghi router.json với ngưỡng TH.
#   python3 tools/lens_router.py            (cần torch, open_clip, BioCLIP 2; tải ảnh từ iNaturalist; EMB_CACHE=thư mục lưu vector ảnh)
# Biến: TH (0.8), FPR (0.03 – chỉ in), EMB_CACHE (~/.cache/connuoc).
import os, sys, json, io, math, urllib.request, numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'vision'); sys.path.insert(0, D)
import service as S, torch
C = os.environ.get('EMB_CACHE') or os.path.expanduser('~/.cache/connuoc'); os.makedirs(C, exist_ok=True)

def embed(items, name):
    f = os.path.join(C, 'router_%s.npz' % name); old = dict(np.load(f, allow_pickle=True)) if os.path.exists(f) else {}
    done = dict(zip(old.get('urls', np.array([])).tolist(), old.get('E', [])))
    m, pre, _ = S.STATE['bioclip']; from PIL import Image
    for i, it in enumerate(items):
        if it['url'] in done: continue
        try: raw = urllib.request.urlopen(urllib.request.Request(it['url'], headers={'User-Agent': 'connuoc-lens/1.0'}), timeout=60).read()
        except Exception as e: print('  lỗi tải', it['url'], e); continue
        with torch.inference_mode():
            e = m.encode_image(pre(Image.open(io.BytesIO(raw)).convert('RGB')).unsqueeze(0)); done[it['url']] = (e / e.norm(dim=-1, keepdim=True))[0].numpy()
        if i % 50 == 0: print('  %s %d/%d' % (name, i, len(items)), flush=True); np.savez(f, urls=np.array(list(done)), E=np.stack(list(done.values())))
    np.savez(f, urls=np.array(list(done)), E=np.stack(list(done.values())))
    return [(it, torch.from_numpy(done[it['url']]).float()[None]) for it in items if it['url'] in done]

def feats(ie):
    PR = S.STATE['protos']; m = S.STATE['bioclip'][0]; sc = m.logit_scale.exp()
    pr = S.fish_probs(ie, PR, torch.zeros(len(PR['keys'])), sc); f1 = S.fish_feats(ie, PR, pr)
    X = S.STATE['taxa']; P = (sc * (ie @ X['E'].T)[0] + S.OPEN_PRIOR * X['prior']).softmax(-1)
    fp = torch.zeros(len(X['T']['families'])).index_add_(0, X['fam'], P); inP = float(P[X['inl']].sum())
    f = {**f1, 'inP': inP, 'openTop': float(P.max()), 'openFamTop': float(fp.max()), 'logInP': math.log(inP + 1e-4)}
    return f, PR['keys'][int(pr.argmax())]

def fit(Z, y, l2=1.0, it=3000, lr=0.5):
    w = np.zeros(Z.shape[1]); b = 0.0; n = len(y)
    for _ in range(it):
        p = 1 / (1 + np.exp(-(Z @ w + b))); g = p - y
        w -= lr * (Z.T @ g / n + l2 * w / n); b -= lr * g.mean()
    return w, b

def main():
    import open_clip
    m, _, pre = open_clip.create_model_and_transforms(os.environ.get('BIOCLIP', 'hf-hub:imageomics/bioclip-2')); m.eval()
    S.STATE['bioclip'] = (m, pre, None); S.load_protos(); S.load_taxa()
    if not S.STATE.get('taxa'): sys.exit('chưa có taxa/taxa.json (tools/lens_taxa.py)')
    FEAT = ['simMax', 'knnMax', 'knnMargin', 'p1', 'headMax', 'inP', 'openTop', 'openFamTop', 'logInP']
    rin = embed(json.load(open(os.path.join(D, 'protos', 'eval.json'))), 'in'); rout = embed(json.load(open(os.path.join(D, 'taxa', 'out_eval.json'))), 'out')
    with torch.inference_mode(): Fi = [feats(e) for _, e in rin]; Fo = [feats(e) for _, e in rout]
    A = np.array([[f[k] for k in FEAT] for f, _ in Fi + Fo]); y = np.array([0] * len(Fi) + [1] * len(Fo), float)
    mu, sd = A.mean(0), A.std(0) + 1e-9; Z = (A - mu) / sd
    ok1 = np.array([k == it['key'] for (it, _), (_, k) in zip(rin, Fi)])
    rng = np.random.default_rng(0); fold = rng.permutation(len(y)) % 5; sc = np.zeros(len(y))
    for k in range(5):
        w, b = fit(Z[fold != k], y[fold != k]); sc[fold == k] = 1 / (1 + np.exp(-(Z[fold == k] @ w + b)))
    TH = float(os.environ.get('TH', '0.8')); r = sc[:len(Fi)] >= TH
    print('tầng 1: %.1f%% → chuyển nhầm %.1f%% ảnh trong danh sách (tầng 1 còn đúng %.1f%% nếu ảnh chuyển nhầm coi là sai) · bắt %.0f%% ảnh ngoài danh sách (ngưỡng %.2f, đánh giá chéo)'
          % (ok1.mean() * 100, r.mean() * 100, (ok1 & ~r).mean() * 100, (sc[len(Fi):] >= TH).mean() * 100, TH))
    w, b = fit(Z, y); out = os.path.join(D, 'taxa', 'router.json'); old = json.load(open(out)) if os.path.exists(out) else {}
    json.dump({'note': old.get('note', ''), 'feat': FEAT, 'mu': np.round(mu, 5).tolist(), 'sd': np.round(sd, 5).tolist(), 'w': np.round(w, 4).tolist(), 'b': round(float(b), 4), 'th': TH},
              open(out, 'w'), ensure_ascii=False, indent=1)
    print('đã ghi', out, '– nhớ sửa "note" theo số đo mới')

if __name__ == '__main__': main()
