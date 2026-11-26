// BẢO MẬT REPO CÔNG KHAI – mã nguồn không lộ máy chủ / CSDL (xem server/config.js, docs/CAU_HINH.md)
//   node tests/s1.test.js
// Testcase:
//  S1.1 không tệp nào trong repo chứa giá trị cấu hình thật đang dùng (địa chỉ CSDL, khoá publishable, địa chỉ API – lấy từ config.local.json / môi trường)
//  S1.2 không có dạng địa chỉ / khoá Supabase (<mã>.supabase.co, sb_publishable_…, sb_secret_…, JWT service_role)
//  S1.3 không có địa chỉ IP công khai thật (chỉ cho dải nội bộ / dải tài liệu RFC 5737 / 0.0.0.0 / 127.x)
//  S1.4 bản build (assets/, server/engine.js, engine.js iOS) chỉ chứa chỗ giữ chỗ __CN_…__, app iOS cũng vậy
//  S1.5 server/config.js: đọc biến môi trường > config.local.json > /etc/connuoc.env; apply thay đủ chỗ giữ chỗ; thiếu → báo lỗi
//  S1.6 config.local.json bị .gitignore
const fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');const {check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..'),C=require('../server/config');
const files=execFileSync('git',['ls-files','-co','--exclude-standard'],{cwd:ROOT,encoding:'utf8'}).split('\n').filter(f=>f&&fs.existsSync(path.join(ROOT,f))&&fs.statSync(path.join(ROOT,f)).isFile()&&!/\.(png|jpe?g|gif|webp|ico|ttf|otf|woff2?|pdf|zip|gz|bin|onnx|jar|keystore)$/i.test(f));
const read=f=>{try{return fs.readFileSync(path.join(ROOT,f),'utf8')}catch(e){return''}};
const SELF='tests/s1.test.js';
// 1) giá trị thật
const cfg=C.load(),host=u=>{try{return new URL(u).host}catch(e){return''}};
const secrets=[host(cfg.db),cfg.key,host(cfg.api),host(cfg.db).split('.')[0],host(cfg.api).replace(/\.sslip\.io$/,'')].filter(s=>s&&s.length>=8);
if(secrets.length){const hit=files.filter(f=>{const t=read(f);return secrets.some(s=>t.includes(s))});check('S1.1 không tệp nào chứa giá trị cấu hình thật',hit.length===0,hit.slice(0,8).join(', '))}
else console.log('  · S1.1 bỏ qua: máy này chưa có cấu hình thật để so');
// 2) dạng địa chỉ / khoá Supabase
const RX=[/[a-z0-9]{20}\.supabase\.co/,/sb_publishable_[A-Za-z0-9_-]{8,}/,/sb_secret_[A-Za-z0-9_-]{8,}/,/eyJhbGciOi[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{20,}/,/github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{30,}/];
const h2=files.filter(f=>f!==SELF&&RX.some(r=>r.test(read(f))));
check('S1.2 không có địa chỉ / khoá Supabase, token GitHub',h2.length===0,h2.slice(0,8).join(', '));
// 3) IP công khai (bỏ qua tệp dữ liệu mẫu lớn / thư viện)
const okIp=ip=>{const p=ip.split('.').map(Number);if(p.some(x=>x>255))return true;const [a,b,c]=p;
  return a===10||a===127||a===0||(a===192&&b===168)||(a===172&&b>=16&&b<=31)||(a===169&&b===254)||(a===192&&b===0&&c===2)||(a===198&&b===51&&c===100)||(a===203&&b===0&&c===113)||a>=224};
const skipIp=f=>/^(assets\/|refdata\/|tests\/fixtures\/|src\/node_modules\/)|\.min\.js$|\.json$|\.geojson$|\.csv$|\.svg$|LICENSE|\.pbxproj$/.test(f)||f===SELF;
const h3=[];for(const f of files){if(skipIp(f))continue;const t=read(f);
  for(const m of t.matchAll(/(?<![\w.])(\d{1,3})[.-](\d{1,3})[.-](\d{1,3})[.-](\d{1,3})(?=\.sslip\.io)|(?<![\w.\/-])(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(?![\w.])/g)){
    const ip=m[5]||[m[1],m[2],m[3],m[4]].join('.');if(!okIp(ip)&&ip!=='1.2.3.4'&&!/^(\d+)\.\1\.\1\.\1$/.test(ip))h3.push(f+': '+ip)}}   // 1.2.3.4, x.x.x.x: IP giả trong test
check('S1.3 không có IP công khai thật',h3.length===0,h3.slice(0,8).join(', '));
// 4) bản build giữ chỗ giữ chỗ
const ph=Object.values(C.PH);
const eng=read('server/engine.js'),ios=read('ios-native/ConNuoc/Resources/engine.js'),asset=fs.readdirSync(path.join(ROOT,'assets')).filter(f=>/^cfg\./.test(f)).map(f=>read('assets/'+f)).join('');
check('S1.4 bản build (assets/cfg, engine máy chủ, engine iOS) chỉ có chỗ giữ chỗ',[eng,ios,asset].every(t=>ph.every(p=>t.includes(p))),'thiếu cfg trong bản build?');
check('S1.4 app iOS (Swift) dùng chỗ giữ chỗ địa chỉ API',[ 'ios-hoso/HoSo/Core/APIClient.swift','ios-native/ConNuoc/Views/EvidenceView.swift'].every(f=>read(f).includes(C.PH.api)));
// 5) server/config.js
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'s1-'));const envf=path.join(tmp,'connuoc.env'),jf=path.join(tmp,'c.json');
fs.writeFileSync(envf,'SUPABASE_SERVICE_ROLE_KEY=x\nCN_SUPABASE_URL="https://etc.example.supabase.co/"\nCN_SUPABASE_KEY=sb_publishable_etc\nCN_API_URL=https://api.example\n');
fs.writeFileSync(jf,JSON.stringify({CN_SUPABASE_KEY:'sb_publishable_json'}));
const a=C.load({CONNUOC_ENV:envf,CN_CONFIG:jf,CN_API_URL:'https://env.example/'});
check('S1.5 thứ tự nguồn: môi trường > config.local.json > /etc/connuoc.env; bỏ "/" cuối, bỏ ngoặc kép',a.db==='https://etc.example.supabase.co'&&a.key==='sb_publishable_json'&&a.api==='https://env.example',JSON.stringify(a));
const page=path.join(tmp,'w');fs.mkdirSync(page);fs.writeFileSync(path.join(page,'a.js'),read('src/cfg.js'));fs.writeFileSync(path.join(page,'b.swift'),'let s = "'+C.PH.api+'"');
const r=C.apply([page],a),aj=fs.readFileSync(path.join(page,'a.js'),'utf8');
check('S1.5 apply thay đủ chỗ giữ chỗ (.js, .swift)',r.hits===4&&!/__CN_[A-Z_]+__/.test(aj)&&aj.includes('https://env.example')&&fs.readFileSync(path.join(page,'b.swift'),'utf8').includes('https://env.example'),JSON.stringify(r));
let threw=false;try{C.apply([page],{db:'',key:'',api:''})}catch(e){threw=/CN_SUPABASE_URL/.test(e.message)}
check('S1.5 thiếu cấu hình → apply báo lỗi rõ ràng',threw);
// src/cfg.js chạy được không cấu hình (chuỗi rỗng) và nhận __CN_CFG
const vm=require('vm');const c1=vm.createContext({}),c2=vm.createContext({__CN_CFG:{db:'https://x.supabase.co/',key:'k',api:'https://a'}});
vm.runInContext(read('src/cfg.js'),c1);vm.runInContext(read('src/cfg.js'),c2);
check('S1.5 src/cfg.js: chưa cấu hình → rỗng; có __CN_CFG → dùng',vm.runInContext('CN_CFG.db+CN_CFG.key+CN_CFG.api',c1)===''&&vm.runInContext('CN_CFG.db',c2)==='https://x.supabase.co');
fs.rmSync(tmp,{recursive:true,force:true});
// 6) .gitignore
let ign=false;try{execFileSync('git',['check-ignore','-q','config.local.json'],{cwd:ROOT});ign=true}catch(e){}
check('S1.6 config.local.json bị .gitignore',ign);
process.exit(summary()?1:0);
