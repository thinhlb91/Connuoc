// ỐNG KÍNH – BƯỚC 4: Đo dòng chảy (src/lensflow.js) – bám vật trôi + chiếu xuống mặt nước + gợi ý đồ nghề.
// Testcase:
//  L4.1 chiếu điểm giữa ảnh: máy nghiêng 45°, cao 1,4 m → cách 1,4 m; nghiêng 30° → 1,4/tan30° ≈ 2,42 m; điểm trên chân trời → null
//  L4.2 điểm lệch ngang: đối xứng trái/phải, khoảng cách tăng khi lên cao trong ảnh
//  L4.3 bám vật: video tổng hợp (nền nhiễu + vật sáng trôi đều 2,6 × 0,7 px/khung (lẻ pixel)) → điểm bám lệch ≤ 2 px so với thật
//  L4.4 tốc độ đo được sai số ≤ 15% so với tốc độ thật (theo cùng phép chiếu) ở 3 góc nghiêng / độ cao khác nhau
//  L4.5 vật bị lạc (khung nhiễu ngẫu nhiên) → độ đều (cv) lớn → app yêu cầu đo lại
//  L4.6 đo tay: 5 m / 10 s → 0,5 m/s; dữ liệu sai → null; beta → góc nghiêng
//  L4.7 giao diện web: không có camera → tự chuyển đo tay; nhập 3,5 m / 7 s → 0,5 m/s, "Chảy vừa", chì 20–40 g, loài hợp; không lỗi JS
const {load,check,summary}=require('./harness');
const {chromium,devices}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
(async()=>{
 const E=load();await E.call('boot');const J=c=>JSON.parse(E.js(`JSON.stringify(${c})`));
 // L4.1
 const c45=J('lensGround(160,120,320,240,45,1.4,65)'),c30=J('lensGround(160,120,320,240,30,1.4,65)'),sky=J('lensGround(160,0,320,240,5,1.4,65)');
 check('L4.1 giữa ảnh: 45° → 1,4 m; 30° → 2,42 m; trên chân trời → null',Math.abs(c45[1]-1.4)<.01&&Math.abs(c30[1]-2.425)<.02&&sky===null,`${c45[1].toFixed(3)} · ${c30[1].toFixed(3)}`);
 // L4.2
 const L=J('lensGround(60,120,320,240,40,1.4,65)'),R=J('lensGround(260,120,320,240,40,1.4,65)'),up=J('lensGround(160,60,320,240,40,1.4,65)'),dn=J('lensGround(160,200,320,240,40,1.4,65)');
 check('L4.2 lệch ngang đối xứng, điểm cao hơn trong ảnh thì xa hơn',Math.abs(L[0]+R[0])<1e-9&&Math.abs(L[1]-R[1])<1e-9&&up[1]>dn[1],`trái ${L[0].toFixed(2)} m · xa ${up[1].toFixed(2)} / gần ${dn[1].toFixed(2)} m`);
 // L4.3–L4.4: video tổng hợp
 const mk=(vx,vy,n,noise)=>E.js(`(()=>{const W=320,H=240;let s=12345;const rnd=()=>(s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff;
   const bg=new Uint8Array(W*H);for(let i=0;i<bg.length;i++)bg[i]=60+rnd()*60;const fr=[],truth=[];
   for(let k=0;k<${n};k++){const g=new Uint8Array(bg);const cx=60+${vx}*k,cy=150+${vy}*k;truth.push([cx,cy]);
     for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){const x=Math.round(cx+dx),y=Math.round(cy+dy);if(x>=0&&y>=0&&x<W&&y<H&&dx*dx+dy*dy<=25)g[y*W+x]=235-(dx*dx+dy*dy)*3}
     ${noise?'if(k>5)for(let i=0;i<g.length;i++)g[i]=rnd()*255;':''}fr.push({w:W,h:H,g})}
   globalThis.__fr=fr;globalThis.__truth=truth;return 1})()`);
 mk(2.6,-0.7,60,false);
 const tr=J('lensTrack(__fr,__truth[0],{maxErr:40})'),tru=J('__truth');
 const dev=Math.max(...tr.pts.map((p,i)=>Math.hypot(p[0]-tru[i][0],p[1]-tru[i][1])));
 check('L4.3 bám vật trôi: lệch tối đa ≤ 2 px',tr.pts.length===60&&dev<=2,`${tr.pts.length} khung · lệch ${dev.toFixed(1)} px`);
 const cases=[[40,1.4],[55,0.8],[30,3]];let worst=0;const info=[];
 for(const [p,h] of cases){const got=J(`lensSpeed(lensTrack(__fr,__truth[0],{maxErr:40}).pts,12,320,240,${p},${h},65)`),want=J(`lensSpeed(__truth,12,320,240,${p},${h},65)`);
   const e=Math.abs(got.v-want.v)/want.v;worst=Math.max(worst,e);info.push(`${p}°/${h} m: ${got.v} vs ${want.v} m/s`)}
 check('L4.4 tốc độ sai số ≤ 15% ở 3 góc nghiêng / độ cao',worst<=.15,info.join(' · ')+` · sai số lớn nhất ${(worst*100).toFixed(1)}%`);
 // L4.5
 mk(3,-1,40,true);const lost=J('lensSpeed(lensTrack(__fr,__truth[0],{maxErr:40}).pts,12,320,240,40,1.4,65)');const tl=J('lensTrack(__fr,__truth[0],{maxErr:40})');
 check('L4.5 vật bị lạc → không đều hoặc nhiều khung lỗi → đo lại',lost&&(lost.cv>.9||tl.bad>40*.3),`cv ${lost&&lost.cv.toFixed(2)} · khung lỗi ${tl.bad}`);
 // L4.6
 const m=J('lensManualSpeed(5,10)');check('L4.6 đo tay 5 m / 10 s → 0,5 m/s; sai → null; beta 50° → nghiêng 40°',m.v===.5&&J('lensManualSpeed(0,3)')===null&&J('lensManualSpeed(5,"")')===null&&J('lensPitch(50)')===40);
 // L4.7 web
 const ROOT=path.join(__dirname,'..');const PORT=8930+Math.floor(Math.random()*60);
 const srv=http.createServer((q,r)=>{let p=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,d)=>{if(e){r.writeHead(404);r.end();return}
   r.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':'application/octet-stream'});r.end(d)})}).listen(PORT);
 const b=await chromium.launch();const pg=await (await b.newContext({...devices['iPhone 13'],serviceWorkers:'block'})).newPage();await require('./harness').webCfg(pg);const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await require('./meteo-fixture').routePage(pg);
 await pg.addInitScript(()=>{localStorage.setItem('connuoc_loc',JSON.stringify({lat:10.7516,lon:106.6616,name:'Kênh Tàu Hũ',src:'x'}));localStorage.setItem('connuoc_sel',JSON.stringify({water:'ngot',fish:[],methods:[]}));localStorage.setItem('connuoc_lens_mode',JSON.stringify('flow'))});
 await pg.goto(`http://localhost:${PORT}/`);await pg.waitForTimeout(2500);await pg.click('[data-tab="lens"]');await pg.waitForSelector('#lfM',{timeout:8000}).catch(()=>{});
 const man=await pg.isVisible('#lfM');
 if(man){await pg.fill('#lfM','3.5');await pg.fill('#lfS','7');await pg.click('#lfManGo');await pg.waitForTimeout(300)}
 const t=await pg.textContent('#lensBody');
 check('L4.7 web: không camera → đo tay; 3,5 m / 7 s → 0,5 m/s, Chảy vừa, chì 20–40 g, có loài hợp',man&&/0,5 m\/s/.test(t)&&/Chảy vừa/.test(t)&&/20–40 g/.test(t)&&/Loài hợp dòng này/.test(t),t.slice(0,90));
 check('L4.7 web: không lỗi JS',!errs.length,errs.slice(0,2).join(' | '));
 await b.close();srv.close();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
