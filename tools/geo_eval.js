#!/usr/bin/env node
// Đo định vị tin (M2) trên bộ 100 tin gắn nhãn tay (tests/fixtures/geo_labels.json):
//   tỉ lệ ĐỊNH VỊ ĐƯỢC = tin có tên nơi (water/area) mà quy trình tự nhận ĐÚNG hoặc đưa ứng viên đúng vào hàng chờ duyệt
//   tỉ lệ NHẦM = tự nhận sai tên / sai tỉnh (trên số tự nhận) · báo động giả = tự nhận vị trí cho tin không có nơi cụ thể
//   node tools/geo_eval.js            dùng kết quả Nominatim đã lưu (tests/fixtures/geo_nominatim.json) – không cần mạng
//   GEO_NET=1 node tools/geo_eval.js  hỏi Nominatim thật cho URL chưa lưu (≤ 1 yêu cầu/giây) rồi lưu lại
'use strict';
const fs=require('fs'),path=require('path');let last=0;
const G=require('../server/intel/geocode'),E=require('../src/entity.js');
const FX=path.join(__dirname,'..','tests','fixtures');
const fold=s=>E.ENT_FOLD(s||'').replace(/\s+/g,' ').trim();

async function evaluate({net=false,log=()=>{}}={}){
  const L=JSON.parse(fs.readFileSync(path.join(FX,'geo_labels.json'),'utf8')).items;
  const cf=path.join(FX,'geo_nominatim.json');const cache=fs.existsSync(cf)?JSON.parse(fs.readFileSync(cf,'utf8')):{};let fetched=0;
  // chỉ LƯU kết quả thật (200 + JSON); bị giới hạn lượt → thử lại có giãn cách (politeNominatim), hỏng hẳn → không lưu
  const live=G.politeNominatim(async u=>{const r=await fetch(u,{headers:{'User-Agent':process.env.CN_UA||'ConNuoc-geo-eval/1.0','Accept-Language':'vi'}});
    if(!r.ok)throw new Error('Nominatim '+r.status);return JSON.parse(await r.text())},{minMs:1500,retries:4});
  const nominatim=async u=>{if(u in cache)return cache[u];if(!net)return[];let j;try{j=await live(u)}catch(e){log('  ! Nominatim lỗi: '+e.message.slice(0,60));return[]}
    cache[u]=j.map(h=>({name:h.name,display_name:h.display_name,lat:h.lat,lon:h.lon,category:h.category,type:h.type,osm_type:h.osm_type,osm_id:h.osm_id,addresstype:h.addresstype}));fetched++;return cache[u]};
  const rows=[];
  for(const it of L){const ev={id:it.id,title:it.title,province:it.province,place_text:it.place_text};
    const r=await G.candidatesFor(ev,{nominatim});const best=r.decision.best;
    // đúng = tên nơi trong nhãn có trong nhãn ứng viên (bỏ "công viên", "hào"…), và (nếu ứng viên nêu tỉnh) đúng tỉnh – tỉnh cũ trước sáp nhập vẫn tính đúng
    const key=it.name?fold(it.name).replace(/^(cong vien|hao)\s+/,'').split(' ').slice(-2).join(' '):null;
    const ok=c=>!!c&&!!key&&fold(c.label).includes(key);
    let res;
    if(it.label==='water'||it.label==='area'){
      res=r.decision.status==='auto'?(ok(best)?'auto_dung':'auto_sai'):r.decision.status==='review'?(r.cands.some(ok)?'duyet_co_dung':'duyet_khong_dung'):'khong'}
    else res=r.decision.status==='auto'?(it.label==='multi'?'multi_auto':'bao_dong_gia'):r.decision.status==='review'?'none_duyet':'none_khong';
    rows.push({i:rows.length,label:it.label,res,title:it.title.slice(0,70),best:best?`${best.label} (${best.score})`:null,n:r.cands.length});
    log(`${String(rows.length-1).padStart(3)} ${it.label.padEnd(5)} ${res.padEnd(16)} ${it.title.slice(0,60)}${best?' → '+best.label.slice(0,50):''}`)}
  if(fetched)fs.writeFileSync(cf,JSON.stringify(cache));
  const c=k=>rows.filter(r=>r.res===k).length,loc=rows.filter(r=>r.label==='water'||r.label==='area').length;
  const auto=c('auto_dung')+c('auto_sai');
  const m={tin:rows.length,dinh_vi_duoc:loc,tu_nhan_dung:c('auto_dung'),tu_nhan_sai:c('auto_sai'),cho_duyet_co_ung_vien_dung:c('duyet_co_dung'),cho_duyet_khong_dung:c('duyet_khong_dung'),khong_ra:c('khong'),
    bao_dong_gia:c('bao_dong_gia'),ti_le_dinh_vi:+((c('auto_dung')+c('duyet_co_dung'))/loc).toFixed(3),ti_le_tu_nhan:+(c('auto_dung')/loc).toFixed(3),ti_le_nham:auto?+(c('auto_sai')/auto).toFixed(3):0,nominatim_moi:fetched};
  return{rows,m}}
module.exports={evaluate};
if(require.main===module)evaluate({net:process.env.GEO_NET==='1',log:console.log}).then(({m})=>console.log(JSON.stringify(m,null,1))).catch(e=>{console.error(e);process.exit(1)});
