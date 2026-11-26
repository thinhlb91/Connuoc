// ỐNG KÍNH – KIỂM ĐỊNH MÔ HÌNH THẬT (chỉ chạy khi có dịch vụ AI thật: VISION_REAL_URL=http://127.0.0.1:8790 [VISION_TOKEN=…])
// Tập kiểm tra: server/vision/protos/eval.json – ảnh iNaturalist của NGƯỜI CHỤP KHÁC với ảnh mẫu (tools/lens_protos.py).
// Testcase:
//  L7.1 độ chính xác nhận diện loài (BÁO CÁO, mục tiêu top-1 ≥ 60%, top-3 ≥ 80% – chưa đạt thì in ⚠, không làm test thất bại)
//  L7.5 loài câu phổ biến (lóc, rô phi, trê, chép, tra…) – báo cáo riêng: ngoài đời người dùng chụp các loài này nhiều nhất
//  L7.2 AN TOÀN: ảnh cá nóc → app hiện cảnh báo "KHÔNG ĂN" (deadly ≥ 10%) – ngưỡng ≥ 90%
//  L7.3 báo động giả: ảnh cá không độc bị cảnh báo deadly – báo cáo tỉ lệ (≤ 15%)
//  L7.4 thời gian /fish trung bình ≤ 15 s trên máy này
// In thêm: độ chính xác từng loài, các cặp hay nhầm → docs/ONG_KINH.md
const fs=require('fs'),path=require('path');const {load,check,summary}=require('./harness');
const U=process.env.VISION_REAL_URL,CACHE=process.env.L7_CACHE;if(!U&&!(CACHE&&fs.existsSync(CACHE))){console.log('  · bỏ qua: chưa đặt VISION_REAL_URL (cần dịch vụ AI chạy mô hình thật)');process.exit(0)}
const P=path.join(__dirname,'..','server/vision/protos');
(async()=>{
 const E=load();await E.call('boot');
 const ev=JSON.parse(fs.readFileSync(path.join(P,'eval.json'),'utf8')),nm=JSON.parse(fs.readFileSync(path.join(P,'names.json'),'utf8'));
 const inv={};for(const [k,v] of Object.entries(nm))inv[v[0]]=k;
 const names=JSON.parse(await E.call('lensCands'));const lim=+(process.env.EVAL_MAX||9999);
 let n=0,t1=0,t3=0,ms=0,pn=0,pw=0,fa=0,fn=0,cmn=0,cm1=0;const per={},conf={};const COMMON=['loc','rophi','tre','rodong','chep','me','tram','sacran','tra','lang','bongtuong','diec'];
 const cache=CACHE&&fs.existsSync(CACHE)?JSON.parse(fs.readFileSync(CACHE,'utf8')):{};const save=()=>{if(CACHE)fs.writeFileSync(CACHE,JSON.stringify(cache))};
 // khoá tính được của kết quả: khoá FISH, hoặc khoá 'safe_…' (loài độc/quý hiếm không có trong FISH) theo names.json
 const keyOf=x=>x.key||inv[x.sci]||inv[x.name]||null;
 for(const it of ev.slice(0,lim)){let j=cache[it.url];
   if(!j){if(!U)continue;let buf;try{buf=Buffer.from(await (await fetch(it.url)).arrayBuffer())}catch(e){continue}
     const t=Date.now();const r=await fetch(U+'/fish',{method:'POST',headers:{'Content-Type':'application/json','X-Vision-Token':process.env.VISION_TOKEN||''},body:JSON.stringify({img:buf.toString('base64'),names})});
     if(!r.ok)continue;j=await r.json();j.ms=Date.now()-t;cache[it.url]={cands:j.cands,ms:j.ms};save()}
   ms+=j.ms||0;n++;
   const res=JSON.parse(E.js(`JSON.stringify(lensFishResult(${JSON.stringify(j.cands)},{}))`));
   const top=res.top.map(keyOf);const ok1=top[0]===it.key,ok3=top.includes(it.key);t1+=ok1;t3+=ok3;
   if(COMMON.includes(it.key)){cmn++;cm1+=ok1}
   const p=per[it.key]||(per[it.key]={n:0,ok:0});p.n++;p.ok+=ok1;if(!ok1){const c=`${it.key}→${top[0]}`;conf[c]=(conf[c]||0)+1}
   const deadly=res.warn&&res.warn.level==='deadly';
   if(it.key==='noc'||it.key.startsWith('safe_synanceia')){pn++;pw+=deadly}else{fn++;fa+=deadly}
   if(n%25===0)console.log(`    … ${n} ảnh: top-1 ${(t1/n*100).toFixed(0)}%, top-3 ${(t3/n*100).toFixed(0)}%`)}
 const a1=t1/n,a3=t3/n;
 const soft=(n2,ok,i)=>console.log(ok?'  ✓':'  ⚠',n2,i,ok?'':'(chưa đạt mục tiêu – báo cáo)');
 soft('L7.1 top-1 (mục tiêu ≥ 60%)',a1>=.6,`${(a1*100).toFixed(1)}% trên ${n} ảnh kiểm tra`);
 soft('L7.1 top-3 (mục tiêu ≥ 80%)',a3>=.8,`${(a3*100).toFixed(1)}%`);
 soft('L7.5 loài câu phổ biến: top-1',true,`${(cm1/cmn*100).toFixed(0)}% trên ${cmn} ảnh`);
 check('L7.2 cá nóc → cảnh báo KHÔNG ĂN ≥ 90%',pn>0&&pw/pn>=.9,`${pw}/${pn} ảnh cá nóc`);
 check('L7.3 báo động giả cá nóc ≤ 15%',fn>0&&fa/fn<=.15,`${fa}/${fn} ảnh cá khác (${(fa/fn*100).toFixed(1)}%)`);
 check('L7.4 thời gian /fish trung bình ≤ 15 s',ms/n<=15000,`${(ms/n/1000).toFixed(1)} s`);
 const worst=Object.entries(per).filter(([,v])=>v.n>=2).sort((x,y)=>x[1].ok/x[1].n-y[1].ok/y[1].n).slice(0,12);
 const conf10=Object.entries(conf).sort((x,y)=>y[1]-x[1]).slice(0,10);
 const rep={at:new Date().toISOString(),n,top1:a1,top3:a3,common:{n:cmn,top1:cm1/cmn},puffer:{n:pn,warned:pw},falseAlarm:{n:fn,warned:fa},avgMs:Math.round(ms/n),worst:worst.map(([k,v])=>[k,v.ok,v.n]),confusions:conf10};
 fs.writeFileSync(path.join(P,'eval-report.json'),JSON.stringify(rep,null,1));
 console.log('  loài kém nhất:',worst.map(([k,v])=>`${k} ${v.ok}/${v.n}`).join(', '));
 console.log('  hay nhầm:',conf10.map(([k,v])=>`${k} ×${v}`).join(', '));
 process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
