// MÁY AI – TỰ CẬP NHẬT (ops/oracle/ai-update.sh) chạy giả lập trong thư mục tạm (cần bash, git, rsync, sudo – thiếu thì bỏ qua)
// Testcase:
//  O2.1 lần đầu: models.txt chưa tải → gọi tải mô hình (đủ danh sách) rồi khởi động lại dịch vụ
//  O2.2 không đổi gì → không tải lại, không khởi động lại
//  O2.3 thêm mô hình vào models.txt → tải lại + khởi động lại (lỗi 23/11/2026: CLIPSeg mới không được tải, dịch vụ HF_HUB_OFFLINE báo lỗi)
//  O2.4 tải mô hình lỗi → không đánh dấu đã tải (lần sau thử lại)
//  O2.5 đổi mã service.py → khởi động lại, không tải lại mô hình
const {execFileSync,spawnSync}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');const {check,summary}=require('./harness');
const has=c=>spawnSync('bash',['-c','command -v '+c]).status===0;
if(!['git','rsync','sudo'].every(has)||process.getuid?.()!==0){console.log('  · bỏ qua: cần chạy root với git, rsync, sudo');process.exit(0)}
const T=fs.mkdtempSync(path.join(os.tmpdir(),'o2-')),SRC=path.join(T,'src'),BASE=path.join(T,'base'),LOGF=path.join(T,'calls');
const sh=(c,o={})=>execFileSync('bash',['-c',c],{encoding:'utf8',...o});
fs.mkdirSync(path.join(SRC,'server/vision/protos'),{recursive:true});fs.mkdirSync(path.join(BASE,'models'),{recursive:true});
fs.writeFileSync(path.join(SRC,'server/vision/service.py'),'# v1\n');fs.writeFileSync(path.join(SRC,'server/vision/models.txt'),'# ds\nm/a\nm/b\n');
// python giả: ghi lại các mô hình được yêu cầu tải; FAIL=1 → lỗi
const PY=path.join(T,'py');fs.writeFileSync(PY,`#!/bin/bash\n[ -f ${T}/fail ] && exit 1\ngrep -v '^#' "$3" | sed 's/^/tai /' >> ${LOGF}\n`);fs.chmodSync(PY,0o755);
const SC=path.join(T,'sc');fs.writeFileSync(SC,`#!/bin/bash\necho "systemctl $*" >> ${LOGF}\n`);fs.chmodSync(SC,0o755);
sh(`cd ${SRC} && git init -q && git add -A && git -c user.email=t@t -c user.name=t commit -qm a`);
fs.writeFileSync(path.join(T,'conf'),SRC);
const env={...process.env,AI_BASE:BASE,AI_CONF:path.join(T,'conf'),AI_LOG:path.join(T,'log'),AI_SYSTEMCTL:SC,AI_PY:PY,AI_USER:'root'};
const run=()=>{try{fs.unlinkSync(LOGF)}catch(e){}const r=spawnSync('bash',[path.join(__dirname,'..','ops/oracle/ai-update.sh')],{env,encoding:'utf8'});if(process.env.O2_DEBUG)console.log(r.stdout,r.stderr);return fs.existsSync(LOGF)?fs.readFileSync(LOGF,'utf8'):''};
const commit=(f,t)=>{fs.writeFileSync(path.join(SRC,f),t);sh(`cd ${SRC} && git add -A && git -c user.email=t@t -c user.name=t commit -qm x`)};
let c=run();check('O2.1 lần đầu: tải đủ mô hình + khởi động lại',/tai m\/a/.test(c)&&/tai m\/b/.test(c)&&/systemctl restart connuoc-vision/.test(c),c.trim().replace(/\n/g,' | '));
c=run();check('O2.2 không đổi → không tải, không khởi động lại',c==='',c.trim()||'(không gọi gì)');
commit('server/vision/models.txt','# ds\nm/a\nm/b\nm/c\n');c=run();check('O2.3 thêm mô hình → tải + khởi động lại',/tai m\/c/.test(c)&&/restart/.test(c),c.trim().replace(/\n/g,' | '));
commit('server/vision/models.txt','m/a\nm/d\n');fs.writeFileSync(path.join(T,'fail'),'');c=run();const c2=run();fs.unlinkSync(path.join(T,'fail'));const c3=run();
check('O2.4 tải lỗi → chưa đánh dấu, lần sau thử lại',!/tai/.test(c)&&/tai m\/d/.test(c3),c3.trim().replace(/\n/g,' | '));
commit('server/vision/service.py','# phiên bản 2\n');c=run();check('O2.5 đổi mã → khởi động lại, không tải lại mô hình',/restart/.test(c)&&!/tai/.test(c),c.trim());
fs.rmSync(T,{recursive:true,force:true});process.exit(summary()?1:0);
