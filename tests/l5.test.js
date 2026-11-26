// ỐNG KÍNH – BƯỚC 5: Kính câu (src/lensar.js) – la bàn + ngữ cảnh quanh chỗ đứng.
// Testcase:
//  L5.1 phương vị: lên bắc 0°, sang đông 90°, xuống nam 180°
//  L5.2 chiếu lên màn hình: đúng hướng nhìn → giữa; lệch phải 10° → bên phải; ngoài góc nhìn → mũi tên mép trái/phải
//  L5.3 la bàn: iOS (webkitCompassHeading) / Android (alpha tuyệt đối, ngược chiều) ; lọc nhiễu đi qua 0° không nhảy 180°
//  L5.4 ngữ cảnh thật tại 3 điểm (engine máy chủ, CN.lensContext):
//       Cát Lái (sông Đồng Nai), Bến Ninh Kiều (sông Hậu): có mũi tên nước chảy + tên sông, gió, mặt trời, con nước (khi engine có triều tại chỗ)
//       Hồ Trị An: mặt hồ → KHÔNG có mũi tên nước chảy; điểm trong 500 m (điểm câu ≤ 2 km), sắp theo khoảng cách
//  L5.5 web: không có camera → la bàn phẳng (bắc ở trên) + danh sách quanh chỗ đứng; tắt lớp Gió thì mất mục gió; không lỗi JS
const {load,check,summary}=require('./harness');
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
(async()=>{
 const E=load();await E.call('boot');const J=c=>JSON.parse(E.js(`JSON.stringify(${c})`));
 // L5.1
 const b=[J('lensBearing(10,106,11,106)'),J('lensBearing(10,106,10,107)'),J('lensBearing(10,106,9,106)')].map(Math.round);
 check('L5.1 phương vị bắc/đông/nam',b[0]===0&&b[1]===90&&b[2]===180,b.join(' · '));
 // L5.2
 const c=J('lensScreenX(90,90,50,400)'),r=J('lensScreenX(100,90,50,400)'),eL=J('lensScreenX(20,90,50,400)'),eR=J('lensScreenX(170,90,50,400)'),wrap=J('lensScreenX(5,355,50,400)');
 check('L5.2 giữa / lệch phải / mép trái / mép phải / qua 0°',c.x===200&&r.x>200&&eL.edge==='l'&&eR.edge==='r'&&wrap.x>200,`${c.x} · ${Math.round(r.x)} · ${eL.edge} · ${eR.edge} · ${Math.round(wrap.x)}`);
 // L5.3
 const ios=J('lensHeading({webkitCompassHeading:30})'),and=J('lensHeading({absolute:true,alpha:30})'),no=J('lensHeading({alpha:30})'),sm=J('lensSmoothHeading(350,10,.5)');
 check('L5.3 la bàn iOS 30° / Android 330° / thiếu tuyệt đối → null / lọc qua 0°',ios===30&&and===330&&no===null&&Math.abs(sm-0)<1e-9,`${ios} · ${and} · ${no} · ${sm}`);
 // L5.4
 const P=[['Cát Lái',10.7613,106.7893,'river'],['Bến Ninh Kiều',10.0355,105.7883,'river'],['Hồ Trị An',11.1095,107.0450,'lake']];
 for(const [n,lat,lon,kind] of P){await E.call('setState',JSON.stringify({water:kind==='lake'?'ngot':'lo',fish:[],methods:[]}));await E.call('setPlace',JSON.stringify({lat,lon,name:n}));
   const t=Date.now();const C=JSON.parse(await E.call('lensContext',String(lat),String(lon)));const fl=C.arrows.find(a=>a.k==='flow'),wd=C.arrows.find(a=>a.k==='wind');
   const sorted=C.points.every((p,i)=>!i||p.m>=C.points[i-1].m),inR=C.points.every(p=>p.k==='spot'?p.m<=2000:p.m<=500);
   const info=`${Date.now()-t} ms · ${C.water&&C.water.name||'—'} · ${fl?fl.n:'không mũi tên chảy'} · ${wd?wd.n:'—'} · ${C.sun?C.sun.n:'—'} · ${C.tide?C.tide.n:'không triều'} · ${C.points.length} điểm (${C.points.slice(0,3).map(p=>p.n+' '+p.m+'m').join(', ')})`;
   const tideOk=E.js('hasTide()')?!!C.tide:true;   // con nước: chỉ đòi khi engine có dữ liệu triều tại chỗ
   if(kind==='river')check(`L5.4 ${n}: mũi tên nước chảy + tên sông, gió, mặt trời${E.js('hasTide()')?', con nước':''}`,fl&&C.water&&C.water.name&&wd&&C.sun&&tideOk&&sorted&&inR,info);
   else check(`L5.4 ${n}: mặt hồ – không mũi tên nước chảy; có gió, mặt trời`,!fl&&wd&&C.sun&&sorted&&inR,info)}
 // L5.5 web
 const ROOT=path.join(__dirname,'..');const PORT=8990+Math.floor(Math.random()*9);
 const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}
   r.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(PORT);
 const br=await chromium.launch();const pg=await (await br.newContext({...devices['iPhone 13'],serviceWorkers:'block'})).newPage();await require('./harness').webCfg(pg);const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await require('./meteo-fixture').routePage(pg);
 await pg.addInitScript(()=>{localStorage.setItem('connuoc_loc',JSON.stringify({lat:10.0355,lon:105.7883,name:'Bến Ninh Kiều',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'lo',fish:[],methods:[]}));localStorage.setItem('connuoc_lens_mode',JSON.stringify('ar'))});
 await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(3500);await pg.click('[data-tab="lens"]');
 await pg.waitForFunction(()=>/Quanh chỗ đứng/.test(document.getElementById('lensBody').textContent),null,{timeout:40000}).catch(()=>{});
 const t1=await pg.textContent('#lensBody');const radar=await pg.$('#lensBody svg[aria-label^="La bàn"]');
 check('L5.5 web: không camera → la bàn phẳng + danh sách quanh chỗ đứng',!!radar&&/Quanh chỗ đứng/.test(t1)&&/Nước chảy/.test(t1),t1.replace(/\s+/g,' ').slice(0,160));
 await pg.click('[data-lal="wind"]');await pg.waitForTimeout(400);const t2=await pg.textContent('#lensBody');
 check('L5.5 web: tắt lớp Gió → mất mục gió',/Gió [^l]/.test(t1)&&!/km\/h/.test(t2.replace(/Gió\b(?! )/g,'')),'');
 check('L5.5 web: không lỗi JS',!errs.length,errs.slice(0,2).join(' | '));
 await br.close();srv.close();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
