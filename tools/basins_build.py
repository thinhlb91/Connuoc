#!/usr/bin/env python3
"""Lớp nền lưu vực: Tedesco et al. (2017) "A global database on freshwater fish species occurrences in drainage
basins", Scientific Data 4:170141 – figshare 10.6084/m9.figshare.c.3739145 (CC0).
Lấy các lưu vực giao với khung lãnh thổ Việt Nam, đơn giản hoá ranh giới, ghép loài vào mã loài của app
(speciesFor qua node) → data/basins.json.
Chạy: python3 tools/basins_build.py <thư mục đã giải nén>   (cần: pip install pyshp shapely)"""
import csv, json, subprocess, sys, os
import shapefile
from shapely.geometry import shape, box, mapping
D = sys.argv[1]; ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VN = box(102.1, 8.4, 109.5, 23.4)              # khung đất liền + ven biển Việt Nam (độ)
sf = shapefile.Reader(os.path.join(D, 'Basin042017_3119.shp'))
fields = [f[0] for f in sf.fields[1:]]
info = {r['1.Basin.Name']: r for r in csv.DictReader(open(os.path.join(D, 'Drainage_Basins_Table.csv'), encoding='latin-1'), delimiter=';')}
basins = {}
for sr in sf.iterShapeRecords():
    rec = dict(zip(fields, sr.record)); name = rec.get('BasinName') or rec.get('Basin_Name') or rec.get(fields[0])
    g = shape(sr.shape.__geo_interface__)
    if not g.is_valid: g = g.buffer(0)
    if not g.intersects(VN): continue
    inside = g.intersection(VN).area / g.area
    if inside < 0.02 and g.intersection(VN).area < 0.05: continue   # chỉ chạm mép khung
    basins[name] = {'geom': g.simplify(0.02, preserve_topology=True), 'inside': inside}
occ = {}
for r in csv.DictReader(open(os.path.join(D, 'Occurrence_Table.csv'), encoding='latin-1'), delimiter=';'):
    b = r['1.Basin.Name']
    if b in basins: occ.setdefault(b, []).append((r['6.Fishbase.Valid.Species.Name'].replace('.', ' '), r['3.Native.Exotic.Status']))
names = sorted({n for v in occ.values() for n, _ in v})
js = r"""const fs=require('fs'),vm=require('vm'),S=process.argv[1]+'/refdata/';const c={};vm.createContext(c);
vm.runInContext(['data.js','species2.js','sci.js'].map(f=>fs.readFileSync(S+f,'utf8')).join('\n'),c);
const w=fs.readFileSync(S+'where.js','utf8');vm.runInContext(w.slice(w.indexOf('const GENUS_ALIAS'),w.indexOf('// ---- Nhận diện môi trường'))+';this.sf=speciesFor;',c);
const names=JSON.parse(fs.readFileSync(0,'utf8'));console.log(JSON.stringify(Object.fromEntries(names.map(n=>[n,c.sf(n)]))))"""
m = json.loads(subprocess.run(['node', '-e', js, ROOT], input=json.dumps(names), capture_output=True, text=True, check=True).stdout)
out = []
# Lưu vực ngoài VN chỉ giữ khi thực sự chảy qua Việt Nam (Mê Kông; sông Mã – thượng nguồn Lào;
# Châu Giang – nhánh Kỳ Cùng/Bằng Giang từ Lạng Sơn, Cao Bằng). Loại Hải Nam, Thái Lan… nằm trong khung chữ nhật.
CROSS = {'Mekong', 'Song.Ma', 'Zhujiang'}
for name, b in sorted(basins.items(), key=lambda x: -x[1]['geom'].area):
    if info.get(name, {}).get('2.Country') != 'Vietnam' and name not in CROSS: continue
    sp = {}
    for n, st in occ.get(name, []):
        k = m.get(n)
        if k: sp[k] = 'bản địa' if (st.lower() == 'native' or sp.get(k) == 'bản địa') else 'du nhập'
    if not sp: continue
    gi = mapping(b['geom']); polys = [gi['coordinates']] if gi['type'] == 'Polygon' else list(gi['coordinates'])
    polys = [[[[round(x, 3), round(y, 3)] for x, y in ring] for ring in p[:1]] for p in polys]   # bỏ lỗ, làm tròn 0,001°
    i = info.get(name, {})
    out.append({'n': name.replace('.', ' '), 'country': i.get('2.Country', ''), 'area_km2': round(float(i.get('9.Surface.Area') or 0)),
                'species_total': len(occ.get(name, [])), 'sp': sp, 'poly': polys})
res = {'source': 'Tedesco P.A. et al. (2017). A global database on freshwater fish species occurrence in drainage basins. Scientific Data 4:170141',
       'url': 'https://doi.org/10.6084/m9.figshare.c.3739145', 'license': 'CC0', 'note': 'Tổng hợp 1.436 tài liệu đến 2017 – dữ liệu cũ, cấp lưu vực', 'basins': out}
os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
json.dump(res, open(os.path.join(ROOT, 'data', 'basins.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
for b in out[:12]: print(f"{b['n'][:28]:28} {b['country'][:12]:12} {b['area_km2']:>8} km² · {b['species_total']:>4} loài → app {len(b['sp']):>2}")
print(len(out), 'lưu vực →', os.path.getsize(os.path.join(ROOT, 'data', 'basins.json')) // 1024, 'KB')
