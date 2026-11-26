// Cấu hình máy chủ / CSDL Con Nước. Repo công khai → KHÔNG ghi địa chỉ máy chủ, mã dự án CSDL hay khoá nào vào mã nguồn.
//
// Ba giá trị (đều là thông tin "công khai khi chạy" – app nào cũng phải biết – nhưng không đưa vào repo):
//   CN_SUPABASE_URL  (hoặc SUPABASE_URL)   https://<mã-dự-án>.supabase.co
//   CN_SUPABASE_KEY                        khoá publishable (sb_publishable_…) – chỉ đọc dữ liệu công khai (RLS)
//   CN_API_URL                             https://<máy chủ API Con Nước>
// Khoá ghi (SUPABASE_SERVICE_ROLE_KEY) vẫn chỉ ở GitHub Secrets và /etc/connuoc.env, không bao giờ qua tệp này.
//
// Nguồn, ưu tiên trước: biến môi trường → tệp config.local.json ở gốc repo (đã .gitignore; mẫu: config.example.json)
// → tệp môi trường máy Oracle (/etc/connuoc.env, hoặc CONNUOC_ENV).
//
// Mã chạy trong trình duyệt / app (src/cfg.js, ios-*/…swift) chỉ chứa chỗ giữ chỗ __CN_SUPABASE_URL__, __CN_SUPABASE_KEY__,
// __CN_API_URL__. Giá trị thật được chèn lúc triển khai (GitHub Pages, app iOS/Android):
//   node server/config.js apply <tệp|thư mục…>   – thay chỗ giữ chỗ trong các tệp (.js .html .swift .json)
//   node server/config.js check                  – báo thiếu giá trị nào (không in giá trị)
// Máy chủ API và test cấp cấu hình cho engine qua biến toàn cục __CN_CFG (src/cfg.js đọc).
'use strict';
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
// tên chỗ giữ chỗ ghép từ 2 nửa → chính tệp này không bị "apply" thay nhầm
const PH={db:'__CN_'+'SUPABASE_URL__',key:'__CN_'+'SUPABASE_KEY__',api:'__CN_'+'API_URL__'};

function parseEnvFile(f){const o={};let t='';try{t=fs.readFileSync(f,'utf8')}catch(e){return o}
  for(const line of t.split(/\r?\n/)){const m=/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);if(!m)continue;
    let v=m[2];if(/^(['"]).*\1$/.test(v))v=v.slice(1,-1);o[m[1]]=v}return o}
function readJson(f){try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){return{}}}

let CACHE=null;
// { db, key, api } – chuỗi rỗng nếu chưa cấu hình. env: thay process.env (test).
function load(env){if(!env&&CACHE)return CACHE;const E=env||process.env;
  const file=readJson(E.CN_CONFIG||path.join(ROOT,'config.local.json'));
  const etc=parseEnvFile(E.CONNUOC_ENV||'/etc/connuoc.env');
  const pick=(...names)=>{for(const src of [E,file,etc])for(const n of names)if(src[n])return String(src[n]).trim();return''};
  const c={db:pick('CN_SUPABASE_URL','SUPABASE_URL','db').replace(/\/+$/,''),key:pick('CN_SUPABASE_KEY','key'),api:pick('CN_API_URL','api').replace(/\/+$/,'')};
  if(!env)CACHE=c;return c}
const missing=c=>Object.keys(PH).filter(k=>!c[k]);
const NAMES={db:'CN_SUPABASE_URL',key:'CN_SUPABASE_KEY',api:'CN_API_URL'};
// bắt buộc có cấu hình (máy chủ, job): thiếu → lỗi rõ ràng thay vì gọi nhầm địa chỉ
function need(keys=['db','key']){const c=load(),m=keys.filter(k=>!c[k]);
  if(m.length)throw new Error('Thiếu cấu hình '+m.map(k=>NAMES[k]).join(', ')+' – đặt biến môi trường, /etc/connuoc.env hoặc config.local.json (xem config.example.json)');return c}

const EXT=/\.(js|mjs|html|json|swift|plist|webmanifest)$/i;
function apply(paths,c=load()){const m=missing(c);if(m.length)throw new Error('Thiếu cấu hình '+m.map(k=>NAMES[k]).join(', '));
  let files=0,hits=0;
  const one=f=>{let u=fs.readFileSync(f,'utf8'),n=0;for(const k in PH){const parts=u.split(PH[k]);n+=parts.length-1;u=parts.join(c[k])}
    if(n){fs.writeFileSync(f,u);files++;hits+=n}};
  const walk=p=>{const st=fs.statSync(p);if(st.isDirectory()){for(const f of fs.readdirSync(p))if(f!=='node_modules'&&f!=='.git')walk(path.join(p,f))}else if(EXT.test(p))one(p)};
  for(const p of paths)walk(path.resolve(p));return{files,hits}}

module.exports={load,need,apply,missing,PH,NAMES,parseEnvFile};

if(require.main===module){const [cmd,...rest]=process.argv.slice(2);const c=load();
  if(cmd==='check'){const m=missing(c);if(m.length){console.error('Thiếu: '+m.map(k=>NAMES[k]).join(', '));process.exit(1)}console.log('Cấu hình đủ (CN_SUPABASE_URL, CN_SUPABASE_KEY, CN_API_URL)')}
  else if(cmd==='apply'&&rest.length){try{const r=apply(rest,c);console.log(`Đã chèn cấu hình: ${r.hits} chỗ trong ${r.files} tệp`)}catch(e){console.error(e.message);process.exit(1)}}
  else{console.error('Dùng: node server/config.js check | apply <tệp|thư mục…>');process.exit(2)}}
