#!/usr/bin/env python3
"""Đọc Bản tin dự báo thuỷ triều 10 ngày của Trung tâm Dự báo KTTV Quốc gia (PDF) thành JSON.

Dùng:  python3 tools/kttv_tide.py [--out tides/kttv.json] [--pdf file.pdf]
Không có --pdf thì tải bản tin mới nhất (thử hôm nay rồi lùi tối đa 4 ngày).
Cần lệnh pdftotext (gói poppler-utils).

Bản tin cho mỗi trạm, mỗi ngày: 1 nước lớn (Hmax, Time_max) và 1 nước ròng (Hmin, Time_min) – là đỉnh/đáy
CAO/THẤP NHẤT trong ngày, độ cao tính bằng cm theo số 0 của trạm. Giờ 0h00 thường là giá trị ở biên ngày
(đỉnh/đáy thật rơi vào ngày bên cạnh) nên được đánh dấu "edge".
"""
import argparse, datetime as dt, json, re, subprocess, sys, tempfile, unicodedata, urllib.request

VN = dt.timezone(dt.timedelta(hours=7))
# Toạ độ trạm (độ). DKI-7 không rõ vị trí chính xác nên để trống – không dùng để chọn trạm gần nhất.
STATIONS = {
    'CÔ TÔ': ('Cô Tô', 20.98, 107.77), 'BẠCH LONG VỸ': ('Bạch Long Vỹ', 20.13, 107.72), 'HÒN DẤU': ('Hòn Dấu', 20.67, 106.82),
    'SẦM SƠN': ('Sầm Sơn', 19.75, 105.90), 'HÒN NGƯ': ('Hòn Ngư', 18.80, 105.77), 'CỒN CỎ': ('Cồn Cỏ', 17.16, 107.34),
    'SƠN TRÀ': ('Sơn Trà', 16.10, 108.27), 'HOÀNG SA': ('Hoàng Sa', 16.53, 111.61), 'LÝ SƠN': ('Lý Sơn', 15.38, 109.12),
    'QUY NHƠN': ('Quy Nhơn', 13.77, 109.25), 'TRƯỜNG SA': ('Trường Sa', 8.64, 111.92), 'PHÚ QUÝ': ('Phú Quý', 10.52, 108.94),
    'VŨNG TÀU': ('Vũng Tàu', 10.34, 107.07), 'DKI-7': ('DK I-7', None, None), 'CÔN ĐẢO': ('Côn Đảo', 8.68, 106.61),
    'THỔ CHU': ('Thổ Chu', 9.29, 103.48), 'PHÚ QUỐC': ('Phú Quốc', 10.03, 104.02),
}
LABEL = re.compile(r'^\s*(?:(Nước lớn|Nước ròng)\s+)?(Hmax|Time_max|Hmin|Time_min)\b(?:\s*\(cm\))?\s+(.*)$')

def url_for(d):
    return f'https://kttv.gov.vn/upload/haivan/{d.year}/{d.month}/{d.day}/dbqg-tthv-{d:%Y%m%d}_0930.pdf'

def fetch_latest(max_back=4):
    today = dt.datetime.now(VN).date()
    for back in range(max_back + 1):
        d = today - dt.timedelta(days=back)
        try:
            req = urllib.request.Request(url_for(d), headers={'User-Agent': 'ConNuoc-tide/1.0'})
            with urllib.request.urlopen(req, timeout=60) as r:
                data = r.read()
            if data[:4] == b'%PDF':
                return data, url_for(d)
        except Exception as e:
            print(f'  {url_for(d)}: {e}', file=sys.stderr)
    raise SystemExit('Không tải được bản tin KTTV nào trong 5 ngày gần đây')

def norm(s):
    return unicodedata.normalize('NFC', s).strip().upper()

def parse(text):
    text = unicodedata.normalize('NFC', text)
    m = re.search(r'từ (\d{1,2})/(\d{1,2})/(\d{4}) đến (\d{1,2})/(\d{1,2})/(\d{4})', text)
    if not m: raise ValueError('Không thấy khoảng ngày của bản tin')
    start = dt.date(int(m[3]), int(m[2]), int(m[1]))
    iss = re.search(r'Tin phát lúc:\s*(\d{1,2})h(\d{2}) ngày (\d{1,2})/(\d{1,2})/(\d{4})', text)
    issued = dt.datetime(int(iss[5]), int(iss[4]), int(iss[3]), int(iss[1]), int(iss[2]), tzinfo=VN) if iss else None
    blocks, cur, dates = [], None, None
    for line in text.splitlines():
        hdr = re.findall(r'\b(\d{1,2})/(\d{1,2})\b', line)
        if len(hdr) >= 5 and not LABEL.match(line):
            ds = []
            for dd, mm in hdr:
                y = start.year + (1 if int(mm) < start.month else 0)
                ds.append(dt.date(y, int(mm), int(dd)))
            dates = ds; continue
        lm = LABEL.match(line)
        if lm:
            kind, vals = lm[2], lm[3].split()
            if kind == 'Hmax':
                cur = {'name': None, 'dates': dates}; blocks.append(cur)
            cur[kind] = vals; continue
        key = norm(line)
        if cur is not None and key in STATIONS and cur['name'] is None:
            cur['name'] = key
    out = []
    for b in blocks:
        if not b['name']: raise ValueError('Có khối số liệu không rõ tên trạm')
        n = len(b['dates'])
        for k in ('Hmax', 'Time_max', 'Hmin', 'Time_min'):
            if len(b.get(k, [])) != n: raise ValueError(f"{b['name']}: {k} có {len(b.get(k, []))} giá trị, cần {n}")
        name, lat, lon = STATIONS[b['name']]
        days = []
        for i, d in enumerate(b['dates']):
            def ev(hk, tk):
                h = int(b[hk][i]); tm = re.fullmatch(r'(\d{1,2})h(\d{2})', b[tk][i])
                if not tm: raise ValueError(f'{name} {d}: giờ không đọc được {b[tk][i]!r}')
                hh, mi = int(tm[1]), int(tm[2])
                if not (0 <= hh < 24 and 0 <= mi < 60) or not (-100 <= h <= 1000): raise ValueError(f'{name} {d}: số liệu bất thường')
                e = {'h': h, 't': f'{hh:02d}:{mi:02d}'}
                if (hh, mi) == (0, 0) or (hh, mi) == (23, 59): e['edge'] = True
                return e
            days.append({'d': d.isoformat(), 'hi': ev('Hmax', 'Time_max'), 'lo': ev('Hmin', 'Time_min')})
        out.append({'name': name, 'lat': lat, 'lon': lon, 'days': days})
    if len(out) < 10: raise ValueError(f'Chỉ đọc được {len(out)} trạm')
    return {'start': start.isoformat(), 'issued': issued.isoformat() if issued else None, 'stations': out}

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--pdf'); ap.add_argument('--out', default='tides/kttv.json'); a = ap.parse_args()
    if a.pdf:
        data, src = open(a.pdf, 'rb').read(), a.pdf
    else:
        data, src = fetch_latest()
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(data); f.flush()
        text = subprocess.run(['pdftotext', '-layout', f.name, '-'], check=True, capture_output=True).stdout.decode('utf-8')
    res = parse(text)
    res = {'source': 'Bản tin dự báo thủy triều 10 ngày – Trung tâm Dự báo Khí tượng Thủy văn Quốc gia', 'url': src,
           'fetched': dt.datetime.now(VN).isoformat(timespec='minutes'), 'unit': 'cm (số 0 trạm)', 'tz': '+07:00', **res}
    import os; os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True)
    if os.path.exists(a.out):
        try:
            old = json.load(open(a.out, encoding='utf-8'))
            if old.get('issued') == res['issued'] and old.get('stations') == res['stations']:
                print(f"Bản tin {res['issued']} đã có sẵn – giữ nguyên {a.out}"); return
        except Exception: pass
    json.dump(res, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f"{len(res['stations'])} trạm × {len(res['stations'][0]['days'])} ngày, phát {res['issued']} → {a.out}")

if __name__ == '__main__':
    main()
