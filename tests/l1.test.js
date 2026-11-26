// ỐNG KÍNH – BƯỚC 1: dữ liệu + quy tắc dùng chung (src/lensdata.js, src/lens.js) chạy trong engine máy chủ.
// Testcase:
//  L1.1 an toàn: cá nóc (họ, giống, khoá FISH) → deadly; cá ngát → venom; cá hô → protected; rô phi → không cảnh báo
//  L1.2 nhận diện: gộp tên trùng loài, chuẩn hoá xác suất; cá nóc chỉ 12% (đứng thứ 2) VẪN cảnh báo, không "ăn được"
//  L1.3 dưới 50% → "chưa chắc", không "ăn được"; ≥ 60% loài thường → ăn được; loài bảo tồn → không ăn được
//  L1.4 bằng chứng tại chỗ kéo loài có ghi nhận lên trước (không loại loài khác)
//  L1.5 đo cá: lon 330 ml làm chuẩn → chiều dài đúng ±1 %, cân nặng hợp lý; thiếu vật so cỡ → null; khung → 2 chấm theo trục dài
//  L1.6 màu nước: phù sa / xanh rêu / sẫm đen / trong
//  L1.7 chỗ thả mồi: ≤ 3 vùng, bỏ vùng trùng (IoU > 0,3), bỏ vật không chạm nước, cống → nguy cơ (không thành chỗ thả mồi), loài theo loại nước
//  L1.8 chì theo tốc độ nước: lặng < chậm < vừa < mạnh < xiết, khoảng gram tăng dần; loài thích nước chảy khi xiết
//  L1.9 CN.lensFish / CN.lensSpot / CN.lensRig / CN.lensMeasure qua engine trả JSON hợp lệ (có vị trí thật)
//  L1.19 rác nổi: % rác trên mặt nước → mức không / ít / nhiều; thiếu số liệu → null; nhiều rác → cảnh báo
//  L1.10 dữ liệu: mọi khoá FISH trong LENS_FEATS/LENS_SAFE/LENS_SHAPE/LENS_CURRENT có thật
const {load,check,summary}=require('./harness');
(async()=>{
 const E=load();await E.call('boot');
 const J=code=>JSON.parse(E.js(`JSON.stringify(${code})`));
 // L1.10
 const bad=J(`(()=>{const b=[];const ck=(k,w)=>{if(k&&!FISH[k])b.push(w+':'+k)};
   for(const [f,v] of Object.entries(LENS_FEATS))v.sp.forEach(k=>ck(k,f));LENS_SAFE.forEach(e=>ck(e.key,'safe'));
   Object.keys(LENS_SHAPE).forEach(k=>ck(k,'shape'));Object.keys(LENS_CURRENT).forEach(k=>ck(k,'current'));return b})()`);
 check('L1.10 khoá loài trong dữ liệu Ống kính đều có trong FISH',!bad.length,bad.join(' '));
 // L1.1
 const lv=n=>J(`(lensSafeOf(${JSON.stringify(n)})||{}).level||null`);
 check('L1.1 cá nóc (họ / giống / khoá) → deadly',lv('Tetraodontidae')==='deadly'&&lv('Takifugu oblongus')==='deadly'&&lv('noc')==='deadly');
 check('L1.1 cá ngát → venom, cá hô → protected, rô phi → không',lv('Plotosus canius')==='venom'&&lv('Catlocarpio siamensis')==='protected'&&lv('Oreochromis niloticus')===null);
 // L1.2
 let r=J(`lensFishResult([{name:'Oreochromis niloticus',p:.5},{name:'Oreochromis mossambicus',p:.2},{name:'Takifugu oblongus',p:.12},{name:'Anabas testudineus',p:.18}],{})`);
 check('L1.2 gộp 2 tên rô phi thành 1 loài, tổng xác suất ≈ 1',r.top[0].key==='rophi'&&Math.abs(r.top.reduce((a,x)=>a+x.p,0)-1)<.02,JSON.stringify(r.top.map(x=>[x.name,x.p])));
 check('L1.2 cá nóc 12% (không đứng đầu) vẫn cảnh báo deadly, không "ăn được"',r.warn&&r.warn.level==='deadly'&&!r.edible,r.warn&&r.warn.name);
 // L1.3
 r=J(`lensFishResult([{name:'Glossogobius giuris',p:.34},{name:'Oxyeleotris marmorata',p:.30},{name:'Channa striata',p:.36}],{})`);
 check('L1.3 < 50% → chưa chắc, không ăn được',r.uncertain&&!r.edible);
 r=J(`lensFishResult([{name:'Channa striata',p:.85},{name:'Channa micropeltes',p:.15}],{})`);
 check('L1.3 cá lóc 85% → ăn được, không cảnh báo',!r.uncertain&&r.edible&&!r.warn&&r.top[0].key==='loc');
 r=J(`lensFishResult([{name:'Catlocarpio siamensis',p:.9}],{})`);
 check('L1.3 cá hô (bảo tồn) → không ăn được, cờ protected',r.protected&&!r.edible);
 // L1.4
 const a=J(`lensFishResult([{name:'Oreochromis niloticus',p:.45},{name:'Anabas testudineus',p:.55}],{})`),b=J(`lensFishResult([{name:'Oreochromis niloticus',p:.45},{name:'Anabas testudineus',p:.55}],{rophi:120})`);
 check('L1.4 ghi nhận tại chỗ kéo rô phi lên đầu (vẫn giữ rô đồng)',a.top[0].key==='rodong'&&b.top[0].key==='rophi'&&b.top.some(x=>x.key==='rodong'));
 // L1.5
 const m=J(`lensMeasure({ref:'lon',head:[.1,.5],tail:[.8,.5],refA:[.5,.2],refB:[.5,.444]},1000,1000,'rophi')`);
 // cá dài 700 px, lon 244 px = 12,2 cm → 35 cm
 check('L1.5 đo cá theo lon 330 ml: 35 cm ±1 %',m&&Math.abs(m.cm-35)<=.35,m&&`${m.cm} cm ±${m.err} · ${m.g} g`);
 check('L1.5 cân nặng rô phi 35 cm hợp lý (0,6–1,6 kg)',m&&m.g>600&&m.g<1600);
 check('L1.5 thiếu vật so cỡ → null',J(`lensMeasure({ref:'none',head:[.1,.5],tail:[.8,.5]},1000,1000,'rophi')`)===null);
 const en=J(`lensEnds([.1,.3,.9,.6])`);check('L1.5 khung ngang → chấm đầu/đuôi ở 2 mép trái/phải',en.head[0]===.1&&en.tail[0]===.9&&Math.abs(en.head[1]-.45)<1e-9);
 // L1.6
 const wc=rgb=>J(`(lensWaterColor(${JSON.stringify(rgb)})||{}).k`);
 check('L1.6 màu nước: phù sa / xanh rêu / sẫm đen / xám',wc([150,115,70])==='phusa'&&wc([40,110,50])==='tao'&&wc([20,22,25])==='den'&&wc([120,122,125])==='xam',[wc([150,115,70]),wc([40,110,50]),wc([20,22,25]),wc([120,122,125])].join(' '));
 // L1.7
 const z=J(`lensZones([
   {k:'luc_binh',box:[0,.4,.4,.6],p:.9,water:.8},{k:'beo',box:[.02,.41,.41,.61],p:.8,water:.8},
   {k:'cay_nga',box:[.7,.3,.95,.6],p:.7,water:.6},{k:'tru_cau',box:[.45,.2,.55,.7],p:.6,water:.5},
   {k:'ke_da',box:[.3,.8,.6,.95],p:.8,water:0},{k:'cong',box:[.42,.75,.5,.85],p:.7},{k:'xxx',box:[0,0,1,1],p:1}],{},'ngot')`);
 check('L1.7 tối đa 3 vùng, bỏ vùng trùng lục bình/bèo',z.zones.length===3&&z.zones.filter(x=>x.k==='beo').length===0,z.zones.map(x=>x.n+' '+x.fit).join(' | '));
 check('L1.7 vật không chạm nước không thành chỗ thả mồi; cống → nguy cơ',!z.zones.some(x=>x.k==='ke_da'||x.k==='cong')&&z.risks.length===1&&z.risks[0].k==='cong');
 check('L1.7 vùng có loài hợp nước ngọt, có lý do, cách câu',z.zones.every(x=>x.species.length&&x.why&&x.tip)&&z.zones[0].species.every(s=>J(`FISH[${JSON.stringify(s.key)}].w.includes('ngot')`)),z.zones[0].species.map(s=>s.name).join(', '));
 const zl=J(`lensZones([{k:'cay_nga',box:[.7,.3,.95,.6],p:.7,water:.6}],{bongtuong:90,tre:50},'ngot')`);
 check('L1.7 có ghi nhận tại chỗ → chỉ giữ loài có ghi nhận, xếp theo điểm',zl.zones[0].species.map(s=>s.key).join()==='bongtuong,tre');
 // L1.16 đo theo đường cong: chấm giữa thẳng hàng = đo thẳng; cá nằm cong (nửa vòng tròn) → dài hơn đường thẳng ~π/2
 const st=J(`lensMeasure({ref:'lon',head:[.1,.5],mid:[[.275,.5],[.45,.5],[.625,.5]],tail:[.8,.5],refA:[.5,.2],refB:[.5,.444]},1000,1000,'rophi')`);
 const arc=[1,2,3].map(i=>{const a=Math.PI*(1-i/4);return[.5+.3*Math.cos(a),.5-.3*Math.sin(a)]});
 const cv=J(`lensMeasure({ref:'lon',head:[.2,.5],mid:${JSON.stringify(arc)},tail:[.8,.5],refA:[.5,.2],refB:[.5,.444]},1000,1000,'rophi')`);
 const ratio=cv.cm/(0.6*1000/244*12.2);   // nửa vòng tròn bán kính 0,3: dài π·0,3 so với đường thẳng 0,6 → ×1,571
 check('L1.16 chấm giữa thẳng hàng = đo thẳng; cá nằm cong đo theo thân (≈ π/2 lần đường thẳng)',Math.abs(st.cm-m.cm)<.2&&Math.abs(ratio-Math.PI/2)<.05,`thẳng ${st.cm}/${m.cm} cm · cong ×${ratio.toFixed(3)}`);
 check('L1.16 khung cá → có sẵn 3 chấm giữa dàn đều',J(`lensEnds([.1,.3,.9,.6]).mid.length`)===3);
 // L1.17 loại nước: cá trê ở nước ngọt bị mô hình đoán cá ngát (lợ/mặn) → cá trê đứng đầu; cảnh báo gai độc cá ngát vẫn giữ
 const cc=`[{name:'Plotosus canius',p:.5},{name:'Ariidae',p:.27},{name:'Clarias',p:.2}]`;
 const hn=J(`lensFishResult(${cc},{},{water:'ngot'})`),hl=J(`lensFishResult(${cc},{tre:60},{water:'lo'})`);
 check('L1.17 nước ngọt: cá trê đứng đầu, vẫn cảnh báo ngạnh (lời dặn chung cá da trơn); nước lợ: giữ cá ngát, cảnh báo đích danh',hn.top[0].key==='tre'&&hn.warn&&hn.warn.level==='venom'&&hl.top[0].key==='ngat'&&hl.warn.name==='Cá ngát',`${hn.top.map(t=>t.key+' '+t.p).join(', ')} · ${hn.warn&&hn.warn.name} | lợ: ${hl.top[0].key}`);
 const hi=J(`lensFishResult(${cc},{},{water:'ngot',inland:true})`);
 check('L1.18 trong đất liền: loài chỉ sống lợ/mặn gần như loại (trê ≥ 80%, chắc chắn)',hi.top[0].key==='tre'&&hi.top[0].p>=.8&&!hi.uncertain,hi.top.map(t=>t.key+' '+t.p).join(', '));
 check('L1.18 nhóm hay nhầm: ngát/trê chênh < 20% → báo nhóm "Cá da trơn có râu", nhiều khả năng ngát',hl.group&&hl.group.key==='datron'&&hl.group.likely==='Cá ngát',JSON.stringify(hl.group));
 const pf=J(`lensFishResult([{name:'Tetraodontidae',p:.3},{name:'Clarias',p:.4}],{},{water:'ngot',inland:true})`);
 check('L1.18 an toàn: cá nóc (độc chết người) không bị hạ theo loại nước, vẫn cảnh báo KHÔNG ĂN',pf.warn&&pf.warn.level==='deadly',pf.warn&&pf.warn.name);
 // L1.20 hồ cá cảnh / thuỷ sinh (24/11/2026: hồ nước mặn trong đất liền bị báo "cá chép 52%"): không áp loại nước nơi câu, luôn chưa chắc + ood
 const aq=`[{name:'Siganus',p:.55},{name:'Cyprinus carpio',p:.2},{name:'Anguilla',p:.15}]`;
 const ai=J(`lensFishResult(${aq},{chep:80},{water:'ngot',inland:true})`),aa=J(`lensFishResult(${aq},{chep:80},{water:'ngot',inland:true,scene:'aquarium'})`);
 check('L1.20 trong đất liền (không phải hồ cá cảnh): cá chép lên đầu như cũ',ai.top[0].key==='chep'&&!ai.ood,ai.top.map(t=>t.key+' '+t.p).join(', '));
 check('L1.20 hồ cá cảnh: không hạ loài nước mặn, chưa chắc, không "ăn được", có lời giải thích ngoài danh sách',aa.top[0].sci&&/Siganus/.test(aa.top[0].sci)&&aa.uncertain&&!aa.edible&&aa.ood&&aa.ood.k==='aquarium'&&!aa.top.some(t=>t.local),aa.top.map(t=>t.name+' '+t.p).join(', '));
 // L1.21 tầng 2 – nhận diện mở rộng (mọi loài cá): chỉ dùng khi ảnh có vẻ ngoài danh sách; báo theo bậc chắc nhất
 const opIn=`{sp:[['Channa striata','Striped Snakehead','Channidae',.8]],fam:[['Channidae','Snakeheads',.9]],gen:[['Channa',.85]],inP:.9,pOut:.05,out:false}`;
 const rIn=J(`lensFishResult([{name:'Channa striata',p:.9}],{},{open:${opIn},simMax:.8})`);
 check('L1.21 loài trong danh sách (inP cao) → vẫn tầng 1 như cũ',!rIn.open&&rIn.top[0].key==='loc'&&!rIn.uncertain,rIn.top[0].name);
 const opAq=`{sp:[['Pomacanthus imperator','Emperor Angelfish','Pomacanthidae',.35],['Pomacanthus semicirculatus','Semicircle Angelfish','Pomacanthidae',.25],['Siganus vulpinus','Foxface Rabbitfish','Siganidae',.12]],fam:[['Pomacanthidae','Marine Angelfishes',.72],['Siganidae','Rabbitfishes',.14]],gen:[['Pomacanthus',.55]],inP:.15,pOut:.93,out:true}`;
 const rAq=J(`lensFishResult([{name:'Siganus',p:.6},{name:'Cyprinus carpio',p:.4}],{chep:80},{water:'ngot',inland:true,open:${opAq}})`);
 check('L1.21 ngoài danh sách → báo theo HỌ (tên Việt), chưa chắc, không "ăn được", tên loài tiếng Anh',rAq.open&&rAq.open.rank==='family'&&/Họ cá bướm gai/.test(rAq.ood.n)&&rAq.uncertain&&!rAq.edible&&rAq.top[0].name==='Emperor Angelfish'&&!rAq.top.some(t=>t.key==='chep'),rAq.ood.n);
 const rSp=J(`lensFishResult([{name:'Cyprinus carpio',p:.9}],{},{open:{sp:[['Siganus guttatus','Orange-spotted Spinefoot','Siganidae',.7]],fam:[['Siganidae','Rabbitfishes',.9]],gen:[['Siganus',.9]],inP:.2,out:true}})`);
 check('L1.21 tầng 2 chắc ở bậc loài, loài thuộc khoá app → tên Việt + cảnh báo gai độc cá dìa',rSp.open.rank==='species'&&rSp.top[0].name==='Cá dìa'&&rSp.warn&&rSp.warn.level==='venom',rSp.ood.n);
 const rNr=J(`lensFishResult([{name:'Channa striata',p:.9}],{},{open:{sp:[['Pomacanthus imperator','Emperor Angelfish','Pomacanthidae',.9]],fam:[['Pomacanthidae','Angelfishes',.9]],gen:[],inP:.3}})`);
 check('L1.21 máy AI chưa có bộ phân biệt (out null): chỉ chuyển khi inP < 2% → ở đây giữ tầng 1',!rNr.open&&rNr.top[0].key==='loc');
 // L1.22 an toàn theo HỌ ở tầng 2 (không cần đoán đúng loài)
 const rSc=J(`lensFishResult([],{},{open:{sp:[['Scorpaenopsis oxycephala','Tassled Scorpionfish','Scorpaenidae',.2],['Sebastes inermis','Japanese Rockfish','Sebastidae',.2]],fam:[['Scorpaenidae','Scorpionfishes',.5]],gen:[],inP:.05,out:true}})`);
 check('L1.22 họ cá mù làn ≥ 25% → cảnh báo gai độc',rSc.warn&&rSc.warn.level==='venom'&&/mù làn/.test(rSc.warn.name),rSc.warn&&rSc.warn.name);
 const rTd=J(`lensFishResult([],{},{open:{sp:[['Ostracion cubicus','Yellow Boxfish','Ostraciidae',.5],['Arothron hispidus','White-spotted Puffer','Tetraodontidae',.06]],fam:[['Ostraciidae','Boxfishes',.6],['Tetraodontidae','Puffers',.12]],gen:[],inP:.02,out:true}})`);
 check('L1.22 họ cá nóc ≥ 10% (dù không đứng đầu) → KHÔNG ĂN',rTd.warn&&rTd.warn.level==='deadly',rTd.warn&&rTd.warn.name);
 const rNo=J(`lensFishResult([],{},{open:{sp:[['Chaetodon auriga','Threadfin Butterflyfish','Chaetodontidae',.3]],fam:[['Chaetodontidae','Butterflyfishes',.3],['Pomacanthidae','Angelfishes',.25]],gen:[],inP:.02,out:true}})`);
 check('L1.22 họ < 50% → "Chưa rõ họ", không bịa',rNo.open.rank===null&&/Chưa rõ họ/.test(rNo.ood.n),rNo.ood.n);
 // L1.11 (từ kiểm thử mô hình thật): vật NỔI (lục bình) che mặt nước → vẫn là chỗ thả mồi; nguy cơ phải sát nước;
 //        vùng nước tách được nhỏ nhưng câu mô tả có "water/pond" → không báo "không có mặt nước"
 const zf=J(`lensZones([{k:'luc_binh',box:[0,.4,.4,.6],p:.7,water:0},{k:'cong',box:[.5,.1,.6,.2],p:.7,water:0},{k:'vang_dau',box:[.2,.2,.3,.3],p:.7,water:0}],{},'ngot')`);
 check('L1.11 lục bình (nổi, che nước) vẫn là chỗ thả mồi; cống/váng không sát nước → không cảnh báo',zf.zones.length===1&&zf.zones[0].k==='luc_binh'&&zf.risks.length===0,JSON.stringify(zf.risks));
 check('L1.11 nước tách được 3% nhưng câu mô tả có nước → không báo "không có mặt nước"',J(`lensNoWater({waterFrac:.03,captionWater:true})`)===false&&J(`lensNoWater({waterFrac:.03,captionWater:false})`)===true);
 // L1.12 độ phổ biến (LENS_PRIOR): cá lóc 30% vs cá rồng 35% → cá lóc đứng đầu, không khuyên "thả lại" nhầm;
 //        nhưng trọng số KHÔNG được làm mất cảnh báo cá nóc (rô phi 78% được cộng điểm, cá nóc 11% vẫn cảnh báo)
 const pr1=J(`lensFishResult([{name:'Scleropages',p:.35},{name:'Channa striata',p:.30},{name:'Clarias',p:.2}],{})`);
 check('L1.12 cá lóc thắng cá rồng (loài hiếm bị trừ điểm), không cờ "thả lại"',pr1.top[0].key==='loc'&&!pr1.protected,pr1.top.map(x=>x.name+' '+x.p).join(', '));
 const pr2=J(`lensFishResult([{name:'Oreochromis niloticus',p:.78},{name:'Takifugu',p:.11},{name:'Anabas testudineus',p:.11}],{})`);
 check('L1.12 trọng số không làm mất cảnh báo cá nóc 11%',pr2.warn&&pr2.warn.level==='deadly'&&!pr2.edible,pr2.warn&&String(pr2.warn.p));
 // L1.13 ngưỡng cảnh báo theo mức (từ ảnh thật cá trê bị lá che): cá úc gai độc nhẹ 13% → không cảnh báo; 30% → cảnh báo
 const v13=J(`lensFishResult([{name:'Clarias',p:.45},{name:'Wallago attu',p:.42},{name:'Arius',p:.13}],{})`),v30=J(`lensFishResult([{name:'Clarias',p:.4},{name:'Arius',p:.3},{name:'Wallago attu',p:.3}],{})`);
 check('L1.13 gai độc nhẹ: 13% không cảnh báo, ≥ 25% cảnh báo; cá độc chết người vẫn từ 10%',!v13.warn&&v30.warn&&v30.warn.level==='venom'&&J(`lensFishResult([{name:'Clarias',p:.9},{name:'Takifugu',p:.1}],{}).warn.level`)==='deadly');
 // L1.14 (ảnh thật nước đen hôi chụp ngang): mặt nước phản chiếu mạnh → không kết luận "xanh trong"; người dùng tự báo "đen, hôi" → cảnh báo không nên ăn
 check('L1.14 phản chiếu ≥ 35% → "Màu nước khó đoán", không nói nước trong',J(`lensWaterColor([60,120,110],.5).k`)==='phanchieu'&&J(`lensWaterColor([60,120,110],.1).k`)!=='phanchieu');
 check('L1.14 người dùng báo "Nước đen, hôi" → mức cảnh báo cao, khuyên không giữ cá ăn',J(`LENS_USER_WATER.den.warn`)===2&&/KHÔNG nên giữ cá ăn/.test(J(`LENS_USER_WATER.den.d`)));
 // L1.19 rác nổi
 const tr=J(`[lensTrash(null),lensTrash(0,[]),lensTrash(2.3,[[.1,.2,.3,.4]]),lensTrash(14.7,[[.1,.2,.3,.4]])]`);
 check('L1.19 rác nổi: null / không / ít / nhiều theo % mặt nước',tr[0]===null&&tr[1].k==='khong'&&!tr[1].warn&&tr[2].k==='it'&&tr[2].warn===1&&/2,3%/.test(tr[2].n)&&tr[3].k==='nhieu'&&tr[3].warn===2&&/15%/.test(tr[3].n),tr.slice(1).map(x=>x.n).join(' | '));
 check('L1.19 rác nổi: không rác thì không kèm khung, có rác thì giữ khung (≤ 12)',!tr[1].boxes.length&&tr[2].boxes.length===1&&J(`lensTrash(8,Array(20).fill([0,0,.1,.1])).boxes.length`)===12);
 // L1.15 chụp thông minh: chỉ chụp khi máy nghiêng ≥ 50° và đứng yên; ghép 5 khung bỏ hết điểm loá (mỗi điểm loá chỉ ở 1 khung)
 const g1=J(`lensShotGuide(30,[],0)`),g2=J(`lensShotGuide(60,[[0,60],[200,60.4],[400,60.1],[600,60.6],[800,60.3]],800)`),g3=J(`lensShotGuide(60,[[0,50],[400,60],[800,66]],800)`);
 check('L1.15 góc 30° → bảo nghiêng thêm 15° (ngưỡng 45°); 60° đứng yên → chụp; 60° đang lắc → chờ',!g1.ok&&/thêm 15°/.test(g1.msg)&&g2.ok&&!g3.ok,[g1.msg,g2.msg,g3.msg].join(' | '));
 const fz=J(`(()=>{const W=40,H=30,b=new Uint8ClampedArray(W*H*4);for(let i=0;i<b.length;i+=4){b[i]=40;b[i+1]=35;b[i+2]=25;b[i+3]=255}
   const fr=[0,1,2,3,4].map(f=>{const d=b.slice();for(let j=0;j<60;j++){const p=((f*97+j*131)%(W*H))*4;d[p]=d[p+1]=d[p+2]=250}return{data:d}});
   const o=lensFuse(fr);let bad=0,dark=0;for(let i=0;i<o.length;i+=4){if(o[i]>60)bad++;if(o[i]<40)dark++}return{bad,dark}})()`);
 check('L1.15 ghép 5 khung: bỏ hết điểm loá, không làm tối ảnh',fz.bad===0&&fz.dark===0,JSON.stringify(fz));
 // L1.8
 const rg=[0,.2,.45,.8,1.4].map(v=>J(`lensRig(${v})`));
 check('L1.8 mức nước & chì tăng dần theo tốc độ',rg.map(x=>x.level).join('|')==='Nước lặng|Chảy chậm|Chảy vừa|Chảy mạnh|Nước xiết'&&rg.every((x,i)=>!i||x.bottom[0]>rg[i-1].bottom[0]),rg.map(x=>x.bottom.join('–')+' g').join(' · '));
 const cf=J(`lensCurrentFish(.8,{},'ngot')`);check('L1.8 nước chảy: gợi ý loài thích nước chảy (cá tra…)',cf.flowing&&cf.like.includes('Cá tra / basa'),cf.like.join(', '));
 // L1.9
 await E.call('setState',JSON.stringify({water:'ngot',fish:[],methods:[]}));await E.call('setPlace',JSON.stringify({lat:10.7516,lon:106.6616,name:'Kênh Tàu Hũ'}));
 const f=JSON.parse(await E.call('lensFish',JSON.stringify({cands:[{name:'Channa striata',p:.8},{name:'Channa micropeltes',p:.2}],measure:{ref:'the',head:[.1,.5],tail:[.9,.5],refA:[.4,.8],refB:[.5,.8]},w:1000,h:750})));
 check('L1.9 CN.lensFish: cá lóc, kích thước theo thẻ ATM',f.top[0].key==='loc'&&f.size&&Math.abs(f.size.cm-68.5)<1,`${f.top[0].name} ${f.top[0].p} · ${f.size&&f.size.cm} cm · giờ tốt ${f.best?new Date(f.best.from).getHours()+'h':'—'}`);
 const sp=JSON.parse(await E.call('lensSpot',JSON.stringify({dets:[{k:'luc_binh',box:[0,.4,.4,.6],p:.9,water:.8}],waterRgb:[150,115,70],waterFrac:.5})));
 check('L1.9 CN.lensSpot: 1 vùng, màu nước, có tên nơi',sp.zones.length===1&&sp.water.k==='phusa'&&sp.place==='Kênh Tàu Hũ'&&!sp.noWater,sp.zones[0].species.map(s=>s.name).join(', '));
 check('L1.14 CN.lensSpot kèm dữ liệu ô nhiễm nơi câu (không phụ thuộc ảnh)',sp.siteRisk&&[0,1,2].includes(sp.siteRisk.lv)&&sp.siteRisk.n,sp.siteRisk&&`${sp.siteRisk.n} · ${(sp.siteRisk.why||[]).join(' · ').slice(0,100)}`);
 const nw=JSON.parse(await E.call('lensSpot',JSON.stringify({dets:[],waterFrac:.02})));check('L1.9 CN.lensSpot: ảnh không có mặt nước → noWater',nw.noWater&&!nw.zones.length);
 const rr=JSON.parse(await E.call('lensRig','0.5'));check('L1.9 CN.lensRig',rr.level==='Chảy vừa'&&rr.fish&&Array.isArray(rr.fish.like));
 const mm=JSON.parse(await E.call('lensMeasure',JSON.stringify({ref:'lon',head:[.1,.5],tail:[.8,.5],refA:[.5,.2],refB:[.5,.444]}),'1000','1000','loc'));check('L1.9 CN.lensMeasure',mm&&Math.abs(mm.cm-35)<.4);
 process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
