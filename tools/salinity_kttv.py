#!/usr/bin/env python3
"""Độ mặn ĐBSCL: "Tin dự báo xâm nhập mặn trên khu vực Nam Bộ" của Trung tâm Dự báo KTTV Quốc gia (PDF, 10 ngày/lần
trong mùa khô) → data/salinity.json. Bảng 1: độ mặn cao nhất (Smax, g/l) theo trạm, sông, tỉnh, khoảng cách tới cửa sông.
Toạ độ trạm: tra Wikipedia tiếng Việt theo tên trạm + tỉnh (gần đúng theo địa danh), cache data/geocache.json.
Ngoài mùa khô giữ bản tin gần nhất. Chạy: python3 tools/salinity_kttv.py   (cần pdftotext)"""
import datetime as dt, json, os, re, subprocess, tempfile, time, unicodedata, urllib.parse, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'data', 'salinity.json'); GEO = os.path.join(ROOT, 'data', 'geocache.json')
VN = dt.timezone(dt.timedelta(hours=7)); UA = {'User-Agent': 'ConNuoc-salinity/1.0'}
PROV = ['Hồ Chí Minh', 'Tây Ninh', 'Long An', 'Tiền Giang', 'Bến Tre', 'Trà Vinh', 'Sóc Trăng', 'Bạc Liêu', 'Cà Mau', 'Kiên Giang', 'Vĩnh Long', 'Cần Thơ', 'Hậu Giang', 'An Giang', 'Đồng Tháp']
# Tỉnh sau sáp nhập 2025 → các tỉnh cũ đã nhập vào (để đối chiếu với bài Wikipedia còn dùng tên cũ)
MERGED = {'Tây Ninh': ['Long An'], 'Đồng Tháp': ['Tiền Giang'], 'Vĩnh Long': ['Bến Tre', 'Trà Vinh'], 'Cần Thơ': ['Sóc Trăng', 'Hậu Giang'],
          'Cà Mau': ['Bạc Liêu'], 'An Giang': ['Kiên Giang'], 'Hồ Chí Minh': ['Bà Rịa', 'Bình Dương']}
def get(u, t=60):
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t) as r: return r.read()
def latest():
    today = dt.datetime.now(VN).date()
    for back in range(0, 400):
        d = today - dt.timedelta(days=back)
        if d.day not in (10, 20) and (d + dt.timedelta(days=1)).day != 1: continue
        for sub in ('thuyvan1', 'thuyvan2', 'thuyvan'):
            u = f'https://kttv.gov.vn//upload/{sub}/{d.year}/{d.month}/{d.day}/dbqg_xman_{d:%Y%m%d}_1500.pdf'
            try:
                b = get(u)
                if b[:4] == b'%PDF': return b, u, d
            except Exception: pass
            time.sleep(0.2)
    raise SystemExit('Không tìm thấy bản tin xâm nhập mặn trong 400 ngày')
def parse(text):
    text = unicodedata.normalize('NFC', text)
    m = re.search(r'Bảng 1\.[^\n]*', text); title = m.group(0).strip() if m else ''
    seg = text[m.end():] if m else text; seg = re.split(r'\n\s*(Bảng 2|2\.|Hình \d)', seg)[0]
    lines = [l for l in seg.splitlines() if l.strip()]
    isrow = lambda l: re.match(r'^\s{0,4}\d{1,2}\s{2,}\S', l)
    out = []
    for i, line in enumerate(lines):
        if not isrow(line): continue
        c = re.split(r'\s{2,}', line.strip())
        above = lines[i - 1].strip() if i > 0 and not isrow(lines[i - 1]) and not re.search(r'STT|Trạm|\(km\)|\(g/l\)|Bảng', lines[i - 1]) else ''
        below = lines[i + 1].strip() if i + 1 < len(lines) and not isrow(lines[i + 1]) else ''
        c = [y for x in c for y in (re.split(r'\s+(?=(?:Lớn hơn|Nhỏ hơn|Xấp xỉ|Bằng)\b)', x))]
        cmp_ = c.pop() if c and re.match(r'(Lớn hơn|Nhỏ hơn|Bằng|Tương đương|Xấp xỉ)', c[-1]) else ''
        nums = []
        while c and re.fullmatch(r'\d+(?:[.,]\d+)?|-', c[-1]) and len(nums) < 2: nums.insert(0, c.pop())
        station = c[1] if len(c) > 1 else ''; mid = c[2:]
        ctx = ' '.join(mid + [above, below]); prov = next((p for p in PROV if p in ctx), '')
        rv = [x for x in mid if x != prov] or []
        if not rv: rv = [x for x in [re.sub(re.escape(prov), '', above).strip(), re.sub(re.escape(prov), '', below).strip()] if x]
        river = re.sub(r'\(\d+\)?|\s\d+(?:[.,]\d+)?$', '', re.sub(r'\s+', ' ', ' '.join(rv)).replace('Nội đồng', '')).strip(' ()')
        par = re.search(r'\((\d+)\)', above + ' ' + below)
        kc = nums[0] if len(nums) == 2 else (par.group(1) if par else '')
        sm = nums[-1] if nums else ''
        out.append({'station': station, 'river': river, 'province': prov, 'km_to_mouth': kc.replace(',', '.') if kc and kc != '-' else '',
                    'smax_gl': None if sm in ('', '-') else float(sm.replace(',', '.')), 'compare': cmp_, 'inland': 'Nội đồng' in (above + below + line)})
    period = re.search(r'\(Từ ngày ([^)]*)\)', text)
    return title, (period.group(1) if period else ''), out
def fold(s): return unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode().replace('đ', 'd')
def geocode(st, prov, cache):
    key = 'man|' + fold(st + '|' + prov)
    if key in cache: return cache[key]
    res = None
    for q in (f'{st} {prov}', st):
        try:
            j = json.loads(get('https://vi.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=6&prop=coordinates|extracts&exintro=1&explaintext=1&exchars=400&gsrsearch=' + urllib.parse.quote(q), 30))
            for p in sorted(j.get('query', {}).get('pages', {}).values(), key=lambda x: x['index']):
                c = (p.get('coordinates') or [None])[0]
                if c and fold(st) in fold(p['title']) and (not prov or any(fold(x) in fold(p.get('extract', '') + p['title']) for x in [prov] + MERGED.get(prov, []))) and 8 < c['lat'] < 11.5 and 104 < c['lon'] < 107.2:
                    res = {'lat': round(c['lat'], 4), 'lon': round(c['lon'], 4), 'via': 'Wikipedia: ' + p['title']}; break
        except Exception: pass
        if res: break
        time.sleep(0.4)
    cache[key] = res; return res
def main():
    b, url, d = latest()
    with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
        f.write(b); f.flush(); text = subprocess.run(['pdftotext', '-layout', f.name, '-'], check=True, capture_output=True).stdout.decode('utf-8')
    title, period, rows = parse(text)
    if len(rows) < 5: raise SystemExit(f'Chỉ đọc được {len(rows)} trạm – định dạng bản tin đổi?')
    cache = json.load(open(GEO)) if os.path.exists(GEO) else {}
    for r in rows: r['loc'] = geocode(r['station'], r['province'], cache)
    json.dump(cache, open(GEO, 'w'), ensure_ascii=False)
    res = {'source': 'Tin dự báo xâm nhập mặn trên khu vực Nam Bộ – Trung tâm Dự báo KTTV Quốc gia', 'url': url, 'issued': d.isoformat(), 'table': title, 'forecast_period': period,
           'fetched': dt.datetime.now(VN).isoformat(timespec='minutes'), 'unit': 'g/l (‰)', 'stations': rows}
    try:
        old = json.load(open(OUT, encoding='utf-8'))
        if old.get('issued') == res['issued'] and old.get('stations') == res['stations']: print('Bản tin mặn', d, 'đã có – giữ nguyên'); return
    except Exception: pass
    json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f"{d} · {len(rows)} trạm, {sum(1 for r in rows if r['loc'])} có toạ độ → {OUT}")
    for r in rows[:30]: print(f"  {r['station']:12} {r['river'][:24]:24} {r['province']:11} {r['km_to_mouth']:>4} km  Smax {r['smax_gl']}  {'📍' if r['loc'] else ''}")
if __name__ == '__main__': main()
