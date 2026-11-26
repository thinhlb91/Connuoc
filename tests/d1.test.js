// ĐỢT 1 – bỏ cộng đồng + dữ liệu cá nhân (nhật ký, ảnh pha bắt, hộp đồ nghề, chia sẻ, bản đồ cộng đồng).
// Kịch bản:
//  1) Mã nguồn & bản build: không còn mô-đun / hàm / phần giao diện cộng đồng & nhật ký (web, engine iOS, Swift)
//  2) Engine dùng chung (iOS): không còn API cộng đồng/nhật ký; API dự báo, điểm câu, vùng nước vẫn chạy
//  3) App web (Chromium, iPhone 13): 4 tab Dự báo · Bản đồ · Ống kính · Cẩm nang (không còn tab cộng đồng / nhật ký); bản đồ, điểm câu, cẩm nang mở được,
//     không còn nút ghi/chia sẻ pha bắt, không lỗi JS
//  4) Chính sách quyền riêng tư khớp app: không còn nhật ký/chia sẻ, có nêu máy chủ tính toán
const fs=require('fs'),path=require('path'),http=require('http');
const {load,check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
const ls=(d,re)=>fs.readdirSync(path.join(ROOT,d),{recursive:true}).filter(f=>re.test(f)).map(f=>path.join(d,f));

(async()=>{
 // ---- 1) mã nguồn & bản build ----
 check('không còn src/community.js',!fs.existsSync(path.join(ROOT,'src/community.js')));
 check('build.py không còn mô-đun community',!/'community'/.test(rd('src/build.py')));
 const BAD=/getCatches|setCatches|openCatch|saveCatch|catchSheet|catchListHTML|commOn\(|commQuery|commAuth|shared_catches|deleteAllShared|renderLog|renderBox|exportData|importData|putPhoto|getPhoto|data-addat|data-tab="add"|data-tab="log"/;
 const web=[...ls('src',/\.(js|html)$/).filter(f=>!/node_modules|suncalc/.test(f)),...ls('assets',/\.js$/),'index.html'];
 const hitW=web.filter(f=>BAD.test(rd(f)));check('web (src + assets + index.html) sạch hàm/giao diện nhật ký & cộng đồng',!hitW.length,hitW.join(', '));
 const eng=rd('server/engine.js')+rd('ios-native/ConNuoc/Resources/engine.js');check('engine (máy chủ + iOS) sạch',!BAD.test(eng),(eng.match(BAD)||[])[0]);
 const sw=ls('ios-native/ConNuoc',/\.swift$/);
 check('Swift: không còn LogView / CatchStore',!sw.some(f=>/LogView|CatchStore/.test(f))&&!sw.some(f=>/LogView|CatchStore|CatchEditView|commIn|deleteAllShared|CommCell|\.share\(|pubState|catchCond/.test(rd(f))),
   sw.filter(f=>/LogView|CatchStore|CatchEditView|commIn|deleteAllShared|CommCell/.test(rd(f))).join(', '));
 check('Swift: TabView 4 tab (Dự báo · Bản đồ · Ống kính · Cẩm nang), không còn nhật ký/cộng đồng',(rd('ios-native/ConNuoc/App/ConNuocApp.swift').match(/\.tabItem/g)||[]).length===4&&/LensView\(\)/.test(rd('ios-native/ConNuoc/App/ConNuocApp.swift')));
 // ---- 4) chính sách ----
 const pv=rd('privacy.html');check('privacy.html: không còn nhật ký / chia sẻ cộng đồng, có máy chủ tính toán',!/Bản đồ cộng đồng|Xoá mọi bài|Nhật ký pha bắt/.test(pv)&&/máy chủ Con Nước/.test(pv));
 // ---- 2) engine dùng chung ----
 const E=load();
 const api=E.js('Object.keys(CN)');const gone=['share','unshare','commIn','commSync','getCatches','setCatches','whyNot','catchCond','deleteAllShared','hide'].filter(k=>api.includes(k));
 check('engine: không còn API cộng đồng/nhật ký',!gone.length,gone.join(','));
 const keep=['forecast','spots','waterInfo','waterRisk','mapSpots','pollutedZones','catalog','cdSync'].filter(k=>!api.includes(k));
 check('engine: còn đủ API dự báo/bản đồ',!keep.length,keep.join(','));
 const cat=JSON.parse(await E.call('catalog'));check('engine: catalog có loài cá',cat&&cat.fish&&cat.fish.length>=70,cat&&cat.fish&&cat.fish.length+' loài');
 // ---- 3) app web ----
 let pw;try{pw=require('playwright')}catch(e){}
 if(!pw){check('web: có playwright',false);process.exit(summary()?1:0)}
 const PORT=8812;const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';
   fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'Content-Type':p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(PORT);
 const b=await pw.chromium.launch();const pg=await (await b.newContext({...pw.devices['iPhone 13'],serviceWorkers:'block'})).newPage();await require('./harness').webCfg(pg);
 const errs=[];pg.on('pageerror',e=>errs.push(e.message));await require('./meteo-fixture').routePage(pg);
 await pg.addInitScript(()=>{localStorage.setItem('connuoc_loc',JSON.stringify({lat:10.7769,lon:106.7009,name:'TP.HCM',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'ngot',fish:['ro_phi'],methods:['phao']}))});
 await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(3000);
 const tabs=await pg.evaluate(()=>[...document.querySelectorAll('nav.tabs [data-tab]')].map(b=>b.dataset.tab));
 check('web: 4 tab dash · map · lens · guide',JSON.stringify(tabs)==='["dash","map","lens","guide"]',tabs.join(','));
 check('web: không còn trang Nhật ký / form Ghi pha bắt',await pg.evaluate(()=>!document.getElementById('log')&&!document.getElementById('catchSheet')));
 await pg.evaluate(()=>document.querySelector('[data-tab="map"]').click());await pg.waitForTimeout(2500);
 const mf=await pg.evaluate(()=>[...document.querySelectorAll('#mapFilter [data-mf]')].map(b=>b.textContent));
 check('web: bộ lọc bản đồ không còn "của tôi" / "Cộng đồng"',mf.length>3&&!mf.some(t=>/của tôi|Cộng đồng/.test(t)),mf.join(' | '));
 await pg.evaluate(()=>openSpot(0));await pg.waitForTimeout(300);
 const det=await pg.evaluate(()=>document.getElementById('detBody').innerText);
 check('web: chi tiết điểm câu không còn "Ghi pha bắt" / "Pha bắt của bạn"',det.length>50&&!/Ghi pha bắt|Pha bắt của bạn/.test(det));
 await pg.evaluate(()=>{document.getElementById('detSheet').classList.add('hidden');document.querySelector('[data-tab="guide"]').click()});await pg.waitForTimeout(800);
 const gd=await pg.evaluate(()=>({priv:!!document.getElementById('privCard'),del:!!document.getElementById('privDel'),txt:(document.getElementById('privCard')||{}).innerText||''}));
 check('web: thẻ quyền riêng tư mới, không còn nút xoá bài đã chia sẻ',gd.priv&&!gd.del&&/công cụ dự báo/.test(gd.txt));
 await pg.evaluate(()=>openFishInfo('ro_phi'));await pg.waitForTimeout(300);
 check('web: thông tin loài không còn mục nhật ký',!/Nhật ký của bạn/.test(await pg.evaluate(()=>document.getElementById('detBody').innerText)));
 check('web: không lỗi JS',!errs.length,errs.slice(0,3).join(' | '));
 await b.close();srv.close();
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
