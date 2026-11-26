// ================= HIỆU ỨNG "ĐANG SUY NGHĨ" KHI TẢI / PHÂN TÍCH =================
// thinkHTML(steps): khối có quả cầu nhịp thở + dòng chữ ánh sáng chạy + các bước đã xong (✓).
// thinkRun(el, steps, ms): tự chuyển bước theo thời gian (dừng ở bước cuối cho tới khi có kết quả thật) – trả về hàm dừng.
function thinkHTML(steps,title){return`<div class="think" role="status" aria-live="polite"><div class="orb"><i></i><i></i><i></i></div>
  <div class="tk"><div class="tkt">${title?esc(title):''}</div><div class="tks">${esc(steps[0])}</div><div class="tkd"></div></div></div>`}
function thinkRun(root,steps,ms=1100){const el=root&&root.querySelector?(root.classList&&root.classList.contains('think')?root:root.querySelector('.think')):null;if(!el)return()=>{};
  let i=0;const cur=el.querySelector('.tks'),done=el.querySelector('.tkd');
  const t=setInterval(()=>{if(!el.isConnected){clearInterval(t);return}if(i>=steps.length-1)return;
    const d=document.createElement('div');d.className='tkok';d.textContent='✓ '+steps[i];done.appendChild(d);if(done.children.length>3)done.firstChild.remove();
    i++;cur.textContent=steps[i];cur.style.animation='none';void cur.offsetWidth;cur.style.animation=''},ms);
  return()=>clearInterval(t)}
// viên "đang suy nghĩ" nổi trên bản đồ (bấm giữ kênh rạch)
function thinkPill(text){let p=document.getElementById('thinkPill');if(!text){if(p)p.remove();return}
  if(!p){p=document.createElement('div');p.id='thinkPill';p.className='thinkpill';($('mapBox')||document.body).appendChild(p)}
  p.innerHTML=`<div class="orb sm"><i></i><i></i><i></i></div><span class="tks">${esc(text)}</span>`}
