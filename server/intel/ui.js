// ================= /v2/ui – BẢNG CÔNG CỤ LỚP BẰNG CHỨNG (1 trang, chạy trong app iOS / Android / trình duyệt) =================
// App mở: /v2/ui?lat=…&lon=…&name=… (vị trí đang xem). Khoá API người dùng nhập 1 lần, chỉ lưu trong máy (localStorage).
// Thẻ: Điểm này (đánh giá v2) · Sự kiện quanh đây → Tạo hồ sơ · Hồ sơ · Duyệt vị trí · Theo dõi điểm · Nộp số đo.
'use strict';
const UI=`<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Lớp bằng chứng</title><style>
:root{--bg:#f6f8f9;--card:#fff;--fg:#1b1f24;--m:#5b6570;--ln:#d9e0e4;--ac:#0b6e63;--hi:#c0392b;--mid:#c27c0e;--lo:#1e8a5a}
@media(prefers-color-scheme:dark){:root{--bg:#0b1115;--card:#141c22;--fg:#e8edf0;--m:#9aa6af;--ln:#26313a;--ac:#4fd1b5;--hi:#ff6b5e;--mid:#ffc36b;--lo:#4fe3c1}}
*{box-sizing:border-box}body{background:var(--bg);color:var(--fg);font:15px/1.5 -apple-system,system-ui,sans-serif;margin:0;padding:12px 16px 40px}
h2{font-size:17px;margin:4px 0 8px}.m{color:var(--m);font-size:13px}.c{background:var(--card);border:1px solid var(--ln);border-radius:14px;padding:12px;margin:10px 0}
nav{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin:8px 0}nav button{white-space:nowrap}
button{font:inherit;font-size:14px;padding:7px 12px;border-radius:10px;border:1px solid var(--ac);background:none;color:var(--fg)}button.on,button.p{background:var(--ac);color:var(--bg)}
input,textarea{font:inherit;width:100%;padding:8px;border:1px solid var(--ln);border-radius:9px;background:var(--card);color:var(--fg)}textarea{min-height:110px;font-size:12.5px}
.lv{font-weight:700}.lv2{color:var(--hi)}.lv1{color:var(--mid)}.lv0{color:var(--lo)}.lvn{color:var(--m)}
table{width:100%;border-collapse:collapse;font-size:13.5px}td{border-top:1px solid var(--ln);padding:6px 4px;vertical-align:top}
iframe{width:100%;height:75vh;border:1px solid var(--ln);border-radius:12px;background:#fff}.row{display:flex;gap:8px;align-items:center}
</style></head><body>
<h2>Lớp bằng chứng <span class="m">· thử nghiệm</span></h2>
<div class="c" id="kbox"><div class="m">Khoá API (chỉ lưu trong máy này)</div><div class="row"><input id="k" placeholder="cn_…" autocomplete="off"><button class="p" id="ksave">Lưu</button></div></div>
<div class="m" id="where"></div>
<nav id="tabs"></nav><div id="v"></div>
<script>
const Q=new URLSearchParams(location.search);let LAT=+Q.get('lat')||null,LON=+Q.get('lon')||null,NAME=Q.get('name')||'';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let K='';try{K=localStorage.getItem('cn_key')||''}catch(e){}$('k').value=K;if(K)$('kbox').style.display='none';
$('ksave').onclick=()=>{K=$('k').value.trim();try{localStorage.setItem('cn_key',K)}catch(e){}$('kbox').style.display='none';show(cur)};
async function api(p,opt={}){const r=await fetch(p,{...opt,headers:{'x-api-key':K,'Content-Type':'application/json',...(opt.headers||{})}});const t=await r.text();let j=null;try{j=JSON.parse(t)}catch(e){}
  if(!r.ok){if(r.status===401||r.status===403)$('kbox').style.display='';throw new Error((j&&j.error)||('Lỗi '+r.status))}return j??t}
const lvC=l=>l==null?'lvn':'lv'+l;
function where(){$('where').innerHTML=LAT?('📍 '+esc(NAME||'Vị trí đang xem')+' · '+LAT.toFixed(4)+', '+LON.toFixed(4)+' <button id="gps">Dùng GPS</button>'):'<button id="gps">📍 Lấy vị trí GPS</button>';
  $('gps').onclick=()=>navigator.geolocation&&navigator.geolocation.getCurrentPosition(p=>{LAT=p.coords.latitude;LON=p.coords.longitude;NAME='Vị trí GPS';where();show(cur)},e=>alert('Không lấy được vị trí: '+e.message))}
where();
const T={diem:'Điểm này',sukien:'Sự kiện',hoso:'Hồ sơ',thaydoi:'Thay đổi',duyet:'Duyệt vị trí',theodoi:'Theo dõi',sodo:'Nộp số đo'};let cur='diem';
$('tabs').innerHTML=Object.entries(T).map(([k,n])=>'<button data-t="'+k+'">'+n+'</button>').join('');
$('tabs').onclick=e=>{const t=e.target.dataset.t;if(t)show(t)};
function show(t){cur=t;[...$('tabs').children].forEach(b=>b.classList.toggle('on',b.dataset.t===t));const v=$('v');v.innerHTML='<p class="m">Đang tải…</p>';
  (V[t]()).catch(e=>v.innerHTML='<div class="c">⚠️ '+esc(e.message)+'</div>')}
const needLoc=()=>{if(!LAT){$('v').innerHTML='<div class="c">Cần vị trí – bấm "Lấy vị trí GPS" ở trên, hoặc mở trang từ app.</div>';return true}return false};
const V={
 async diem(){if(needLoc())return;const a=await api('/v2/point',{method:'POST',body:JSON.stringify({lat:LAT,lon:LON,name:NAME})});const D=a.dims;
  const row=(n,d,st)=>'<tr><td>'+n+'</td><td class="lv '+lvC(d.level)+'">'+(d.level==null?'không đủ dữ liệu':['Thấp','Trung bình','Cao'][d.level])+'</td><td class="m">'+esc(st)+'<br>'+esc((d.why||[]).join(' · '))+'</td></tr>';
  $('v').innerHTML='<div class="c"><div class="lv '+lvC(a.level)+'" style="font-size:20px">'+esc(a.label)+'</div><div class="m">trạng thái: '+esc({observed:'quan sát',inferred:'suy luận',verified:'đã xác minh (số đo)',disputed:'mâu thuẫn',unknown:'chưa biết'}[a.state]||a.state)+(a.needsEvidence?' · <b>cần xác minh</b>':'')+'</div>'+
   (a.notes&&a.notes.length?'<p>'+a.notes.map(esc).join('<br>')+'</p>':'')+(a.eat?'<p>🍽️ App: <b>'+esc(a.eat.label)+'</b></p>':'')+
   '<table>'+row('Áp lực nguồn thải (mô hình)',D.pressure,'suy luận')+row('Sự kiện (tin báo)',D.events,'quan sát')+row('Quan sát hiện trường',D.observed,'≤ 30 ngày')+row('Số đo (QCVN 08:2023)',D.measured,'đã duyệt ≤ 12 tháng')+'</table>'+
   '<p class="m">'+esc(a.caveat)+'</p><div class="m">mã '+esc(a.id)+' · '+esc(a.version)+'</div></div>'},
 async sukien(){if(needLoc())return;const j=await api('/v2/events?lat='+LAT+'&lon='+LON+'&km=15&limit=40');
  $('v').innerHTML=j.events.length?'<div class="m">'+j.events.length+' sự kiện có toạ độ trong 15 km</div>'+j.events.map(e=>'<div class="c"><b>'+esc(e.title)+'</b><div class="m">'+esc(e.occurred_on)+' · '+esc((e.kinds||[]).join(', '))+' · cách '+e.km+' km · vị trí: '+esc(e.loc_status)+'</div><button class="p" data-ev="'+esc(e.id)+'">Tạo hồ sơ</button></div>').join(''):'<div class="c">Chưa có sự kiện đã định vị trong 15 km.</div>';
  $('v').onclick=async ev=>{const id=ev.target.dataset.ev;if(!id)return;ev.target.disabled=true;ev.target.textContent='Đang dựng hồ sơ…';
   try{const r=await api('/v2/cases',{method:'POST',body:JSON.stringify({event_id:id})});openCase(r.case.id)}catch(e){alert(e.message);ev.target.disabled=false;ev.target.textContent='Tạo hồ sơ'}}},
 async hoso(){const j=await api('/v2/cases');const st=ST;
  $('v').innerHTML=j.cases.length?j.cases.map(c=>'<div class="c"><b>'+esc(c.title)+'</b><div class="m">'+esc(st[c.state]||c.state)+' · '+esc(String(c.updated_at).slice(0,16).replace('T',' '))+'</div><button data-c="'+esc(c.id)+'">Mở</button></div>').join(''):'<div class="c">Chưa có hồ sơ. Vào "Sự kiện" để tạo.</div>';
  $('v').onclick=e=>{const id=e.target.dataset.c;if(id)openCase(id)}},
 async thaydoi(){const q=LAT?('&lat='+LAT+'&lon='+LON+'&km=10'):'';const j=await api('/v2/changes?since='+new Date(Date.now()-30*864e5).toISOString().slice(0,10)+q);
  const n=j.national,last=n[n.length-1];
  $('v').innerHTML='<div class="c"><b>Toàn quốc</b> <span class="m">('+n.length+' lượt tính, mốc đầu '+esc(String(j.baseline||'').slice(0,10))+')</span>'+
   (last?'<p>Đoạn "Cao": <b>'+last.high+'</b> · "Trung bình": <b>'+last.mid+'</b><br><span class="m">"Cao" chỉ do khu dân cư: '+last.highResOnly+' ('+last.highResOnlyPct+'%) – ước tính, chưa có tin / số đo</span></p>':'')+
   (n.length>1?'<p class="m">So lượt trước: Cao '+(last.high-n[n.length-2].high>=0?'+':'')+(last.high-n[n.length-2].high)+', Trung bình '+(last.mid-n[n.length-2].mid>=0?'+':'')+(last.mid-n[n.length-2].mid)+'</p>':'<p class="m">Mới có 1 lượt – cần thêm lượt (2 lần/ngày) để thấy xu hướng.</p>')+'</div>'+
   '<div class="m">'+(LAT?'Đoạn đổi mức trong 10 km':'Đoạn đổi mức toàn quốc')+' · 30 ngày</div>'+
   (j.changes.length?'<table>'+j.changes.slice(0,80).map(c=>'<tr><td>'+esc(String(c.at).slice(0,10))+'</td><td>'+esc(c.name||c.cls||'đoạn không tên')+'</td><td class="lv '+(c.up?'lv2':'lv0')+'">'+esc(c.from||'?')+' → '+esc(c.to)+'</td></tr>').join('')+'</table>':'<div class="c m">Chưa có đoạn nào đổi mức trong khoảng này.</div>')},
 async duyet(){location.href='/v2/review/ui'},
 async theodoi(){const j=await api('/v2/watches');
  $('v').innerHTML=(LAT?'<div class="c"><div class="m">Theo dõi vị trí đang xem (tối đa 5 điểm)</div><input id="wl" placeholder="Tên điểm, vd. Cống lấy nước ao tôm" value="'+esc(NAME)+'"><input id="wn" placeholder="Nhận bản tin (tuỳ chọn): https://ntfy.sh/chu-de-rieng-cua-ban" style="margin-top:8px"><div class="row" style="margin-top:8px"><input id="wr" type="number" value="10" style="width:90px"> km <button class="p" id="wadd">Thêm</button></div><div class="m" style="margin-top:6px">Cài app ntfy, đăng ký đúng chủ đề → nhận thông báo khi có sự kiện mới / mặn cao quanh điểm.</div></div>':'')+
   (j.watches.length?j.watches.map(w=>'<div class="c"><b>'+esc(w.label)+'</b><div class="m">'+w.lat.toFixed(4)+', '+w.lon.toFixed(4)+' · '+w.radius_km+' km</div><button data-w="'+w.id+'">Xem bản tin</button><div id="d'+w.id+'"></div></div>').join(''):'<div class="c m">Chưa theo dõi điểm nào.</div>');
  const add=$('wadd');if(add)add.onclick=async()=>{try{await api('/v2/watches',{method:'POST',body:JSON.stringify({label:$('wl').value||'Điểm theo dõi',lat:LAT,lon:LON,radius_km:+$('wr').value||10,notify_url:$('wn').value.trim()||null})});show('theodoi')}catch(e){alert(e.message)}};
  $('v').onclick=async e=>{const id=e.target.dataset.w;if(!id)return;const d=await api('/v2/watches/'+id+'/digest?since=2026-01-01');
   $('d'+id).innerHTML='<p><b>'+esc(d.summary)+'</b></p>'+d.items.map(i=>'<p>'+(i.pri>=2?'⚠️ ':'• ')+esc(i.t)+(i.where?' <span class="m">('+esc(i.where)+')</span>':'')+'<br><span class="m">→ '+esc(i.check)+'</span></p>').join('')+'<p class="m">'+esc(d.note)+'</p>'}},
 async sodo(){$('v').innerHTML='<div class="c"><div class="m">Dán CSV (cột: sample_id, at, lat, lon, water, param, value, unit, method, lab). Số đo vào trạng thái <b>chờ duyệt</b>.</div><textarea id="csv">sample_id,at,lat,lon,water,param,value,unit,lab\\nTEST-01,'+new Date().toISOString().slice(0,10)+'T08:00:00+07:00,'+(LAT||10.8264).toFixed(4)+','+(LON||106.6292).toFixed(4)+',song,DO,4.5,mg/L,thử\\n</textarea><button class="p" id="send" style="margin-top:8px">Nộp</button><div id="res"></div></div>';
  $('send').onclick=async()=>{try{const r=await api('/v2/measurements',{method:'POST',body:JSON.stringify({csv:$('csv').value})});$('res').innerHTML='<p>Đã nhận <b>'+r.added+'</b> số đo (chờ duyệt).</p>'+(r.errors.length?'<p class="m">'+r.errors.map(esc).join('<br>')+'</p>':'')}catch(e){$('res').innerHTML='<p>⚠️ '+esc(e.message)+'</p>'}}}};
const ST={moi:'Mới',sang_loc:'Sàng lọc',dinh_vi:'Đang định vị',can_xac_minh:'Cần xác minh',theo_doi:'Theo dõi',dong:'Đóng',luu_tru:'Lưu trữ'};
const NX={moi:['sang_loc','dinh_vi','dong'],sang_loc:['dinh_vi','can_xac_minh','dong'],dinh_vi:['can_xac_minh','dong'],can_xac_minh:['theo_doi','dinh_vi','dong'],theo_doi:['can_xac_minh','dong'],dong:['theo_doi','luu_tru'],luu_tru:[]};
async function openCase(id){const E=encodeURIComponent(id);const [html,j]=await Promise.all([api('/v2/cases/'+E+'.html'),api('/v2/cases/'+E)]);const cur=j.case.state;
  const opts=(NX[cur]||[]).map(s=>'<option value="'+s+'">'+esc(ST[s])+'</option>').join('');
  $('v').innerHTML='<div class="row" style="margin:8px 0;flex-wrap:wrap"><button id="back">← Hồ sơ</button><button id="ref">Cập nhật</button><button id="pdf">PDF</button><button id="shr">Chia sẻ</button><button id="att">Đính kèm</button></div>'+
    '<div class="c"><div class="m">Trạng thái: <b>'+esc(ST[cur]||cur)+'</b></div>'+(opts?'<div class="row"><select id="to">'+opts+'</select><input id="note" placeholder="Ghi chú (bắt buộc khi đóng / lưu trữ)"><button id="go">Chuyển</button></div>':'<div class="m">Hồ sơ đã lưu trữ – chỉ đọc.</div>')+'</div>'+
    '<div id="xtra"></div><iframe id="f"></iframe>';
  $('f').srcdoc=html;$('back').onclick=()=>show('hoso');
  $('ref').onclick=async()=>{await api('/v2/cases/'+E+'/refresh',{method:'POST'});openCase(id)};
  if($('go'))$('go').onclick=async()=>{try{await api('/v2/cases/'+E+'/state',{method:'POST',body:JSON.stringify({to:$('to').value,note:$('note').value})});openCase(id)}catch(e){alert(e.message)}};
  $('pdf').onclick=async()=>{const r=await fetch('/v2/cases/'+E+'.pdf',{headers:{'x-api-key':K}});if(!r.ok){alert('Không tải được PDF ('+r.status+')');return}
    const u=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=u;a.download='ho-so-'+id+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
  $('shr').onclick=()=>{$('xtra').innerHTML='<div class="c"><div class="m">Link xem hồ sơ KHÔNG cần khoá, tự hết hạn (không kèm nhật ký nội bộ).</div><div class="row"><select id="days"><option>3</option><option selected>7</option><option>14</option><option>30</option></select><span class="m">ngày</span><button id="mk">Tạo link</button></div><div id="lk"></div></div>';
    $('mk').onclick=async()=>{try{const r=await api('/v2/cases/'+E+'/share',{method:'POST',body:JSON.stringify({days:+$('days').value})});const u=location.origin+r.url;
      $('lk').innerHTML='<p><input readonly value="'+esc(u)+'" onclick="this.select()"></p><p class="m">Hết hạn '+esc(r.expires.slice(0,16).replace('T',' '))+' UTC · <a href="'+esc(u)+'" target="_blank" rel="noopener">mở</a> · <a href="'+esc(location.origin+r.pdf)+'" target="_blank" rel="noopener">PDF</a></p>';
      try{await navigator.clipboard.writeText(u)}catch(e){}}catch(e){alert(e.message)}}};
  $('att').onclick=()=>{$('xtra').innerHTML='<div class="c"><div class="m">Máy chủ chỉ lưu tên, liên kết và mã SHA-256 (chứng minh tài liệu không bị sửa) – không lưu nội dung tệp.</div>'+
      '<div class="row"><select id="ak"><option value="url">Liên kết (máy chủ tải & băm, ≤ 10 MB)</option><option value="file">Tệp (≤ 380 KB)</option><option value="note">Ghi chú</option></select></div>'+
      '<p><input id="at" placeholder="Tiêu đề"></p><p id="au"><input id="aurl" placeholder="https://…"></p><p id="af" style="display:none"><input type="file" id="afile"></p><p><input id="an" placeholder="Ghi chú"></p><button id="asend">Thêm</button></div>';
    $('ak').onchange=()=>{const v=$('ak').value;$('au').style.display=v==='url'?'':'none';$('af').style.display=v==='file'?'':'none'};
    $('asend').onclick=async()=>{const kind=$('ak').value,q={kind,title:$('at').value,note:$('an').value};
      if(kind==='url')q.url=$('aurl').value;
      if(kind==='file'){const f=$('afile').files[0];if(!f){alert('Chọn tệp');return}if(f.size>380e3){alert('Tệp tối đa 380 KB – tệp lớn hãy đưa lên nơi lưu trữ rồi đính kèm liên kết');return}
        const b=new Uint8Array(await f.arrayBuffer());let bin='';for(let i=0;i<b.length;i+=8192)bin+=String.fromCharCode.apply(null,b.subarray(i,i+8192));q.data_base64=btoa(bin);q.name=f.name;q.mime=f.type}
      $('asend').disabled=true;try{await api('/v2/cases/'+E+'/items',{method:'POST',body:JSON.stringify(q)});openCase(id)}catch(e){alert(e.message);$('asend').disabled=false}}}}
show(LAT?'diem':'sukien');
</script></body></html>`;
module.exports={UI};
