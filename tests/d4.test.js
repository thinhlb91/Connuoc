// ĐỢT 4 – nâng độ chính xác bằng dữ liệu lớn: hệ số giờ cá ăn học từ ~22.000 pha bắt thực tế (tools/calib_build.js → app_data.calib).
// Kịch bản:
//  1) Học lại từ CSDL (congdong): đủ mẫu, nhiều loài; hệ số trong khoảng cho phép; khử thói quen giờ đi câu (trung bình theo phân bố chung ≈ 1)
//  2) Kiểm định ngược: học 80% pha bắt cũ, chấm 20% mới nhất – phần GIỜ cải thiện log-likelihood (> 0); phần nào không có ích thì TẮT
//  3) CSDL: app_data.calib đọc được, khớp kết quả học lại (cùng số pha bắt, loài)
//  4) Engine máy chủ: có hiệu chỉnh → điểm cá ăn đổi đúng chiều (cá lóc sáng sớm ↑, đêm ↓; cá tra đêm ↑), có lý do; tắt hiệu chỉnh → về mô hình gốc;
//     điểm luôn trong 3–95
//  5) Máy chủ API trả dự báo đã hiệu chỉnh tới app
const {load,check,summary,CFG}=require('./harness');
const C=require('../tools/calib_build');
(async()=>{
 // ---- 1, 2) ----
 const c=await C.build();
 check('học từ CSDL: ≥ 20.000 pha bắt, ≥ 30 loài đủ mẫu',c.n>=20000&&c.species>=30,`${c.n} pha bắt · ${c.species} loài · ${c.backtest.from} → ${c.backtest.to}`);
 const all=Object.values(c.sp).flatMap(s=>[...s.h,...s.m]);
 check('hệ số trong [0,7; 1,35]',all.every(x=>x>=0.7&&x<=1.35));
 // khử thói quen đi câu: kỳ vọng hệ số theo phân bố giờ chung của loài nhiều mẫu ≈ 1 (không thổi phồng giờ đông người câu)
 const D=await (await fetch(CFG.db+'/rest/v1/app_data?key=eq.congdong&select=data',{headers:{apikey:CFG.key}})).json();
 const rows=C.decode(D[0].data);const L=C.learn(rows);const big=Object.entries(L.sp).sort((a,b)=>b[1].n-a[1].n).slice(0,5);
 const ex=big.map(([k,s])=>s.h.reduce((a,f,i)=>a+f*L.PH[i],0));
 check('khử thói quen giờ đi câu: E[hệ số] theo phân bố chung ≈ 1 (±0,1)',ex.every(e=>Math.abs(e-1)<0.1),ex.map(e=>e.toFixed(2)).join(' '));
 check('kiểm định ngược: phần GIỜ cải thiện trên dữ liệu chưa học',c.backtest.hour>0&&c.use.hour,`+${c.backtest.hour} nats/pha bắt trên ${c.backtest.n} pha bắt mới nhất`);
 check('phần không có ích thì tắt',c.use.month===(c.backtest.month>0),`tháng ${c.backtest.month} → ${c.use.month?'bật':'tắt'}`);
 // ---- 3) ----
 const db=await (await fetch(CFG.db+'/rest/v1/app_data?key=eq.calib&select=data',{headers:{apikey:CFG.key}})).json();
 const dc=db[0]&&db[0].data;check('CSDL có app_data.calib khớp kết quả học lại',dc&&dc.n===c.n&&dc.species===c.species&&JSON.stringify(dc.use)===JSON.stringify(c.use),dc&&`${dc.n} · ${dc.species} loài · ${dc.updated}`);
 // ---- 4) engine ----
 const E=load();await E.call('boot');await E.call('setPlace',JSON.stringify({lat:10.7769,lon:106.7009,name:'TP.HCM'}));
 const d0=E.js('dayStart(Date.now())');const at=h=>d0+h*3600e3+30*60e3;
 const ev=(k,h)=>JSON.parse(E.js(`JSON.stringify((()=>{const e=evalFish(${JSON.stringify(k)},${at(h)});return{p:e.p,r:e.R.map(x=>x[1]).filter(x=>/pha bắt thực tế/.test(x))}})())`));
 check('engine đã nạp hiệu chỉnh',E.js('!!(CALIB&&CALIB.sp&&CALIB.sp.loc)'));
 const on={loc6:ev('loc',6),loc22:ev('loc',22),tra1:ev('tra',1)};
 E.js('globalThis.__C=CALIB;CALIB=null');const off={loc6:ev('loc',6),loc22:ev('loc',22),tra1:ev('tra',1)};E.js('CALIB=globalThis.__C');
 check('cá lóc 6h: điểm tăng nhờ dữ liệu (ăn mạnh sáng sớm)',on.loc6.p>off.loc6.p&&on.loc6.r.length===1,`${off.loc6.p}% → ${on.loc6.p}% · ${on.loc6.r[0]||''}`);
 check('cá lóc 22h: điểm giảm',on.loc22.p<off.loc22.p,`${off.loc22.p}% → ${on.loc22.p}%`);
 check('cá tra 1h: điểm tăng (ăn đêm)',on.tra1.p>off.tra1.p,`${off.tra1.p}% → ${on.tra1.p}%`);
 check('tắt hiệu chỉnh → không còn lý do "pha bắt thực tế"',!off.loc6.r.length&&!off.tra1.r.length);
 const ps=[];for(const k of ['loc','tra','chep','rophi'])for(let h=0;h<24;h++)ps.push(ev(k,h).p);
 check('điểm luôn trong 3–95',ps.every(p=>p>=3&&p<=95),`${Math.min(...ps)}–${Math.max(...ps)}`);
 // ---- 5) máy chủ API ----
 require('./meteo-fixture').patchGlobalFetch();process.env.POOL='1';const A=require('../server/api.js');await A.boot();
 const st={loc:{lat:10.7769,lon:106.7009,name:'TP.HCM'},water:'ngot',fish:['loc'],methods:['phao']};
 const r=await A.handle('forecast',[0,6],st);const f=JSON.parse(r.v);
 check('API trả dự báo đã hiệu chỉnh (lý do có "pha bắt thực tế")',/pha bắt thực tế/.test(r.v),f&&f.hourDetail&&`6h: ${f.hourDetail.p}%`);
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
