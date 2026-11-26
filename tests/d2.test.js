// ĐỢT 2 – dữ liệu tham khảo lên CSDL (app_data.ref), app không đóng gói dữ liệu.
// Kịch bản:
//  1) Mã nguồn & bản build: 6 tệp dữ liệu đã rời src/ sang refdata/; assets/, index.html, engine.js không chứa dữ liệu loài/ảnh
//  2) CSDL: app_data.ref đọc được bằng khoá công khai và GIỐNG HỆT dữ liệu nguồn refdata/ (tools/ref_build.js)
//  3) Công cụ (job dữ liệu) đọc được refdata/
//  4) App web: lần đầu (chưa có bản lưu) tải từ CSDL rồi chạy bình thường; lần sau CSDL không trả lời vẫn chạy bằng bản lưu;
//     lần đầu mà mất mạng → báo cần mạng (không treo, không màn hình trắng)
const fs=require('fs'),path=require('path'),http=require('http'),{execFileSync}=require('child_process');
const {check,summary,CFG,webCfg}=require('./harness');
const ROOT=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const DATA=['data.js','species2.js','bite.js','sci.js','vnsrc.js','fishphotos.js'];
(async()=>{
 // ---- 1) ----
 check('6 tệp dữ liệu đã rời src/ sang refdata/',DATA.every(f=>!fs.existsSync(path.join(ROOT,'src',f))&&fs.existsSync(path.join(ROOT,'refdata',f))));
 const built=[...fs.readdirSync(path.join(ROOT,'assets')).filter(f=>f.endsWith('.js')).map(f=>'assets/'+f),'index.html','ios-native/ConNuoc/Resources/engine.js','server/engine.js'];
 const leak=built.filter(f=>/inaturalist-open-data|const FISH=\{|const SPOTS=\[|const BEHAV=\{|Hồ Dầu Tiếng/.test(rd(f)));
 check('bản build không đóng gói dữ liệu loài / điểm câu / ảnh',!leak.length,leak.join(', '));
 // ---- 2) ----
 const {refData}=require('../tools/ref_build');const src=refData();
 const db=await (await fetch(CFG.db+'/rest/v1/app_data?key=eq.ref&select=data,updated_at',{headers:{apikey:CFG.key}})).json();
 check('CSDL có app_data.ref (đọc bằng khoá công khai)',db[0]&&db[0].data&&db[0].data.v===2,db[0]&&db[0].updated_at);
 const same=db[0]&&db[0].data.json===JSON.stringify(src);   // chuỗi JSON: giữ đúng thứ tự khoá
 check('dữ liệu CSDL = refdata/ (đã đẩy bản mới nhất)',same,same?`${Object.keys(src.FISH).length} loài, ${src.SPOTS.length} điểm câu`:'khác – chạy tools/ref_build.js');
 // ---- 3) ----
 const fk=JSON.parse(execFileSync(process.execPath,[path.join(ROOT,'tools','fishkeys.js')]).toString());
 check('công cụ đọc refdata/ (fishkeys)',Object.keys(fk.FISH).length===Object.keys(src.FISH).length);
 // ---- 4) ----
 let pw;try{pw=require('playwright')}catch(e){}
 if(!pw){check('web: có playwright',false);process.exit(summary()?1:0)}
 const PORT=8813;const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';
   fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'Content-Type':p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(PORT);
 const b=await pw.chromium.launch();const ctx=await b.newContext({...pw.devices['iPhone 13'],serviceWorkers:'block'});
 const seed=()=>{localStorage.setItem('connuoc_loc',JSON.stringify({lat:10.7769,lon:106.7009,name:'TP.HCM',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'ngot',fish:['rophi'],methods:['phao']}))};
 // a) lần đầu: chưa có bản lưu
 let pg=await ctx.newPage();await require('./harness').webCfg(pg);let errs=[];pg.on('pageerror',e=>errs.push(e.message));await require('./meteo-fixture').routePage(pg);await pg.addInitScript(seed);
 let refReq=0;pg.on('request',q=>{if(/app_data\?key=eq\.ref&select=data/.test(q.url()))refReq++});
 await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(3500);
 const a=await pg.evaluate(()=>({fish:Object.keys(FISH).length,spots:SPOTS.length,cached:!!localStorage.getItem('connuoc_ref2'),waters:Object.keys(WATERS).join(),dash:!!document.querySelector('#dash:not(.hidden)')}));
 check('web lần đầu: tải từ CSDL, đúng dữ liệu & thứ tự, lưu bản trên máy',refReq>=1&&a.fish===Object.keys(src.FISH).length&&a.cached&&a.waters===Object.keys(src.WATERS).join(),JSON.stringify(a));
 check('web lần đầu: không lỗi JS',!errs.length,errs.slice(0,2).join(' | '));
 // b) lần sau: CSDL không trả lời → vẫn chạy bằng bản lưu
 await pg.close();pg=await ctx.newPage();await require('./harness').webCfg(pg);errs=[];pg.on('pageerror',e=>errs.push(e.message));await require('./meteo-fixture').routePage(pg);
 await pg.route(/supabase\.co\/rest\/v1\/app_data\?key=eq\.ref/,r=>r.abort());
 await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(3000);
 const bb=await pg.evaluate(()=>({fish:Object.keys(FISH).length,tabs:document.querySelectorAll('nav.tabs [data-tab]').length}));
 check('web lần sau: CSDL không trả lời vẫn chạy bằng bản lưu',bb.fish>=100&&bb.tabs===4&&!errs.length,JSON.stringify(bb)+' '+errs.slice(0,2).join(' | '));
 // c) lần đầu mà mất mạng
 const ctx2=await b.newContext({...pw.devices['iPhone 13'],serviceWorkers:'block'});pg=await ctx2.newPage();await require('./harness').webCfg(pg);
 await pg.route(/supabase\.co/,r=>r.abort());await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(2500);
 check('web lần đầu mất mạng: báo cần mạng',/Cần kết nối mạng để tải dữ liệu lần đầu/.test(await pg.evaluate(()=>document.body.innerText)));
 await b.close();srv.close();
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
