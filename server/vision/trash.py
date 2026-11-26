# Ống kính – RÁC NỔI: từ bản đồ xác suất rác (mô hình tách rác) + mặt nạ mặt nước → % rác trên mặt nước + khung các mảng rác.
# Hàm thuần, chỉ cần numpy (dùng trong service.real_spot, test ở tests/l11).
#
# Chỉ đếm rác NẰM TRÊN MẶT NƯỚC: vùng nước (CLIPSeg) được "lấp lỗ" và nới ra một chút vì rác che mặt nước nên mô hình
# nước hay khoét lỗ đúng chỗ có rác; rác trên bờ (ngoài vùng nước nới) không tính – rác bờ không làm nước ô nhiễm.
# % rác = điểm ảnh rác trong vùng nước / (điểm ảnh nước ∪ rác trong vùng nước) – tỉ lệ MẶT NƯỚC NHÌN THẤY TRONG ẢNH
# (chưa hiệu chỉnh phối cảnh: rác ở xa trông nhỏ hơn thật).
# Mảng rác nhỏ hơn MIN_BLOB điểm (trên lưới G×G) bị bỏ – lấp lánh / bọt li ti hay bị mô hình gọi nhầm.
import numpy as np

G = 96            # lưới tính toán (đủ mịn cho chai, túi ở ảnh 1024 px; nhanh)
MIN_BLOB = 2      # điểm lưới tối thiểu của một mảng rác

def _resize_bool(m, g):
    # thu nhỏ mặt nạ về g×g theo tỉ lệ phủ của từng ô (≥ 50% → True)
    H, W = m.shape
    ys = (np.arange(g + 1) * H / g).astype(int); xs = (np.arange(g + 1) * W / g).astype(int)
    out = np.zeros((g, g), bool)
    for i in range(g):
        for j in range(g):
            c = m[ys[i]:max(ys[i] + 1, ys[i + 1]), xs[j]:max(xs[j] + 1, xs[j + 1])]
            out[i, j] = c.mean() >= 0.5
    return out

def _resize_prob(p, g):
    # thu nhỏ xác suất về g×g – lấy GIÁ TRỊ LỚN NHẤT mỗi ô (giữ vật nhỏ như vỏ chai)
    H, W = p.shape
    ys = (np.arange(g + 1) * H / g).astype(int); xs = (np.arange(g + 1) * W / g).astype(int)
    out = np.zeros((g, g), float)
    for i in range(g):
        for j in range(g):
            out[i, j] = p[ys[i]:max(ys[i] + 1, ys[i + 1]), xs[j]:max(xs[j] + 1, xs[j + 1])].max()
    return out

def _dilate(m, n):
    for _ in range(n):
        d = m.copy()
        d[1:] |= m[:-1]; d[:-1] |= m[1:]; d[:, 1:] |= m[:, :-1]; d[:, :-1] |= m[:, 1:]
        m = d
    return m

def _erode(m, n):
    return ~_dilate(~m, n)

def _blobs(m):
    # các mảng liền nhau (4 hướng) → [(số điểm, y0, x0, y1, x1)]
    H, W = m.shape; seen = np.zeros_like(m); out = []
    for y in range(H):
        for x in range(W):
            if m[y, x] and not seen[y, x]:
                st = [(y, x)]; seen[y, x] = True; n = 0; y0 = y1 = y; x0 = x1 = x
                while st:
                    a, b = st.pop(); n += 1; y0 = min(y0, a); y1 = max(y1, a); x0 = min(x0, b); x1 = max(x1, b)
                    for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
                        if 0 <= c < H and 0 <= d < W and m[c, d] and not seen[c, d]: seen[c, d] = True; st.append((c, d))
                out.append((n, y0, x0, y1 + 1, x1 + 1))
    return out

def _fill_holes(m):
    # lấp mọi lỗ nằm kín trong vùng: phần "không phải nước" KHÔNG nối được ra mép ảnh (loang từ mép) – mảng rác lớn giữa sông
    H, W = m.shape; reach = np.zeros_like(m); st = []
    for y in range(H):
        for x in (0, W - 1):
            if not m[y, x] and not reach[y, x]: reach[y, x] = True; st.append((y, x))
    for x in range(W):
        for y in (0, H - 1):
            if not m[y, x] and not reach[y, x]: reach[y, x] = True; st.append((y, x))
    while st:
        a, b = st.pop()
        for c, d in ((a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)):
            if 0 <= c < H and 0 <= d < W and not m[c, d] and not reach[c, d]: reach[c, d] = True; st.append((c, d))
    return m | ~reach

def water_zone(water):
    # vùng nước: đóng 4 ô (lỗ nhỏ, khe hẹp), lấp lỗ kín (mảng rác lớn) rồi nới 2 ô – rác che mặt nước làm mặt nạ nước thủng lỗ
    return _dilate(_fill_holes(_erode(_dilate(water, 4), 4)), 2)

def trash_stats(prob, water, th=0.5, g=G, min_blob=MIN_BLOB):
    """prob: xác suất rác H×W (0–1); water: mặt nạ nước H×W (bool). → {'pct', 'boxes', 'n'} hoặc None nếu gần như không có nước."""
    w = _resize_bool(np.asarray(water, bool), g)
    if w.mean() < 0.03: return None
    zone = water_zone(w)
    t = (_resize_prob(np.asarray(prob, float), g) >= th) & zone
    keep = np.zeros_like(t); boxes = []
    for n, y0, x0, y1, x1 in sorted(_blobs(t), reverse=True):
        if n < min_blob: continue
        keep[y0:y1, x0:x1] |= t[y0:y1, x0:x1]
        if len(boxes) < 12: boxes.append([round(x0 / g, 3), round(y0 / g, 3), round(x1 / g, 3), round(y1 / g, 3)])
    surf = (zone & (w | keep)).sum()
    pct = round(100.0 * keep.sum() / max(1, surf), 1)
    return {'pct': pct, 'boxes': boxes, 'n': len(boxes)}
