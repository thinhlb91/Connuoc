// Nguồn gốc tin ô nhiễm cho lớp bằng chứng (M1) – dùng bởi tools/stocking_rss.js, test i10.
'use strict';
const norm=s=>String(s||'').normalize('NFC').toLowerCase();
// Nguồn gốc tin (lớp bằng chứng M1): đoạn trích ≤ 300 ký tự quanh tên nơi / dấu hiệu ô nhiễm (KHÔNG lưu toàn văn – bản quyền báo),
// mã băm SHA-256 phần nội dung chính đã đọc (đối chiếu bài bị sửa / gỡ), trạng thái trích nơi.
function provenance(title,X,body){
  const main=(X.main||'').trim(),ok=!!body;const sha=ok&&main?require('crypto').createHash('sha256').update(main).digest('hex'):null;
  let excerpt=null;if(main){const keys=[...(X.pls||[]).map(p=>p.name),'cá chết','xả thải','nước thải','ô nhiễm','bốc mùi','nước đen'].filter(Boolean);
    const low=norm(main);let at=-1;for(const k of keys){const i=low.indexOf(norm(k));if(i>=0&&(at<0||i<at))at=i}
    const st=Math.max(0,(at<0?0:at)-80);let t=main.slice(st,st+300);if(st>0)t='…'+t.replace(/^\S*\s/,'');if(st+300<main.length)t=t.replace(/\s\S*$/,'')+'…';excerpt=t.slice(0,300)}
  const extract=!ok?'khong_doc_duoc':X.place||(X.pls||[]).length?'noi_cu_the':X.prov?'chi_tinh':'khong_noi';
  return{excerpt,body_sha:sha,extract}}
module.exports={provenance};
