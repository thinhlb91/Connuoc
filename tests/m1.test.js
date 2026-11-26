// Bản đồ vùng nước: zoom bất kỳ (kể cả phần lẻ x,5–x,9) cũng tải được sông, kênh – không còn lỗi "khung quá rộng"
const {load,check,summary}=require('./harness');
(async()=>{const E=load({});const js=E.js;
 // khung iPhone (393×760 pt) ở mức zoom z, nới 1,2 lần như MapView.swift; app xin ô mức round(z)+1 (tối đa 14)
 const box=(z,lat=10.78,lon=106.70)=>{const dl=393/256*360/2**z,dt=dl*760/393*Math.cos(lat*Math.PI/180);return[lat-dt*.6,lon-dl*.6,lat+dt*.6,lon+dl*.6]};
 console.log('1) Chọn mức ô vừa ngân sách 36 ô');
 const zs=[9,9.5,10.5,11.6,12.5,12.8,13.5,14.2];let ok=true,det=[];
 for(const z of zs){const b=box(z),want=Math.min(14,Math.round(z)+1),tz=js(`vtFitZ(${b.join(',')},${want})`),n=js(`vtTilesFor(${b.join(',')},${tz}).length`);det.push(`${z}→${tz}:${n}`);if(n>36||tz<Math.max(9,want-1))ok=false}
 check('mọi mức zoom: ≤ 36 ô, chỉ hạ tối đa 1 mức',ok,det.join(' '));
 check('khung vừa sẵn thì giữ nguyên mức',js(`vtFitZ(10.7,106.6,10.72,106.62,14)`)===14);
 console.log('\n2) waterIn (máy chủ/iOS) ở zoom 12,5 – trước đây lỗi');
 const b=box(12.5);let r=null,err='';try{r=JSON.parse(await E.call('waterIn',...b,14))}catch(e){err=e.message}
 check('waterIn zoom 12,5 trả về sông, kênh',r&&r.lines.length>0,r?`${r.lines.length} đường, ${r.polys.length} mặt nước, ô z${r.z}, thiếu ${r.bad}`:err);
 console.log('\n3) An toàn ăn cá – các đoạn cùng một dòng nước phải nhất quán');
 const fq=async(la,lo)=>JSON.parse(await js(`flowFor(${la},${lo},true).then(F=>{flowVerdict(F.fa,F.tidal);const a=F.fa.wq;return JSON.stringify({Q:a.Q,lvl:a.lvl,src:a.qsrc})})`));
 const L1=await fq(10.6741,106.7757),L2=await fq(10.6719,106.7830);
 check('sông Lòng Tàu 2 điểm cách 700 m: cùng lưu lượng, cùng mức (trước: Q 1.260 ↔ 3,2 m³/s, xanh ↔ đỏ)',Math.abs(L1.Q-L2.Q)/L1.Q<0.5&&L1.lvl===L2.lvl,`${L1.Q.toFixed(0)} / ${L2.Q.toFixed(1)} m³/s · mức ${L1.lvl}/${L2.lvl}`);
 const e=await js(`eatAssess('suoi','Suối','',[],{sc:0,why:[],tidal:true}).lv`),e2=await js(`eatAssess('suoi','Suối','',[],{sc:0,why:[],tidal:false}).lv`);
 check('rạch không tên vùng triều (OSM: stream) không được tô "ít rủi ro" như suối miền núi',e===1&&e2===0,`triều ${e} · núi ${e2}`);
 console.log('\n4) Bản đồ vùng nước cắt đúng mép ô + mạng sông + dải màu pha loãng (lớp An toàn ăn cá)');
 // ô z14 chứa sông Sài Gòn (Thủ Thiêm): mặt nước ô vector có vùng đệm tràn sang ô kế → trước đây viền thẳng ngang/dọc chồng nhau
 const TB=JSON.parse(await js(`(async()=>{const T=await vtWater(10.775,106.705,10.785,106.715,{z:14,clip:true});const tl=vtTilesFor(10.775,106.705,10.785,106.715,14).map(([x,y])=>vtBounds(x,y,14));
   const inAny=q=>tl.some(B=>q[0]>=B.S-1e-9&&q[0]<=B.N+1e-9&&q[1]>=B.W-1e-9&&q[1]<=B.E+1e-9);
   const U=await vtWater(10.775,106.705,10.785,106.715,{z:14});
   return JSON.stringify({out:T.polys.flatMap(p=>p.rings.flat()).filter(q=>!inAny(q)).length+T.lines.flatMap(l=>l.g).filter(q=>!inAny(q)).length,
     outOld:U.polys.flatMap(p=>p.rings.flat()).filter(q=>!inAny(q)).length,np:T.polys.length})})()`));
 check('mặt nước / đường cắt đúng mép ô (không tràn vùng đệm)',TB.out===0&&TB.outOld>0,`ngoài ô: ${TB.out} điểm (chưa cắt: ${TB.outOld}), ${TB.np} mặt nước`);
 const R=JSON.parse(await E.call('waterIn',10.765,106.695,10.795,106.725,14));
 const sg=R.lines.filter(l=>/^Sông Sài Gòn/.test(l.name)),lenIn=sg.filter(l=>l.ip>=0).reduce((a,l)=>a+l.g.length,0),lenAll=sg.reduce((a,l)=>a+l.g.length,0);
 check('đường tim sông Sài Gòn nằm trong mặt nước được đánh dấu (không vẽ nét mảnh giữa sông)',lenAll>0&&lenIn/lenAll>0.8,`${lenIn}/${lenAll} đỉnh trong mặt nước`);
 const trib=R.lines.filter(l=>(l.j0&&!l.j0[2])||(l.j1&&!l.j1[2])).length,cont=R.lines.filter(l=>(l.j0&&l.j0[2])||(l.j1&&l.j1[2])).length;
 check('có chỗ nối nhánh → dòng nhận và nối tiếp cùng dòng',trib>0&&cont>0,`${trib} đoạn nhánh đổ vào, ${cont} đoạn nối tiếp, ${R.lines.length} đoạn`);
 check('mặt nước có bề rộng ước lượng',R.polys.every(p=>p.w>=5),R.polys.slice(0,3).map(p=>p.w).join(', ')+' m');
 // dải màu trên mạng giả lập: sông xanh (0) dài 3 km chia 2 đoạn mẫu 0 | 1, kênh đỏ (2) đổ vào giữa đoạn đầu
 const sp=(la0,lo0,la1,lo1,n)=>Array.from({length:n+1},(_,i)=>[la0+(la1-la0)*i/n,lo0+(lo1-lo0)*i/n]);
 const riv={g:sp(10.7,106.7,10.7,106.7273,50),ww:'river',name:'Sông A',ip:-1,j0:null,j1:null};      // ~3 km, đỉnh cách 60 m
 const can={g:sp(10.709,106.709,10.7,106.709,16),ww:'canal',name:'Kênh B',ip:-1,j0:null,j1:[0,15,0]}; // cửa kênh tại đỉnh 15 của sông
 const base=[riv.g.map((_,i)=>i<=30?0:1),can.g.map(()=>2)];
 const G=JSON.parse(await js(`JSON.stringify(eatGrad(${JSON.stringify([riv,can])},[],${JSON.stringify(base)}))`)),rv=G[0],cv=G[1];
 const jump=Math.max(...rv.slice(25,36).map((v,i)=>Math.abs(v-rv[24+i])));
 check('cửa kênh đỏ: sông có vệt ô nhiễm tại chỗ nhận, nhạt dần',rv[15]>0.5&&rv[17]<rv[15]&&rv[22]<0.5*rv[15],`tại cửa ${rv[15]}, +120 m ${rv[17]}, +420 m ${rv[22]}`);
 check('xuôi dòng vệt dài hơn ngược dòng (triều ½)',rv[18]>rv[12],`xuôi 180 m ${rv[18]} · ngược 180 m ${rv[12]}`);
 check('kênh tiến dần về nồng độ hoà trộn ở cửa (vùng triều ~vài trăm m), đầu kênh gần như giữ nguyên',cv[16]<cv[10]&&cv[0]>=1.9&&cv[16]<1,`đầu ${cv[0]} · giữa ${cv[10]} · cửa ${cv[16]}`);
 check('2 đoạn mẫu nối nhau trên cùng sông đổi màu dần (không nhảy bậc)',jump<0.35&&rv[30]>0.1&&rv[30]<0.9,`bước lớn nhất ${jump.toFixed(2)}, chỗ nối ${rv[30]}`);
 check('giá trị trong [0, 2]; đoạn chưa tính giữ null',G.flat().every(v=>v>=0&&v<=2)&&JSON.parse(await js(`JSON.stringify(eatGrad(${JSON.stringify([riv])},[],[${JSON.stringify(riv.g.map(()=>null))}]))`))[0].every(v=>v===null));
 // đường tim kênh chạy vào lòng sông nhưng dừng cách tim sông ~150 m → vẫn nối (có vệt hoà trộn thay vì nêm màu cụt)
 const poly={rings:[[[10.698,106.69],[10.698,106.73],[10.702,106.73],[10.702,106.69],[10.698,106.69]]]};
 const T2=JSON.parse(await js(`JSON.stringify(waterTopo(${JSON.stringify([{g:sp(10.7,106.69,10.7,106.73,10),ww:'river',name:'Sông A'},{g:[[10.705,106.71],[10.7014,106.71]],ww:'canal',name:'Kênh C'}])},${JSON.stringify([poly])}))`));
 const tin=T2.find(l=>l.name==='Kênh C'&&l.ip===0),riv0=T2.findIndex(l=>l.name==='Sông A');
 check('đoạn kênh trong lòng sông nối tới tim sông chính (nhánh đổ vào)',tin&&tin.j1&&tin.j1[0]===riv0&&tin.j1[2]===0,tin?JSON.stringify(tin.j1):'không có đoạn kênh trong mặt nước');
 check('tim sông chính không bị nối ngược vào kênh nhỏ',T2.filter(l=>l.name==='Sông A').every(l=>!(l.j0&&T2[l.j0[0]].name==='Kênh C')&&!(l.j1&&T2[l.j1[0]].name==='Kênh C')));
 // Swift EatGrad.field phải cho kết quả y hệt (chỉ chạy khi có swiftc)
 const SWIFTC=process.env.SWIFTC||(()=>{try{return require('child_process').execFileSync('which',['swiftc']).toString().trim()}catch(e){return''}})();
 if(SWIFTC){const fs=require('fs'),os=require('os'),path=require('path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'eg'));
   const L=[riv,can].map(l=>`EatGrad.Line(lat: ${JSON.stringify(l.g.map(q=>q[0]))}, lon: ${JSON.stringify(l.g.map(q=>q[1]))}, w: EatGrad.width(ww: "${l.ww}", name: "${l.name}", ip: -1, polyW: nil), j0: ${l.j0?JSON.stringify(l.j0):'nil'}, j1: ${l.j1?JSON.stringify(l.j1):'nil'})`);
   fs.writeFileSync(path.join(dir,'main.swift'),`import Foundation\nlet r = EatGrad.field([${L.join(',')}], base: ${JSON.stringify(base)})\nprint(r.map { $0.map { $0 ?? -1 } })\n`);
   let out='',err='';try{require('child_process').execFileSync(SWIFTC,['-O','-o',path.join(dir,'eg'),path.join(__dirname,'..','ios-native','ConNuoc','Engine','EatGrad.swift'),path.join(dir,'main.swift')],{stdio:'pipe'});out=require('child_process').execFileSync(path.join(dir,'eg')).toString()}catch(e){err=String(e.stderr||e.message).split('\n').filter(l=>/error/.test(l)).slice(0,3).join(' | ')}
   const S=out?JSON.parse(out):null;const diff=S?Math.max(...S.flat().map((v,i)=>Math.abs(v-G.flat()[i]))):9;
   check('Swift EatGrad.field = JS eatGrad (sai khác ≤ 0,01)',diff<=0.011,err||`sai khác lớn nhất ${diff}`)}
 else console.log('  (bỏ qua so Swift ↔ JS: máy không có swiftc – đặt SWIFTC=đường dẫn)');
 summary()})();
