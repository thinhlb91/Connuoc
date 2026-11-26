#!/usr/bin/env python3
# ================= DỊCH VỤ AI NHÌN ẢNH CỦA CON NƯỚC (máy Oracle connuoc-ai, CPU ARM, không GPU) =================
# Chỉ trả lời "thấy gì" – mọi quyết định (chỗ thả mồi, cảnh báo độc, ăn được không) nằm ở src/lens.js trong engine.
#   POST /fish  {img, names:[tên khoa học…]}      → {cands:[{name,p}], fishBox, refBox, w, h}
#   POST /spot  {img, queries:[{k,q}], fast}       → {dets:[{k,box,p,water}], waterRgb, waterFrac, reflect, trashPct, trashBoxes, polClip, w, h}
#               fast=true (mặc định của api.js từ 24/11/2026): KHÔNG chạy Florence-2 (~12 s trên máy AI) – chỉ CLIPSeg + tách rác + điểm ô nhiễm CLIP (~2 s);
#               vật thể chỗ câu do /judge (Qwen3-VL) khoanh
#   POST /judge {img}                               → {color, signs:[…], level 0–4, spots:[{k,box,water}], note}  (Qwen3-VL "giám khảo", ~25–40 s)
#   POST /deep  {img, ctx}                          → {text, extra, risks, fish}  (bản cũ cho app chưa cập nhật – nay chạy /judge rồi đổi dạng)
#   GET  /health                                  → {ok, mode, models}
# Mô hình (mã nguồn mở, chạy CPU):
#   • Florence-2 base (MIT)   – câu mô tả ảnh, dò vật thể theo cụm từ, tìm con cá + vật so cỡ
#   • CLIPSeg (Apache 2.0)    – tách vùng mặt nước + vùng trời (ước lượng phản chiếu: reflect.py) (đo 23/11/2026 trên ATLANTIS: IoU 0,74, hỏng 5% ảnh, 0,4 s;
#                               Florence-2 chỉ 0,33–0,40, hỏng 55–66% ảnh, 4,8 s – docs/ONG_KINH.md)
#   • Tách rác nổi (SegFormer-B0 tự huấn luyện, server/vision/trashseg/; dữ liệu RIPTSeg + RiSID + ảnh nước sạch / bèo, CC BY)
#                               → % rác trên mặt nước + khung mảng rác (trash.py)
#   • BioCLIP 2 (MIT)         – nhận diện loài trên ảnh nguyên khung: ½ so 3 ảnh mẫu giống nhất + ½ lớp phân loại học trên ảnh mẫu
#                               (protos/head.npz); không có head.npz → 75% so ảnh mẫu + 25% so tên khoa học (FISH_TEXT_W)
#   • Qwen3-VL 4B qua llama.cpp server (Apache 2.0) – "giám khảo": chỉ trả BẢNG CHẤM ngắn (dấu hiệu ô nhiễm, mức 0–4, chỗ câu có khung,
#                               1 câu nhận xét) ~100 token; lời khuyên tiếng Việt do src/lens.js ghép (CPU sinh chữ rất chậm – ít token = nhanh)
# Ảnh chỉ nằm trong RAM, không ghi đĩa, không ghi log.
# Biến môi trường: VISION_HOST (127.0.0.1), VISION_PORT (8790), VISION_TOKEN (bắt buộc khi nghe ngoài 127.0.0.1),
#   VISION_FAKE=1 (không nạp mô hình – trả kết quả giả theo màu ảnh, để test), FLORENCE (microsoft/Florence-2-large),
#   BIOCLIP (hf-hub:imageomics/bioclip-2), CLIPSEG (CIDAS/clipseg-rd64-refined), WATER_TH (0.4), VLM_URL (http://127.0.0.1:8791), THREADS (số lõi dùng cho torch).
import base64, io, json, os, sys, threading, time, hashlib, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # reflect.py cùng thư mục
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

HOST = os.environ.get('VISION_HOST', '127.0.0.1'); PORT = int(os.environ.get('VISION_PORT', '8790'))
TOKEN = os.environ.get('VISION_TOKEN', ''); FAKE = os.environ.get('VISION_FAKE') == '1'
VLM_URL = os.environ.get('VLM_URL', 'http://127.0.0.1:8791').rstrip('/')
MAX_IMG = 1_200_000
LOCK = threading.Lock()          # 1 lượt mô hình nặng tại một thời điểm (CPU ít lõi – chạy song song chỉ chậm thêm)
STATE = {'loaded': False, 'err': None, 'florence': None, 'bioclip': None, 'clipseg': None, 'trash': None, 'text_cache': {}}
WATER_TH = float(os.environ.get('WATER_TH', '0.4'))
TRASH_DIR = os.environ.get('TRASH_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'trashseg'))
TRASH_TH = float(os.environ.get('TRASH_TH', '0.5'))
# Nhận diện cá – đo l7 cả đường đi 23/11/2026 (320 ảnh người chụp khác):
#   cắt con cá + 25% tên (bản cũ) 59,7% · cắt + 0% 56,9% · nguyên khung + 0% 74,7% · nguyên khung + 25% 76,6% (top-3 90,3%)
# Ảnh mẫu là ảnh nguyên khung nên so nguyên khung khớp hơn; khung con cá vẫn dò để đo chiều dài.
FISH_CROP = os.environ.get('FISH_CROP', '0') == '1'          # nhận diện trên ảnh cắt quanh con cá (1) hay nguyên khung (0)
FISH_TEXT_W = float(os.environ.get('FISH_TEXT_W', '0.25'))   # trọng số điểm tên khoa học trộn vào điểm ảnh mẫu

def log(*a): print(time.strftime('%Y-%m-%d %H:%M:%S'), *a, flush=True)

# ---------------- ảnh ----------------
def decode(b64):
    from PIL import Image, ImageOps
    raw = base64.b64decode(b64, validate=False)
    if len(raw) > MAX_IMG or raw[:2] != b'\xff\xd8': raise ValueError('ảnh phải là JPEG ≤ 1,2 MB')
    im = Image.open(io.BytesIO(raw)); im = ImageOps.exif_transpose(im).convert('RGB')
    if max(im.size) > 1280: im.thumbnail((1280, 1280))
    return im

def norm_box(b, w, h):
    x0, y0, x1, y1 = b
    return [round(max(0, min(1, x0 / w)), 4), round(max(0, min(1, y0 / h)), 4), round(max(0, min(1, x1 / w)), 4), round(max(0, min(1, y1 / h)), 4)]

# ---------------- chế độ giả (test, không cần mô hình, không cần Pillow) ----------------
class FakeImg:
    # chỉ đọc kích thước (SOF) và chú thích (COM) của JPEG; test điều khiển kết quả bằng chú thích "FAKE:noc", "FAKE:white"
    def __init__(self, raw):
        self.size = (1000, 750); self.note = ''; i = 2
        while i + 4 <= len(raw) and raw[i] == 0xFF:
            mk = raw[i + 1]; ln = int.from_bytes(raw[i + 2:i + 4], 'big')
            if mk == 0xFE: self.note = raw[i + 4:i + 2 + ln].decode('latin1')
            if mk in (0xC0, 0xC1, 0xC2) and i + 9 <= len(raw): self.size = (int.from_bytes(raw[i + 7:i + 9], 'big'), int.from_bytes(raw[i + 5:i + 7], 'big'))
            if mk == 0xDA: break
            i += 2 + ln

def fake_decode(b64):
    raw = base64.b64decode(b64, validate=False)
    if len(raw) > MAX_IMG or raw[:2] != b'\xff\xd8': raise ValueError('ảnh phải là JPEG ≤ 1,2 MB')
    return FakeImg(raw)

def fake_stats(im):
    if 'noc' in im.note: return [200, 60, 60]
    if 'white' in im.note: return [250, 250, 250]
    return [150, 115, 70]

def fake_fish(im, names):
    r, g, b = fake_stats(im)
    # ảnh "đỏ" → cá nóc giả lập (để test cảnh báo), còn lại → loài đầu danh sách
    order = names[:]
    if r > g + 40 and r > b + 40:
        top = next((n for n in names if n.startswith(('Takifugu', 'Tetraodon', 'Tetraodontidae'))), names[0])
    else:
        top = next((n for n in names if n.startswith('Oreochromis')), names[0])
    rest = [n for n in order if n != top][:3]
    cands = [{'name': top, 'p': 0.72}] + [{'name': n, 'p': round(0.28 / max(1, len(rest)), 3)} for n in rest]
    if 'aqua' in im.note:   # ảnh "hồ cá cảnh" giả lập: mô hình vẫn ép vào loài gần nhất (cá dìa – nước mặn) như mô hình thật
        sg = next((n for n in names if n.startswith('Siganus')), names[0])
        cands = [{'name': sg, 'p': 0.55}] + [{'name': n, 'p': 0.15} for n in names if n.startswith(('Cyprinus', 'Anguilla', 'Oreochromis'))][:3]
        op = {'sp': [['Pomacanthus imperator', 'Emperor Angelfish', 'Pomacanthidae', 0.35], ['Pomacanthus semicirculatus', 'Semicircle Angelfish', 'Pomacanthidae', 0.25],
                     ['Siganus vulpinus', 'Foxface Rabbitfish', 'Siganidae', 0.12]], 'fam': [['Pomacanthidae', 'Marine Angelfishes', 0.72], ['Siganidae', 'Rabbitfishes', 0.14]],
              'gen': [['Pomacanthus', 0.55], ['Siganus', 0.14]], 'inP': 0.15, 'pOut': 0.93, 'out': True}
        return {'cands': cands, 'fishBox': [0.3, 0.45, 0.75, 0.55], 'refBox': None, 'scene': 'aquarium', 'simMax': 0.41, 'open': op, 'w': im.size[0], 'h': im.size[1]}
    return {'cands': cands, 'fishBox': [0.1, 0.3, 0.85, 0.62], 'refBox': [0.62, 0.68, 0.72, 0.95], 'w': im.size[0], 'h': im.size[1]}

def fake_spot(im, queries, fast=False):
    r, g, b = fake_stats(im)
    ks = [] if fast else [q['k'] for q in queries]
    dets = []
    if 'luc_binh' in ks: dets.append({'k': 'luc_binh', 'box': [0.0, 0.45, 0.4, 0.62], 'p': 0.6, 'water': 0.8})
    if 'cay_nga' in ks: dets.append({'k': 'cay_nga', 'box': [0.68, 0.3, 0.98, 0.62], 'p': 0.6, 'water': 0.5})
    if 'cong' in ks: dets.append({'k': 'cong', 'box': [0.43, 0.8, 0.5, 0.88], 'p': 0.6, 'water': 0.3})
    frac = 0.01 if (r + g + b) / 3 > 235 else 0.5    # ảnh trắng → "không có mặt nước"
    tp = (12.0 if 'trash' in im.note else 0.0) if frac > 0.05 else None
    if 'polluted' in im.note: r, g, b = 40, 42, 45   # kênh đen giả lập; mô hình rác bỏ sót rác nhỏ trên nước đen (như ảnh thật) → 0%
    return {'dets': dets if frac > 0.05 else [], 'waterRgb': [round(r), round(g), round(b)], 'waterFrac': frac, 'captionWater': None if fast else frac > 0.05,
            'polClip': 0.9 if 'polluted' in im.note else 0.1, 'reflect': 0.5 if 'polluted' in im.note else None,
            'trashPct': tp, 'trashBoxes': [[0.3, 0.6, 0.55, 0.75]] if tp else ([] if tp is not None else None), 'w': im.size[0], 'h': im.size[1]}


# ---------------- mô hình thật ----------------
def load_models():
    import torch
    th = int(os.environ.get('THREADS', '0') or 0)
    if th: torch.set_num_threads(th)
    from transformers import AutoProcessor, AutoModelForCausalLM
    fid = os.environ.get('FLORENCE', 'microsoft/Florence-2-base')
    t = time.time()
    try:   # transformers ≥ 4.56 có sẵn Florence-2; bản cũ hơn dùng mã đi kèm mô hình
        from transformers import Florence2ForConditionalGeneration
        fid2 = os.environ.get('FLORENCE_NATIVE', 'florence-community/Florence-2-base')
        model = Florence2ForConditionalGeneration.from_pretrained(fid2, torch_dtype=torch.float32).eval()
        proc = AutoProcessor.from_pretrained(fid2)
    except Exception as e:
        log('Florence-2 bản tích hợp không dùng được (%s) – dùng mã đi kèm' % str(e)[:120])
        model = AutoModelForCausalLM.from_pretrained(fid, trust_remote_code=True, torch_dtype=torch.float32).eval()
        proc = AutoProcessor.from_pretrained(fid, trust_remote_code=True)
    STATE['florence'] = (model, proc); log('Florence-2 sẵn sàng (%.0f s)' % (time.time() - t))
    load_clipseg()
    load_trash()
    import open_clip
    t = time.time(); bid = os.environ.get('BIOCLIP', 'hf-hub:imageomics/bioclip-2')
    m, _, pre = open_clip.create_model_and_transforms(bid); tok = open_clip.get_tokenizer(bid); m.eval()
    STATE['bioclip'] = (m, pre, tok); log('BioCLIP sẵn sàng (%.0f s)' % (time.time() - t))
    load_protos()
    threading.Thread(target=load_taxa, daemon=True).start()   # lần đầu tính vector tên ~16.000 loài mất vài phút – không chặn dịch vụ

# ---------------- tầng 2: mọi loài cá (tools/lens_taxa.py → taxa/taxa.json) ----------------
# So ảnh với "vector tên" (tên phân loại đầy đủ + tên tiếng Anh) của mọi loài cá có ảnh xác nhận trên iNaturalist,
# cộng xác suất tiên nghiệm theo độ phổ biến (số quan sát, ưu tiên ở VN), gộp theo họ / chi. Dùng khi ảnh không thuộc 125 loài
# của app (quyết định ở src/lens.js theo open.inP, simMax, scene). Vector tên tính 1 lần, lưu đệm theo mã băm danh sách.
TAXA_DIR = os.environ.get('TAXA', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'taxa'))
TAXA_PROMPT = 'v1'
OPEN_PRIOR = float(os.environ.get('OPEN_PRIOR', '0.5'))     # trọng số log(số quan sát) – loài phổ biến dễ gặp hơn

def taxa_text(T, r):
    f = T['families'][r[2]]; o, c = T['orders'][f[1]]
    return 'a photo of Animalia Chordata %s %s %s %s%s.' % (c, o, f[0], r[0], (' with common name %s' % r[1]) if r[1] else '')

def load_taxa(td=None):
    import numpy as np, torch
    td = td or TAXA_DIR; fp = os.path.join(td, 'taxa.json')
    if not os.path.exists(fp) or not STATE.get('bioclip'): return
    try:
        raw = open(fp, 'rb').read(); T = json.loads(raw)
        key = hashlib.sha1(raw + (TAXA_PROMPT + os.environ.get('BIOCLIP', 'bioclip-2')).encode()).hexdigest()[:16]
        # bộ đệm NGOÀI repo (ai-update.sh rsync --delete thư mục repo): TAXA_CACHE, hoặc cạnh HF_HOME (/opt/connuoc/models/taxa-cache)
        cd = os.environ.get('TAXA_CACHE') or (os.path.join(os.path.dirname(os.environ['HF_HOME']), 'taxa-cache') if os.environ.get('HF_HOME') else os.path.expanduser('~/.cache/connuoc'))
        os.makedirs(cd, exist_ok=True); cache = os.path.join(cd, 'taxa_emb.%s.npy' % key)
        if os.path.exists(cache): E = np.load(cache)
        else:
            t = time.time(); m, _, tok = STATE['bioclip']; out = []; texts = [taxa_text(T, r) for r in T['species']]
            with torch.inference_mode():
                for i in range(0, len(texts), 128):
                    e = m.encode_text(tok(texts[i:i + 128])); out.append((e / e.norm(dim=-1, keepdim=True)).numpy().astype('float16'))
                    if i % 2560 == 0: log('vector tên loài cá: %d/%d' % (i, len(texts)))
            E = np.concatenate(out)
            for f in os.listdir(os.path.dirname(cache)):
                if f.startswith('taxa_emb.') and f.endswith('.npy'): os.remove(os.path.join(os.path.dirname(cache), f))
            np.save(cache, E); log('vector tên loài cá xong (%.0f s)' % (time.time() - t))
        sp = T['species']; obs = np.array([r[3] + 20 * r[4] for r in sp], 'float32')   # 1 quan sát ở VN ≈ 20 quan sát nơi khác
        nm = (STATE.get('protos') or {}).get('names') or {}
        pref = [x for v in nm.values() for x in v]
        inl = np.array([any(r[0] == x or r[0].startswith(x + ' ') or T['families'][r[2]][0] == x for x in pref) for r in sp])
        rf = os.path.join(td, 'router.json')
        STATE['taxa'] = {'E': torch.from_numpy(E.astype('float32')), 'T': T, 'prior': torch.from_numpy(np.log1p(obs)),
                         'fam': torch.tensor([r[2] for r in sp]), 'inl': torch.from_numpy(inl), 'router': json.load(open(rf)) if os.path.exists(rf) else None}
        log('tầng 2: %d loài cá, %d họ (%d loài thuộc danh sách app)' % (len(sp), len(T['families']), int(inl.sum())))
    except Exception as e: log('tầng 2 lỗi:', type(e).__name__, str(e)[:200])

def open_fish(ie, scale, f1=None):
    # → {sp:[[tên khoa học, tên tiếng Anh, họ, p]] (5), fam:[[họ, tên tiếng Anh, p]] (3), gen:[[chi, p]] (3), inP: tổng xác suất loài thuộc danh sách app,
    #    pOut: xác suất ảnh KHÔNG thuộc 125 loài (taxa/router.json), out: pOut ≥ ngưỡng}
    # f1: đặc trưng tầng 1 {simMax, knnMax, knnMargin, p1, headMax}
    import torch
    X = STATE.get('taxa')
    if not X: return None
    T = X['T']; pr = (scale * (ie @ X['E'].T)[0] + OPEN_PRIOR * X['prior']).softmax(-1)
    fp = torch.zeros(len(T['families'])).index_add_(0, X['fam'], pr)
    inP = float(pr[X['inl']].sum()); pOut = None; R = X.get('router')
    if R and f1:
        f = {**f1, 'inP': inP, 'openTop': float(pr.max()), 'openFamTop': float(fp.max()), 'logInP': math.log(inP + 1e-4)}
        z = R['b'] + sum(w * (f[n] - m) / sd for n, m, sd, w in zip(R['feat'], R['mu'], R['sd'], R['w']))
        pOut = 1 / (1 + math.exp(-z))
    gp = {}
    for v, i in zip(*[t.tolist() for t in pr.topk(200)]):
        g = T['species'][i][0].split(' ')[0]; gp[g] = gp.get(g, 0) + v
    top = pr.topk(5); tf = fp.topk(3)
    return {'sp': [[T['species'][i][0], T['species'][i][1], T['families'][T['species'][i][2]][0], round(v, 4)] for v, i in zip(top.values.tolist(), top.indices.tolist())],
            'fam': [[T['families'][i][0], T['families'][i][2], round(v, 4)] for v, i in zip(tf.values.tolist(), tf.indices.tolist())],
            'gen': [[g, round(v, 4)] for g, v in sorted(gp.items(), key=lambda x: -x[1])[:3]], 'inP': round(inP, 4),
            'pOut': None if pOut is None else round(pOut, 4), 'out': None if pOut is None else pOut >= R['th']}

COMMERCIAL_LIC = ('cc0', 'cc-by')
def commercial_mode():
    return os.environ.get('LENS_COMMERCIAL', '') not in ('', '0', 'false')

def load_protos(pd=None):
    # ảnh mẫu từng loài (tools/lens_protos.py) + lớp phân loại head.npz
    import torch
    pd = pd or os.environ.get('PROTOS', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'protos'))
    if os.path.exists(os.path.join(pd, 'protos.npy')):
        import numpy as np
        P = torch.from_numpy(np.load(os.path.join(pd, 'protos.npy')).astype('float32')); meta = json.load(open(os.path.join(pd, 'protos.json')))
        nm = json.load(open(os.path.join(pd, 'names.json')))
        com = commercial_mode()
        if com:   # bản thương mại: bỏ ảnh CC-BY-NC (cấm thương mại) – chỉ CC0 / CC-BY
            keep = [i for i, x in enumerate(meta) if x.get('license') in COMMERCIAL_LIC]
            P = P[keep]; meta = [meta[i] for i in keep]
        keys = sorted(set(nm) | {x['key'] for x in meta}); idx = {k: [i for i, x in enumerate(meta) if x['key'] == k] for k in keys}
        STATE['protos'] = {'P': P, 'keys': keys, 'idx': idx, 'names': nm, 'commercial': com}
        log('ảnh mẫu: %d ảnh, %d loài%s' % (len(meta), len(keys), ' (THƯƠNG MẠI: chỉ CC0/CC-BY)' if com else ''))
        # lớp phân loại học từ ảnh NC cũng không dùng thương mại → bản thương mại chỉ nạp head_commercial.npz (không có thì chỉ kNN)
        hf = os.path.join(pd, 'head_commercial.npz' if com else 'head.npz')
        if os.path.exists(hf):
            h = np.load(hf); STATE['protos']['head'] = (torch.from_numpy(h['W'].astype('float32')), torch.from_numpy(h['b'].astype('float32')), [str(x) for x in h['keys']])
            log('lớp phân loại: %d loài' % len(h['keys']))

def load_clipseg():
    from transformers import CLIPSegProcessor, CLIPSegForImageSegmentation
    t = time.time(); cid = os.environ.get('CLIPSEG', 'CIDAS/clipseg-rd64-refined')
    STATE['clipseg'] = (CLIPSegForImageSegmentation.from_pretrained(cid).eval(), CLIPSegProcessor.from_pretrained(cid))
    log('CLIPSeg sẵn sàng (%.0f s)' % (time.time() - t))

def load_trash():
    # mô hình tách rác nổi (tệp trong repo, không cần mạng); thiếu tệp → bỏ qua, /spot không trả % rác
    if not os.path.exists(os.path.join(TRASH_DIR, 'config.json')): log('chưa có mô hình tách rác (%s)' % TRASH_DIR); return
    import torch
    from transformers import SegformerForSemanticSegmentation
    t = time.time(); m = SegformerForSemanticSegmentation.from_pretrained(TRASH_DIR, torch_dtype=torch.float32).eval()
    STATE['trash'] = m; log('Tách rác sẵn sàng (%.0f s)' % (time.time() - t))

def trash_prob(im):
    # xác suất "là rác" từng điểm ảnh (ảnh ≤ 1024 px như lúc huấn luyện)
    import torch, numpy as np
    m = STATE['trash']; im2 = im.copy(); im2.thumbnail((1024, 1024))
    a = (np.asarray(im2, dtype='float32') / 255 - np.array([0.485, 0.456, 0.406], 'float32')) / np.array([0.229, 0.224, 0.225], 'float32')
    with torch.inference_mode():
        lg = m(pixel_values=torch.from_numpy(a.transpose(2, 0, 1)[None].copy())).logits
        return torch.nn.functional.interpolate(lg, size=a.shape[:2], mode='bilinear', align_corners=False).softmax(1)[0, 1].numpy()

def florence(im, task, text=''):
    import torch
    model, proc = STATE['florence']
    prompt = task + text
    inp = proc(text=prompt, images=im, return_tensors='pt')
    with torch.inference_mode():
        ids = model.generate(input_ids=inp['input_ids'], pixel_values=inp['pixel_values'], max_new_tokens=int(os.environ.get('MAX_TOKENS', '256')), num_beams=1, do_sample=False)
    out = proc.batch_decode(ids, skip_special_tokens=False)[0]
    return proc.post_process_generation(out, task=task, image_size=im.size).get(task, {})

def ground(im, phrases):
    # 1 lượt dò nhiều cụm từ: "<CAPTION_TO_PHRASE_GROUNDING>water hyacinth. fallen tree. …"
    r = florence(im, '<CAPTION_TO_PHRASE_GROUNDING>', '. '.join(phrases) + '.')
    out = []
    for b, lab in zip(r.get('bboxes', []), r.get('labels', [])):
        lab = (lab or '').strip().lower()
        hit = next((p for p in phrases if p.lower() in lab or lab in p.lower()), None) if lab else None
        if hit: out.append((hit, b))
    return out

def seg_probs(im, texts, want_emb=False):
    # xác suất từng điểm ảnh theo từng cụm từ (CLIPSeg, lưới 352×352 → phóng về cỡ ảnh), 1 lượt cho cả danh sách
    import torch
    from PIL import Image
    # lõi CLIP chạy 1 LẦN cho ảnh, chỉ phần giải mã nhẹ chạy theo từng cụm từ (bản cũ chạy lại cả lõi cho mỗi cụm từ:
    # "water" + "sky" 0,75 s → 0,37 s / ảnh x86, kết quả giống hệt – test l12)
    model, proc = STATE['clipseg']; texts = list(texts); key = tuple(texts)
    cc = STATE.setdefault('seg_conds', {})
    with torch.inference_mode():
        if key not in cc:
            t = proc(text=texts, padding=True, return_tensors='pt')
            cc[key] = model.get_conditional_embeddings(batch_size=len(texts), input_ids=t['input_ids'], attention_mask=t['attention_mask'])
        px = proc(images=[im], return_tensors='pt')['pixel_values']
        vo = model.clip.vision_model(pixel_values=px, output_hidden_states=True); hs = vo.hidden_states
        acts = [hs[i + 1].expand(len(texts), -1, -1) for i in model.extract_layers]
        lg = model.decoder(acts, cc[key]).logits
        emb = model.clip.visual_projection(vo.pooler_output)[0] if want_emb else None
    pr = torch.sigmoid(lg.reshape(-1, *lg.shape[-2:])).numpy()
    out = [Image.fromarray((p * 255).astype('uint8')).resize(im.size, Image.BILINEAR) for p in pr]
    return (out, emb) if want_emb else out

# ---- điểm ô nhiễm CLIP (zero-shot, gần như miễn phí: dùng lại vector ảnh của lượt CLIPSeg) – lớp dự phòng khi Qwen bận / lỗi ----
# Câu "ô nhiễm" vs câu "bình thường" (gồm cả nước phù sa, ao xanh, kênh có lục bình – không được tính là ô nhiễm).
# Đo 24/11/2026 (322 ảnh sông/kênh ATLANTIS + 2 ảnh kênh đen người dùng): bộ câu cũ (chỉ "sông sạch / phù sa / ao") gọi 60% ảnh kênh đô thị
# SẠCH là ô nhiễm (≥ 0,75) → thêm câu "kênh sạch trong phố, có thuyền, nhà" vào phía bình thường; ngưỡng LENS_POL_CLIP trong src/lens.js.
POL_TEXT = (['a photo of a polluted canal with black water, floating garbage and sludge',
             'a photo of dirty sewage water full of plastic trash',
             'a photo of a filthy creek with trash floating on dark water'],
            ['a photo of a clean canal in a city', 'a photo of a clean river', 'a photo of a calm river with reflections of trees',
             'a photo of a muddy brown river', 'a photo of a canal with boats and buildings', 'a photo of a stream in a forest',
             'a photo of a pond with plants'])
def pol_clip(emb):
    import torch
    model, proc = STATE['clipseg']
    if 'pol_txt' not in STATE:
        with torch.inference_mode():
            t = proc.tokenizer(POL_TEXT[0] + POL_TEXT[1], padding=True, return_tensors='pt')
            f = model.clip.get_text_features(**t)
            if not torch.is_tensor(f): f = f.pooler_output      # transformers ≥ 5 trả đối tượng (pooler_output đã qua text_projection)
            STATE['pol_txt'] = f / f.norm(dim=-1, keepdim=True)
    with torch.inference_mode():
        e = emb / emb.norm(); pr = (100 * STATE['pol_txt'] @ e).softmax(0)
    return round(float(pr[:len(POL_TEXT[0])].sum()), 3)

def water_prob(im):
    # xác suất "là nước" từng điểm ảnh
    return seg_probs(im, ['water'])[0]

def water_mask(im):
    # vùng mặt nước: CLIPSeg "water" ≥ WATER_TH (0,4) → mặt nạ 0/255
    th = int(WATER_TH * 255)
    return water_prob(im).point(lambda v: 255 if v >= th else 0)

def water_sky(im, want_emb=False):
    # mặt nước + vùng trời (để so độ sáng / màu ánh phản chiếu với trời thật) trong 1 lượt CLIPSeg (+ vector ảnh CLIP nếu cần)
    th = int(WATER_TH * 255)
    (pw, ps), emb = seg_probs(im, ['water', 'sky'], True) if want_emb else (seg_probs(im, ['water', 'sky']), None)
    m = (pw.point(lambda v: 255 if v >= th else 0), ps.point(lambda v: 255 if v >= 128 else 0))
    return m + (emb,) if want_emb else m

def box_touch(mask, b, pad=0.15):
    # tỉ lệ khung (nới rộng 15%) chồng lên mặt nước
    w, h = mask.size; x0, y0, x1, y1 = b; bw, bh = x1 - x0, y1 - y0
    X0, Y0, X1, Y1 = max(0, int(x0 - bw * pad)), max(0, int(y0 - bh * pad)), min(w, int(x1 + bw * pad)), min(h, int(y1 + bh * pad))
    if X1 <= X0 or Y1 <= Y0: return 0.0
    c = mask.crop((X0, Y0, X1, Y1)).resize((24, 24)); px = list(c.getdata())
    return round(sum(1 for v in px if v > 127) / len(px), 3)

def caption(im):
    return florence(im, '<MORE_DETAILED_CAPTION>') or ''

def real_spot(im, queries, fast=False):
    # 1) câu mô tả ảnh → chỉ dò vật thể có nhắc tới (tránh "thấy" vật không có); 2) dò khung; 3) tách mặt nước
    # fast: bỏ bước 1–2 (Florence-2) – chỗ câu do /judge khoanh
    cap = '' if fast else caption(im); cap = cap if isinstance(cap, str) else ''
    low = cap.lower()
    sel = [q for q in queries if q['q'].lower() in low or any(w in low for w in q.get('syn') or [])]
    ph = [q['q'] for q in sel]; kq = {q['q']: q['k'] for q in sel}
    dets = []
    if ph:
        for hit, b in ground(im, ph):
            dets.append({'k': kq[hit], 'box': norm_box(b, *im.size), 'p': 0.7, '_b': b})
    mask, skym, emb = water_sky(im, True)
    pc = pol_clip(emb)
    sm = mask.resize((64, 64)); mp = list(sm.getdata()); frac = sum(1 for v in mp if v > 127) / len(mp)
    rgb = None; reflect = None
    if frac > 0.01:
        # màu nước: chỉ lấy nửa dưới vùng nước (sát bờ, ít phản chiếu trời), bỏ điểm sáng (phản chiếu trời / mây);
        # lấy điểm tối thứ 35% theo độ sáng – mặt nước bẩn thường tối hơn ảnh phản chiếu trên nó
        ims = im.resize((64, 64)); P = list(ims.getdata())
        rows = [i // 64 for i, m in enumerate(mp) if m > 127]; cut = sorted(rows)[len(rows) // 2] if rows else 0
        px = [P[i] for i, m in enumerate(mp) if m > 127 and i // 64 >= cut] or [P[i] for i, m in enumerate(mp) if m > 127]
        lum = lambda c: 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
        # phản chiếu: so với nước sát bờ + vùng trời (reflect.py) – không dùng ngưỡng sáng tuyệt đối (nước phù sa vốn sáng)
        import numpy as np
        from reflect import reflect_score
        g = 128; reflect = reflect_score(np.array(im.resize((g, g))), np.array(mask.resize((g, g))) > 127,
                                         np.array(skym.resize((g, g))) > 127)['reflect']
        px.sort(key=lum); rgb = list(px[int(len(px) * 0.35)])
    for d in dets: d['water'] = box_touch(mask, d.pop('_b')) if frac > 0.01 else None
    tr = None
    if STATE.get('trash') is not None and frac > 0.03:
        import numpy as np
        from trash import trash_stats
        p = trash_prob(im); wm = np.array(mask.resize((p.shape[1], p.shape[0]))) > 127
        tr = trash_stats(p, wm, TRASH_TH)
    capw = any(w in low for w in ('water', 'pond', 'river', 'lake', 'canal', 'stream', 'creek', 'sea', 'swamp', 'marsh', 'puddle'))
    if fast: capw = None      # không có câu mô tả → lens.js chỉ dựa vào vùng nước tách được (+ /judge)
    return {'dets': dets, 'waterRgb': rgb, 'reflect': reflect, 'waterFrac': round(frac, 3), 'captionWater': capw, 'caption': cap[:400], 'polClip': pc,
            'trashPct': tr['pct'] if tr else None, 'trashBoxes': tr['boxes'] if tr else None, 'w': im.size[0], 'h': im.size[1]}

def text_emb(names):
    import torch
    key = hashlib.sha1('\n'.join(names).encode()).hexdigest()
    if key in STATE['text_cache']: return STATE['text_cache'][key]
    m, _, tok = STATE['bioclip']
    with torch.inference_mode():
        embs = []
        for i in range(0, len(names), 64):
            t = tok(['a photo of %s.' % n for n in names[i:i + 64]])
            e = m.encode_text(t); embs.append(e / e.norm(dim=-1, keepdim=True))
        E = torch.cat(embs)
    if len(STATE['text_cache']) > 8: STATE['text_cache'].clear()
    STATE['text_cache'][key] = E; return E

# Ảnh hồ cá cảnh / thuỷ sinh / dưới nước (không phải cá câu được): mô hình chỉ biết ~125 loài cá câu ở VN nên
# luôn ép vào loài gần nhất (24/11/2026: hồ thuỷ sinh nước mặn → "cá chép 52%"). Nhận theo câu mô tả Florence-2.
AQUA_WORDS = ('aquarium', 'fish tank', 'coral', 'reef', 'sea anemone', 'underwater', 'scuba', 'snorkel')
def fish_scene(low):
    return 'aquarium' if any(w in low for w in AQUA_WORDS) else None

def real_fish(im, names):
    import torch
    W, H = im.size
    low = (caption(im) or '').lower()
    REFW = {'soda can': ['can', 'soda', 'beer'], 'credit card': ['card'], 'lighter': ['lighter'], 'human hand': ['hand', 'holding', 'finger'], 'mobile phone': ['phone']}
    found = ground(im, ['fish'] + [r for r, ws in REFW.items() if any(w in low for w in ws)])
    fish = [b for p, b in found if p == 'fish']; refs = [(p, b) for p, b in found if p != 'fish']
    area = lambda b: (b[2] - b[0]) * (b[3] - b[1])
    fb = max(fish, key=area) if fish else None          # khung con cá: để ĐO CÁ; chỉ cắt ảnh khi FISH_CROP=1
    # Nhận diện loài trên ẢNH NGUYÊN KHUNG: cắt quanh khung Florence-2 (bản cũ) làm top-1 tụt 77,7% → 66,7%
    # (đo 23/11/2026, 354 ảnh kiểm tra; trộn nguyên khung + ảnh cắt 76,6% – cũng không hơn) – khung hay cắt mất vây / đuôi.
    crop = im
    if fb and FISH_CROP:
        x0, y0, x1, y1 = fb; px, py = (x1 - x0) * 0.08, (y1 - y0) * 0.08
        crop = im.crop((max(0, x0 - px), max(0, y0 - py), min(W, x1 + px), min(H, y1 + py)))
    m, pre, _ = STATE['bioclip']; sim_max = None; f1 = None
    with torch.inference_mode():
        ie = m.encode_image(pre(crop).unsqueeze(0)); ie = ie / ie.norm(dim=-1, keepdim=True)
        PR = STATE.get('protos')
        if PR:
            keys = PR['keys']; kn = [PR['names'][k][0] for k in keys]
            pr = fish_probs(ie, PR, (ie @ text_emb(kn).T)[0], m.logit_scale.exp())
            f1 = fish_feats(ie, PR, pr)
            top = pr.topk(min(8, len(keys)))
            cands = [{'name': kn[i], 'p': round(float(v), 4)} for v, i in zip(top.values.tolist(), top.indices.tolist())]
            sim_max = round(f1['simMax'], 4)   # độ giống ảnh mẫu gần nhất (thấp → ảnh không thuộc 125 loài)
        else:
            E = text_emb(names); logits = (m.logit_scale.exp() * ie @ E.T)[0]; pr = logits.softmax(-1)
            top = pr.topk(min(8, len(names)))
            cands = [{'name': names[i], 'p': round(float(v), 4)} for v, i in zip(top.values.tolist(), top.indices.tolist())]
        op = open_fish(ie, m.logit_scale.exp(), f1 if PR else None)
    rb = max(refs, key=lambda x: area(x[1]))[1] if refs else None
    return {'cands': cands, 'fishBox': norm_box(fb, W, H) if fb else None, 'refBox': norm_box(rb, W, H) if rb else None,
            'refKind': {'soda can': 'lon', 'credit card': 'the', 'lighter': 'batlua', 'human hand': 'tay', 'mobile phone': 'dien'}.get(max(refs, key=lambda x: area(x[1]))[0]) if refs else None,
            'scene': fish_scene(low), 'simMax': sim_max, 'open': op, 'caption': low[:300], 'w': W, 'h': H}

def fish_feats(ie, PR, pr):
    # đặc trưng tầng 1 cho bộ phân biệt trong/ngoài danh sách (giống hệt lúc học router.json)
    import torch
    sim = (ie @ PR['P'].T)[0]; keys = PR['keys']
    knn = torch.stack([sim[PR['idx'][k]].topk(min(3, len(PR['idx'][k]))).values.mean() if PR['idx'][k] else torch.tensor(0.) for k in keys])
    t2 = knn.topk(2).values; hm = 0.0
    if PR.get('head'): W, b, _ = PR['head']; hm = float((ie @ W.T + b)[0].softmax(-1).max())
    return {'simMax': float(sim.max()), 'knnMax': float(t2[0]), 'knnMargin': float(t2[0] - t2[1]), 'p1': float(pr.max()), 'headMax': hm}

def fish_probs(ie, PR, ts, scale):
    # xác suất từng loài (theo PR['keys']) cho 1 ảnh (ie: 1×D đã chuẩn hoá):
    #  • kNN: trung bình 3 ảnh mẫu giống nhất của loài (loài chưa có ảnh mẫu → điểm so với tên khoa học ts, thang thấp hơn)
    #  • lớp phân loại (head.npz, hồi quy logistic học trên ảnh mẫu) – có thì trộn ½ kNN + ½ lớp phân loại; không có → kNN + FISH_TEXT_W điểm tên
    # Đo 23/11/2026 (354 ảnh kiểm tra, người chụp khác ảnh mẫu, chấm qua lensFishResult): 1.550 ảnh mẫu kNN top-1 68,6% / top-3 81,6%
    #  → 4.562 ảnh mẫu kNN 76,0% / 89,5% → + lớp phân loại ½–½ 78,5% / 92,7%; cá nóc 6/6. (Trộn 25% điểm tên – bản cũ – làm tụt.)
    import torch
    sim = (ie @ PR['P'].T)[0]; keys = PR['keys']
    sc = torch.stack([sim[PR['idx'][k]].topk(min(3, len(PR['idx'][k]))).values.mean() if PR['idx'][k] else ts[j] for j, k in enumerate(keys)])
    if not PR.get('head'): sc = (1 - FISH_TEXT_W) * sc + FISH_TEXT_W * ts   # không có lớp phân loại: trộn điểm tên (bản main 23/11: 74,7% → 76,6%)
    pr = (scale * sc).softmax(-1)
    if PR.get('head'):
        W, b, hk = PR['head']; ph = (ie @ W.T + b)[0].softmax(-1); pos = {k: i for i, k in enumerate(keys)}
        pl = torch.zeros_like(pr); pl[[pos[k] for k in hk]] = ph
        pr = 0.5 * pr + 0.5 * pl
    return pr

# ---------------- GIÁM KHẢO Qwen3-VL (/judge) ----------------
# Mô hình CHỈ chấm (bảng kiểm dấu hiệu ô nhiễm, mức 0–4, chỗ câu có khung, 1 câu nhận xét) – lời khuyên tiếng Việt do src/lens.js ghép.
# Vì sao: trên CPU ARM mỗi token sinh ra ~0,1–0,2 s; nhận xét tự do 400 token ≈ 60 s, bảng chấm ~100 token ≈ 15 s.
# Lời nhắc cố định đứng TRƯỚC ảnh → llama.cpp giữ sẵn KV của phần này giữa các lượt (cache_prompt), chỉ phải đọc ảnh mới.
# Khoá dấu hiệu / chỗ câu phải khớp LENS_JUDGE_SIGNS, LENS_JUDGE_SPOTS trong src/lensdata.js (test l13).
JUDGE_SIGNS = ['black_water', 'sludge', 'trash_dense', 'trash_some', 'foam', 'oil', 'dead_fish', 'algae_bloom', 'outfall', 'bank_trash']
JUDGE_SPOTS = ['luc_binh', 'beo', 'co_bo', 'cay_nga', 'goc_cay', 're_ban', 'cay_ven', 'tru_cau', 'ben', 'ke_da', 'da', 'be_ca', 'thuyen', 'cong']
JUDGE_COLORS = ['black', 'dark_grey', 'grey', 'brown', 'green', 'clear', 'unsure']
JUDGE_SCHEMA = {'type': 'object', 'additionalProperties': False, 'required': ['color', 'signs', 'level', 'spots', 'note'], 'properties': {
    'color': {'type': 'string', 'enum': JUDGE_COLORS},
    'signs': {'type': 'array', 'items': {'type': 'string', 'enum': JUDGE_SIGNS}, 'maxItems': 6},
    'level': {'type': 'integer', 'minimum': 0, 'maximum': 4},
    'spots': {'type': 'array', 'items': {'type': 'string', 'enum': JUDGE_SPOTS}, 'maxItems': 3},
    'note': {'type': 'string', 'maxLength': 200}}}
# khung chỗ câu: KHÔNG bắt Qwen khoanh (llama.cpp: Qwen-VL cần ≥ 1024 token ảnh mới khoanh đúng – đo 24/11/2026 với 280 token ảnh:
# khoanh bịa lục bình / bến không có trong ảnh, và mỗi khung tốn ~20 token sinh ≈ 4 s). Qwen chỉ nêu CÓ GÌ, CLIPSeg (đã nạp, ~0,1 s/cụm từ)
# tìm VÙNG của vật đó trên ảnh.
JUDGE_SPOT_Q = {'luc_binh': 'water hyacinth', 'beo': 'floating aquatic plants', 'co_bo': 'reeds and grass at the water edge', 'cay_nga': 'fallen tree in the water',
                'goc_cay': 'tree stump in the water', 're_ban': 'mangrove roots', 'cay_ven': 'tree branches overhanging the water', 'tru_cau': 'bridge pillar',
                'ben': 'wooden pier', 'ke_da': 'stone embankment', 'da': 'rocks', 'be_ca': 'fish cage', 'thuyen': 'boat', 'cong': 'drain pipe outlet'}
JUDGE_SYS = (
    'You are an expert water-quality inspector and veteran angler in Vietnam. You judge photos of canals, rivers and ponds. '
    'Answer ONLY with the JSON schema. Be honest and specific; never say water is clean when you see dirt.\n'
    'color = real water colour NEAR THE BANK (ignore mirror reflections of sky and trees): black, dark_grey, grey, brown (silty), green, clear, or unsure.\n'
    'signs = visible pollution evidence (list every one you see):\n'
    ' black_water: water itself is black or dark grey and opaque (typical of sewage, anoxic, smelly canals)\n'
    ' sludge: grey/black sludge, scum or organic mud floating or forming mats/slicks on the surface or at the edge\n'
    ' trash_dense: many pieces of plastic, styrofoam, bags or bottles spread across the water\n'
    ' trash_some: only a few pieces of trash\n'
    ' foam: white or grey foam / bubbles patches\n'
    ' oil: oily rainbow sheen\n'
    ' dead_fish: clearly recognizable dead fish (fish shape, silver belly up). White styrofoam or plastic bits are trash, NOT fish\n'
    ' algae_bloom: bright green paint-like algae water\n'
    ' outfall: drain pipe, culvert or sewer outlet discharging into the water\n'
    ' bank_trash: garbage dumped on the bank\n'
    'level = overall pollution severity: 0 no visible sign (natural water, even if silty brown or green with plants); '
    '1 slight (a little trash); 2 moderate (clearly dirty, some trash or murky grey water); '
    '3 heavy (black/dark grey water OR lots of trash OR sludge); 4 severe (black water together with sludge/scum and lots of trash - an open sewer that surely stinks).\n'
    'spots = up to 3 fishing structures that are CLEARLY visible AND touch the water (do not guess; empty list if none): '
    'luc_binh water hyacinth; beo floating plants/weeds; co_bo reeds or grass at the bank; cay_nga fallen tree in water; goc_cay stump/post in water; '
    're_ban mangrove roots; cay_ven tree branches overhanging water; tru_cau bridge pillar; ben pier/dock; ke_da rock or concrete embankment; '
    'da big rocks; be_ca fish cage/raft; thuyen moored boat; cong drain outlet.\n'
    'note = ONE natural, fluent sentence IN VIETNAMESE (max 25 words, not a list of words) describing THIS photo: water colour near the bank, '
    'what floats on it, where (left/right/middle) and how much. No advice, no fish species.')

def judge_fix(out):
    # làm sạch kết quả mô hình: khoá lạ bỏ đi, khung sai bỏ đi, trash_dense và trash_some không cùng lúc
    sg = [x for x in dict.fromkeys(out.get('signs') or []) if x in JUDGE_SIGNS]
    if 'trash_dense' in sg and 'trash_some' in sg: sg.remove('trash_some')
    sp = [{'k': k} for k in dict.fromkeys(out.get('spots') or []) if k in JUDGE_SPOTS][:3]
    lv = out.get('level'); lv = max(0, min(4, int(lv))) if isinstance(lv, (int, float)) else None
    c = out.get('color') if out.get('color') in JUDGE_COLORS else 'unsure'
    return {'color': c, 'signs': sg, 'level': lv, 'spots': sp, 'note': str(out.get('note') or '')[:240]}

def real_judge(im):
    import urllib.request
    b = io.BytesIO(); im2 = im.copy(); im2.thumbnail((int(os.environ.get('JUDGE_PX', '672')),) * 2); im2.save(b, 'JPEG', quality=85)
    body = {'messages': [{'role': 'system', 'content': JUDGE_SYS},
                         {'role': 'user', 'content': [{'type': 'image_url', 'image_url': {'url': 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()}},
                                                      {'type': 'text', 'text': 'Judge this photo.'}]}],
            'temperature': 0, 'max_tokens': int(os.environ.get('JUDGE_TOKENS', '260')), 'cache_prompt': True,
            'response_format': {'type': 'json_schema', 'json_schema': {'name': 'judge', 'schema': JUDGE_SCHEMA}}}
    rq = urllib.request.Request(VLM_URL + '/v1/chat/completions', data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    t = time.time()
    with urllib.request.urlopen(rq, timeout=420) as r: j = json.loads(r.read())
    out = judge_fix(json.loads(j['choices'][0]['message']['content']))
    u = j.get('usage') or {}; out['vlm'] = {'s': round(time.time() - t, 1), 'in': u.get('prompt_tokens'), 'out': u.get('completion_tokens')}
    # chỗ câu: CLIPSeg tìm vùng từng vật Qwen nêu (cùng 1 lượt lõi CLIP với "water") → khung + tỉ lệ chạm mặt nước như /spot
    if out['spots'] and STATE.get('clipseg'):
        with LOCK: locate_spots(im, out['spots'])
    out['spots'] = [z for z in out['spots'] if z.get('box')]
    return out

def locate_spots(im, spots):
    import numpy as np
    ph = [JUDGE_SPOT_Q[z['k']] for z in spots]
    ms = seg_probs(im, ['water'] + ph); th = int(WATER_TH * 255)
    mask = ms[0].point(lambda v: 255 if v >= th else 0); W, H = im.size
    for z, m in zip(spots, ms[1:]):
        a = np.asarray(m.resize((96, 96)), dtype='float32') / 255
        if a.max() < 0.25: continue                       # CLIPSeg không thấy vật này → bỏ (Qwen có thể nhầm)
        ys, xs = np.nonzero(a >= max(0.25, 0.7 * a.max()))  # lõi vùng chắc nhất (ngưỡng thấp → khung phủ gần cả ảnh vì ánh phản chiếu)
        x0, x1 = np.percentile(xs, [10, 90]) / 96; y0, y1 = np.percentile(ys, [10, 90]) / 96
        x1, y1 = max(x1, x0 + 0.03), max(y1, y0 + 0.03)
        z['box'] = [round(float(v), 3) for v in (x0, y0, min(1, x1), min(1, y1))]
        z['water'] = box_touch(mask, (z['box'][0] * W, z['box'][1] * H, z['box'][2] * W, z['box'][3] * H))

def fake_judge(im):
    time.sleep(float(os.environ.get('FAKE_DEEP_S', '0.3')))
    n = im.note
    if 'polluted' in n:   # ảnh "kênh đen" giả lập (giống ảnh người dùng 24/11/2026: nước đen, váng bùn, rác xốp)
        return {'color': 'black', 'signs': ['black_water', 'sludge', 'trash_dense', 'bank_trash'], 'level': 4,
                'spots': [{'k': 'cay_ven', 'box': [0.45, 0.35, 0.95, 0.6], 'water': 0.6}],
                'note': 'Nước sát bờ đen kịt, váng bùn xám nổi thành mảng bên trái, rác xốp và nhựa rải khắp mặt kênh.'}
    if 'nojudge' in n: raise RuntimeError('giám khảo giả lập lỗi')
    return {'color': 'brown', 'signs': [], 'level': 0,
            'spots': [{'k': 'luc_binh', 'box': [0.0, 0.45, 0.4, 0.62], 'water': 0.8}, {'k': 'cay_nga', 'box': [0.68, 0.3, 0.98, 0.62], 'water': 0.5},
                      {'k': 'cong', 'box': [0.43, 0.8, 0.5, 0.88], 'water': 0.3}],
            'note': 'Đoạn kênh nước đục phù sa, chảy chậm; thảm lục bình bên trái tạo bóng mát.'}

JUDGE_SIGN_VI = {'black_water': 'nước đen', 'sludge': 'váng bùn nổi', 'trash_dense': 'nhiều rác nổi', 'trash_some': 'có rác nổi', 'foam': 'bọt bẩn',
                 'oil': 'váng dầu', 'dead_fish': 'cá chết', 'algae_bloom': 'tảo nở hoa', 'outfall': 'cống xả', 'bank_trash': 'rác trên bờ'}
def judge_as_deep(j):
    # app cũ (chỉ hiểu dạng "phân tích sâu") – đổi bảng chấm sang {text, extra, risks, fish}
    return {'text': j.get('note') or '', 'extra': [], 'risks': [JUDGE_SIGN_VI[x] for x in j.get('signs') or []][:3], 'fish': []}

# ---------------- HTTP ----------------
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass        # không ghi log yêu cầu (không lưu gì về người dùng)
    def send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode(); self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path == '/health':
            return self.send(200, {'ok': FAKE or STATE['loaded'], 'mode': 'fake' if FAKE else 'real', 'err': STATE['err'], 'busy': LOCK.locked()})
        self.send(404, {'error': 'không có'})
    def do_POST(self):
        if TOKEN and self.headers.get('X-Vision-Token') != TOKEN: return self.send(403, {'error': 'sai token'})
        n = int(self.headers.get('Content-Length') or 0)
        if n > 2_000_000: return self.send(413, {'error': 'quá lớn'})
        try: q = json.loads(self.rfile.read(n) or b'{}')
        except Exception: return self.send(400, {'error': 'JSON lỗi'})
        if not FAKE and not STATE['loaded']: return self.send(503, {'error': 'mô hình đang nạp' if not STATE['err'] else 'mô hình lỗi: ' + STATE['err']})
        t = time.time()
        try:
            im = fake_decode(q.get('img') or '') if FAKE else decode(q.get('img') or '')
            if self.path == '/fish':
                names = [str(x)[:80] for x in (q.get('names') or [])][:1500]
                if not names: return self.send(400, {'error': 'thiếu danh sách loài'})
                with LOCK: r = fake_fish(im, names) if FAKE else real_fish(im, names)
            elif self.path == '/spot':
                qs = [{'k': str(x.get('k'))[:30], 'q': str(x.get('q'))[:60], 'syn': [str(w)[:30].lower() for w in (x.get('syn') or [])][:15]} for x in (q.get('queries') or [])][:40]
                fast = q.get('fast') is True
                with LOCK: r = fake_spot(im, qs, fast) if FAKE else real_spot(im, qs, fast)
            elif self.path in ('/judge', '/deep'):
                # llama.cpp tự xếp hàng; không giữ LOCK để /fish, /spot không phải chờ
                r = fake_judge(im) if FAKE else real_judge(im)
                if self.path == '/deep': r = judge_as_deep(r)
            else: return self.send(404, {'error': 'không có'})
            r['ms'] = int((time.time() - t) * 1000); self.send(200, r)
        except ValueError as e: self.send(400, {'error': str(e)})
        except Exception as e:
            log('lỗi', self.path, type(e).__name__, str(e)[:200]); self.send(500, {'error': 'lỗi xử lý ảnh'})

def main():
    if HOST not in ('127.0.0.1', 'localhost') and not TOKEN: sys.exit('Nghe ngoài 127.0.0.1 thì phải đặt VISION_TOKEN')
    if not FAKE:
        def ld():
            try: load_models(); STATE['loaded'] = True
            except Exception as e: STATE['err'] = str(e)[:300]; log('nạp mô hình lỗi:', e)
        threading.Thread(target=ld, daemon=True).start()
    srv = ThreadingHTTPServer((HOST, PORT), H); log('dịch vụ AI Con Nước: http://%s:%d (%s)' % (HOST, PORT, 'giả lập' if FAKE else 'mô hình thật'))
    srv.serve_forever()

if __name__ == '__main__': main()
