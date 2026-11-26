#!/usr/bin/env python3
# Ống kính – dựng bộ dữ liệu tách RÁC NỔI (máy có mạng; không đưa ảnh vào repo)
#   python3 tools/trash_data.py <thư mục nguồn> <thư mục ra>
# Thư mục nguồn cần: paper_dataset/ (RIPTSeg, data.4tu.nl), risid_2cat.json + risid_all/ + risid_split.json (RiSID, zenodo 16927238 –
#   chia theo video: 15% video làm test), atl/adk/dataset/ (ATLANTIS), bjm_all/{train,val,test}/{images,labels} (Banjarmasin, Mendeley j26w4m645z).
# Dựng bộ dữ liệu tách RÁC NỔI: ảnh (cạnh dài ≤ 1024) + mặt nạ PNG (0 nền, 1 rác) + chia tập THEO ĐỊA ĐIỂM / VIDEO
#   RIPTSeg (CC BY 4.0, 6 nơi): loc1–4 train, loc5 val, loc6 test   (rác = floating_trash_in/outside_system; phao chắn = nền)
#   RiSID (CC BY, video sông Nhật): video test riêng (risid_split.json), 10% video còn lại → val
#   Ảnh KHÔNG rác (mặt nạ toàn 0): ATLANTIS kênh/mương/sông/lũ/vũng (15% → test âm), Banjarmasin ảnh chỉ có bèo/cỏ hoặc trống (train/val)
#   Banjarmasin: test (nhãn khung) → chỉ chấm; train/val có rác → nhãn thô từ khung (255 = bỏ qua)
import os, json, glob, random, collections
import numpy as np
from PIL import Image
from pycocotools import mask as mu
import sys
DS = sys.argv[1]; OUT = sys.argv[2]
os.makedirs(OUT + '/img', exist_ok=True); os.makedirs(OUT + '/mask', exist_ok=True)

def rle(sg, h, w):
    if isinstance(sg, list): return mu.merge(mu.frPyObjects(sg, h, w))
    if isinstance(sg.get('counts'), list): return mu.frPyObjects(sg, h, w)
    return sg

def put(name, im, m):
    W, H = im.size; k = min(1.0, 1024 / max(W, H))
    if k < 1:
        im = im.resize((round(W * k), round(H * k)), Image.BILINEAR)
        m = Image.fromarray(m.astype('uint8')).resize(im.size, Image.NEAREST) if m is not None else None
    elif m is not None: m = Image.fromarray(m.astype('uint8'))
    if m is None: m = Image.new('L', im.size, 0)
    im.save(f'{OUT}/img/{name}.jpg', quality=92); m.save(f'{OUT}/mask/{name}.png')
    return name

rows = []
def add(name, split, src, im, m, extra=None):
    put(name, im, m); a = float((np.array(Image.open(f'{OUT}/mask/{name}.png')) == 1).mean())
    rows.append({'id': name, 'split': split, 'src': src, 'trash': a, **(extra or {})})

# RIPTSeg
j = json.load(open(f'{DS}/paper_dataset/annotations/all_annotations.json')); by = collections.defaultdict(list)
for a in j['annotations']: by[a['image_id']].append(a)
loc = {f: d for d in os.listdir(f'{DS}/paper_dataset/images') for f in os.listdir(f'{DS}/paper_dataset/images/' + d)}
SP = {'loc1': 'train', 'loc2': 'train', 'loc3': 'train', 'loc4': 'train', 'loc5': 'val', 'loc6': 'test'}
for im_ in j['images']:
    f = im_['file_name']; L = loc[f]; im = Image.open(f'{DS}/paper_dataset/images/{L}/{f}').convert('RGB'); W, H = im.size
    m = np.zeros((H, W), 'uint8')
    for a in by[im_['id']]:
        if a['category_id'] in (1, 2): m[mu.decode(rle(a['segmentation'], H, W)).astype(bool)] = 1
    add('ript_' + os.path.splitext(f)[0], SP[L], 'ript', im, m, {'loc': L})
print('RIPTSeg xong', len(rows), flush=True)

# RiSID
j = json.load(open(f'{DS}/risid_2cat.json')); by = collections.defaultdict(list)
for a in j['annotations']: by[a['image_id']].append(a)
split = json.load(open(f'{DS}/risid_split.json')); ids = {im['file_name']: im for im in j['images']}
vids = sorted({f.split('_')[0] for f, s in split.items() if s == 'train'}); random.seed(2); random.shuffle(vids); valv = set(vids[:len(vids) // 10])
for f, s in split.items():
    p = f'{DS}/risid_all/{f}'
    if not os.path.exists(p): continue
    im = Image.open(p).convert('RGB'); W, H = im.size; m = np.zeros((H, W), 'uint8')
    for a in by[ids[f]['id']]: m[mu.decode(rle(a['segmentation'], H, W)).astype(bool)] = 1
    sp = 'test' if s == 'test' else ('val' if f.split('_')[0] in valv else 'train')
    add('risid_' + os.path.splitext(f)[0], sp, 'risid', im, m, {'video': f.split('_')[0]})
print('RiSID xong', len(rows), flush=True)

# ATLANTIS – nước không rác
fs = sorted(glob.glob(f'{DS}/atl/adk/dataset/*/*/images/*.jpg')); random.seed(3); random.shuffle(fs)
for i, f in enumerate(fs):
    sp = 'test' if i < len(fs) * 0.15 else ('val' if i < len(fs) * 0.25 else 'train')
    add('atl_' + os.path.basename(f)[:-4], sp, 'atl', Image.open(f).convert('RGB'), None, {'cat': f.split('/')[-3]})
print('ATLANTIS xong', len(rows), flush=True)

# Banjarmasin (sông đục Indonesia, nhãn KHUNG): test → chỉ chấm; train/val: ảnh bèo/trống → âm, ảnh có rác → NHÃN THÔ từ khung
#   (lõi khung rác thu 20% = rác, viền tới khung nới 15% = 255 bỏ qua khi học, còn lại = nền).
#   Tránh rò rỉ sang test: bỏ ảnh train/val cùng video (IMG_xxxx_frame) với test và ảnh FOTO số thứ tự cách ảnh test ≤ 3.
def weak(boxes, W, H):
    m = np.zeros((H, W), 'uint8')
    for c, cx, cy, w, h in boxes:
        if c != 0: continue
        for k, v in ((1.15, 255), (0.6, 1)):
            x0, x1 = int((cx - w * k / 2) * W), int((cx + w * k / 2) * W) + 1; y0, y1 = int((cy - h * k / 2) * H), int((cy + h * k / 2) * H) + 1
            m[max(0, y0):y1, max(0, x0):x1] = np.where(m[max(0, y0):y1, max(0, x0):x1] == 1, 1, v)
    return m
def bkey(b): b = os.path.splitext(b)[0]; return ('FOTO', int(b.split('_')[1])) if b.startswith('FOTO_') else (b.rsplit('_frame', 1)[0], None)
tk = [bkey(os.path.basename(f)) for f in glob.glob(f'{DS}/bjm_all/test/images/*')]
def near_test(b):
    k = bkey(b)
    return any(k[0] == t[0] and (k[1] is None or abs(k[1] - t[1]) <= 3) for t in tk)
for sp in ('train', 'val', 'test'):
    for f in sorted(glob.glob(f'{DS}/bjm_all/{sp}/images/*')):
        lf = f'{DS}/bjm_all/{sp}/labels/' + os.path.splitext(os.path.basename(f))[0] + '.txt'
        L = [l.split() for l in open(lf) if l.strip()] if os.path.exists(lf) else []
        im = Image.open(f).convert('RGB'); W, H = im.size
        boxes = [[int(l[0])] + [float(v) for v in l[1:5]] for l in L if len(l) >= 5]
        has = any(b[0] == 0 for b in boxes); veg = any(b[0] == 1 for b in boxes)
        name = 'bjm_' + sp + '_' + os.path.splitext(os.path.basename(f))[0]
        if sp != 'test' and has:
            if near_test(os.path.basename(f)): continue
            add(name, sp, 'bjm', im, weak(boxes, W, H), {'boxes': boxes, 'veg': veg, 'hasTrash': True, 'weak': True}); continue
        add(name, 'bjmtest' if sp == 'test' else sp, 'bjm', im, None, {'boxes': boxes, 'veg': veg, 'hasTrash': has})
print('Banjarmasin xong', len(rows), flush=True)
json.dump(rows, open(OUT + '/index.json', 'w'))
c = collections.Counter((r['split'], r['src']) for r in rows); print(sorted(c.items()))
