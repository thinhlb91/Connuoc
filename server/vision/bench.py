#!/usr/bin/env python3
# Đo thử dịch vụ AI Con Nước với ảnh thật (iNaturalist, giấy phép mở) – chạy trên máy Oracle sau ai-setup.sh,
# hoặc trên máy bất kỳ đang chạy server/vision/service.py.
#   python3 bench.py                 → tải ảnh mẫu, chạy /fish, /spot nhanh (fast) và /judge (giám khảo Qwen3-VL, nếu VLM chạy), in thời gian + kết quả + RAM
#   python3 bench.py --dir ảnh/      → dùng ảnh trong thư mục (tên tệp bắt đầu bằng fish_ hoặc spot_)
#   python3 bench.py --no-deep       → bỏ giám khảo Qwen3-VL
# Biến môi trường: VISION_URL (http://127.0.0.1:8790), VISION_TOKEN, CN_API hoặc CN_API_URL (máy chủ API để lấy danh sách loài – bắt buộc, repo không ghi địa chỉ), NAMES_FILE (tệp JSON danh sách tên)
import base64, json, os, sys, time, urllib.request, urllib.parse, subprocess

URL = os.environ.get('VISION_URL', 'http://127.0.0.1:8790').rstrip('/'); TOK = os.environ.get('VISION_TOKEN', '')
API = (os.environ.get('CN_API') or os.environ.get('CN_API_URL') or '').rstrip('/')
if not API:
    raise SystemExit('Thiếu biến môi trường CN_API_URL (địa chỉ máy chủ API)')
SAMPLES = [('fish', 'Oreochromis niloticus'), ('fish', 'Channa striata'), ('fish', 'Anabas testudineus'), ('fish', 'Clarias'), ('fish', 'Takifugu'),
           ('spot', 'Pontederia crassipes'), ('spot', 'Pontederia crassipes')]
FALLBACK_NAMES = ['Channa striata', 'Channa micropeltes', 'Oreochromis niloticus', 'Oreochromis mossambicus', 'Anabas testudineus', 'Clarias', 'Clarias batrachus',
                  'Cyprinus carpio', 'Pangasianodon hypophthalmus', 'Trichopodus pectoralis', 'Oxyeleotris marmorata', 'Lates calcarifer', 'Takifugu', 'Tetraodon',
                  'Lagocephalus', 'Plotosus canius', 'Siganus', 'Monopterus albus', 'Notopterus notopterus', 'Barbonymus gonionotus', 'Carassius auratus']

def post(path, body, timeout=600):
    rq = urllib.request.Request(URL + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'X-Vision-Token': TOK})
    with urllib.request.urlopen(rq, timeout=timeout) as r: return json.loads(r.read())

def names():
    if os.environ.get('NAMES_FILE'): return json.load(open(os.environ['NAMES_FILE']))
    try:
        rq = urllib.request.Request(API + '/v1/call', data=json.dumps({'fn': 'lensCands', 'args': [], 'state': {}}).encode(), headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(rq, timeout=30) as r: return json.loads(json.loads(r.read())['v'])
    except Exception as e:
        print('  (không lấy được danh sách loài từ máy chủ API: %s – dùng danh sách ngắn)' % e); return FALLBACK_NAMES

def inat(taxon, i):
    q = 'https://api.inaturalist.org/v1/observations?' + urllib.parse.urlencode({'taxon_name': taxon, 'quality_grade': 'research', 'photos': 'true', 'per_page': 8, 'photo_license': 'cc-by,cc0,cc-by-nc'})
    with urllib.request.urlopen(q, timeout=30) as r: res = json.loads(r.read())['results']
    o = res[i % len(res)]; u = o['photos'][0]['url'].replace('square', 'medium')
    with urllib.request.urlopen(u, timeout=30) as r: return r.read(), o['taxon']['name']

def rss():
    try: return subprocess.run("ps -C python3 -o rss= | sort -n | tail -1", shell=True, capture_output=True, text=True).stdout.strip()
    except Exception: return '?'

def main():
    deep = '--no-deep' not in sys.argv
    h = json.loads(urllib.request.urlopen(URL + '/health', timeout=10).read()); print('health:', h)
    if not h.get('ok'): sys.exit('Dịch vụ AI chưa sẵn sàng (mô hình đang nạp?) – thử lại sau 1–2 phút')
    N = names(); print('danh sách loài: %d tên' % len(N))
    items = []
    if '--dir' in sys.argv:
        d = sys.argv[sys.argv.index('--dir') + 1]
        for f in sorted(os.listdir(d)):
            if f.lower().endswith(('.jpg', '.jpeg')): items.append(('spot' if f.startswith('spot') else 'fish', open(os.path.join(d, f), 'rb').read(), f))
    else:
        for i, (m, t) in enumerate(SAMPLES):
            try: b, tx = inat(t, i); items.append((m, b, tx))
            except Exception as e: print('  tải ảnh mẫu lỗi', t, e)
    T = {'fish': [], 'spot': [], 'judge': []}
    for m, b, label in items:
        img = base64.b64encode(b).decode(); t = time.time()
        try:
            if m == 'fish':
                r = post('/fish', {'img': img, 'names': N}); top = ', '.join('%s %.0f%%' % (c['name'], c['p'] * 100) for c in r['cands'][:3])
                print('[fish] %-28s %5.1f s  → %s · khung cá %s' % (label[:28], time.time() - t, top, 'có' if r.get('fishBox') else 'không'))
            else:
                r = post('/spot', {'img': img, 'queries': [{'k': 'luc_binh', 'q': 'water hyacinth'}, {'k': 'cay_nga', 'q': 'fallen tree in water'}, {'k': 'tru_cau', 'q': 'bridge pillar'},
                                                          {'k': 'cong', 'q': 'drain pipe outlet'}, {'k': 'thuyen', 'q': 'boat'}, {'k': 'ke_da', 'q': 'rock embankment'}], 'fast': True})
                print('[spot] %-28s %5.1f s  → mặt nước %.0f%% · màu %s · rác %s%% · điểm ô nhiễm CLIP %s' % (label[:28], time.time() - t, (r.get('waterFrac') or 0) * 100, r.get('waterRgb'), r.get('trashPct'), r.get('polClip')))
            T[m].append(time.time() - t)
            if m == 'spot' and deep:
                t = time.time(); r = post('/judge', {'img': img}, timeout=900); v = r.get('vlm') or {}
                T['judge'].append(time.time() - t)
                print('[judge] %5.1f s (token vào %s, ra %s) → mức %s · %s · %s · chỗ câu %s · %s' % (time.time() - t, v.get('in'), v.get('out'), r.get('level'), r.get('color'),
                      ','.join(r.get('signs') or []), ','.join(z['k'] for z in r.get('spots') or []), (r.get('note') or '')[:120]))
        except Exception as e: print('[%s] %s lỗi: %s' % (m, label, e))
        print('       RAM tiến trình python lớn nhất: %s KB' % rss())
    for k, v in T.items():
        if v: print('TRUNG BÌNH %-4s: %.1f s (%d ảnh)' % (k, sum(v) / len(v), len(v)))

if __name__ == '__main__': main()
