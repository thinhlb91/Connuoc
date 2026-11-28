// Câu biển từ bờ (src/shore.js): hướng bờ OSM, gió vào/ra bờ, sóng hiệu dụng, an toàn ghềnh, hệ số triều, gợi ý mồi lure.
// Dữ liệu tham khảo lấy thẳng từ refdata/ (không cần CSDL); thời tiết/biển: Open-Meteo thật, lỗi/hết hạn mức → dữ liệu mẫu.
const {load,check,summary}=require('./harness');
const ref=require('../tools/ref_build').refData();
(async()=>{const E=load({ref});const js=E.js;
 console.log('1) Hàm thuần');
 // OSM natural=coastline: đất bên trái, biển bên phải hướng vẽ. Đi lên phía Bắc → biển ở phía Đông.
 const N=JSON.parse(js(`JSON.stringify(coastNormal([[{lat:12.20,lon:109.20},{lat:12.21,lon:109.20},{lat:12.22,lon:109.2005}]],12.21,109.195))`));
 check('bờ vẽ hướng Bắc → nhìn ra biển phía Đông (~90°)',N&&Math.abs(N.normal-90)<=5,N&&`${N.normal}° · cách ${N.dist} m · tập trung ${N.conc}`);
 const S2=JSON.parse(js(`JSON.stringify(coastNormal([[{lat:12.22,lon:109.20},{lat:12.20,lon:109.20}]],12.21,109.205))`));
 check('bờ vẽ hướng Nam → nhìn ra biển phía Tây (~270°)',S2&&Math.abs(S2.normal-270)<=5,S2&&S2.normal+'°');
 check('không có bờ trong 3 km → null',js(`coastNormal([[{lat:13,lon:109},{lat:13.01,lon:109}]],12,109)`)===null);
 check('gió từ biển (Đông) vào bờ nhìn ra Đông = "on"',js(`windRel(95,90).k`)==='on');
 check('gió từ đất liền (Tây) = "off"',js(`windRel(260,90).k`)==='off');
 check('gió Bắc với bờ nhìn ra Đông = "cross"',js(`windRel(0,90).k`)==='cross');
 check('sóng từ sau bờ (bờ khuất) chỉ còn ~20%',Math.abs(js(`waveExpo(170)`)-0.2)<1e-9&&js(`waveExpo(0)`)===1);
 check('angDiff vòng qua 0°',js(`angDiff(350,10)`)===20);

 console.log('\n2) Engine thật: ghềnh Hòn Chồng, Nha Trang – câu lure cá chẽm, cá bè');
 E.call('setState',JSON.stringify({water:'man',fish:['chem','be'],methods:['lure']}));
 await E.call('setPlace',JSON.stringify({lat:12.2725,lon:109.2045,name:'Hòn Chồng',src:'test'}));
 js(`(function(){const m=store.get('habpick')||{};m[habKey()]='ghenh';store.set('habpick',m)})()`);
 // chờ tải hướng bờ OSM (nền)
 for(let i=0;i<90&&js('S.coastLoading')!=null;i++)await new Promise(r=>setTimeout(r,500));
 js('for(const c of [condCache,dayCache])for(const k in c)delete c[k]');
 const f=JSON.parse(E.call?await E.call('forecast',0,-1):'null');const sc=f&&f.shoreCard;
 check('có thẻ Câu lure bờ biển',!!sc,sc&&`${sc.habName} · an toàn: ${sc.safety.label}`);
 check('24 giờ an toàn',sc&&sc.hours.length===24);
 const co=js('JSON.stringify(S.coast||null)');console.log('   hướng bờ:',co);
 if(js('!!S.coast'))check('bờ Hòn Chồng nhìn ra biển phía Đông Bắc – Đông (10–135°)',(n=>n>=10&&n<=135)(js('S.coast.normal')),js('S.coast.normal')+'°');
 else console.log('   (Overpass không trả lời – bỏ qua kiểm tra hướng bờ)');
 check('có gợi ý mồi cho cả 2 loài',sc&&sc.lures.length===2,sc&&sc.lures.map(x=>`${x.name}: ${x.type} · ${x.weight} · ${x.color}`).join(' | '));
 check('dòng thông tin có sóng tại bờ & độ trong',sc&&sc.lines.some(x=>x.k==='Sóng tại bờ')&&sc.lines.some(x=>x.k==='Độ trong'),sc&&sc.lines.map(x=>x.k+': '+x.v).join(' · '));
 // hợp đồng JSON với app iOS (Models.swift ShoreCard): kiểu số nguyên / chuỗi đúng
 const I=Number.isInteger,str=x=>typeof x==='string';
 check('JSON khớp Models.swift (ShoreCard)',sc&&str(sc.habName)&&I(sc.safety.lv)&&str(sc.safety.color)&&sc.safety.why.every(str)&&sc.lines.every(l=>str(l.k)&&str(l.v)&&str(l.info))
   &&sc.hours.every(x=>I(x.h)&&I(x.lv)&&str(x.color)&&(x.p==null||I(x.p))&&(x.eff==null||typeof x.eff==='number'))&&sc.wins.every(w=>I(w.b)&&I(w.e)&&I(w.avg))
   &&sc.lures.every(x=>['key','name','type','why','weight','color','retrieve','where','leader'].every(k=>str(x[k]))));
 if(sc&&sc.coef)check('hệ số triều 20–120',sc.coef.v>=20&&sc.coef.v<=120,`${sc.coef.v} – ${sc.coef.label}`);

 console.log('\n2b) App iOS đã phát hành (ui < 2): nội dung câu lure chèn vào các ô cũ; app mới (ui = 2) thì không');
 check('setPlace chờ xong hướng bờ (không còn đang tải)',js('S.coastLoading')==null);
 const old=JSON.parse(await E.call('forecast',0,6));
 check('ô Nước có khối CÂU LURE BỜ BIỂN',old.waterCard.prefs.some(x=>x.includes('CÂU LURE BỜ BIỂN'))&&old.waterCard.prefs.some(x=>x.startsWith('• Sóng tại bờ')),old.waterCard.prefs.slice(-4).join(' | '));
 const ac=old.advice.find(a=>a.key==='chem');check('gợi ý loài có mồi lure theo giờ',ac&&ac.bait.startsWith('🎣 Lure lúc 06h'),ac&&ac.bait.split('\n')[0]);
 check('vẫn còn mồi gốc của loài',ac&&ac.bait.includes('Mồi khác:'));
 E.call('setState',JSON.stringify({water:'man',fish:['chem','be'],methods:['lure'],ui:2}));js('for(const c of [condCache,dayCache])for(const k in c)delete c[k]');
 const nw=JSON.parse(await E.call('forecast',0,6));
 check('ui = 2: không chèn vào ô cũ, vẫn có shoreCard',!nw.waterCard.prefs.some(x=>x.includes('CÂU LURE'))&&!nw.advice[0].bait.startsWith('🎣')&&!!nw.shoreCard);
 E.call('setState',JSON.stringify({water:'man',fish:['chem','be'],methods:['lure'],ui:0}));

 console.log('\n3) Sóng lớn → nguy hiểm, điểm cá ăn giảm');
 const t=`(dayStart(Date.now())+DAY+9*H+30*MIN)`;
 const p0=js(`evalFish('chem',${t}).p`);
 js(`S.mar=JSON.parse(JSON.stringify(S.mar));S.mar.hourly.wave_height=S.mar.hourly.wave_height.map(()=>2.6);S.mar.hourly.swell_wave_height=S.mar.hourly.wave_height.map(()=>2.4);S.mar.hourly.swell_wave_period=S.mar.hourly.wave_height.map(()=>12);S.mar.hourly.swell_wave_direction=S.mar.hourly.wave_height.map(()=>(S.coast?S.coast.normal:90));S.lastUpd++;for(const c of [condCache,dayCache,serCache])for(const k in c)delete c[k]`);
 const p1=js(`evalFish('chem',${t}).p`),sf=JSON.parse(js(`JSON.stringify(shoreSafety(${t}))`));
 check('sóng 2,6 m trực diện → mức Nguy hiểm',sf.lv===2,sf.why.join(', '));
 check('điểm cá chẽm giảm ≥ 15',p0-p1>=15,`${p0}% → ${p1}%`);
 const al=JSON.parse(await E.call('forecast',0,-1)).alerts;check('có cảnh báo ⛔ ghềnh đá',al.some(a=>a.startsWith('⛔')),al.find(a=>a.startsWith('⛔')));
 js(`S.mar.hourly.wave_height=S.mar.hourly.wave_height.map(()=>0.7);S.mar.hourly.swell_wave_height=S.mar.hourly.wave_height.map(()=>0.6);S.mar.hourly.swell_wave_period=S.mar.hourly.wave_height.map(()=>7);S.lastUpd++;for(const c of [condCache,dayCache,serCache])for(const k in c)delete c[k]`);
 const p2=js(`evalFish('chem',${t}).p`),R=JSON.parse(js(`JSON.stringify(evalFish('chem',${t}).R)`));
 check('sóng vừa 0,7 m: cá chẽm được cộng điểm bọt trắng',R.some(r=>r[0]>0&&/bọt trắng/.test(r[1])),`${p2}%`);
 js(`S.mar.hourly.swell_wave_direction=S.mar.hourly.wave_height.map(()=>(S.coast?S.coast.normal+180:270)%360);S.mar.hourly.wave_direction=S.mar.hourly.swell_wave_direction;S.lastUpd++;for(const c of [condCache,dayCache,serCache])for(const k in c)delete c[k]`);
 const eff=js(`cond(${t}).shore.eff`);
 if(js('!!(S.coast&&S.coast.conc>=.35)'))check('sóng từ phía sau bờ → sóng tại bờ nhỏ (bờ khuất)',eff<0.3,eff.toFixed(2)+' m');

 console.log('\n4) Nước ngọt không bị ảnh hưởng');
 E.call('setState',JSON.stringify({water:'ngot',fish:['loc'],methods:[]}));js('for(const c of [condCache,dayCache])for(const k in c)delete c[k]');
 const fn=JSON.parse(await E.call('forecast',0,-1));check('nước ngọt: không có thẻ câu biển',fn.shoreCard===null);
 check('nước ngọt: cond không có shore',js(`cond(${t}).shore`)==null);
 process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
