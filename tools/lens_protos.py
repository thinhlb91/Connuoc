#!/usr/bin/env python3
# Ống kính – bộ ẢNH MẪU cho nhận diện cá: với mỗi loài của app (và nhóm cá độc), lấy ảnh iNaturalist đã được cộng đồng xác nhận
# (research grade, giấy phép CC0 / CC-BY / CC-BY-NC), tính "dấu vân tay" ảnh bằng BioCLIP 2. Chỉ lưu dấu vân tay + mã quan sát
# (để ghi công), KHÔNG lưu ảnh. Kèm LỚP PHÂN LOẠI (hồi quy logistic) học trên dấu vân tay ảnh mẫu → head.npz.
# Chia theo NGƯỜI CHỤP: tập kiểm tra (eval.json) cố định qua các lần dựng – người chụp ảnh kiểm tra KHÔNG BAO GIỜ góp ảnh mẫu
# (đo độ chính xác công bằng: không đo trên ảnh cùng người, cùng con cá với ảnh mẫu). Loài mới chưa có ảnh kiểm tra → giữ
# EVAL_N người chụp cuối danh sách làm ảnh kiểm tra.
#   python3 tools/lens_protos.py keys.json server/vision/protos   (keys.json: [{key,name,names}] – tên khoa học từ engine SCI)
# Biến: PROTO_USERS (40) ảnh mẫu tối đa / loài (1 ảnh / người chụp, ưu tiên ảnh chụp ở Việt Nam), EVAL_N (3),
#   OBS_CACHE (tệp JSON lưu / dùng lại kết quả hỏi iNaturalist), EMB_CACHE (tệp .npz lưu / dùng lại dấu vân tay theo URL), THREADS.
# Kết quả: protos.npy (float16, N×D), protos.json [{key,obs,user,license,vn}], eval.json [{key,url,obs,user}], names.json, head.npz
#
# BỔ SUNG ảnh mẫu (giữ ảnh cũ + tập kiểm tra cố định):  PROTO_N=40 python3 tools/lens_protos.py keys.json server/vision/protos --add
#   – ưu tiên Việt Nam, Thái Lan, Campuchia (PLACES) rồi toàn cầu; tối đa 3 ảnh/người chụp; bỏ mọi ảnh của người chụp tập kiểm tra.
#   Học lại head.npz sau khi bổ sung.  keys.json: tools/lens_keys.js.
# Đo 23/11/2026 (354 ảnh kiểm tra, ảnh nguyên khung): 1.550 → 4.562 ảnh mẫu + lớp phân loại: top-1 68,6% → 78,5%, top-3 81,6% → 92,7%.
import json, os, sys, time, io, urllib.request, urllib.parse
PROTO_USERS = int(os.environ.get('PROTO_USERS', '40')); EVAL_N = int(os.environ.get('EVAL_N', '3')); VN = 6847   # place_id Việt Nam
LIC = tuple(os.environ.get('LENS_LIC', 'cc0,cc-by,cc-by-nc').split(','))   # chỉ giấy phép cho phép dùng + ghi công
# THƯƠNG MẠI: CC-BY-NC cấm dùng thương mại → bản thu tiền chỉ được dùng ảnh CC0 / CC-BY (service.py LENS_COMMERCIAL=1).
#   Bổ sung ảnh thương mại:  LENS_LIC=cc0,cc-by PROTO_N=30 python3 tools/lens_protos.py keys.json server/vision/protos --add
COMMERCIAL = ('cc0', 'cc-by')

def get(u, t=40, raw=False):
    for i in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'connuoc-lens/1.0'}), timeout=t) as r:
                b = r.read(); return b if raw else json.loads(b)
        except Exception:
            if i == 4: raise
            time.sleep(3 + i * 4)

def taxon_id(n):
    # bậc họ / bộ: iNaturalist không khớp taxon_name → tra taxon_id (None nếu không phải họ / không thấy)
    if not n.endswith(('idae', 'iformes')): return None
    try: tid = next((t['id'] for t in get('https://api.inaturalist.org/v1/taxa?' + urllib.parse.urlencode({'q': n}))['results'] if t['name'] == n), None)
    except Exception: tid = None
    time.sleep(1.05); return tid

def observations(names, mx=250):
    # nhiều trang, ảnh Việt Nam trước; bậc họ (…idae) phải hỏi bằng taxon_id (iNaturalist không khớp taxon_name cho họ –
    # trước 23/11/2026 10 nhóm cá biển: cá đối, đù, mực, bàng chài, sơn đá, chét, liệt, cờ, phèn, bò KHÔNG có ảnh mẫu nào)
    out, seen = [], set()
    for n in names[:4]:
        tid = taxon_id(n)
        for vn in (True, False):
            for page in range(1, 4):
                q = {**({'taxon_id': tid} if tid else {'taxon_name': n}), 'quality_grade': 'research', 'photos': 'true', 'per_page': 100,
                     'page': page, 'photo_license': ','.join(LIC), 'order_by': 'votes'}
                if vn: q['place_id'] = VN
                try: res = get('https://api.inaturalist.org/v1/observations?' + urllib.parse.urlencode(q))['results']
                except Exception as e: print('  lỗi', n, e); res = []
                time.sleep(1.05)          # lịch sự với API iNaturalist (~1 yêu cầu/giây)
                for o in res:
                    # bộ lọc photo_license của iNaturalist khớp nếu BẤT KỲ ảnh nào hợp lệ → tự chọn ảnh có giấy phép hợp lệ
                    ph = next((p for p in o.get('photos') or [] if p.get('license_code') in LIC), None)
                    if o['id'] in seen or not ph: continue
                    seen.add(o['id'])
                    out.append({'obs': o['id'], 'user': o['user']['id'], 'url': ph['url'].replace('square', 'medium'),
                                'license': ph.get('license_code'), 'vn': VN in (o.get('place_ids') or [])})
                if len(res) < 100 or len(out) >= mx: break
            if len(out) >= mx: return out
    return out

# ---- BỔ SUNG ảnh mẫu (--add): giữ ảnh cũ + tập kiểm tra cố định, lấy thêm tới PROTO_N ảnh/loài ----
PLACES = os.environ.get('PLACES', '6847,6967,7002')   # iNaturalist: Việt Nam, Thái Lan, Campuchia

def observations_more(names, want, skip_obs, skip_users):
    """quan sát cho 1 loài: vùng Đông Nam Á trước, rồi toàn cầu; nhiều trang; bỏ quan sát / người chụp bị loại"""
    out, seen = [], set(skip_obs)
    for place in [PLACES, None]:
        for n in names[:3]:
            tid = taxon_id(n)
            for page in (1, 2):
                q = {**({'taxon_id': tid} if tid else {'taxon_name': n}), 'quality_grade': 'research', 'photos': 'true', 'per_page': 100, 'page': page,
                     'photo_license': ','.join(LIC), 'order_by': 'votes'}
                if place: q['place_id'] = place
                try: res = get('https://api.inaturalist.org/v1/observations?' + urllib.parse.urlencode(q))['results']
                except Exception as e: print('  lỗi', n, e); res = []
                time.sleep(1.1)
                for o in res:
                    if o['id'] in seen or o['user']['id'] in skip_users or not o.get('photos'): continue
                    seen.add(o['id'])
                    for j, ph in enumerate(o['photos'][:2]):
                        if ph.get('license_code') in LIC:
                            out.append({'obs': o['id'], 'user': o['user']['id'], 'url': ph['url'].replace('square', 'medium'), 'license': ph.get('license_code'), 'j': j, 'vn': bool(place)})
                if len(res) < 100 or len(out) >= want * 3: break
            if len(out) >= want * 3: break
        if len(out) >= want * 3: break
    return out

def eval_users(ev):
    """người chụp của các quan sát kiểm tra (để không lấy ảnh mẫu của họ)"""
    ids = [str(x['obs']) for x in ev]; us = set()
    for i in range(0, len(ids), 100):
        try:
            res = get('https://api.inaturalist.org/v1/observations?per_page=100&id=' + ','.join(ids[i:i + 100]))['results']
            us |= {o['user']['id'] for o in res}
        except Exception as e: print('  lỗi tra người chụp tập kiểm tra', e)
        time.sleep(1.1)
    return us

def add_main():
    keys = json.load(open(sys.argv[1])); outd = sys.argv[2]; N = int(os.environ.get('PROTO_N', '40'))
    import torch, numpy as np, open_clip
    from PIL import Image
    torch.set_num_threads(int(os.environ.get('THREADS', '4')))
    m, _, pre = open_clip.create_model_and_transforms('hf-hub:imageomics/bioclip-2'); m.eval()
    E = list(np.load(os.path.join(outd, 'protos.npy'))); meta = json.load(open(os.path.join(outd, 'protos.json')))
    ev = json.load(open(os.path.join(outd, 'eval.json')))
    eu = eval_users(ev); evobs = {x['obs'] for x in ev}
    print('Tập kiểm tra: %d ảnh, %d người chụp bị loại khỏi ảnh mẫu' % (len(ev), len(eu)), flush=True)
    only = set(filter(None, os.environ.get('ONLY', '').split(',')))
    for i, k in enumerate(keys):
        if only and k['key'] not in only: continue
        allk = [x for x in meta if x['key'] == k['key']]
        have = [x for x in allk if x.get('license') in LIC]     # đếm theo giấy phép đang lấy (LENS_LIC=cc0,cc-by → chỉ đếm ảnh thương mại)
        if len(have) >= N: continue
        obs = observations_more(k['names'] or [k['name']], N - len(have), evobs | {x['obs'] for x in allk}, eu)
        # thứ tự: ảnh 1 của mỗi người (Đông Nam Á trước) → ảnh 2 → thêm ảnh khác của cùng người (tối đa 3/người)
        cnt = {}
        for x in allk: cnt[x['user']] = cnt.get(x['user'], 0) + 1
        pick = []
        for rnd in range(3):
            for o in obs:
                if len(have) + len(pick) >= N: break
                if o in pick or cnt.get(o['user'], 0) != rnd: continue
                pick.append(o); cnt[o['user']] = cnt.get(o['user'], 0) + 1
        added = 0
        from concurrent.futures import ThreadPoolExecutor
        def dl(o):
            try: return Image.open(io.BytesIO(get(o['url'], raw=True))).convert('RGB')
            except Exception as er: return er
        with ThreadPoolExecutor(8) as ex: ims = list(ex.map(dl, pick))      # tải ảnh song song (8 luồng), tính dấu vân tay tuần tự
        for o, im in zip(pick, ims):
            try:
                if isinstance(im, Exception): raise im
                with torch.inference_mode(): e = m.encode_image(pre(im).unsqueeze(0)); e = (e / e.norm(dim=-1, keepdim=True))[0]
                E.append(e.numpy().astype('float16')); meta.append({'key': k['key'], 'obs': o['obs'], 'user': o['user'], 'license': o['license']}); added += 1
            except Exception as er: print('  ảnh lỗi', o['url'], er)
        np.save(os.path.join(outd, 'protos.npy'), np.stack(E)); json.dump(meta, open(os.path.join(outd, 'protos.json'), 'w'))
        print('%3d/%d %-10s +%2d ảnh mẫu (Đông Nam Á %d) → %d' % (i + 1, len(keys), k['key'], added, sum(o['vn'] for o in pick[:added]), len(have) + added), flush=True)
    train_head(np.stack(E), [x['key'] for x in meta], outd)
    print('Xong: %d ảnh mẫu' % len(E))

def train_head(E, labels, outd):
    # lớp phân loại: hồi quy logistic trên dấu vân tay ảnh mẫu (C=30 – kiểm định chéo theo người chụp, 23/11/2026) → head.npz
    import numpy as np
    from sklearn.linear_model import LogisticRegression
    # + head_commercial.npz: học CHỈ trên ảnh CC0 / CC-BY (lớp học từ ảnh NC cũng là sản phẩm phái sinh của ảnh NC)
    E = np.asarray(E, dtype='float32'); C = float(os.environ.get('HEAD_C', '30'))
    meta = json.load(open(os.path.join(outd, 'protos.json'))) if os.path.exists(os.path.join(outd, 'protos.json')) else None
    for fn, sel in [('head.npz', None), ('head_commercial.npz', 'c')]:
        if sel:
            if not meta or len(meta) != len(E): continue
            m = [i for i, x in enumerate(meta) if x.get('license') in COMMERCIAL]
            X, y = E[m], [labels[i] for i in m]
            if len(set(y)) < 2: continue
        else: X, y = E, labels
        clf = LogisticRegression(C=C, max_iter=3000).fit(X, y)
        np.savez(os.path.join(outd, fn), W=clf.coef_.astype('float16'), b=clf.intercept_.astype('float32'), keys=np.array(clf.classes_))
        print('  %s: %d ảnh, %d loài' % (fn, len(y), len(clf.classes_)), flush=True)

def main():
    if '--add' in sys.argv: return add_main()
    keys = json.load(open(sys.argv[1])); outd = sys.argv[2]; os.makedirs(outd, exist_ok=True)
    import torch, numpy as np, open_clip
    from PIL import Image
    from concurrent.futures import ThreadPoolExecutor
    torch.set_num_threads(int(os.environ.get('THREADS', '3')))
    # 1) quan sát iNaturalist (đệm OBS_CACHE)
    oc = os.environ.get('OBS_CACHE'); obs = json.load(open(oc)) if oc and os.path.exists(oc) else {}
    for i, k in enumerate(keys):
        if k['key'] in obs: continue
        obs[k['key']] = observations(k['names'] or [k['name']])
        print('%3d/%d %-22s %4d quan sát' % (i + 1, len(keys), k['key'], len(obs[k['key']])), flush=True)
        if oc: json.dump(obs, open(oc, 'w'))
    # 2) tập kiểm tra cố định: giữ eval.json cũ (bổ sung người chụp còn thiếu), loài chưa có → EVAL_N người chụp cuối
    evf = os.path.join(outd, 'eval.json'); ev = json.load(open(evf)) if os.path.exists(evf) else []
    miss = [e['obs'] for e in ev if 'user' not in e]
    for s in range(0, len(miss), 150):
        r = get('https://api.inaturalist.org/v1/observations?per_page=200&id=' + ','.join(map(str, miss[s:s + 150])))['results']
        us = {o['id']: o['user']['id'] for o in r}
        for e in ev:
            if e['obs'] in us: e['user'] = us[e['obs']]
        time.sleep(1.1)
    evu = {e.get('user') for e in ev}; evo = {e['obs'] for e in ev}; have = {e['key'] for e in ev}
    sel = {}
    for k in keys:
        byu = {}
        for o in obs.get(k['key'], []):
            if o.get('license') not in LIC: continue            # đệm cũ (trước khi lọc giấy phép từng ảnh)
            if o['user'] in evu or o['obs'] in evo: continue
            byu.setdefault(o['user'], o)
        L = sorted(byu.values(), key=lambda o: -o['vn'])           # ổn định: giữ thứ tự phiếu bầu, ảnh Việt Nam lên trước
        if k['key'] not in have and len(L) > EVAL_N + 6:
            ev += [{'key': k['key'], 'url': o['url'], 'obs': o['obs'], 'user': o['user']} for o in L[-EVAL_N:]]; L = L[:-EVAL_N]
        sel[k['key']] = L[:PROTO_USERS]
    # 3) dấu vân tay BioCLIP 2 (đệm EMB_CACHE)
    m, _, pre = open_clip.create_model_and_transforms('hf-hub:imageomics/bioclip-2'); m.eval()
    ecf = os.environ.get('EMB_CACHE'); cache = dict(np.load(ecf, allow_pickle=True)['d'].item()) if ecf and os.path.exists(ecf) else {}
    todo = [o['url'] for L in sel.values() for o in L if o['url'] not in cache]
    def dl(u):
        try: return u, Image.open(io.BytesIO(get(u, raw=True))).convert('RGB')
        except Exception as er: print('  ảnh lỗi', u, er); return u, None
    with ThreadPoolExecutor(8) as ex:
        for s in range(0, len(todo), 16):
            ims = [x for x in ex.map(dl, todo[s:s + 16]) if x[1] is not None]
            if not ims: continue
            with torch.inference_mode(): e = m.encode_image(torch.stack([pre(im) for _, im in ims])); e = e / e.norm(dim=-1, keepdim=True)
            for (u, _), v in zip(ims, e.numpy().astype('float16')): cache[u] = v
            if ecf and (s // 16) % 20 == 0: np.savez(ecf, d=np.array(cache, dtype=object))
            print('  nhúng %d/%d' % (min(s + 16, len(todo)), len(todo)), flush=True)
    if ecf: np.savez(ecf, d=np.array(cache, dtype=object))
    E, meta = [], []
    for k in keys:
        for o in sel[k['key']]:
            if o['url'] in cache: E.append(cache[o['url']]); meta.append({'key': k['key'], 'obs': o['obs'], 'user': o['user'], 'license': o['license'], 'vn': o['vn']})
    E = np.stack(E).astype('float16')
    # 4) lớp phân loại: hồi quy logistic trên dấu vân tay ảnh mẫu (C=30 – chọn bằng kiểm định chéo theo người chụp, 23/11/2026)
    train_head(E, [x['key'] for x in meta], outd)
    np.save(os.path.join(outd, 'protos.npy'), E)
    json.dump(meta, open(os.path.join(outd, 'protos.json'), 'w'))
    json.dump(ev, open(evf, 'w'))
    json.dump({k['key']: k['names'][:1] or [k['name']] for k in keys}, open(os.path.join(outd, 'names.json'), 'w'), ensure_ascii=False)
    import collections; c = collections.Counter(x['key'] for x in meta)
    print('Xong: %d ảnh mẫu (%d ảnh Việt Nam), %d loài, ít nhất %d ảnh/loài; %d ảnh kiểm tra' % (len(E), sum(x['vn'] for x in meta), len(c), min(c.values()), len(ev)))

if __name__ == '__main__': main()
