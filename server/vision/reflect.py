# Ống kính – ƯỚC LƯỢNG PHẢN CHIẾU MẶT NƯỚC (hàm thuần, chỉ cần numpy; dùng trong service.real_spot, test ở tests/l9).
#
# Bản cũ: điểm nước sáng > 150 (hoặc xanh trời > 110) = phản chiếu → nước phù sa / xám đục vốn SÁNG bị đếm là ánh trời
# (ảnh Banjarmasin chụp chếch xuống, không thấy trời: reflect 0,75 → app báo "khó đoán" dù màu nước rõ).
#
# Bản mới phân biệt:
#   • ánh trời / mây: sáng hơn hẳn phần nước SÁT BỜ (nửa dưới vùng nước, ít phản chiếu nhất), sắc độ thấp hoặc ánh xanh,
#     hay giống màu vùng trời trong ảnh (nếu thấy trời) – thường ở phía xa, có vệt lấp lánh;
#   • nước đục sáng đồng đều: nâu vàng / xám, độ lệch sáng nhỏ → gần như không điểm nào "sáng hơn hẳn" trung vị.
# Một điểm nước được tính là phản chiếu khi thoả MỘT trong:
#   1) lấp lánh: rất sáng (L ≥ 235) – ánh mặt trời / trời loá;
#   2) sáng hơn hẳn nước sát bờ: L ≥ Lgần + Δ (Δ = max(28, 3·độ lệch sáng vùng gần)) và không mang màu nâu vàng đậm
#      (độ bão hoà < 0,30 hoặc ánh xanh);
#   3) giống trời: ảnh thấy trời (≥ 3% điểm ảnh, nằm trên mép nước, chạm mép trên ảnh), điểm nước có sắc độ gần màu trời
#      và 0,65·Ltrời ≤ L ≤ 1,1·Ltrời – bắt cả mặt hồ phẳng phản chiếu trời ĐỀU (trường hợp 2 bỏ sót vì nước gần cũng sáng);
#   4) ánh xanh trời: b > r + 25, b ≥ g, L > 110 (nước bùn / phù sa không bao giờ xanh dương) – giữ từ bản cũ;
#   5) ảnh ngược (_mirror): điểm nước giống điểm bờ / trời đối xứng qua mép nước – bóng cây, núi, mây trên mặt nước phẳng.
import numpy as np

def _lum(a):
    return 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]

def _sat(a):
    mx = a.max(-1); mn = a.min(-1)
    return np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0.0)

def _chroma(a):
    s = a.sum(-1, keepdims=True)
    return a / np.maximum(s, 1)

def _mirror(a, L, w):
    # ảnh ngược: điểm nước ở hàng t+k giống điểm BỜ / TRỜI ở hàng t−1−k (t = mép trên vùng nước từng cột) – mặt nước phẳng
    # soi bóng trời, cây, núi. Mép nước tách bằng CLIPSeg lệch vài hàng → thử trục gương lệch −6…+6 hàng, lấy trục khớp nhất.
    # Ảnh chụp chếch xuống (nước phủ tới mép trên ảnh) không có gì phía trên → không tính.
    H, Wd = w.shape; C = _chroma(a)
    has = w.any(0); t = np.where(has, w.argmax(0), H)                     # mép trên vùng nước từng cột
    K = np.arange(1, H)[:, None]; X = np.broadcast_to(np.arange(Wd), (H - 1, Wd))
    tg = t[None, :] + K - 1                                                # hàng nước t, t+1, …
    best, bm = -1, np.zeros_like(w)
    for sft in range(-6, 7):
        src = t[None, :] - K + sft
        ok = has[None, :] & (tg < H) & (src >= 0) & (src < H) & (t[None, :] >= 3)
        tgc, srcc = np.clip(tg, 0, H - 1), np.clip(src, 0, H - 1)
        ok &= w[tgc, X] & ~w[srcc, X]
        Lt, Ls = L[tgc, X], L[srcc, X]
        # bóng phản chiếu tối hơn vật thật (mặt nước hắt 20–90% tuỳ góc) nhưng giữ sắc độ
        m = ok & (Lt <= Ls * 1.08 + 6) & (Lt >= Ls * 0.45 - 6) & (np.abs(C[tgc, X] - C[srcc, X]).sum(-1) < 0.04)
        n = int(m.sum())
        if n > best:
            best = n; bm = np.zeros_like(w); bm[tgc[m], X[m]] = True
    return bm

def reflect_score(rgb, water, sky=None):
    """rgb: H×W×3 (0–255), water: H×W bool (mặt nước), sky: H×W bool hoặc None (vùng trời).
    Trả {'reflect': tỉ lệ điểm nước là phản chiếu (0–1) hoặc None, 'parts': {...} để soi lỗi}."""
    a = np.asarray(rgb, dtype=np.float64)[..., :3]; w = np.asarray(water, dtype=bool)
    n = int(w.sum())
    if n == 0: return {'reflect': None, 'parts': {}}
    L = _lum(a); S = _sat(a)
    # nước sát bờ = nửa dưới vùng nước (theo hàng) – làm mốc "màu thật" của nước
    rows = np.nonzero(w)[0]; cut = np.median(rows)
    near = w & (np.arange(w.shape[0])[:, None] >= cut)
    if near.sum() < 8: near = w
    Ln = float(np.median(L[near])); mad = float(np.median(np.abs(L[near] - Ln))) * 1.4826
    delta = max(28.0, 3.0 * mad)
    blue = (a[..., 2] > a[..., 0] + 25) & (a[..., 2] >= a[..., 1])
    glint = L >= 235
    brighter = (L >= Ln + delta) & ((S < 0.30) | blue)
    skyblue = blue & (L > 110)
    mirror = _mirror(a, L, w)
    skylike = np.zeros_like(w); Ls = None
    if sky is not None:
        # chỉ tin vùng "trời" nằm TRÊN mép nước từng cột và có điểm chạm mép trên ảnh (CLIPSeg hay gọi nhầm
        # mảng nước nhạt màu là "sky" – vd. ảnh Banjarmasin FOTO_0073, FOTO_0031)
        has = w.any(0); t = np.where(has, w.argmax(0), w.shape[0])
        s = np.asarray(sky, dtype=bool) & ~w & (np.arange(w.shape[0])[:, None] < t[None, :])
        if s.sum() >= 0.03 * s.size and s[:max(1, w.shape[0] // 20)].mean() >= 0.2:
            Ls = float(np.median(L[s])); cs = np.median(_chroma(a)[s], axis=0)
            d = np.abs(_chroma(a) - cs).sum(-1)
            skylike = (d < 0.05) & (L >= 0.65 * Ls) & (L <= 1.1 * Ls + 10)   # bóng trời không sáng hơn trời
    hit = w & (glint | brighter | skyblue | skylike | mirror)
    f = lambda m: round(float((w & m).sum()) / n, 3)
    return {'reflect': round(float(hit.sum()) / n, 3),
            'parts': {'glint': f(glint), 'brighter': f(brighter), 'skyblue': f(skyblue), 'skylike': f(skylike), 'mirror': f(mirror),
                      'Lnear': round(Ln, 1), 'spread': round(mad, 1), 'Lsky': None if Ls is None else round(Ls, 1)}}

def reflect_old(rgb, water):
    # công thức cũ (ngưỡng tuyệt đối) – chỉ để so sánh khi kiểm định
    a = np.asarray(rgb, dtype=np.float64)[..., :3]; w = np.asarray(water, dtype=bool); n = int(w.sum())
    if n == 0: return None
    L = _lum(a); hit = (L > 150) | ((a[..., 2] > a[..., 0] + 25) & (L > 110))
    return round(float((w & hit).sum()) / n, 3)
