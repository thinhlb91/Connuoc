#!/usr/bin/env python3
# Ống kính – huấn luyện mô hình tách RÁC NỔI → server/vision/trashseg/ (CPU 4 lõi: ~11 phút / vòng)
#   python3 tools/trash_train.py <số vòng> <thư mục ra> <thư mục dữ liệu của tools/trash_data.py> [mô hình khởi đầu]
#   Mặt nạ: 0 nền, 1 rác, 255 bỏ qua (viền nhãn thô từ khung Banjarmasin). Lưu mọi vòng: <ra>/ep<n>; chọn vòng bằng server/vision/trash_eval.py … val
# Huấn luyện mô hình tách RÁC NỔI (SegFormer-B0, khởi đầu từ bản ADE20K) – 2 lớp: nền / rác
import os, sys, json, random, time
import numpy as np, torch, torch.nn.functional as F
from PIL import Image
from transformers import SegformerForSemanticSegmentation
torch.set_num_threads(4); random.seed(0); torch.manual_seed(0)
EP = int(sys.argv[1]); OUT = sys.argv[2]; D = sys.argv[3]; INIT = sys.argv[4] if len(sys.argv) > 4 else None; os.makedirs(OUT, exist_ok=True)
CROP = 512; BS = 8
MEAN = np.array([0.485, 0.456, 0.406], 'float32'); STD = np.array([0.229, 0.224, 0.225], 'float32')
rows = json.load(open(D + '/index.json'))
tr = [r for r in rows if r['split'] == 'train']; va = [r for r in rows if r['split'] == 'val']
pos = [r for r in tr if r['trash'] > 0]; neg = [r for r in tr if r['trash'] == 0]
print('train', len(tr), 'có rác', len(pos), 'không rác', len(neg), 'val', len(va), flush=True)
cache = {}
def load(r):
    if r['id'] not in cache:
        im = Image.open(f"{D}/img/{r['id']}.jpg").convert('RGB'); m = Image.open(f"{D}/mask/{r['id']}.png")
        cache[r['id']] = (np.asarray(im), np.asarray(m))
    return cache[r['id']]

def sample(r):
    im, m = load(r); H, W = m.shape
    s = random.uniform(0.6, 1.25)   # đổi tỉ lệ
    h2, w2 = max(CROP, int(H * s)), max(CROP, int(W * s))
    imr = np.asarray(Image.fromarray(im).resize((w2, h2), Image.BILINEAR)); mr = np.asarray(Image.fromarray(m).resize((w2, h2), Image.NEAREST))
    ys, xs = np.nonzero(mr == 1)
    if len(ys) and random.random() < 0.7:     # 70% khung cắt chứa rác
        k = random.randrange(len(ys)); cy, cx = ys[k], xs[k]
        y0 = min(max(0, cy - random.randrange(CROP)), h2 - CROP); x0 = min(max(0, cx - random.randrange(CROP)), w2 - CROP)
    else:
        y0 = random.randrange(h2 - CROP + 1); x0 = random.randrange(w2 - CROP + 1)
    a = imr[y0:y0 + CROP, x0:x0 + CROP].astype('float32') / 255; b = mr[y0:y0 + CROP, x0:x0 + CROP].astype('int64')
    if random.random() < 0.5: a = a[:, ::-1]; b = b[:, ::-1]
    a = np.clip(a * random.uniform(0.75, 1.25) + random.uniform(-0.08, 0.08), 0, 1)     # sáng / tương phản
    return ((a - MEAN) / STD).transpose(2, 0, 1).copy(), b.copy()

if INIT: model = SegformerForSemanticSegmentation.from_pretrained(INIT)      # học tiếp từ mô hình đã có
else: model = SegformerForSemanticSegmentation.from_pretrained('nvidia/segformer-b0-finetuned-ade-512-512', num_labels=2, ignore_mismatched_sizes=True,
                                                         id2label={0: 'background', 1: 'trash'}, label2id={'background': 0, 'trash': 1})
head = [p for n, p in model.named_parameters() if 'decode_head' in n]; body = [p for n, p in model.named_parameters() if 'decode_head' not in n]
steps_ep = 160      # 160 lượt × 8 ảnh / vòng
opt = torch.optim.AdamW([{'params': body, 'lr': 1e-4}, {'params': head, 'lr': 1e-3}], weight_decay=0.01)
LR = [5e-5, 3e-4] if INIT else [1e-4, 1e-3]      # học tiếp: bước nhỏ hơn
sch = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=LR, total_steps=EP * steps_ep, pct_start=0.1)
W = torch.tensor([1.0, 4.0])

def lossf(lg, y):
    lg = F.interpolate(lg, size=y.shape[-2:], mode='bilinear', align_corners=False)
    ce = F.cross_entropy(lg, y, weight=W, ignore_index=255)
    v = (y != 255).float(); p = lg.softmax(1)[:, 1] * v; t = (y == 1).float()
    dice = 1 - (2 * (p * t).sum() + 1) / (p.sum() + t.sum() + 1)
    return ce + dice

@torch.inference_mode()
def predict(im):
    # im: np uint8 HxWx3 → xác suất rác HxW
    a = ((im.astype('float32') / 255 - MEAN) / STD).transpose(2, 0, 1)[None]
    lg = model(pixel_values=torch.from_numpy(a)).logits
    return F.interpolate(lg, size=im.shape[:2], mode='bilinear', align_corners=False).softmax(1)[0, 1].numpy()

def evaluate(rs, th=0.5):
    model.eval(); I = U = 0; per = []
    for r in rs:
        im, m = load(r); p = predict(im) > th; g = m == 1
        I += (p & g).sum(); U += (p | g).sum(); per.append((float(g.mean()), float(p.mean())))
    model.train()
    return float(I / max(U, 1)), per

t0 = time.time(); best = -1
for ep in range(EP):
    model.train(); tot = 0
    for st in range(steps_ep):
        batch = [random.choice(pos) if random.random() < 0.75 else random.choice(neg) for _ in range(BS)]
        xs, ys = zip(*[sample(r) for r in batch])
        lg = model(pixel_values=torch.from_numpy(np.stack(xs))).logits
        loss = lossf(lg, torch.from_numpy(np.stack(ys)))
        opt.zero_grad(); loss.backward(); opt.step(); sch.step(); tot += loss.item()
    iou, per = evaluate(va)
    fp = np.mean([p > 0.005 for g, p in per if g == 0]) if any(g == 0 for g, p in per) else float('nan')
    print(f'vòng {ep + 1}/{EP} loss {tot / steps_ep:.3f} · val IoU rác (cả ảnh, kể cả bờ) {iou:.3f} · báo rác nhầm trên ảnh không rác {fp:.2f} · {time.time() - t0:.0f}s', flush=True)
    model.save_pretrained(f'{OUT}/ep{ep + 1}')      # lưu mọi vòng; chọn vòng bằng trash_eval (chỉ tính trên mặt nước, như app)
    if iou > best: best = iou
print('xong, val IoU tốt nhất', round(best, 3))
