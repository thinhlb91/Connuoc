#!/usr/bin/env python3
# Ống kính – đo nhanh bộ ẢNH MẪU (không cần dựng cả dịch vụ AI): chấm điểm GIỐNG HỆT server/vision/service.py (real_fish, ảnh
# nguyên khung) – gọi thẳng service.load_protos + service.fish_probs (½ kNN + ½ head.npz; không có head → kNN + FISH_TEXT_W điểm tên).
#   python3 tools/lens_protos_eval.py <thư mục ảnh mẫu> <cache l7 ra.json> [eval.json]
# Ghi cache {url: {cands, ms}} → chạy test l7 không cần máy AI:  L7_CACHE=<cache> node tests/l7.test.js
# Dấu vân tay ảnh kiểm tra được nhớ ở <cache>.emb.npz để đo nhiều bộ ảnh mẫu trên cùng tập kiểm tra mà không tính lại.
import json, os, sys, io, time, urllib.request
FISH_TEXT_W = float(os.environ.get('FISH_TEXT_W', '0.25'))

def get(u):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'connuoc-lens/1.0'}), timeout=40) as r: return r.read()
        except Exception:
            if i == 3: raise
            time.sleep(2 + i * 3)

def main():
    pd, out = sys.argv[1], sys.argv[2]; evp = sys.argv[3] if len(sys.argv) > 3 else os.path.join(pd, 'eval.json')
    import torch, numpy as np, open_clip
    from PIL import Image
    torch.set_num_threads(int(os.environ.get('THREADS', '4')))
    bid = 'hf-hub:imageomics/bioclip-2'
    m, _, pre = open_clip.create_model_and_transforms(bid); tok = open_clip.get_tokenizer(bid); m.eval()
    ev = json.load(open(evp))
    embf = out + '.emb.npz'; cache = {}
    if os.path.exists(embf):
        z = np.load(embf, allow_pickle=True); cache = dict(zip(z['urls'].tolist(), z['E']))
    miss = [it for it in ev if it['url'] not in cache]
    for i, it in enumerate(miss):
        try:
            im = Image.open(io.BytesIO(get(it['url']))).convert('RGB')
            with torch.inference_mode(): e = m.encode_image(pre(im).unsqueeze(0)); e = (e / e.norm(dim=-1, keepdim=True))[0]
            cache[it['url']] = e.numpy().astype('float32')
        except Exception as er: print('  ảnh lỗi', it['url'], er)
        if (i + 1) % 25 == 0:
            print('  … %d/%d ảnh kiểm tra' % (i + 1, len(miss)), flush=True)
            np.savez(embf, urls=np.array(list(cache), dtype=object), E=np.stack(list(cache.values())))
    if miss: np.savez(embf, urls=np.array(list(cache), dtype=object), E=np.stack(list(cache.values())))
    # ảnh mẫu + lớp phân loại – nạp và chấm bằng CHÍNH mã của service.py (load_protos, fish_probs)
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server', 'vision'))
    import service as S
    S.FISH_TEXT_W = FISH_TEXT_W
    S.load_protos(pd); PR = S.STATE['protos']; keys = PR['keys']; meta = [0] * len(PR['P'])
    kn = [PR['names'][k][0] for k in keys]
    with torch.inference_mode():
        T = m.encode_text(tok(['a photo of %s.' % n for n in kn])); T = T / T.norm(dim=-1, keepdim=True)
        res = {}
        for it in ev:
            if it['url'] not in cache: continue
            ie = torch.from_numpy(np.asarray(cache[it['url']], dtype='float32'))[None]
            pr = S.fish_probs(ie, PR, (ie @ T.T)[0], m.logit_scale.exp())
            top = pr.topk(min(8, len(keys)))
            res[it['url']] = {'cands': [{'name': kn[i], 'p': round(float(v), 4)} for v, i in zip(top.values.tolist(), top.indices.tolist())], 'ms': 0}
    json.dump(res, open(out, 'w'))
    print('Xong: %d ảnh kiểm tra, %d ảnh mẫu, %d loài → %s' % (len(res), len(meta), len(keys), out))

if __name__ == '__main__': main()
