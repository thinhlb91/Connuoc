# Build web app Con Nước thành NHIỀU FILE (tải nhanh, cache tốt) + gói engine dự báo cho app iOS native.
# Chạy: cd src && npm install leaflet@1.9.4 && python3 build.py
#
# Kết quả ở gốc repo:
#   index.html                – khung giao diện + CSS (nhỏ, ~70 KB), vẽ được ngay
#   assets/<mô-đun>.<băm>.js  – mỗi mô-đun 1 file, tên có mã băm nội dung → trình duyệt cache vĩnh viễn,
#                               sửa 1 mô-đun thì người dùng chỉ tải lại đúng file đó
#   assets/leaflet.<băm>.js/.css – thư viện bản đồ, chỉ tải khi mở tab Bản đồ (hoặc tải ngầm lúc rảnh)
#   sw.js, manifest.webmanifest, icons/ – PWA
#   ios-native/ConNuoc/Resources/engine.js – mô hình dự báo dùng chung cho app iOS (JavaScriptCore)
# Có esbuild (npm install esbuild trong src/) thì các file JS được nén thêm.
import os, shutil, hashlib, subprocess, json
SRC=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.dirname(SRC)
r=lambda f: open(os.path.join(SRC,f),encoding='utf-8').read()
H=lambda b: hashlib.sha256(b if isinstance(b,bytes) else b.encode()).hexdigest()[:10]

ESBUILD=os.path.join(SRC,'node_modules','.bin','esbuild')
def minify(code,loader='js'):
    if not os.path.exists(ESBUILD): return code
    # không đặt format → giữ nguyên tên biến toàn cục (các mô-đun gọi nhau qua phạm vi toàn cục)
    p=subprocess.run([ESBUILD,'--minify-whitespace','--minify-syntax','--loader='+loader,'--charset=utf8'],input=code.encode(),capture_output=True)
    if p.returncode: print('esbuild lỗi, giữ bản gốc:',p.stderr.decode()[:300]); return code
    return p.stdout.decode()

# Thứ tự = thứ tự chạy (defer giữ đúng thứ tự). native0 phải chạy đầu tiên (đổi fetch/geolocation trong app Capacitor).
MODULES=['native0','cfg','datasrc','suncalc.min','ref','app','calib','photos','where','shore','depth',
'kttv','fresh','sources','spots','mvt','osmtiles','think','watermap','entity','waterq','wqmodel','flow','pzones','waterfish','lensdata','lens','lensflow','lensar','catchdata','layerpanel','lensui','analytics','native']

A=os.path.join(OUT,'assets'); shutil.rmtree(A,ignore_errors=True); os.makedirs(A)
def emit(name,code,ext='js'):
    code=minify(code,'css' if ext=='css' else 'js'); fn=f'{name}.{H(code)}.{ext}'
    open(os.path.join(A,fn),'w',encoding='utf-8').write(code); return 'assets/'+fn

files=[]
for m in MODULES:
    code=r(m+'.js')
    if m=='mvt': code=code.replace('if(typeof module','if(0&&typeof module')
    files.append(emit(m.replace('.min',''),code))
LJS=emit('leaflet',r('node_modules/leaflet/dist/leaflet.js')); LCSS=emit('leaflet',r('node_modules/leaflet/dist/leaflet.css'),'css')

icon='data:image/svg+xml,'+"%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' fill='%230A1020'/%3E%3Cpath d='M6 26c3-2 5-2 8 0s5 2 8 0 5-2 8 0 4 1.5 4 1.5' fill='none' stroke='%234FE3C1' stroke-width='2.4' stroke-linecap='round'/%3E%3Cpath d='M12 17c3-4 9-4 12 0-3 4-9 4-12 0z' fill='%23FF8A65'/%3E%3Cpath d='M24 17l5-3.5v7z' fill='%23FF8A65'/%3E%3C/svg%3E"
loader=f"""<script>
// Leaflet chỉ tải khi cần (tab Bản đồ / ghim vị trí pha bắt); lúc rảnh sau khi mở app thì tải ngầm sẵn
function loadLeaflet(){{if(window.L)return Promise.resolve();return loadLeaflet.p||(loadLeaflet.p=new Promise((res,rej)=>{{
  const fail=()=>{{loadLeaflet.p=null;rej(new Error('leaflet'))}};
  const c=new Promise(ok=>{{const l=document.createElement('link');l.rel='stylesheet';l.href='{LCSS}';l.onload=ok;l.onerror=ok;document.head.appendChild(l)}});
  const j=new Promise((ok,no)=>{{const s=document.createElement('script');s.src='{LJS}';s.onload=ok;s.onerror=no;document.head.appendChild(s)}});
  Promise.all([c,j]).then(()=>res(),fail)}}))}}
addEventListener('load',()=>{{(window.requestIdleCallback||setTimeout)(()=>loadLeaflet().catch(()=>{{}}),{{timeout:3000}})}});
// iOS chỉ hiện trạng thái :active (phản hồi chạm) khi trang có lắng nghe touchstart
document.addEventListener('touchstart',()=>{{}},{{passive:true}});
</script>
"""
scripts=loader+'\n'.join(f'<script defer src="{f}"></script>' for f in files)+'\n'
sh=r('shell.html').replace('/*ICON*/',icon).replace('<!--SCRIPTS-->',scripts)
open(os.path.join(OUT,'index.html'),'w',encoding='utf-8').write(sh)

# PWA: manifest, icon, service worker (mã phiên bản = băm nội dung; lưu sẵn mọi file assets để mở được khi mất mạng)
P=os.path.join(SRC,'pwa'); os.makedirs(os.path.join(OUT,'icons'),exist_ok=True)
shutil.copy(os.path.join(P,'manifest.webmanifest'),OUT)
h=hashlib.sha256(sh.encode()+open(os.path.join(P,'manifest.webmanifest'),'rb').read())
for f in sorted(os.listdir(os.path.join(P,'icons'))):
    shutil.copy(os.path.join(P,'icons',f),os.path.join(OUT,'icons',f)); h.update(open(os.path.join(P,'icons',f),'rb').read())
sw=r('pwa/sw.js').replace('/*VERSION*/',h.hexdigest()[:12]).replace("'/*ASSETS*/'",','.join(json.dumps(f) for f in files+[LJS,LCSS]))
open(os.path.join(OUT,'sw.js'),'w',encoding='utf-8').write(sw)

# ---- Engine: bản ĐẦY ĐỦ chạy trên máy chủ (server/engine.js), bản CLIENT MỎNG đóng gói vào app iOS ----
# Máy chủ chạy NGUYÊN các mô-đun web ở chế độ "không giao diện" (headless.js giả lập fetch, hẹn giờ, lưu trữ, DOM trơ),
# rồi ios-engine.js trả dữ liệu dạng JSON (server/api.js gọi CN.* theo yêu cầu của app).
# App iOS chỉ chứa headless.js + client.js: cùng tên hàm CN.* nhưng chuyển lên máy chủ, lưu kết quả để xem khi mất sóng.
# Mỗi mô-đun là 1 khối "//@@MODULE <tên>" – Swift / máy chủ chạy từng khối như 1 thẻ <script> riêng.
HEADLESS_SKIP={'native0','layerpanel','analytics','native','lensui'}
parts=[('headless',r('headless.js'))]+[(m,r(m+'.js').replace('if(typeof module','if(0&&typeof module') if m=='mvt' else r(m+'.js')) for m in MODULES if m not in HEADLESS_SKIP]+[('ios-engine',r('ios-engine.js'))]
eng='// TỰ SINH bởi src/build.py – đừng sửa tay. Engine đầy đủ cho máy chủ (server/api.js).\n'+''.join(f'\n//@@MODULE {n}\n{c}\n' for n,c in parts)
os.makedirs(os.path.join(OUT,'server'),exist_ok=True)
open(os.path.join(OUT,'server','engine.js'),'w',encoding='utf-8').write(eng)
cli='// TỰ SINH bởi src/build.py – đừng sửa tay. Client mỏng cho app iOS: tính toán ở máy chủ Con Nước.\n'+''.join(f'\n//@@MODULE {n}\n{c}\n' for n,c in [('headless',r('headless.js')),('cfg',r('cfg.js')),('client',r('client.js'))])
ID=os.path.join(OUT,'ios-native','ConNuoc','Resources'); os.makedirs(ID,exist_ok=True)
open(os.path.join(ID,'engine.js'),'w',encoding='utf-8').write(cli)
shutil.copy(os.path.join(OUT,'privacy.html'),os.path.join(ID,'privacy.html'))   # chính sách quyền riêng tư, mở ngay trong app iOS

tot=sum(os.path.getsize(os.path.join(A,f)) for f in os.listdir(A))
print(f'Đã build: index.html ({os.path.getsize(os.path.join(OUT,"index.html"))//1024} KB) + {len(files)} mô-đun + leaflet (assets/ {tot//1024} KB), sw.js, server/engine.js ({len(eng)//1024} KB), ios-native engine.js ({len(cli)//1024} KB)')
