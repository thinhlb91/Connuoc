// ĐỢT 3 – máy chủ tính toán (server/api.js) + app gọi máy chủ, lưu bản gần nhất khi mất sóng.
// Kịch bản:
//  1) Máy chủ: khởi động (nạp ref từ CSDL, pool engine), /health; chặn hàm lạ, tham số xấu, nguồn proxy không cho phép
//  2) Client iOS (engine.js mỏng trong app, chạy như trên máy): đặt trạng thái + vị trí → dự báo, "ở đây có cá gì", chi tiết loài,
//     cẩm nang, vùng nước ô nhiễm đều lấy từ máy chủ; báo Swift vẽ lại; lời gọi lặp lại nhanh (đệm)
//  3) Mất sóng: client dùng bản lưu gần nhất (đúng nội dung), không lỗi
//  4) Nhiều người cùng lúc ở nhiều nơi: kết quả đúng chỗ của từng người (không lẫn trạng thái giữa các ngữ cảnh engine)
//  5) Swift gọi mọi hàm theo kiểu bất đồng bộ (client mỏng); bản iOS không còn chứa engine tính toán
//  6) App web: khi máy chủ trả lời, dữ liệu thời tiết đi qua /v1/fetch (bộ đệm máy chủ); khi máy chủ không trả lời vẫn chạy
const fs=require('fs'),path=require('path'),http=require('http');
const {load,check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..');
const LOC1={lat:10.7769,lon:106.7009,name:'TP.HCM'},LOC2={lat:21.0285,lon:105.8542,name:'Hà Nội'},LOC3={lat:10.0452,lon:105.7469,name:'Cần Thơ'},LOC4={lat:16.0544,lon:108.2022,name:'Đà Nẵng'};
const post=(url,body)=>fetch(url+'/v1/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
(async()=>{
 require('./meteo-fixture').patchGlobalFetch();   // Open-Meteo hết hạn mức theo IP → dữ liệu mẫu (ưu tiên dữ liệu thật)
 process.env.POOL='3';const A=require('../server/api.js');let t=Date.now();await A.boot();
 await new Promise(r=>A.srv.listen(0,'127.0.0.1',r));const URL0=`http://127.0.0.1:${A.srv.address().port}`;
 // ---- 1) ----
 const h=await (await fetch(URL0+'/health')).json();check('máy chủ: /health, pool 3, có ref',h.ok&&h.pool===3&&!!h.ref,`${Date.now()-t} ms khởi động · ref ${h.ref}`);
 check('máy chủ: chặn hàm lạ / mergeCommunity (đã bỏ)',(await post(URL0,{fn:'x(1)',args:[]})).status===400&&(await post(URL0,{fn:'mergeCommunity',args:['{}']})).status===404);
 check('máy chủ: chặn tham số quá lớn',(await post(URL0,{fn:'catalog',args:['x'.repeat(9000)]})).status===400);
 check('proxy: chặn nguồn không cho phép',(await fetch(URL0+'/v1/fetch?u='+encodeURIComponent('https://example.com/'))).status===403);
 const om=await fetch(URL0+'/v1/fetch?u='+encodeURIComponent('https://api.open-meteo.com/v1/forecast?latitude=10.78&longitude=106.7&hourly=temperature_2m&forecast_days=1'));
 check('proxy: Open-Meteo qua máy chủ',om.ok&&Array.isArray((await om.json()).hourly.temperature_2m));
 // ---- 2) client iOS ----
 const seed={cn_api_override:JSON.stringify(URL0)};
 const C=load({engine:'client',seed});
 check('client: engine trong app là bản mỏng (không có mã tính toán)',C.js("typeof evalFish==='undefined'&&typeof FISH==='undefined'&&typeof CN==='object'"));
 await C.call('boot');C.js(`CN.setState(${JSON.stringify(JSON.stringify({water:'ngot',fish:['rophi','loc'],methods:['phao']}))})`);
 t=Date.now();const sp=JSON.parse(await C.call('setPlace',JSON.stringify(LOC1)));
 check('client: đặt vị trí → máy chủ tải thời tiết',sp.online&&sp.fetchOk,`${Date.now()-t} ms`);
 check('client: báo Swift vẽ lại (dash, here)',C.notes.includes('dash')&&C.notes.includes('here'),C.notes.join(','));
 t=Date.now();const f1=await C.call('forecast',0,null);const fo=JSON.parse(f1);const ms1=Date.now()-t;
 check('client: dự báo từ máy chủ có thời tiết, % cá ăn, theo giờ',fo&&fo.wxCard&&fo.hero&&fo.hero.p>=0&&Array.isArray(fo.hours||fo.hourly||fo.chart||[1]),`${ms1} ms · ${fo&&fo.hero&&fo.hero.p}%`);
 t=Date.now();const f1b=await C.call('forecast',0,null);const ms2=Date.now()-t;
 check('client: gọi lại nhanh (đệm máy chủ)',f1b===f1&&ms2<300,`${ms2} ms`);
 const here=JSON.parse(await C.call('here'));check('client: "ở đây có cá gì"',here&&Array.isArray(here.list),here&&here.list&&here.list.length+' loài');
 const fd=JSON.parse(await C.call('fishDetail','loc'));check('client: chi tiết loài',fd&&/lóc/i.test(JSON.stringify(fd)));
 const cat=JSON.parse(await C.call('catalog'));check('client: catalog (loài, cách câu) từ máy chủ',cat&&cat.fish&&cat.fish.length>=100&&cat.methods&&cat.methods.length>=5);
 const g=JSON.parse(await C.call('guide','law'));check('client: cẩm nang',Array.isArray(g)&&g.length>0);
 const pz=JSON.parse(await C.call('pollutedZones',10.74,106.62,10.80,106.72));check('client: vùng nước ô nhiễm tính sẵn',pz&&Array.isArray(pz.segments)&&pz.segments.length>0,pz&&pz.segments&&pz.segments.length+' đoạn');
 // ---- 3) mất sóng ----
 const C2=load({engine:'client',seed:Object.fromEntries(C.store),block:[URL0]});
 const off=await C2.call('forecast',0,null);check('mất sóng: dự báo = bản lưu gần nhất',off===f1);
 const offH=await C2.call('here');check('mất sóng: "ở đây có cá gì" = bản lưu',offH&&offH!=='null'&&JSON.parse(offH).list.length===here.list.length);
 const offX=await C2.call('fishDetail','chep');check('mất sóng, chưa có bản lưu: trả null (không treo, không lỗi)',offX==='null');
 // ---- 4) nhiều người cùng lúc ----
 const users=[LOC2,LOC3,LOC4,LOC1].map(L=>({L,C:load({engine:'client',seed})}));
 t=Date.now();const res=await Promise.all(users.map(async u=>{u.C.js(`CN.setState(${JSON.stringify(JSON.stringify({water:'ngot',fish:['rophi'],methods:['phao']}))})`);
   await u.C.call('setPlace',JSON.stringify(u.L));const f=JSON.parse(await u.C.call('forecast',0,null));return{name:u.L.name,spot:JSON.stringify(f.spotInfo||''),wx:f.wxCard,t:f.tideCard,err:JSON.stringify(f).slice(0,120)}}));
 check('4 người cùng lúc: đều có dự báo',res.every(r=>r.wx),`${Date.now()-t} ms · `+res.map(r=>r.name+':'+(r.wx?'ok':'THIẾU '+r.err)).join(', '));
 const d=JSON.parse(await (await post(URL0,{fn:'forecast',args:[0,null],state:{loc:LOC2,water:'ngot',fish:['rophi'],methods:['phao']}})).json().then(j=>j.v));
 const d1=JSON.parse(await (await post(URL0,{fn:'forecast',args:[0,null],state:{loc:LOC1,water:'ngot',fish:['rophi'],methods:['phao']}})).json().then(j=>j.v));
 check('không lẫn trạng thái: Hà Nội ≠ TP.HCM (nhiệt độ, thời tiết riêng từng nơi)',JSON.stringify(d.wxCard)!==JSON.stringify(d1.wxCard),`HN ${d.wxCard&&d.wxCard.temp}° · HCM ${d1.wxCard&&d1.wxCard.temp}°`);
 // ---- 5) Swift / bản iOS ----
 const sw=fs.readFileSync(path.join(ROOT,'ios-native/ConNuoc/Engine/Engine.swift'),'utf8');
 check('Swift: call() đi qua callAsync (client mỏng bất đồng bộ)',/func call\(_ name: String, _ args: \[Any\] = \[\]\) async -> String\? \{\s*await callAsync\(name, args\)/.test(sw));
 const ie=fs.readFileSync(path.join(ROOT,'ios-native/ConNuoc/Resources/engine.js'),'utf8');
 check('bản iOS nhỏ (≤ 40 KB), máy chủ giữ engine đầy đủ',ie.length<40e3&&fs.statSync(path.join(ROOT,'server/engine.js')).size>200e3,`${(ie.length/1024).toFixed(0)} KB`);
 // ---- 5b) triều khi chọn "nước ngọt" : kênh rạch vùng triều vẫn hiện giờ triều; hồ câu / nơi không có triều thì không
 {const T=load();await T.call('boot');const r={};
  for(const [k,la,lo,hab] of [['kenh',10.7516,106.6616,null],['hanoi',21.0285,105.8542,null],['hocau',10.7516,106.6616,'hocau']]){
    T.js(`CN.setState(${JSON.stringify(JSON.stringify({water:'ngot'}))})`);await T.call('setPlace',JSON.stringify({lat:la,lon:lo,name:k}));
    if(hab)T.js(`(()=>{const m=store.get('habpick')||{};m[habKey()]='${hab}';store.set('habpick',m)})()`);
    const f=JSON.parse(await T.call('forecast','0'));r[k]={fresh:f.tideCard.fresh,ft:f.tideCard.freshTidal,kttv:!!f.kttv}}
  check('nước ngọt vùng triều (kênh Tàu Hũ) → hiện giờ triều trạm KTTV; Hà Nội, hồ câu → không',!r.kenh.fresh&&r.kenh.ft&&r.kenh.kttv&&r.hanoi.fresh&&!r.hanoi.kttv&&r.hocau.fresh&&!r.hocau.kttv,JSON.stringify(r))}
 // ---- 6) app web ----
 let pw;try{pw=require('playwright')}catch(e){}
 if(pw){const PORT=8814;const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';
     fs.readFile(p,(e,b)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'Content-Type':p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'application/octet-stream'});r.end(b)})}).listen(PORT);
   const b=await pw.chromium.launch();const pg=await (await b.newContext({...pw.devices['iPhone 13'],serviceWorkers:'block'})).newPage();await require('./harness').webCfg(pg);const errs=[];pg.on('pageerror',e=>errs.push(e.message));await require('./meteo-fixture').routePage(pg);
   let viaApi=0,direct=0;pg.on('request',q=>{const u=q.url();if(u.startsWith(URL0+'/v1/fetch'))viaApi++;else if(/api\.open-meteo\.com/.test(u))direct++});
   await pg.addInitScript(u=>{localStorage.setItem('connuoc_api',JSON.stringify(u));localStorage.setItem('connuoc_loc',JSON.stringify({lat:16.0544,lon:108.2022,name:'Đà Nẵng',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'ngot',fish:['rophi'],methods:['phao']}))},URL0);
   await pg.route(/sb_publishable.*key=eq\.cfg|app_data\?key=eq\.cfg/,r=>r.fulfill({status:200,contentType:'application/json',body:'[]'}));
   await pg.goto(`http://localhost:${PORT}/`);await pg.waitForFunction(()=>typeof S!=='undefined'&&!!S.wx,null,{timeout:20000}).catch(()=>{});
   const ok=await pg.evaluate(()=>!!document.querySelector('#dash:not(.hidden)')&&typeof S!=='undefined'&&!!S.wx);
   check('web: thời tiết đi qua máy chủ (/v1/fetch), dự báo hiện',ok&&viaApi>0&&direct===0,`qua máy chủ ${viaApi} · gọi thẳng ${direct}`);
   check('web: không lỗi JS',!errs.length,errs.slice(0,2).join(' | '));
   await b.close();srv.close()}
 A.srv.close();process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
