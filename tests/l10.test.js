// ỐNG KÍNH – BỘ ẢNH MẪU NHẬN DIỆN CÁ (server/vision/protos, sinh bởi tools/lens_protos.py). Cần python3 + numpy; thiếu thì bỏ qua.
// Testcase:
//  L10.1 protos.npy khớp protos.json (số dòng), vector đã chuẩn hoá (độ dài ≈ 1)
//  L10.2 mọi loài trong names.json đều có ≥ 1 ảnh mẫu (bản cũ: 10 nhóm cá biển theo họ không có ảnh nào)
//  L10.3 head.npz: đủ loài, cùng số chiều với ảnh mẫu
//  L10.4 KHÔNG rò rỉ: người chụp ảnh kiểm tra (eval.json) không góp ảnh mẫu nào; không trùng mã quan sát
//  L10.5 tập kiểm tra có cá nóc + cá mặt quỷ (để l7 đo cảnh báo an toàn) và ≥ 300 ảnh
//  L10.6 ảnh mẫu chỉ giấy phép CC0 / CC-BY / CC-BY-NC (ghi công được)
//  L10.7 tầng 2 (server/vision/taxa, tools/lens_taxa.py): ≥ 10.000 loài, chỉ số họ/bộ hợp lệ; router.json đủ đặc trưng
//  L10.8 tên Việt theo họ (LENS_FAM_VI) và họ cá độc chết người trong LENS_SAFE đều có trong dữ liệu (gõ sai tên họ = cảnh báo không bao giờ bật)
const {execFileSync}=require('child_process'),path=require('path');const {check,summary}=require('./harness');
const PY=process.env.L9_PY||'python3',D=path.join(__dirname,'..','server/vision/protos');
try{execFileSync(PY,['-c','import numpy'],{stdio:'ignore'})}catch(e){console.log('  · bỏ qua: thiếu python3 + numpy');process.exit(0)}
const r=JSON.parse(execFileSync(PY,['-c',String.raw`
import sys, json, numpy as np, os
d = sys.argv[1]; P = np.load(os.path.join(d, 'protos.npy')).astype('float32'); meta = json.load(open(os.path.join(d, 'protos.json')))
nm = json.load(open(os.path.join(d, 'names.json'))); ev = json.load(open(os.path.join(d, 'eval.json'))); h = np.load(os.path.join(d, 'head.npz'))
keys = {m['key'] for m in meta}; nrm = np.linalg.norm(P, axis=1)
pu = {(m['key'], m['user']) for m in meta}; evu = {e.get('user') for e in ev}
print(json.dumps({'rows': len(P), 'meta': len(meta), 'nrm': [float(nrm.min()), float(nrm.max())], 'missing': sorted(set(nm) - keys),
  'hk': len(h['keys']), 'hmiss': sorted(set(nm) - {str(x) for x in h['keys']}), 'hdim': int(h['W'].shape[1]), 'dim': int(P.shape[1]),
  'leakUser': sum(1 for m in meta if m['user'] in evu), 'leakObs': len({m['obs'] for m in meta} & {e['obs'] for e in ev}), 'evNoUser': sum(1 for e in ev if 'user' not in e),
  'nev': len(ev), 'puffer': sum(1 for e in ev if e['key'] == 'noc'), 'stone': sum(1 for e in ev if e['key'].startswith('safe_synanceia')),
  'lic': sorted({str(m.get('license')) for m in meta})}))
`,D],{encoding:'utf8'}).trim());
check('L10.1 protos.npy khớp protos.json, vector chuẩn hoá',r.rows===r.meta&&r.nrm[0]>.98&&r.nrm[1]<1.02,`${r.rows} ảnh mẫu`);
check('L10.2 mọi loài có ảnh mẫu',r.missing.length===0,r.missing.join(', '));
check('L10.3 head.npz đủ loài, đúng số chiều',r.hmiss.length===0&&r.hdim===r.dim,`${r.hk} loài × ${r.hdim}`);
check('L10.4 không rò rỉ người chụp / ảnh kiểm tra vào ảnh mẫu',r.leakUser===0&&r.leakObs===0&&r.evNoUser===0,`người ${r.leakUser} · ảnh ${r.leakObs} · thiếu người chụp ${r.evNoUser}`);
check('L10.5 tập kiểm tra ≥ 300 ảnh, có cá nóc + cá mặt quỷ',r.nev>=300&&r.puffer>=3&&r.stone>=3,`${r.nev} ảnh · nóc ${r.puffer} · mặt quỷ ${r.stone}`);
check('L10.6 giấy phép ảnh mẫu CC0 / CC-BY / CC-BY-NC',r.lic.every(x=>['cc0','cc-by','cc-by-nc'].includes(x)),r.lic.join(', '));
{const fs=require('fs'),T=JSON.parse(fs.readFileSync(path.join(__dirname,'..','server/vision/taxa/taxa.json'),'utf8')),R=JSON.parse(fs.readFileSync(path.join(__dirname,'..','server/vision/taxa/router.json'),'utf8'));
 const badF=T.species.filter(r=>!(r[2]>=0&&r[2]<T.families.length)||!(r[3]>=0)).length,badO=T.families.filter(f=>!(f[1]>=0&&f[1]<T.orders.length)).length;
 check('L10.7 taxa.json: ≥ 10.000 loài, chỉ số họ / bộ hợp lệ',T.species.length>=10000&&!badF&&!badO,`${T.species.length} loài · ${T.families.length} họ · ${T.orders.length} bộ`);
 check('L10.7 router.json: đủ đặc trưng, hệ số, ngưỡng',R.feat.length===9&&[R.mu,R.sd,R.w].every(a=>a.length===R.feat.length)&&R.sd.every(x=>x>0)&&R.th>0&&R.th<1,R.feat.join(','));
 const {load}=require('./harness');const E=load();const F=new Set(T.families.map(f=>f[0]));
 const fv=JSON.parse(E.js('JSON.stringify(Object.keys(LENS_FAM_VI))')).filter(k=>!F.has(k));
 const dead=JSON.parse(E.js(`JSON.stringify(LENS_SAFE.filter(e=>e.level==='deadly').flatMap(e=>e.sci).filter(x=>/idae$/.test(x)))`)).filter(k=>!F.has(k));
 check('L10.8 LENS_FAM_VI + họ cá độc chết người có trong dữ liệu tầng 2',!fv.length&&!dead.length,[...fv,...dead].join(', '))}
process.exit(summary()?1:0);
