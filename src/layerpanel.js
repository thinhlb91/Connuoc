// Bảng chọn lớp bản đồ: bấm nút Lớp để mở/đóng, chạm ra ngoài thì đóng
document.addEventListener('click',e=>{const b=e.target.closest('#mapLayers'),p=document.getElementById('layerPanel');if(!p)return;if(b){const o=p.classList.toggle('hidden');b.setAttribute('aria-expanded',String(!o));return}if(!e.target.closest('#layerPanel'))p.classList.add('hidden')})
