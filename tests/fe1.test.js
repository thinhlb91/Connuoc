// FE1 – chất lượng & độ tin cậy dự báo (P0 "Forecast Quality & Trust")
//  1) Toán của công cụ đo tools/forecast_eval.js: mô hình vô tri (β=0) = 0 nats; mô hình biết đúng giờ > 0; mô hình ngược < 0;
//     giải mã pha bắt congdong giống src/catchdata.js (ngày, giờ VN, loại nước, lọc ngoài VN)
//  2) Engine dùng chung: forecastTrust nói rõ nguồn (đo / ước tính / nhập tay), "chỉ số không phải xác suất";
//     CN.forecast (máy chủ → iOS) có trường trust, chỉ THÊM trường (hợp đồng API cũ giữ nguyên)
//  3) Giao diện web không còn gọi chỉ số là "xác suất cá ăn"; app iOS không còn mời "ghi pha bắt" (tính năng đã gỡ)
const fs=require('fs'),path=require('path');
const {load,check,summary}=require('./harness');
const FE=require('../tools/forecast_eval');
const ROOT=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
(async()=>{
 console.log('1) Công cụ đo forecast_eval');
 const P0=FE.hist(Array.from({length:2400},(_,i)=>({h:i%24})));   // thói quen đi câu đều
 const mk=(good)=>Array.from({length:500},(_,i)=>{const h=[6,7,17,18][i%4];const s=Array.from({length:24},(_,x)=>good?([6,7,17,18].includes(x)?80:30):([6,7,17,18].includes(x)?30:80));return{h,s}});
 check('β=0 (mô hình không thêm gì) → lợi 0 nats',Math.abs(FE.hourGain(mk(true),P0,0))<1e-12);
 const g1=FE.hourGain(mk(true),P0,1),g2=FE.hourGain(mk(false),P0,1);
 check('mô hình biết đúng giờ → lợi dương',g1>0.2,g1.toFixed(3));
 check('mô hình ngược → lợi âm',g2<-0.2,g2.toFixed(3));
 check('top-25%: mô hình đúng trúng 100%, ngược trúng 0%',FE.topQuarter(mk(true))===1&&FE.topQuarter(mk(false))===0);
 check('chọn β trên train: mô hình ngược → β=0 (tắt)',FE.fitBeta(mk(false),P0)===0);
 // pha bắt mẫu: epoch 2026-01-01 00:00 VN; Δphút giảm dần (mới nhất trước) như gen_congdong.py
 const ep=Date.UTC(2025,11,31,17)/1000;
 const D={epoch:ep,sp:[['Cá Lóc','Channa striata',1,'loc'],['Lạ','x',1,null]],w:[['Hồ A',5,1060000,10600000,0]],
   c:[105000,1066000,600,0,-1,0,  105000,1066000,60,0,-1,-1,  200000,1300000,0,0,-1,0,  105000,1066000,0,1,-1,0]};
 const R=FE.decode(D);
 check('decode: bỏ loài không có trong app và toạ độ ngoài VN',R.length===2,R.length+' pha bắt');
 check('decode: sắp theo thời gian, giờ theo giờ VN (10h và 9h)',R[0].h===9&&R[1].h===10,R.map(r=>r.h).join(','));
 check('decode: loại nước theo điểm câu, không có điểm → theo cờ loài',R.every(r=>r.water==='ngot'));

 console.log('\n2) Engine: nguồn & độ tin cậy');
 const E=load();const js=E.js;
 check('engine có forecastTrust',js('typeof forecastTrust')==='function');
 js(`S.loc={lat:11.94,lon:108.44,name:'test'};S.water='ngot';S.fish=['loc','rophi'];S.online=false;S.wx=null;S.mar=null`);
 const T0=JSON.parse(js('JSON.stringify(forecastTrust(Date.now()))'));
 check('ngoại tuyến (nhập tay) → độ tin cậy Thấp, nói rõ thời tiết do bạn chọn',T0.level===0&&T0.wx.src==='manual'&&/bạn chọn/.test(T0.wx.txt),T0.label);
 check('luôn ghi: chỉ số, không phải xác suất',T0.isIndex===true&&/không phải xác suất/.test(T0.note));
 check('nước ngọt vùng cao (Đà Lạt) không có triều → không bịa nguồn triều',T0.tide===null);
 check('đếm loài đã hiệu chỉnh bằng pha bắt thật',T0.calib.of===2&&T0.calib.species.length===2&&typeof T0.evidence==='string',T0.evidence);
 js(`globalThis.__C=CALIB;CALIB={v:1,use:{hour:true},sp:{loc:{n:500,h:new Array(24).fill(1),m:new Array(12).fill(1)}}};S.online=true;S.cachedAt=0;S.lastUpd=Date.now()-3600e3;S.wx={}`);
 const T1=JSON.parse(js('JSON.stringify(forecastTrust(Date.now()))'));
 check('trực tuyến, 1/2 loài hiệu chỉnh → Vừa (chưa đủ để Cao)',T1.level===1&&T1.calib.n===1,T1.evidence);
 js(`CALIB.sp.rophi={n:300,h:new Array(24).fill(1),m:new Array(12).fill(1)}`);
 const T2=JSON.parse(js('JSON.stringify(forecastTrust(Date.now()))'));
 check('trực tuyến mới + mọi loài hiệu chỉnh → Cao',T2.level===2,T2.label);
 js(`S.lastUpd=Date.now()-9*3600e3`);check('thời tiết cũ hơn 6 giờ → không Cao',JSON.parse(js('JSON.stringify(forecastTrust(Date.now()))')).level<2);
 js(`S.cachedAt=Date.now()-2*864e5`);const T3=JSON.parse(js('JSON.stringify(forecastTrust(Date.now()))'));
 check('bản lưu ngoại tuyến quá 1 ngày → Thấp',T3.level===0&&T3.wx.src==='cache');
 js(`CALIB=__C;S.online=false;S.cachedAt=0;S.wx=null`);
 const F=JSON.parse(await E.call('forecast',0,null));
 check('CN.forecast có trust (máy chủ → app iOS)',F&&F.trust&&F.trust.isIndex===true&&'level' in F.trust);
 check('CN.forecast giữ các trường cũ (hero, hours, species, best, days)',F&&F.hero&&F.hours&&F.hours.length===24&&Array.isArray(F.species)&&Array.isArray(F.best)&&F.days.length===7);

 console.log('\n3) Lời trên giao diện');
 const web=rd('src/shell.html')+rd('src/app.js');
 check('web: không còn "Xác suất cá ăn" (là chỉ số)',!/Xác suất cá ăn|xác suất cá ăn/.test(web));
 check('web: có dòng Độ tin cậy trên tab Dự báo',/id="trustLine"/.test(rd('src/shell.html'))&&/renderTrust\(now\)/.test(rd('src/app.js')));
 const sw=['ForecastView','GuideView','MapDetails'].map(f=>rd(`ios-native/ConNuoc/Views/${f}.swift`)).join('\n');
 check('iOS: không còn "xác suất cá ăn"',!/[Xx]ác suất cá ăn/.test(sw));
 check('iOS: không còn mời ghi pha bắt / nhật ký (đã gỡ)',!/hãy ghi pha bắt|nhật ký của chính bạn/.test(sw));
 process.exit(summary()?1:0)})().catch(e=>{console.error('LỖI',e);process.exit(1)});
