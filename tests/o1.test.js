// VẬN HÀNH ORACLE – script dựng / nối máy AI (ops/oracle). Không cần máy Oracle: oci giả lập, Caddy thật nếu có.
//   node tests/o1.test.js        (CADDY=<đường dẫn caddy> để kiểm Caddyfile khi máy không cài caddy)
// Testcase:
//  O1.1 mọi script ops/oracle/*.sh đúng cú pháp bash
//  O1.2 ai-https.sh sinh Caddyfile: tên miền, chỉ IP connuoc-arm (+127.0.0.1) được proxy tới 127.0.0.1:8790, còn lại 403
//  O1.3 Caddyfile hợp lệ với Caddy (bỏ qua nếu không có caddy)
//  O1.4 ai-https.sh từ chối --allow không phải IPv4 / thiếu --allow (IP dùng trong test: dải tài liệu RFC 5737)
//  O1.5 mo-cong-ai.sh --https: gỡ mọi luật cổng 8790, mở 80 + 443 cho 0.0.0.0/0, giữ luật khác (SSH 22)
//  O1.6 mo-cong-ai.sh (mặc định): thêm 8790 cho dải VCN, chạy lại không thêm trùng
const {execFileSync,spawnSync}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');const {check,summary}=require('./harness');
const OPS=path.join(__dirname,'..','ops/oracle');
const bad=fs.readdirSync(OPS).filter(f=>f.endsWith('.sh')).filter(f=>spawnSync('bash',['-n',path.join(OPS,f)]).status!==0);
check('O1.1 cú pháp bash ops/oracle/*.sh',bad.length===0,bad.join(', '));
const cf=execFileSync('bash',[path.join(OPS,'ai-https.sh'),'--domain','198-51-100-20.sslip.io','--allow','203.0.113.7'],{env:{...process.env,AI_DRY:'1'},encoding:'utf8'});
check('O1.2 Caddyfile: tên miền, lọc IP, proxy 8790, còn lại 403',/^198-51-100-20\.sslip\.io \{/m.test(cf)&&/remote_ip 203\.0\.113\.7 127\.0\.0\.1\/8/.test(cf)&&/reverse_proxy 127\.0\.0\.1:8790/.test(cf)&&/respond .* 403/.test(cf));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'o1-'));
const caddy=process.env.CADDY||(spawnSync('sh',['-c','command -v caddy'],{encoding:'utf8'}).stdout.trim());
if(caddy){fs.writeFileSync(path.join(tmp,'Caddyfile'),cf);const r=spawnSync(caddy,['adapt','--config',path.join(tmp,'Caddyfile'),'--adapter','caddyfile'],{encoding:'utf8'});
  check('O1.3 Caddy chấp nhận Caddyfile',r.status===0,(r.stderr||'').split('\n').filter(l=>/error/i.test(l)).slice(0,2).join(' '))}
else console.log('  · O1.3 bỏ qua: không có caddy');
const rj=spawnSync('bash',[path.join(OPS,'ai-https.sh'),'--allow','abc'],{env:{...process.env,AI_DRY:''},encoding:'utf8'});
const rm=spawnSync('bash',[path.join(OPS,'ai-https.sh')],{env:{...process.env,AI_DRY:'1'},encoding:'utf8'});
check('O1.4 từ chối --allow sai / thiếu --allow',rj.status===2&&rm.status===2);
// oci giả lập: trả id / subnet / vcn / CIDR / security list; "update" chép tệp luật ra ngoài để kiểm
const bin=path.join(tmp,'bin');fs.mkdirSync(bin);const rules=path.join(tmp,'rules.json'),out=path.join(tmp,'out.json');
fs.writeFileSync(path.join(bin,'oci'),`#!/bin/bash
a="$*"
case "$a" in
  *"instance list "*) echo ocid.inst;; *list-vnics*) echo ocid.sub;; *"subnet get"*vcn-id*) echo ocid.vcn;; *"vcn get"*) echo 10.0.0.0/16;;
  *"subnet get"*security-list-ids*) echo '["ocid.sl1"]';; *"security-list get"*) cat "${rules}";;
  *"security-list update"*) cp /tmp/ing.json "${out}";; *) echo "oci lạ: $a" >&2; exit 1;; esac
`,{mode:0o755});
const R0=[{protocol:'6',source:'0.0.0.0/0',['tcp-options']:{['destination-port-range']:{min:22,max:22}}},{protocol:'6',source:'203.0.113.7/32',['tcp-options']:{['destination-port-range']:{min:8790,max:8790}}}];
const run=a=>{const r=spawnSync('bash',[path.join(OPS,'mo-cong-ai.sh'),...a],{env:{...process.env,PATH:bin+':'+process.env.PATH,OCI_TENANCY:'t'},encoding:'utf8'});return r.status===0?JSON.parse(fs.readFileSync(out,'utf8')):(console.error(r.stderr),null)};
const port=x=>x['tcp-options']&&x['tcp-options']['destination-port-range'].min;
fs.writeFileSync(rules,JSON.stringify(R0));let r=run(['--https']);
check('O1.5 --https: gỡ 8790, mở 80/443 cho Internet, giữ SSH',r&&!r.some(x=>port(x)===8790)&&[80,443,22].every(p=>r.some(x=>port(x)===p))&&r.filter(x=>[80,443].includes(port(x))).every(x=>x.source==='0.0.0.0/0'),r&&r.map(port).join(','));
fs.writeFileSync(rules,JSON.stringify([R0[0]]));r=run([]);const r1=r;fs.writeFileSync(rules,JSON.stringify(r||[]));r=run([]);
check('O1.6 mặc định: 8790 cho dải VCN, không thêm trùng',r1&&r1.some(x=>port(x)===8790&&x.source==='10.0.0.0/16')&&r&&r.filter(x=>port(x)===8790).length===1);
fs.rmSync(tmp,{recursive:true,force:true});
process.exit(summary()?1:0);
