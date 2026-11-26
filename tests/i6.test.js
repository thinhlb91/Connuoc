// M5 – Hồ sơ sự cố (25/11/2026): dựng hồ sơ từ sự kiện + dòng chảy + đối tượng + số đo, việc cần xác minh, điểm lấy mẫu,
// điều chưa biết, ngôn ngữ trung tính (không "thủ phạm"), vòng đời có kiểm soát + nhật ký, xuất HTML/CSV an toàn.
const {check,summary}=require('./harness');const D=require('../server/intel/dossier'),{memDb}=require('../server/intel/db');
(async()=>{
  const ev={id:'ev1',title:'Thủ phạm gây ô nhiễm kênh Tham Lương <script>alert(1)</script>',kinds:['xả thải','nước đen, hôi'],occurred_on:'2026-08-08',province:'TP.HCM',
    place_text:'kênh Tham Lương',lat:10.8264,lon:106.6292,loc_status:'auto',loc_confidence:.9};
  const related=[{id:'ev0',title:'TPHCM chi 15.000 tỷ cải tạo kênh rạch',kinds:['rác, ô nhiễm'],occurred_on:'2026-10-29',url:'https://vietnamnet.vn/x',source:'VietNamNet'}];
  const flow={snap:[10.8264,106.6292],tidal:true,upKm:8.7,downKm:8,verdict:{label:'Cao'},
    up:[[[10.8264,106.6292],[10.8243,106.6277]],[[10.8243,106.6277],[10.82,106.62]],[[10.82,106.62],[10.81,106.61]],[[10.81,106.61],[10.80,106.60]]],
    down:[[[10.8264,106.6292],[10.8274,106.6300]],[[10.8274,106.6300],[10.835,106.64]]],
    sources:[{icon:'🏘️',name:'Khu dân cư (nước thải sinh hoạt)',along:0,side:'up',path:[[10.8275,106.6284],[10.8264,106.6292]]},
      {icon:'🏭',name:'Khu công nghiệp Tân Bình – Khu/cụm công nghiệp',along:269,side:'up',path:[[10.8243,106.6277],[10.8245,106.6278],[10.8264,106.6292]]},
      {icon:'🏭',name:'Casumina – Khu/cụm công nghiệp',along:4300,side:'down',path:[]}]};
  const annot={downstream:[{name:'Ao nuôi X',kind:'aquaculture',distM:1200,lat:10.835,lon:106.64,side:'down'}],structures:[{kind:'sluice_gate',name:'Cống Y',distM:900}],confidence:'trung_binh',note:'Đường nước đi qua 1 công trình'};
  const meas=[{param:'bod5',value:12,status:'approved',at:'2026-08-10',lat:10.8264,lon:106.6292,sample_id:'s1'},{param:'nh4',value:2,status:'approved',at:'2026-08-10',lat:10.8264,lon:106.6292,sample_id:'s1'},
    {param:'bod5',value:1,status:'pending',at:'2026-08-11',lat:10.8264,lon:106.6292,sample_id:'s2'}];
  const d=D.buildDossier({event:ev,related,candidates:[],flow,annot,measurements:meas,assessment:{label:'Cao',state:'observed',version:'assess-2.0',notes:[]},now:Date.parse('2026-11-25')});
  console.log('— nội dung hồ sơ');
  check('dòng thời gian gồm sự kiện + tin liên quan, mới nhất trước',d.timeline.length===2&&d.timeline[0].date==='2026-10-29');
  check('nguồn phía trên: bỏ khu dân cư, giữ KCN; chỉ phía THƯỢNG LƯU',d.upstream.length===1&&/Tân Bình/.test(d.upstream[0].name)&&d.upstream[0].label==='nguồn có khả năng liên quan');
  check('đối tượng phía dưới + công trình trên đường nước',d.downstream[0].name==='Ao nuôi X'&&d.structures[0].kind==='sluice_gate');
  check('số đo: chỉ mẫu đã duyệt, phân loại QCVN + vượt Bảng 1',d.measurements.length===1&&/Mức D/.test(d.measurements[0].class)&&/Amoni/.test(d.measurements[0].health));
  check('6 việc cần xác minh; "tìm số đo" đã xong vì có mẫu duyệt; vị trí tự định vị chưa "xong"',d.checklist.length===6&&d.checklist.find(c=>c.k==='tram').done&&!d.checklist.find(c=>c.k==='vi_tri').done);
  const roles=d.sampling.map(s=>s.role);
  check('điểm lấy mẫu: tại chỗ, sát nguồn, thượng lưu, hạ lưu (vùng triều: 2 lúc), gần đối tượng, điểm nền',['tai_cho','gan_nguon','thuong_luu','ha_luu','doi_tuong','diem_nen'].every(r=>roles.includes(r))&&/triều lên/.test(d.sampling.find(s=>s.role==='ha_luu').why),roles.join());
  check('điểm lấy mẫu kèm chỉ tiêu đề xuất',d.sampling.every(s=>/DO/.test(s.params)));
  check('điều chưa biết: vận hành cống, lưu lượng trung bình nhiều năm',d.unknowns.some(u=>/cống/.test(u))&&d.unknowns.some(u=>/trung bình nhiều năm/.test(u)));
  const d0=D.buildDossier({event:{...ev,lat:null,lon:null,loc_status:'review'},candidates:[{id:1,lat:10.7,lon:106.6,label:'A',score:.6,why:['trùng tên']}]});
  check('chưa định vị → không có điểm lấy mẫu, nêu rõ "chưa có vị trí", "chưa có số đo" (suy luận)',!d0.sampling.length&&d0.unknowns.some(u=>/vị trí/.test(u))&&d0.unknowns.some(u=>/SUY LUẬN/.test(u))&&d0.candidates.length===1);
  console.log('— ngôn ngữ trung tính');
  const all=JSON.stringify(d);check('không còn "thủ phạm", "gây ô nhiễm" trong hồ sơ (kể cả tiêu đề tin)',!/thủ phạm|gây ô nhiễm/i.test(all)&&/nguồn có khả năng liên quan/.test(d.event.title));
  check('guardText thay cụm cáo buộc',D.guardText('Công ty X là nguyên nhân, chắc chắn do xả trộm')==='Công ty X có thể là một yếu tố, có khả năng do xả thải (theo tin báo, chưa xác minh)');
  check('có tuyên bố miễn trừ (không phải kết luận nguyên nhân/trách nhiệm)',/Không phải kết luận về nguyên nhân/.test(d.disclaimer));
  console.log('— xuất');
  const html=D.renderHTML(d,{state:'can_xac_minh'});
  check('HTML: thoát ký tự (không chạy <script> từ tiêu đề tin)',!html.includes('<script>alert')&&html.includes('&lt;script&gt;'));
  check('HTML: có miễn trừ, ghi nguồn OSM, sáng/tối, cỡ điện thoại',/miễn trừ|Không phải kết luận/.test(html)&&/OpenStreetMap/.test(html)&&/prefers-color-scheme:dark/.test(html)&&/width=device-width/.test(html));
  const csv=D.toCSV(d);check('CSV: BOM UTF-8 (Excel đọc tiếng Việt), có điểm lấy mẫu kèm toạ độ',csv.startsWith('﻿')&&/diem_lay_mau,,Tại điểm sự cố,10.8264,106.6292/.test(csv));
  console.log('— vòng đời');
  const db=memDb({events:[ev]});const c=await D.createCase(db,ev,{actor:'nhabao',dossier:d});
  check('tạo hồ sơ: sự kiện đã định vị → bắt đầu ở "Cần xác minh"; ghi hoạt động + nhật ký',c.state==='can_xac_minh'&&(await db.get('case_activity',{case_id:c.id})).length===1&&(await db.get('audit_log',{action:'case.create'})).length===1);
  let e='';try{await D.transition(db,c.id,'moi',{actor:'x'})}catch(x){e=x.message}check('chuyển trạng thái không hợp lệ bị chặn',/không chuyển được/.test(e));
  e='';try{await D.transition(db,c.id,'dong',{actor:'x'})}catch(x){e=x.message}check('đóng hồ sơ phải ghi lý do',/lý do/.test(e));
  await D.transition(db,c.id,'theo_doi',{actor:'nhabao',note:'đã gửi Sở'});await D.transition(db,c.id,'dong',{actor:'nhabao',note:'đã có kết quả lấy mẫu'});
  const act=await db.get('case_activity',{case_id:c.id});check('mỗi bước ghi từ → tới, ai, ghi chú',act.length===3&&act[2].from_state==='theo_doi'&&act[2].to_state==='dong'&&act[2].note);
  check('tạo hồ sơ từ sự kiện chưa định vị → "Đang định vị"',(await D.createCase(db,{...ev,id:'ev2',lat:null},{actor:'x'})).state==='dinh_vi');
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
