// M4 – Đánh giá v2 (25/11/2026): tách chiều (áp lực mô hình · sự kiện · quan sát · số đo), "không đủ dữ liệu" không tô màu,
// chống "đỏ hoá" (Cao chỉ do khu dân cư → Trung bình, cần xác minh), số đo thắng suy luận, mâu thuẫn → disputed, có phiên bản / mã.
// + nhất quán: Ống kính dùng cùng đường tính với bấm giữ bản đồ (trước: Ống kính "Trung bình", bản đồ "Cao" cùng 1 điểm).
const {check,summary}=require('./harness');const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..');
const A=require('../server/intel/assess');
const now=Date.parse('2026-11-25T00:00:00Z'),d=n=>new Date(now-n*864e5).toISOString();
const IND={level:2,parts:[{name:'KCN Tân Bình',kind:'industrial',dir:'cách 140 m ngược dòng',pct:36}]};
const RES={level:2,parts:[{name:'Khu dân cư',kind:'residential',dir:'cách 20 m',pct:15},{name:'Khu dân cư 2',kind:'residential',pct:10}]};
const r0=A.assessV2({now});
check('không có dữ liệu nào → "Không đủ dữ liệu", trạng thái unknown, KHÔNG có mức (không tô màu)',r0.level===null&&r0.state==='unknown'&&r0.label==='Không đủ dữ liệu');
const r1=A.assessV2({model:IND,now});check('mô hình Cao do KCN → Cao, "suy luận"',r1.level===2&&r1.state==='inferred'&&!r1.needsEvidence);
const r2=A.assessV2({model:RES,now});
check('mô hình Cao CHỈ do khu dân cư, không tin/quan sát/đo → hạ "Trung bình", cần xác minh (chống đỏ hoá)',r2.level===1&&r2.needsEvidence&&/dân cư/.test(r2.notes[0]));
check('chiều áp lực vẫn giữ mức gốc của mô hình (minh bạch)',r2.dims.pressure.level===2&&r2.dims.pressure.resOnly===true);
const r3=A.assessV2({model:RES,events:[{date:d(30),kinds:['xả thải','nước đen, hôi'],title:'Kênh đen kịt',distance_km:.2}],now});
check('dân cư + tin xả thải/nước đen ngay đó → Cao, trạng thái "quan sát" (báo chí nêu)',r3.level===2&&r3.state==='observed'&&!r3.needsEvidence);
const r4=A.assessV2({events:[{date:d(30),kinds:['cá chết'],title:'Cá chết hồ',distance_km:1}],now});
check('chỉ tin cá chết (hồ/sông lớn thường do thiếu ôxy) → Trung bình',r4.level===1);
const r5=A.assessV2({events:[{date:d(500),kinds:['xả thải'],title:'cũ',distance_km:0}],now});check('tin > 12 tháng không tính',r5.level===null);
const r5b=A.assessV2({events:[{date:d(10),kinds:['xả thải'],title:'trùng tên',located:false}],now});check('tin chỉ TRÙNG TÊN, chưa định vị → không đẩy lên Cao',r5b.level!==2);
const r6=A.assessV2({model:IND,measurements:[{param:'bod5',value:3,status:'approved',at:d(20)},{param:'do',value:6.5,status:'approved',at:d(20)},{param:'nh4',value:.1,status:'approved',at:d(20)}],now});
check('số đo đã duyệt mức A trong khi mô hình Cao → theo số đo, đánh dấu MÂU THUẪN (disputed)',r6.level===0&&r6.state==='disputed'&&/lệch/.test(r6.notes.join()));
const r7=A.assessV2({measurements:[{param:'bod5',value:12,status:'approved',at:d(5)},{param:'cod',value:25,status:'approved',at:d(5)}],now});
check('số đo mức D → Cao, "đã xác minh"',r7.level===2&&r7.state==='verified'&&r7.dims.measured.cls==='D');
const r8=A.assessV2({measurements:[{param:'bod5',value:3,status:'approved',at:d(5)},{param:'as',value:.05,status:'approved',at:d(5)}],now});
check('vượt giới hạn sức khoẻ Bảng 1 (As) → Cao dù BOD5 mức A',r8.level===2&&r8.dims.measured.health.ok===false);
const r9=A.assessV2({measurements:[{param:'bod5',value:12,status:'pending',at:d(5)}],now});check('số đo CHƯA duyệt không được dùng',r9.level===null);
const r10=A.assessV2({observations:[{level:4,at:d(3)}],now});check('quan sát Ống kính mức 4/4 ≤ 30 ngày → Cao, "quan sát"',r10.level===2&&r10.state==='observed');
check('cùng đầu vào → cùng mã đánh giá; đầu vào khác → mã khác; có phiên bản',A.assessV2({model:IND,now}).id===r1.id&&r1.id!==r2.id&&r1.version==='assess-2.0');
check('luôn kèm lưu ý "không phải kết quả quan trắc"',/không phải kết quả quan trắc/.test(r1.caveat));
// chuyển từ kết quả engine CN.waterRisk (mẫu thật Kênh Tham Lương 24/11/2026)
const wr={risk:{label:'Cao',model:{qsrc:'HydroRIVERS',parts:[{name:'Khu công nghiệp Tân Bình – Khu/cụm công nghiệp',kind:'industrial',dir:'cách 140 m ngược dòng',pct:36},{name:'tin',kind:'news',pct:21}]}}};
const m=A.modelFromWaterRisk(wr);check('đọc kết quả engine (waterRisk) → đầu vào mô hình',m.level===2&&m.parts.length===2&&m.parts[0].kind==='industrial');
check('engine không có kết quả → null (không bịa)',A.modelFromWaterRisk({risk:null})===null&&A.modelFromWaterRisk(null)===null);
const lens=fs.readFileSync(ROOT+'/src/lens.js','utf8');
check('Ống kính dùng flowQuick(…, true) như bấm giữ bản đồ (hết lệch Cao ↔ Trung bình)',/flowQuick\(lat,lon,true\)/.test(lens)&&!/flowQuick\(lat,lon,false\)/.test(lens));
process.exit(summary()?1:0);
