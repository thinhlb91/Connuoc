#!/usr/bin/env python3
"""Sinh data/congdong.json (đưa lên CSDL: node tools/db_sync.js push congdong) từ du_lieu_cau_ca.db (gói import dữ liệu câu cá cộng đồng).

Chạy: python3 tools/gen_congdong.py <đường dẫn du_lieu_cau_ca.db>
"""
import json, os, sqlite3, subprocess, sys, collections
from datetime import datetime

db = sys.argv[1] if len(sys.argv) > 1 else "du_lieu_cau_ca.db"
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "congdong.json")
os.makedirs(os.path.dirname(out), exist_ok=True)
c = sqlite3.connect(db)

sp_rows = c.execute("""SELECT ma_loai, ten, ten_khoa_hoc, nuoc_ngot, nuoc_lo, nuoc_man, muc_iucn,
  can_nang_toi_da_kg, chieu_dai_toi_da_cm, so_lan_cau, mo_ta FROM loai_ca ORDER BY so_lan_cau DESC, ten""").fetchall()
si = {r[0]: i for i, r in enumerate(sp_rows)}
months = collections.defaultdict(lambda: [0] * 12)
for ma, th, n in c.execute("SELECT ma_loai, thang, COUNT(*) FROM lan_cau WHERE ngoai_viet_nam=0 GROUP BY 1,2"):
    if th:
        months[ma][th - 1] = n
r1 = lambda x: None if x is None else round(x, 1)
HERE = os.path.dirname(os.path.abspath(__file__))
app = json.loads(subprocess.run(["node", os.path.join(HERE, "fishkeys.js")], capture_output=True, text=True, check=True).stdout)
norm = lambda x: " ".join((x or "").lower().split())
by_name = {norm(v): k for k, v in app["FISH"].items()}
# tên khoa học bị ghi sai/thiếu trong dữ liệu → tên đúng (để ghép loài)
NAME_FIX = {"Cá Nhồng vằn": "Sphyraena putnamae", "Cá Tra Bò": "Pangasius larnaudii", "Cá Liệt Lớn": "Leiognathus equula",
            "Cá Chày mắt đỏ": "Squaliobarbus curriculus", "Mực Nang": "Sepia pharaonis", "Cá Bống Dừa": "Glossogobius giuris",
            "Cá Bống Đục": "Sillago sihama", "Cá Nhói/ Cá Xương Xanh": "Tylosurus crocodilus", "Cá Đuối": "Hemitrygon akajei",
            "Cá Mang Rổ": "Toxotes chatareus", "Cá Nhám / Cá Mập": "Carcharhinus sorrah", "Cá Lìm Kìm": "Dermogenys pusilla"}
def fish_key(name, sci):
    sci = NAME_FIX.get(name.strip(), sci)
    sci = (sci or '').strip(); sci = sci[:1].upper() + sci[1:].lower() if sci else sci
    sci = " ".join((sci or "").split()[:2])
    for k, v in app["SCI"].items():
        if sci and sci in v[2]:
            return k
    g = sci.split(" ")[0] if sci else ""
    for k, gs in app["GENUS"].items():
        if g and g in gs:
            return k
    for k, v in app["SCI"].items():
        if g and v[1] == "genus" and g in v[2]:
            return k
    return by_name.get(norm(name), "")
sp = [[r[1].strip(), (r[2] or "").strip(), r[3] | r[4] << 1 | r[5] << 2, r[6] or "",
       r1(r[7]), r1(r[8]), r[9], (r[10] or "").strip(), months[r[0]], fish_key(r[1], r[2])] for r in sp_rows]

cc_rows = c.execute("SELECT ma_cach_cau, ten FROM cach_cau ORDER BY ma_cach_cau").fetchall()
ci = {r[0]: i for i, r in enumerate(cc_rows)}

wsp = collections.defaultdict(list)
for ma_diem, ma_loai, n in c.execute(
        "SELECT ma_diem, ma_loai, COUNT(*) FROM lan_cau WHERE ma_diem IS NOT NULL GROUP BY 1,2 ORDER BY 1, 3 DESC"):
    wsp[ma_diem].append([si[ma_loai], n])
types = sorted({r[0] or "" for r in c.execute("SELECT loai_diem FROM diem_cau")})
HAB = {"Sông": "song", "Hồ nước tự nhiên": "hochua", "Đập thuỷ lợi": "hochua", "Hồ câu dịch vụ": "hocau",
       "Suối": "suoi", "Kênh rạch": "kenh", "Đầm": "cuasong", "Đầm ngập mặn": "rnm", "Bãi biển": "baicat",
       "Ghềnh đá": "ghenh", "Kè biển": "ghenh", "Biển đảo": "dao", "Rạn khơi": "dao", "Đảo khơi": "dao"}
HAB_W = {"song": "ngot", "hochua": "ngot", "hocau": "ngot", "suoi": "ngot", "kenh": "ngot", "cuasong": "lo",
         "rnm": "lo", "baicat": "man", "ghenh": "man", "dao": "man"}
def guess_water(lst):  # điểm chưa phân loại: theo môi trường của loài câu được
    v = collections.Counter()
    for k, n in lst:
        f = sp[k][2]
        v["man"] += n * (f >> 2 & 1); v["lo"] += n * (f >> 1 & 1) * .5; v["ngot"] += n * (f & 1)
    return v.most_common(1)[0][0] if v and max(v.values()) > 0 else "ngot"
WI = {"ngot": 0, "lo": 1, "man": 2}
w = []  # [tên, loại điểm, lat×1e5, lon×1e5, nước 0 ngọt/1 lợ/2 mặn] – loài, ngày, tháng app tự tính từ pha bắt
for ma, ten, loai, lat, lon in c.execute("SELECT ma_diem, ten, loai_diem, lat, lon FROM diem_cau ORDER BY ma_diem"):
    w.append([ten.strip(), types.index(loai or ""), round(lat * 1e5), round(lon * 1e5),
              WI[HAB_W.get(HAB.get(loai or ""), "") or guess_water(wsp.get(ma, []))]])
wi = {r[0]: i for i, r in enumerate(c.execute("SELECT ma_diem FROM diem_cau ORDER BY ma_diem"))}
EPOCH = datetime.fromisoformat("2013-01-01T00:00:00+07:00").timestamp()
ca = []
for lat, lon, t, ml, mc, md in c.execute(
        "SELECT lat, lon, thoi_gian, ma_loai, ma_cach_cau, ma_diem FROM lan_cau ORDER BY thoi_gian DESC"):
    mins = int((datetime.fromisoformat(t).timestamp() - EPOCH) // 60) if t else -1
    ca.append([round(lat * 1e4), round(lon * 1e4), mins, si[ml], ci.get(mc, -1), wi.get(md, -1)])
# Mảng phẳng 6 số/lần câu: lat×1e4, lon×1e4, phút (lần đầu tuyệt đối, sau đó là hiệu so với lần trước), loài, cách câu, điểm
flat, prev = [], None
for r in ca:
    flat += [r[0], r[1], r[2] if prev is None else prev - r[2], r[3], r[4], r[5]]
    prev = r[2]
ca = flat

sp_out = [[x[0], x[1], x[2], x[9]] for x in sp]  # tên, tên khoa học, cờ môi trường, mã loài của app
updated = c.execute("SELECT MAX(thoi_gian) FROM lan_cau").fetchone()[0]
data = {"v": 2, "source": "Dữ liệu câu cá (gói import)", "updated": updated, "types": types,
        "cc": [r[1] for r in cc_rows], "sp": sp_out, "w": w, "c": ca, "epoch": EPOCH}
with open(out, "w", encoding="utf-8") as fh:
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
mapped = sum(1 for x in sp if x[9])
print(f"loài ghép được với app: {mapped}/{len(sp)}")
print(f"{out}: {os.path.getsize(out)/1024:.0f} KB | loài {len(sp)} | điểm {len(w)} | có lần câu {len(wsp)}")
