// Web: tải trang, mở bản đồ, chạy phân tích dòng chảy trong trình duyệt – không lỗi JS
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');const PORT=8811;
const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html'});r.end(d)})}).listen(PORT);
(async()=>{let fail=0;const ok=(n,c,i)=>{console.log(c?'  ✓':'  ✗',n,i||'');if(!c)fail++};
 const b=await chromium.launch();const pg=await (await b.newContext({...devices['iPhone 13'],serviceWorkers:'block'})).newPage();await require('./harness').webCfg(pg);
 const errs=[];pg.on('pageerror',e=>errs.push(e.message));await require('./meteo-fixture').routePage(pg);
 await pg.addInitScript(()=>{localStorage.setItem('connuoc_loc',JSON.stringify({lat:10.6948,lon:106.639,name:'Sông Cần Giuộc',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'lo',fish:[],methods:[]}))});
 let t=Date.now();await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(3000);ok('tải trang',true,(Date.now()-t)+' ms');
 await pg.evaluate(()=>document.querySelector('[data-tab="map"]').click());await pg.waitForTimeout(2500);
 ok('mở bản đồ có Leaflet',await pg.evaluate(()=>typeof L==='object'&&!!map));
 t=Date.now();const r=await pg.evaluate(()=>flowFor(10.6948,106.639,true).then(F=>{const R=flowRisk(F);return{flow:!!F.fa,label:R.lvl[0],why:R.why.slice(0,2),up:F.fa.upKm}}));
 ok('phân tích dòng chảy trên web',r.flow&&r.up>=10,`${r.label} · ${r.up.toFixed(1)} km · ${Date.now()-t} ms · ${r.why.join(' | ')}`);
 ok('không lỗi JS',!errs.length,errs.slice(0,3).join(' | '));
 await b.close();srv.close();console.log(fail?`${fail} lỗi`:'web: tất cả đạt');process.exit(fail?1:0)})();
