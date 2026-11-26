// ỐNG KÍNH – BƯỚC 2: máy chủ /v1/vision + dịch vụ AI (server/vision/service.py ở chế độ giả lập VISION_FAKE=1 – không cần mô hình)
// Testcase:
//  L2.1 dịch vụ AI: /health; gọi thiếu/sai token → 403; không phải JPEG → 400
//  L2.2 /v1/vision fish: loài + chấm đo (đầu/đuôi, vật so cỡ) + kích thước theo vật so cỡ người dùng chọn
//  L2.3 ảnh "cá nóc" → cảnh báo deadly, không "ăn được"
//  L2.4 /v1/vision spot: vùng thả mồi + cống là nguy cơ + màu nước; ảnh không có mặt nước → noWater
//  L2.5 chặn: mode lạ, không phải JPEG, ảnh quá lớn → 400 (không gọi dịch vụ AI)
//  L2.6 giới hạn lượt/ngày theo máy: quá hạn mức → 429 kèm thông báo; máy khác không bị ảnh hưởng
//  L2.7 phân tích sâu: xếp hàng (id, vị trí, giờ xong dự kiến) → hỏi lại tới khi xong, có nhận xét; id lạ → 404; hạn mức riêng
//  L2.8 quyền riêng tư: xong việc máy chủ không còn giữ ảnh; dịch vụ AI không ghi tệp nào
//  L2.9 dịch vụ AI tắt → 503 thông báo dễ hiểu, phần dự báo (/v1/call) vẫn chạy
//  L2.4b MỘT lần bấm (24/11/2026): spot trả ngay kết quả nhanh (v.pending, job) → hỏi job tới khi xong → kết quả cuối có chỗ câu do giám khảo nêu
//  L2.11 kênh đen ô nhiễm (như ảnh người dùng 24/11/2026: nước đen, váng bùn, rác xốp; mô hình rác báo 0%, màu "phản chiếu"):
//        kết luận cuối "Ô nhiễm rất nặng (4/4)", không ăn, có mùi, chỗ câu "Chỉ câu giải trí"; KHÔNG còn câu "chưa thấy dấu hiệu ô nhiễm"
//  L2.12 gửi lại đúng ảnh cũ → dùng bảng chấm đã có (không xếp hàng lại, ra kết quả cuối ngay)
//  L2.13 giám khảo lỗi → vẫn có chỗ câu (Florence-2 dự phòng), job.judgeErr báo lỗi
const {spawn}=require('child_process'),path=require('path'),fs=require('fs'),os=require('os');
const {check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..');
// JPEG tối thiểu (SOI + chú thích COM + SOF0 1000×750 + EOI) – dịch vụ giả lập chỉ đọc phần đầu tệp
function jpeg(note,pad=0){const com=Buffer.from('FAKE:'+note,'latin1');const seg=Buffer.concat([Buffer.from([0xFF,0xFE,0,com.length+2]),com]);
  const sof=Buffer.from([0xFF,0xC0,0,11,8,0x02,0xEE,0x03,0xE8,1,1,0x11,0]);return Buffer.concat([Buffer.from([0xFF,0xD8]),seg,sof,Buffer.alloc(pad),Buffer.from([0xFF,0xD9])]).toString('base64')}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let U0='';async function jobDone(id){let d=null;for(let i=0;i<80;i++){d=await (await fetch(U0+'/v1/vision/'+id)).json();if(d.status==='done'||d.status==='error')break;await wait(150)}return d}
(async()=>{
 require('./meteo-fixture').patchGlobalFetch();
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cnv-'));const VP=18790+Math.floor(Math.random()*500),TOK='tok-'+Date.now();
 const py=spawn('python3',[path.join(ROOT,'server/vision/service.py')],{cwd:tmp,env:{...process.env,VISION_FAKE:'1',VISION_PORT:String(VP),VISION_TOKEN:TOK,FAKE_DEEP_S:'1.5'},stdio:'ignore'});
 const VU=`http://127.0.0.1:${VP}`;for(let i=0;i<50;i++){try{if((await fetch(VU+'/health')).ok)break}catch(e){}await wait(100)}
 // L2.1
 const h=await (await fetch(VU+'/health')).json();check('L2.1 dịch vụ AI /health (giả lập)',h.ok&&h.mode==='fake');
 const nt=await fetch(VU+'/fish',{method:'POST',body:JSON.stringify({img:jpeg('x'),names:['a']})});check('L2.1 thiếu token → 403',nt.status===403);
 const nj=await fetch(VU+'/fish',{method:'POST',headers:{'X-Vision-Token':TOK},body:JSON.stringify({img:Buffer.from('hello').toString('base64'),names:['a']})});check('L2.1 không phải JPEG → 400',nj.status===400);
 // máy chủ API
 Object.assign(process.env,{VISION_URL:VU,VISION_TOKEN:TOK,LENS_FAST_DAY:'5',LENS_DEEP_DAY:'2',POOL:'1',DEEP_AVG_S:'2'});
 const A=require('../server/api.js');await A.boot();await new Promise(r=>A.srv.listen(0,'127.0.0.1',r));const U=`http://127.0.0.1:${A.srv.address().port}`;U0=U;
 const state={loc:{lat:10.7516,lon:106.6616,name:'Kênh Tàu Hũ'},water:'ngot',fish:[],methods:[]};
 const vis=(body,dev='devA')=>fetch(U+'/v1/vision',{method:'POST',headers:{'Content-Type':'application/json','x-cn-dev':dev},body:JSON.stringify({state,...body})});
 // L2.2
 let r=await vis({mode:'fish',img:jpeg('ro'),ref:'lon'});let j=await r.json();let v=j.v&&JSON.parse(j.v);
 check('L2.2 fish: rô phi, có chấm đo và vật so cỡ',r.ok&&v.top[0].key==='rophi'&&v.marks&&v.marks.head&&v.marks.refA&&v.marks.ref==='lon',r.ok?`${v.top[0].name} ${v.top[0].p} · ${j.left} lượt còn lại`:j.error);
 check('L2.2 fish: kích thước theo lon 330 ml (khung giả: ~45 cm)',v&&v.size&&v.size.cm>40&&v.size.cm<50,v&&v.size&&`${v.size.cm} cm · ${v.size.g} g`);
 // L2.3
 r=await vis({mode:'fish',img:jpeg('noc'),ref:'none'});j=await r.json();v=JSON.parse(j.v);
 check('L2.3 ảnh cá nóc → cảnh báo deadly, không ăn được',v.warn&&v.warn.level==='deadly'&&!v.edible,v.warn&&v.warn.msg);
 r=await vis({mode:'fish',img:jpeg('aqua'),ref:'none'},'devAq');j=await r.json();v=JSON.parse(j.v);
 check('L2.3b ảnh hồ cá cảnh → raw.scene + raw.open, nhận diện mở rộng theo họ (cá bướm gai), chưa chắc',j.raw.scene==='aquarium'&&j.raw.open&&v.open&&/cá bướm gai/.test(v.ood.n)&&v.uncertain&&!v.edible,v.ood&&v.ood.n+' · '+v.top.map(t=>t.name+' '+t.p).join(', '));
 // L2.4
 r=await vis({mode:'spot',img:jpeg('song')},'devB');j=await r.json();v=JSON.parse(j.v);
 check('L2.4b một lần bấm: kết quả nhanh ngay (chưa có chỗ câu, đang chờ AI) + job xếp hàng',v.pending&&v.pol&&v.pol.pending&&!v.zones.length&&j.job&&j.job.id&&j.left===4,`job ${j.job&&j.job.status} · còn ${j.left} lượt`);
 let d0=await jobDone(j.job.id);v=JSON.parse(d0.v);
 check('L2.4 spot: 2 vùng (lục bình, cây ngã), cống là nguy cơ, nước phù sa',d0.status==='done'&&v.zones.length===2&&v.risks.length===1&&v.risks[0].k==='cong'&&v.water.k==='phusa'&&!v.pending,v.zones.map(z=>z.n).join(' | '));
 check('L2.4 nước phù sa, ảnh không có dấu hiệu bẩn → AI chấm 0; Kênh Tàu Hũ có tin xả thải → kết luận chỉ do dữ liệu nơi câu (vừa, không nên ăn)',
   d0.judge&&d0.judge.level===0&&v.pol.note&&v.pol.lv===2&&v.pol.signs.length===1&&v.pol.signs[0].k==='site'&&v.pol.eat.lv===2,v.pol.n+' · '+v.pol.signs.map(x=>x.n).join(', '));
 check('L2.4 spot: không rác → "Không thấy rác nổi"',v.trash&&v.trash.k==='khong'&&j.raw.trashPct===0,v.trash&&v.trash.n);
 r=await vis({mode:'spot',img:jpeg('song trash')},'devB');j=await r.json();v=JSON.parse(j.v);
 check('L2.4 spot: 12% rác nổi → mức nhiều + khung mảng rác (raw.trashPct, raw.trashBoxes)',v.trash&&v.trash.k==='nhieu'&&j.raw.trashPct===12&&j.raw.trashBoxes.length===1&&v.trash.boxes.length===1,v.trash&&v.trash.n);
 r=await vis({mode:'spot',img:jpeg('white')},'devB');j=await r.json();v=JSON.parse(j.v);check('L2.4 ảnh không có mặt nước → noWater, không có vùng, không xếp hàng AI',v.noWater&&!v.zones.length&&!j.job);
 // L2.11
 r=await vis({mode:'spot',img:jpeg('polluted')},'devP');j=await r.json();v=JSON.parse(j.v);
 check('L2.11 kênh đen – kết quả nhanh đã báo ô nhiễm (điểm CLIP) dù mô hình rác 0% và màu "phản chiếu"',v.pol.lv>=2&&v.trash.k==='khong'&&v.water.k==='phanchieu',`${v.pol.n} · ${v.pol.signs.map(x=>x.n).join(', ')}`);
 d0=await jobDone(j.job.id);v=JSON.parse(d0.v);
 check('L2.11 kết luận cuối: Ô nhiễm rất nặng (4/4), không ăn, có mùi, nước đen (AI)',v.pol.lv===4&&/rất nặng/.test(v.pol.n)&&v.pol.eat.lv===2&&/mùi hôi/.test(v.pol.smell)&&v.water.k==='den'&&v.water.ai,`${v.pol.n} · ${v.pol.eat.n} · ${v.pol.smell}`);
 check('L2.11 dấu hiệu cụ thể (nước đen, váng bùn, rác) + nhận xét riêng cho ảnh',['black_water','sludge','trash_dense'].every(k=>v.pol.signs.some(x=>x.k===k))&&/đen/.test(v.pol.note),v.pol.signs.map(x=>x.n+' ['+x.src+']').join('; '));
 check('L2.11 chỗ câu bị hạ "Chỉ câu giải trí"; không còn "chưa thấy dấu hiệu ô nhiễm"',v.zones.length&&v.zones.every(z=>z.fit==='Chỉ câu giải trí')&&!/chưa thấy dấu hiệu ô nhiễm/.test(d0.v),v.zones.map(z=>z.n+' '+z.fit).join(' | '));
 check('L2.11 người dùng báo "không mùi" → hạ còn nặng (3/4); báo "đen, hôi" → vẫn 4/4',v.polBy.ok.lv===3&&v.polBy.den.lv===4&&/Bạn báo nước hôi/.test(v.polBy.den.smell));
 // L2.12
 r=await vis({mode:'spot',img:jpeg('polluted')},'devP');j=await r.json();v=JSON.parse(j.v);
 check('L2.12 gửi lại đúng ảnh → dùng bảng chấm đã có, kết quả cuối ngay (không job)',!j.job&&v.pol.lv===4&&!v.pending&&j.raw.judge&&A.stats().judgeCache>=1);
 // L2.13
 r=await vis({mode:'spot',img:jpeg('song nojudge')},'devP');j=await r.json();d0=await jobDone(j.job.id);v=JSON.parse(d0.v);
 check('L2.13 giám khảo lỗi → vẫn có chỗ câu (Florence-2 dự phòng) + judgeErr',d0.status==='done'&&d0.judgeErr&&v.zones.length===2&&!v.pending,d0.judgeErr);
 // L2.5
 const s1=(await vis({mode:'x',img:jpeg('a')},'devC')).status,s2=(await vis({mode:'fish',img:'abc'},'devC')).status,s3=(await vis({mode:'fish',img:jpeg('a',1.3e6)},'devC')).status;
 check('L2.5 mode lạ / không phải JPEG / quá lớn → 400',s1===400&&s2===400&&s3===400,[s1,s2,s3].join(' '));
 // L2.6 (devA đã dùng 2 lượt, hạn mức 5)
 await vis({mode:'spot',img:jpeg('a')});await vis({mode:'spot',img:jpeg('a')});await vis({mode:'spot',img:jpeg('a')});r=await vis({mode:'fish',img:jpeg('a')});j=await r.json();
 check('L2.6 lượt thứ 6 trong ngày → 429 kèm thông báo',r.status===429&&/Hết lượt/.test(j.error),j.error);
 check('L2.6 máy khác vẫn dùng được',(await vis({mode:'fish',img:jpeg('a')},'devD')).ok);
 // L2.7
 r=await vis({mode:'deep',img:jpeg('a'),ctx:{place:'Kênh Tàu Hũ',zones:['Mép lục bình']}},'devE');const q1=await r.json();
 const q2=await (await vis({mode:'deep',img:jpeg('a')},'devF')).json();
 check('L2.7 deep: có id, vị trí trong hàng, giờ xong dự kiến',q1.id&&q1.pos>=0&&q1.eta>Date.now()-1000&&q2.pos>=1,`#1 vị trí ${q1.pos}, #2 vị trí ${q2.pos}`);
 let d=null;for(let i=0;i<60;i++){d=await (await fetch(U+'/v1/vision/'+q2.id)).json();if(d.status==='done'||d.status==='error')break;await wait(250)}
 const dv=d&&d.v&&JSON.parse(d.v);check('L2.7 deep: hỏi lại tới khi xong, có nhận xét',d.status==='done'&&dv&&dv.text&&Array.isArray(dv.extra),dv&&dv.text.slice(0,60));
 check('L2.7 id lạ → 404',(await fetch(U+'/v1/vision/khongco')).status===404);
 await vis({mode:'deep',img:jpeg('a')},'devE');r=await vis({mode:'deep',img:jpeg('a')},'devE');check('L2.7 hạn mức phân tích sâu riêng (2/ngày)',r.status===429);
 for(let i=0;i<60&&A.stats().imgsHeld;i++)await wait(250);
 // L2.8
 check('L2.8 xong việc: máy chủ không giữ ảnh',A.stats().imgsHeld===0,`${A.stats().jobs} việc`);
 check('L2.8 dịch vụ AI không ghi tệp',fs.readdirSync(tmp).length===0);
 // L2.10 (lỗi cũ của máy chủ: lời gọi lặp lại trong 5 phút trả về rỗng từ bộ đệm kết quả)
 const cat=()=>fetch(U+'/v1/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fn:'lensQueries',args:[],state:{}})}).then(r=>r.text());
 const c1=await cat(),c2=await cat();check('L2.10 gọi lặp lại (trúng bộ đệm kết quả) vẫn trả đủ dữ liệu',c1.length>100&&c1===c2,`${c1.length} / ${c2.length} byte`);
 // L2.9
 py.kill();await wait(300);
 r=await vis({mode:'fish',img:jpeg('a')},'devG');j=await r.json();check('L2.9 dịch vụ AI tắt → 503, thông báo dễ hiểu',r.status===503&&/không phân tích được|chưa bật/.test(j.error),j.error);
 const c=await fetch(U+'/v1/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fn:'catalog',args:[],state:{}})});check('L2.9 dự báo (/v1/call) vẫn chạy',c.ok);
 A.srv.close();fs.rmSync(tmp,{recursive:true,force:true});process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
