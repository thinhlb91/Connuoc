// ỐNG KÍNH – BƯỚC 3: giao diện web (tab Ống kính, Soi chỗ câu, Soi con cá) chạy với máy chủ API thật + dịch vụ AI giả lập.
// Testcase:
//  L3.1 tab Ống kính trên thanh điều hướng, mở ra có 4 chế độ, nút chụp / chọn ảnh
//  L3.2 ảnh gửi đi: JPEG ≤ 1024 px, KHÔNG còn EXIF (ảnh gốc 2000×1500 có EXIF)
//  L3.3 Soi chỗ câu: vòng đánh số trên ảnh, thẻ từng vùng (lý do, loài, cách câu), chip màu nước, cảnh báo cống
//  L3.4 MỘT lần bấm (24/11/2026): thẻ kết luận ô nhiễm hiện ngay (đang chờ AI) → tự cập nhật: nhận xét AI + chỗ câu; không còn nút "Phân tích sâu"
//  L3.5 Soi con cá: chọn vật so cỡ → rô phi, có chiều dài; kéo chấm đuôi → chiều dài đổi
//  L3.6 cá nóc (máy chủ trả cá nóc 15%, đứng thứ 2) → thẻ "KHÔNG ĂN", không có chip "Ăn được"
//  L3.7 mất sóng: báo "Không có sóng", ảnh giữ tạm (1 mục); có sóng lại → tự gửi, có kết quả, hàng chờ trống
//  L3.8 không lỗi JS
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const ROOT=path.join(__dirname,'..');const wait=ms=>new Promise(r=>setTimeout(r,ms));
let fail=0;const ok=(n,c,i)=>{console.log(c?'  ✓':'  ✗',n,i||'');if(!c)fail++};
const txtNum=s=>s?parseFloat(s.replace(',','.')):NaN;
(async()=>{
 require('./meteo-fixture').patchGlobalFetch();
 const VP=19300+Math.floor(Math.random()*400),TOK='t'+Date.now();
 const py=spawn('python3',[path.join(ROOT,'server/vision/service.py')],{env:{...process.env,VISION_FAKE:'1',VISION_PORT:String(VP),VISION_TOKEN:TOK,FAKE_DEEP_S:'1'},stdio:'ignore'});
 for(let i=0;i<50;i++){try{if((await fetch(`http://127.0.0.1:${VP}/health`)).ok)break}catch(e){}await wait(100)}
 Object.assign(process.env,{VISION_URL:`http://127.0.0.1:${VP}`,VISION_TOKEN:TOK,POOL:'1',DEEP_AVG_S:'2'});
 const A=require('../server/api.js');await A.boot();await new Promise(r=>A.srv.listen(0,'127.0.0.1',r));const API=`http://127.0.0.1:${A.srv.address().port}`;
 const PORT=8830+Math.floor(Math.random()*100);
 const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}
   r.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(PORT);
 const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});const ctx=await b.newContext({...devices['iPhone 13'],serviceWorkers:'block',permissions:['camera']});const pg=await ctx.newPage();await require('./harness').webCfg(pg);
 const errs=[];pg.on('pageerror',e=>errs.push(e.message));await require('./meteo-fixture').routePage(pg);
 await pg.addInitScript(api=>{localStorage.setItem('connuoc_loc',JSON.stringify({lat:10.7516,lon:106.6616,name:'Kênh Tàu Hũ',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'ngot',fish:[],methods:[]}));
   localStorage.setItem('connuoc_api_override',JSON.stringify(api))},API);
 const sent=[];pg.on('request',r=>{if(r.url().endsWith('/v1/vision')&&r.method()==='POST')try{sent.push(JSON.parse(r.postData()))}catch(e){}});
 await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(2500);
 // L3.1
 await pg.click('[data-tab="lens"]');await pg.waitForTimeout(400);
 const modes=await pg.$$eval('#lensModes button',x=>x.map(b=>b.textContent.trim()));
 ok('L3.1 tab Ống kính: 4 chế độ, nút chụp/chọn ảnh',modes.length===4&&await pg.isVisible('label[for="lensCamIn"]')&&await pg.isVisible('label[for="lensGalIn"]'),modes.join(' · '));
 // L3.2 + L3.3
 await pg.setInputFiles('#lensGalIn',path.join(__dirname,'fixtures/lens_big_exif.jpg'));
 await pg.waitForSelector('.lpol',{timeout:30000}).catch(()=>{});const tq=await pg.textContent('#lensBody');
 await pg.waitForSelector('.lzone',{timeout:30000}).catch(()=>{});const tf=await pg.textContent('#lensBody');
 ok('L3.4 một lần bấm: thẻ kết luận hiện ngay kèm "AI đang xem kỹ ảnh" → tự cập nhật nhận xét AI, không còn nút Phân tích sâu',/AI đang xem kỹ ảnh|xếp hàng/.test(tq)&&/🤖/.test(tf)&&!/AI đang xem kỹ ảnh/.test(tf)&&!(await pg.$('#lensDeep')),(tf.match(/🤖[^.]*\./)||[''])[0]);
 const img=sent[0]&&Buffer.from(sent[0].img,'base64');
 const dims=img?(()=>{for(let i=2;i<img.length-9;){if(img[i]!==0xFF)break;const m=img[i+1],l=img.readUInt16BE(i+2);if(m>=0xC0&&m<=0xC2)return[img.readUInt16BE(i+7),img.readUInt16BE(i+5)];i+=2+l}return null})():null;
 ok('L3.2 ảnh gửi đi ≤ 1024 px, không EXIF',img&&dims&&Math.max(...dims)<=1024&&!img.includes(Buffer.from('Exif\0'))&&!img.includes(Buffer.from('TestCam')),dims&&dims.join('×')+` · ${Math.round(img.length/1024)} KB`);
 const zn=await pg.$$eval('.lzone',x=>x.map(z=>z.textContent));const nums=await pg.$$eval('#lensSvg [data-lz]',x=>x.length);
 const pills=await pg.$$eval('#lensBody .pill',x=>x.map(p=>p.textContent));
 ok('L3.3 Soi chỗ câu: vòng số trên ảnh + thẻ vùng có lý do, loài, cách câu',zn.length===2&&nums===2&&zn.every(t=>/Vì sao/.test(t)&&/Cá /.test(t)),zn.map(t=>t.slice(0,40)).join(' | '));
 ok('L3.3 chip màu nước + cảnh báo cống',pills.some(t=>/phù sa/.test(t))&&pills.some(t=>/Cống/.test(t)),pills.join(' · '));
 // L3.9 người dùng tự báo nước đen, hôi → chip "(bạn báo)" + cảnh báo không giữ cá ăn; có thẻ dữ liệu ô nhiễm nơi này
 await pg.click('[data-luw="den"]');await pg.waitForTimeout(200);const tw=await pg.textContent('#lensBody');
 ok('L3.9 báo "Nước đen, hôi" → chip (bạn báo) + kết luận ≥ nặng, không nên ăn, khớp mùi',/Nước đen, hôi \(bạn báo\)/.test(tw)&&/Ô nhiễm (rất )?nặng/.test(tw)&&/Không nên ăn/.test(tw)&&/Bạn báo nước hôi/.test(tw),(tw.match(/Ô nhiễm[^(]*\(\d\/4\)/)||[''])[0]);
 ok('L3.9 có thẻ "Dữ liệu bản đồ nơi này" (đã gộp vào kết luận)',/Dữ liệu bản đồ nơi này/.test(tw),(tw.match(/Dữ liệu bản đồ nơi này: [^T]{0,30}/)||[''])[0]);
 await pg.click('[data-luw="den"]');
 // L3.5
 await pg.click('[data-lm="fish"]');await pg.click('[data-lref0="lon"]');await pg.setInputFiles('#lensGalIn',path.join(__dirname,'fixtures/lens_fish.jpg'));
 await pg.waitForSelector('[data-mk="tail"]',{timeout:30000}).catch(()=>{});
 const t1=await pg.textContent('#lensBody');const cm1=(t1.match(/([\d,]+) cm ±/)||[])[1];
 const box=await pg.$eval('[data-mk="tail"]',e=>{const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}}).catch(()=>null);
 if(box){await pg.mouse.move(box.x,box.y);await pg.mouse.down();await pg.mouse.move(box.x-60,box.y,{steps:5});await pg.mouse.up();await pg.waitForTimeout(300)}
 const t2=await pg.textContent('#lensBody');const cm2=(t2.match(/([\d,]+) cm ±/)||[])[1];
 ok('L3.5 Soi con cá: rô phi + chiều dài theo lon',/Cá rô phi/.test(t1)&&!!cm1,`${cm1} cm`);
 ok('L3.5 kéo chấm đuôi → chiều dài đổi (ngắn lại)',txtNum(cm2)<txtNum(cm1),`${cm1} → ${cm2} cm`);
 // L3.6
 await pg.route('**/v1/vision',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({v:'null',left:9,raw:{cands:[{name:'Oreochromis niloticus',p:.8},{name:'Takifugu',p:.15},{name:'Anabas testudineus',p:.05}],fishBox:[.1,.3,.9,.6],refBox:null,w:800,h:600}})}));
 await pg.setInputFiles('#lensGalIn',path.join(__dirname,'fixtures/lens_fish.jpg'));await pg.waitForSelector('.lwarn',{timeout:20000}).catch(()=>{});
 const t3=await pg.textContent('#lensBody');
 ok('L3.6 cá nóc 15% (không đứng đầu) → thẻ KHÔNG ĂN, không có "Ăn được"',/KHÔNG ĂN/.test(t3)&&!/✓ Ăn được/.test(t3));
 await pg.unroute('**/v1/vision');
 // L3.7
 await pg.click('[data-lm="spot"]');await pg.route('**/v1/vision',r=>r.abort());
 await pg.setInputFiles('#lensGalIn',path.join(__dirname,'fixtures/lens_big_exif.jpg'));await pg.waitForTimeout(1500);
 const q1=await pg.evaluate(()=>JSON.parse(localStorage.getItem('connuoc_lensq')||'[]').length);const t4=await pg.textContent('#lensBody');
 ok('L3.7 mất sóng: báo không có sóng, giữ tạm 1 ảnh',/Không có sóng/.test(t4)&&q1===1);
 await pg.unroute('**/v1/vision');await pg.evaluate(()=>dispatchEvent(new Event('online')));
 await pg.waitForSelector('.lzone',{timeout:30000}).catch(()=>{});
 const q2=await pg.evaluate(()=>JSON.parse(localStorage.getItem('connuoc_lensq')||'[]').length);
 const t5=await pg.textContent('#lensBody');ok('L3.7 có sóng lại: tự gửi, có kết quả, hàng chờ trống',q2===0&&(await pg.$$('.lzone')).length>0,`hàng chờ ${q2} · ${t5.slice(0,120)}`);
 // L3.10 chụp thông minh: camera trực tiếp (camera giả của Chromium) + cảm biến nghiêng giả lập:
 //  máy nghiêng 20° → bảo nghiêng thêm, chưa chụp; nghiêng 60° và đứng yên → tự chụp 5 khung, ghép, gửi ảnh ≤ 1024 px, có kết quả
 await pg.click('[data-lm="spot"]');const n0=sent.length;await pg.click('#lsStart');await pg.waitForSelector('#lsVid',{timeout:8000}).catch(()=>{});
 const tilt=async(beta,ms)=>{const t0=Date.now();while(Date.now()-t0<ms){await pg.evaluate(bb=>dispatchEvent(Object.assign(new Event('deviceorientation'),{beta:bb})),beta);await pg.waitForTimeout(60)}};
 await tilt(70,1500);const m1=await pg.textContent('#lsMsg').catch(()=>'');const n1=sent.length;
 await tilt(30,2500);await pg.waitForSelector('.lzone',{timeout:30000}).catch(()=>{});
 const sm=sent.slice(n0).pop();const simg=sm&&Buffer.from(sm.img,'base64');
 const sd=simg?(()=>{for(let i=2;i<simg.length-9;){if(simg[i]!==0xFF)break;const mk=simg[i+1],l=simg.readUInt16BE(i+2);if(mk>=0xC0&&mk<=0xC2)return[simg.readUInt16BE(i+7),simg.readUInt16BE(i+5)];i+=2+l}return null})():null;
 const zc=await pg.locator('.lzone').count();
 ok('L3.10 nghiêng 20° → bảo nghiêng thêm, chưa chụp',/Nghiêng máy xuống thêm/.test(m1)&&n1===n0,m1);
 ok('L3.10 nghiêng 60° đứng yên → tự chụp 5 khung, gửi ảnh ≤ 1024 px, có kết quả',sent.length>n0&&sd&&Math.max(...sd)<=1024&&zc>0,sd&&sd.join('×'));
 ok('L3.8 không lỗi JS',!errs.length,errs.slice(0,3).join(' | '));
 await b.close();srv.close();A.srv.close();py.kill();console.log(fail?`${fail} lỗi`:'l3: tất cả đạt');process.exit(fail?1:0)})().catch(e=>{console.error(e);process.exit(1)});
