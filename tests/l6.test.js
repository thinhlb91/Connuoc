// ỐNG KÍNH – BƯỚC 6: app iOS (SwiftUI) – không có Xcode ở máy test nên kiểm:
//  L6.1 tab Ống kính đã gắn vào TabView; project.yml có quyền camera / thư viện ảnh / cảm biến chuyển động (nội dung đúng với Ống kính)
//  L6.2 client mỏng của app (Resources/engine.js) gọi máy chủ thật: CN.lensVision fish/spot trả kết quả; deep → id → CN.lensJob tới khi xong;
//       CN.lensRig, CN.lensMeasure, CN.lensContext chạy trên máy chủ; máy chủ không trả lời → {"offline":true} (không treo)
//  L6.3 HỢP ĐỒNG JSON: mọi trường KHÔNG tuỳ chọn trong struct Codable của LensView.swift đều có trong JSON engine trả về
//       (thiếu là app iOS không đọc được kết quả)
//  L6.4 cú pháp Swift (swiftc -parse) mọi tệp Swift của app – chỉ chạy khi máy có swiftc (SWIFTC=đường dẫn)
const fs=require('fs'),path=require('path'),{spawn,execFileSync}=require('child_process');
const {load,check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..'),IOS=path.join(ROOT,'ios-native');const wait=ms=>new Promise(r=>setTimeout(r,ms));
function jpeg(note){const com=Buffer.from('FAKE:'+note,'latin1');return Buffer.concat([Buffer.from([0xFF,0xD8,0xFF,0xFE,0,com.length+2]),com,Buffer.from([0xFF,0xC0,0,11,8,0x02,0xEE,0x03,0xE8,1,1,0x11,0,0xFF,0xD9])]).toString('base64')}
(async()=>{
 const SW=fs.readFileSync(path.join(IOS,'ConNuoc/Views/LensView.swift'),'utf8');
 // L6.1
 const app=fs.readFileSync(path.join(IOS,'ConNuoc/App/ConNuocApp.swift'),'utf8'),yml=fs.readFileSync(path.join(IOS,'project.yml'),'utf8');
 check('L6.1 tab Ống kính trong TabView',/LensView\(\)[\s\S]{0,80}Ống kính/.test(app));
 check('L6.1 project.yml: quyền camera, ảnh, chuyển động nói đúng việc Ống kính làm',/NSCameraUsageDescription: "Ống kính/.test(yml)&&/NSPhotoLibraryUsageDescription: "[^"]*Ống kính/.test(yml)&&/NSMotionUsageDescription/.test(yml)&&!/nhật ký/.test(yml.match(/NSCamera[^\n]*/)[0]));
 // máy chủ thật + dịch vụ AI giả lập
 require('./meteo-fixture').patchGlobalFetch();
 const VP=19800+Math.floor(Math.random()*150),TOK='t'+Date.now();
 const py=spawn('python3',[path.join(ROOT,'server/vision/service.py')],{env:{...process.env,VISION_FAKE:'1',VISION_PORT:String(VP),VISION_TOKEN:TOK,FAKE_DEEP_S:'0.5'},stdio:'ignore'});
 for(let i=0;i<50;i++){try{if((await fetch(`http://127.0.0.1:${VP}/health`)).ok)break}catch(e){}await wait(100)}
 Object.assign(process.env,{VISION_URL:`http://127.0.0.1:${VP}`,VISION_TOKEN:TOK,POOL:'2',DEEP_AVG_S:'1'});
 const A=require('../server/api.js');await A.boot();await new Promise(r=>A.srv.listen(0,'127.0.0.1',r));const URL0=`http://127.0.0.1:${A.srv.address().port}`;
 const C=load({engine:'client',seed:{cn_api_override:JSON.stringify(URL0)}});await C.call('boot');
 C.js(`CN.setState(${JSON.stringify(JSON.stringify({water:'ngot',fish:[],methods:[]}))})`);await C.call('setPlace',JSON.stringify({lat:10.7516,lon:106.6616,name:'Kênh Tàu Hũ'}));
 // L6.2
 const fr=JSON.parse(await C.call('lensVision','fish',jpeg('ro'),'lon'));const fv=JSON.parse(fr.v);
 check('L6.2 CN.lensVision fish → kết quả + chấm đo + kích thước',fv.top[0].key==='rophi'&&fv.marks&&fv.size,`${fv.top[0].name} · ${fv.size&&fv.size.cm} cm · còn ${fr.left} lượt`);
 const sr=JSON.parse(await C.call('lensVision','spot',jpeg('song'),'none'));
 let sj=null;for(let i=0;i<60&&sr.job;i++){sj=JSON.parse(await C.call('lensJob',sr.job.id));if(sj.status==='done')break;await wait(200)}const sv=JSON.parse(sj&&sj.v||sr.v);
 check('L6.2 CN.lensVision spot → kết quả nhanh + job → CN.lensJob tới khi xong → vùng thả mồi + kết luận ô nhiễm',sr.job&&sj.status==='done'&&sv.zones.length===2&&sv.water&&sv.pol&&sv.polBy,sv.zones.map(z=>z.n).join(' | ')+' · '+sv.pol.n);
 const dj=JSON.parse(await C.call('lensVision','deep',jpeg('song'),'none',JSON.stringify({place:'Kênh Tàu Hũ',zones:['Mép lục bình']})));
 let jb=null;for(let i=0;i<40;i++){jb=JSON.parse(await C.call('lensJob',dj.id));if(jb.status==='done')break;await wait(200)}
 const dv=jb&&jb.v&&JSON.parse(jb.v);check('L6.2 phân tích sâu: id → CN.lensJob tới khi xong',dj.id&&jb.status==='done'&&dv.text,dv&&dv.text.slice(0,50));
 const rig=JSON.parse(await C.call('lensRig','0.45'));const ms=JSON.parse(await C.call('lensMeasure',JSON.stringify(fv.marks),'1000','750','rophi'));
 const ctx=JSON.parse(await C.call('lensContext','10.0355','105.7883'));
 check('L6.2 CN.lensRig / lensMeasure / lensContext chạy trên máy chủ',rig.level==='Chảy vừa'&&ms&&ms.cm>0&&Array.isArray(ctx.arrows)&&Array.isArray(ctx.points),`${rig.level} · ${ms&&ms.cm} cm · ${ctx.arrows.map(a=>a.n).join(', ')}`);
 // mẫu cho các struct chỉ xuất hiện trong tình huống đặc biệt (cảnh báo cá độc, nhóm loài, rác nổi, triều, tên kênh)
 const nv=JSON.parse(JSON.parse(await C.call('lensVision','fish',jpeg('noc'),'none')).v);
 const tv=JSON.parse(JSON.parse(await C.call('lensVision','spot',jpeg('song trash'),'none')).v);
 const E0=load();await E0.call('boot');const gv=JSON.parse(E0.js(`JSON.stringify(lensFishResult([{name:'Plotosus canius',p:.5},{name:'Ariidae',p:.27},{name:'Clarias',p:.2}],{tre:60},{water:'lo'}))`));
 C.js(`CN.setState(${JSON.stringify(JSON.stringify({water:'lo'}))})`);const cx2=JSON.parse(await C.call('lensContext','10.7516','106.6616'));   // triều chỉ hiện khi không chọn nước ngọt (hasTide)
 C.js(`CN.setState(${JSON.stringify(JSON.stringify({water:'ngot'}))})`);
 check('L6.2 tình huống đặc biệt có đủ: cảnh báo cá nóc, nhóm loài, rác nổi, triều + tên kênh ở Kính câu',nv.warn&&gv.group&&tv.trash&&cx2.tide&&cx2.water,
   `${nv.warn&&nv.warn.name} · ${gv.group&&gv.group.n} · ${tv.trash&&tv.trash.n} · ${cx2.tide&&cx2.tide.n} · ${cx2.water&&cx2.water.name}`);
 // L6.3 hợp đồng JSON
 const structs={};for(const m of SW.matchAll(/struct (Lens\w+): Codable[^{]*\{([\s\S]*?)\n?\}/g)){const f={};for(const v of m[2].matchAll(/var (\w+): ([^;=\n]+?)(?:;|\n|$|\s*var|\s*\})/g))f[v[1]]=v[2].trim();structs[m[1]]=f}
 const samples={LensFishResult:fv,LensFishTop:fv.top[0],LensSize:fv.size,LensMarks:fv.marks,LensSpotResult:sv,LensZone:sv.zones[0],LensSpecies:sv.zones[0].species[0],LensRisk:sv.risks[0],LensWater:sv.water,
   LensReply:fr,LensJob:jb,LensPol:sv.pol,LensPolSign:sv.pol.signs[0],LensEat:sv.pol.eat,LensRig:rig,LensCurFish:rig.fish,LensContext:ctx,LensArrow:ctx.arrows[0],LensPoint:ctx.points[0],LensSun:ctx.sun,LensWindow:fv.best||{from:1,to:2,p:3},LensSiteRisk:sv.siteRisk,LensUserWater:JSON.parse(await C.call('lensUserWater')).den,
   LensWarn:nv.warn,LensGroup:gv.group,LensTrash:tv.trash,LensTide:cx2.tide,LensCtxWater:cx2.water};
 const miss=[];for(const [n,o] of Object.entries(samples)){const f=structs[n];if(!f){miss.push(n+': không thấy struct');continue}if(!o)continue;
   for(const [k,t] of Object.entries(f))if(!/\?$/.test(t)&&!/\{/.test(t)&&!(k in o))miss.push(`${n}.${k}`)}   // bỏ thuộc tính tính toán (var id: String { … })
 check('L6.3 hợp đồng JSON: trường bắt buộc của struct Swift có trong kết quả engine',!miss.length,miss.join(', ')||`${Object.keys(samples).length} struct`);
 // L6.2 mất sóng
 A.srv.close();await wait(200);const off=JSON.parse(await C.call('lensVision','fish',jpeg('ro'),'none'));check('L6.2 máy chủ không trả lời → offline (không treo)',off.offline===true);
 // L6.4
 const SWIFTC=process.env.SWIFTC||(()=>{try{return execFileSync('which',['swiftc']).toString().trim()}catch(e){return''}})();
 if(SWIFTC){const files=[];const walk=d=>fs.readdirSync(d,{withFileTypes:true}).forEach(e=>{const p=path.join(d,e.name);if(e.isDirectory())walk(p);else if(p.endsWith('.swift'))files.push(p)});walk(path.join(IOS,'ConNuoc'));
   let err='';try{execFileSync(SWIFTC,['-parse',...files],{stdio:'pipe'})}catch(e){err=String(e.stderr||e.message).split('\n').filter(l=>/error:/.test(l)).slice(0,4).join(' | ')}
   check(`L6.4 cú pháp Swift (${files.length} tệp, swiftc -parse)`,!err,err);
   // L6.5 phần tính dòng chảy của iOS (LensFlowMath – chỉ dùng Foundation): biên dịch thật + chạy, so với src/lensflow.js
   const blk=SW.match(/enum LensFlowMath \{[\s\S]*?\n\}\n/);const os=require('os');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lfm-'));
   const pts=[[60,150],[62.6,149.3],[65.2,148.6],[67.8,147.9],[70.4,147.2],[73,146.5],[75.6,145.8],[78.2,145.1]];
   fs.writeFileSync(path.join(dir,'m.swift'),'import Foundation\n'+(blk?blk[0]:'')+`
let g = LensFlowMath.ground(160, 120, 320, 240, pitch: 30, hM: 1.4, fovL: 65)!
let s = LensFlowMath.speed([${pts.map(p=>`(${p[0]}, ${p[1]})`).join(',')}], fps: 12, w: 320, h: 240, pitch: 40, hM: 1.4, fovL: 65)!
print(g.0, g.1, s.v)\n`);
   let out='',e2='';try{execFileSync(SWIFTC,['-O','-o',path.join(dir,'m'),path.join(dir,'m.swift')],{stdio:'pipe'});out=execFileSync(path.join(dir,'m')).toString().trim()}catch(e){e2=String(e.stderr||e.message).split('\n').filter(l=>/error/.test(l)).slice(0,3).join(' | ')}
   const [gx,gz,sv2]=out.split(/\s+/).map(Number);const E=load();await E.call('boot');
   const jg=JSON.parse(E.js('JSON.stringify(lensGround(160,120,320,240,30,1.4,65))')),js=JSON.parse(E.js(`JSON.stringify(lensSpeed(${JSON.stringify(pts)},12,320,240,40,1.4,65))`));
   check('L6.5 Swift LensFlowMath (biên dịch + chạy) khớp src/lensflow.js',!e2&&blk&&Math.abs(gz-jg[1])<1e-6&&Math.abs(gx-jg[0])<1e-6&&Math.abs(sv2-js.v)<0.011,e2||`Swift: ${gz.toFixed(4)} m, ${sv2} m/s · JS: ${jg[1].toFixed(4)} m, ${js.v} m/s`);
   // L6.6 ghép khung của iOS (LensFuseCore – Swift thuần) khớp từng byte với src/lens.js lensFuse
   const fb=SW.match(/enum LensFuseCore \{[\s\S]*?\n\}\n/);
   const mkF=()=>{const W=24,H=16,fr=[];let sd=7;const r=()=>(sd=(sd*1103515245+12345)&0x7fffffff)%256;for(let f=0;f<5;f++){const d=[];for(let i=0;i<W*H;i++)d.push(r(),r(),r(),255);fr.push(d)}return fr};
   const FR=mkF();fs.writeFileSync(path.join(dir,'f.swift'),'import Foundation\n'+(fb?fb[0]:'')+`\nlet bufs: [[UInt8]] = ${JSON.stringify(FR)}\nprint(LensFuseCore.fuse(bufs).map{String($0)}.joined(separator: ","))\n`);
   let fo='',fe='';try{execFileSync(SWIFTC,['-O','-o',path.join(dir,'f'),path.join(dir,'f.swift')],{stdio:'pipe'});fo=execFileSync(path.join(dir,'f')).toString().trim()}catch(e){fe=String(e.stderr||e.message).split('\n').filter(l=>/error/.test(l)).slice(0,3).join(' | ')}
   const jsF=JSON.parse(E.js(`JSON.stringify(Array.from(lensFuse(${JSON.stringify(FR.map(d=>({data:d})))}.map(o=>({data:Uint8ClampedArray.from(o.data)})))))`));
   check('L6.6 Swift LensFuseCore (biên dịch + chạy) khớp từng byte với lensFuse của web',!fe&&fb&&fo===jsF.join(','),fe||`${jsF.length/4} điểm ảnh`);
   fs.rmSync(dir,{recursive:true,force:true})}
 else console.log('  · L6.4 bỏ qua: máy không có swiftc');
 py.kill();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
