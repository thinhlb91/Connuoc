#!/usr/bin/env python3
# Ống kính – DANH SÁCH MỌI LOÀI CÁ cho nhận diện mở rộng (tầng 2): mọi loài cá có ảnh đã được cộng đồng iNaturalist xác nhận
# (research grade), kèm bộ / họ / tên tiếng Anh, số quan sát toàn cầu và ở Việt Nam (độ phổ biến → xác suất tiên nghiệm).
# Máy AI tự tính "vector tên" của từng loài bằng BioCLIP 2 khi nạp (service.load_taxa, có bộ nhớ đệm) → so với ảnh.
#   python3 tools/lens_taxa.py server/vision/taxa/taxa.json
# Biến: MIN_OBS (3) – bỏ loài < MIN_OBS quan sát toàn cầu (tên lạ, ảnh ít – BioCLIP cũng khó biết); OBS_CACHE (tệp JSON lưu tạm).
# Chỉ dùng dữ liệu phân loại + số đếm (không tải ảnh). Tên thường gọi iNaturalist: CC BY-NC (ghi công trong app).
import json, os, sys, time, urllib.request, urllib.parse
ROOTS = {47178: 'Actinopterygii', 47273: 'Elasmobranchii', 60450: 'Holocephali', 49099: 'Myxini', 49231: 'Petromyzonti', 85497: 'Sarcopterygii'}
VN = 6847; MIN_OBS = int(os.environ.get('MIN_OBS', '3')); API = 'https://api.inaturalist.org/v1/'

def get(path, q):
    u = API + path + '?' + urllib.parse.urlencode(q)
    for i in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'connuoc-lens/1.0'}), timeout=60) as r:
                d = json.loads(r.read())
            time.sleep(1.05); return d          # lịch sự với API iNaturalist (~1 yêu cầu/giây)
        except Exception as e:
            if i == 5: raise
            print('  thử lại', path, e); time.sleep(5 + i * 10)

def species_counts(tid, place=None):
    # iNaturalist chỉ cho đọc 10.000 kết quả đầu → nhóm lớn hơn thì tách theo nhóm con (bộ, họ…)
    q = {'taxon_id': tid, 'quality_grade': 'research', 'per_page': 500, 'locale': 'en'}
    if place: q['place_id'] = place
    d = get('observations/species_counts', {**q, 'page': 1}); tot = d['total_results']
    if tot > 9500:
        out = []
        for c in get('taxa', {'parent_id': tid, 'per_page': 200, 'is_active': 'true'})['results']:
            print('  tách', c['name'], c['rank']); out += species_counts(c['id'], place)
        return out
    out = d['results']; page = 1
    while len(out) < tot:
        page += 1; r = get('observations/species_counts', {**q, 'page': page})['results']
        if not r: break
        out += r
    return out

def main():
    dst = sys.argv[1]; cache = os.environ.get('OBS_CACHE')
    C = json.load(open(cache)) if cache and os.path.exists(cache) else {}
    if 'sp' not in C:
        sp = {}
        for tid, n in ROOTS.items():
            print('loài', n)
            for r in species_counts(tid):
                t = r['taxon']
                if t['rank'] != 'species': continue
                sp[t['id']] = {'id': t['id'], 'n': t['name'], 'en': t.get('preferred_common_name') or t.get('english_common_name') or '',
                               'anc': t['ancestor_ids'], 'obs': r['count'], 'cls': n}
        C['sp'] = list(sp.values())
        if cache: json.dump(C, open(cache, 'w'))
    if 'vn' not in C:
        C['vn'] = {}
        for tid, n in ROOTS.items():
            for r in species_counts(tid, VN): C['vn'][str(r['taxon']['id'])] = r['count']
        if cache: json.dump(C, open(cache, 'w'))
    sp = [s for s in C['sp'] if s['obs'] >= MIN_OBS or str(s['id']) in C['vn']]
    # tên mọi BỘ và HỌ cá (tải theo bậc – nhanh hơn nhiều so với tra từng tổ tiên của 17.000 loài)
    if 'anc' not in C:
        T = {}
        for tid in ROOTS:
            for rank in ('order', 'family'):
                page = 1
                while True:
                    r = get('taxa', {'taxon_id': tid, 'rank': rank, 'per_page': 500, 'page': page, 'locale': 'en'})
                    for t in r['results']: T[str(t['id'])] = [t['name'], t['rank'], t.get('preferred_common_name') or t.get('english_common_name') or '']
                    if page * 500 >= r['total_results']: break
                    page += 1
        C['anc'] = T
        if cache: json.dump(C, open(cache, 'w'))
    T = C['anc']; print('bộ + họ:', len(T))
    orders, ocls, fams, rows = {}, {}, {}, []
    for s in sorted(sp, key=lambda s: (-s['obs'], s['n'])):
        a = {T[str(x)][1]: T[str(x)] for x in s['anc'] if str(x) in T}
        o = a.get('order', [s['cls'], 'order', ''])[0]; f = a.get('family', [o, 'family', ''])
        if o not in orders: orders[o] = len(orders); ocls[o] = s['cls']
        if f[0] not in fams: fams[f[0]] = [len(fams), orders[o], f[2]]
        rows.append([s['n'], s['en'], fams[f[0]][0], s['obs'], C['vn'].get(str(s['id']), 0)])
    out = {'src': 'iNaturalist (research grade), %s' % time.strftime('%Y-%m-%d'), 'minObs': MIN_OBS,
           'cols': ['tên khoa học', 'tên tiếng Anh', 'chỉ số họ', 'số quan sát', 'số quan sát ở VN'],
           'orders': [[o, ocls[o]] for o in orders], 'families': [[f, v[1], v[2]] for f, v in fams.items()], 'species': rows}
    os.makedirs(os.path.dirname(os.path.abspath(dst)), exist_ok=True)
    json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('xong: %d loài, %d họ, %d bộ → %s (%.1f MB)' % (len(rows), len(fams), len(orders), dst, os.path.getsize(dst) / 1e6))

if __name__ == '__main__': main()
