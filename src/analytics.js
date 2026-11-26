// ================= THỐNG KÊ SỬ DỤNG (Google Analytics 4) =================
// Mục đích: số người dùng, lượt dùng mỗi ngày, tính năng nào dùng nhiều, thông tin nào được đọc nhiều.
// Không gửi toạ độ, tên vị trí người dùng nhập, nội dung nhật ký hay dữ liệu cá nhân. Người dùng tắt được trong Cẩm nang → Nguồn.
// Cấu hình: GA_ID = mã luồng dữ liệu web của GA4 (dạng G-XXXXXXXXXX). Để trống = không gửi gì.
const GA_ID='G-0NHSNC8YXX';
const GA={on:false,q:[],off:(()=>{try{return localStorage.getItem('connuoc_noga')==='1'}catch(e){return false}})()};
function gaCid(){let c=null;try{c=localStorage.getItem('connuoc_gacid')}catch(e){}
  if(!c){c=Math.floor(Math.random()*2147483647)+'.'+Math.floor(Date.now()/1000);try{localStorage.setItem('connuoc_gacid',c)}catch(e){}}return c}
function gaPlatform(){const C=window.Capacitor;let p='web';try{if(C&&C.isNativePlatform&&C.isNativePlatform())p=C.getPlatform()}catch(e){}
  const ua=navigator.userAgent||'',os=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)?'ios':/Android/.test(ua)?'android':/Windows/.test(ua)?'windows':/Mac OS X/.test(ua)?'macos':'khac';
  const pwa=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
  return{nen_tang:p,cach_mo:p!=='web'?'app':pwa?'web_cai_dat':'trinh_duyet',he_dieu_hanh:os}}
function gaStart(){if(GA.on||!GA_ID||GA.off)return;GA.on=true;
  window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};
  gtag('js',new Date());
  // client_storage:'none' + client_id tự lưu: chạy được cả trong app điện thoại (WebView không giữ cookie ổn định)
  gtag('config',GA_ID,{send_page_view:false,client_storage:'none',client_id:gaCid(),allow_google_signals:false,allow_ad_personalization_signals:false,
    debug_mode:/[?&]ga_debug/.test(location.search)||undefined});
  // nền tảng: ios / android (app cài từ cửa hàng) hoặc web; web thì ghi thêm cách mở (trình duyệt / đã thêm ra màn hình chính) và hệ điều hành máy
  const P=gaPlatform();gtag('set','user_properties',P);gtag('set',P); // vừa là thuộc tính người dùng, vừa gắn vào mọi sự kiện
  const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+GA_ID;document.head.appendChild(s);
  for(const a of GA.q)gtag(...a);GA.q=[]}
// gửi 1 sự kiện (tên GA4: chữ thường, gạch dưới; tham số ngắn gọn)
function track(ev,p){if(!GA_ID||GA.off)return;const a=['event',ev,Object.fromEntries(Object.entries(p||{}).filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=>[k,typeof v==='string'?v.slice(0,100):v]))];
  if(GA.on&&window.gtag)gtag(...a);else GA.q.push(a)}
const GA_PAGE={dash:['/du-bao','Dự báo'],map:['/ban-do','Bản đồ'],log:['/nhat-ky','Nhật ký'],guide:['/cam-nang','Cẩm nang'],setup:['/chon-noi-cau','Chọn nơi câu']};
function gaPage(tab,sub,subT){const [p,t]=GA_PAGE[tab]||['/'+tab,tab];track('page_view',{page_path:p+(sub?'/'+sub:''),page_title:t+(sub?' · '+(subT||sub):''),page_location:location.origin+location.pathname+'#'+p.slice(1)+(sub?'/'+sub:'')})}
function gaOptOut(off){GA.off=off;try{localStorage.setItem('connuoc_noga',off?'1':'0')}catch(e){}if(off&&GA_ID)window['ga-disable-'+GA_ID]=true;else if(!off){window['ga-disable-'+GA_ID]=false;gaStart()}}

// ---- gắn vào các hàm sẵn có (bọc, không sửa logic) ----
(function(){const W=(name,fn)=>{const f=window[name];if(typeof f!=='function')return;window[name]=function(...a){try{fn(...a)}catch(e){}return f.apply(this,a)}};
  const fishN=k=>FISH[k]?FISH[k].n:k;
  W('show',tab=>gaPage(tab));
  W('openFishInfo',k=>track('xem_loai_ca',{loai:fishN(k),ma_loai:k}));
  W('openSpot',i=>{const s=SPOTS[i];if(s)track('xem_diem_cau',{diem:s[0],loai_diem:s[1],nguon:s[9]!=null?'du_lieu':'app'})});
  W('openWaterAt',(lat,lon,hab,name,kind)=>track('xem_vung_nuoc',{noi_cau:typeof HABS!=='undefined'&&HABS[hab]?HABS[hab].n:hab,ten:name||kind||''}));
  W('openCDC',i=>{if(typeof CD!=='undefined'&&CD)track('xem_pha_bat',{loai:cdSpName(CD.cs[i].sp)})});
  W('cdPop',(e,html)=>track('cham_cham_ban_do',{loai_cham:/Xem điểm câu/.test(html)?'diem_cau':'pha_bat'}));
  W('onLongPress',()=>track('phan_tich_dong_chay',{}));
  W('useGPS',()=>track('lay_vi_tri_gps',{}));
  W('setLoc',loc=>track('chon_vi_tri',{nguon:(loc&&loc.src)||''}));
})();
// ---- nút, bộ lọc, tab con (bắt ở pha capture, không chặn xử lý gốc) ----
document.addEventListener('click',e=>{const t=e.target;const q=s=>t.closest(s);let x;try{
  if(x=q('#layerPanel button'))track('bat_tat_lop',{lop:x.textContent.trim(),trang_thai:x.classList.contains('on')?'tat':'bat'});
  else if(x=q('#mapLegend'))track('xem_chu_thich',{});
  else if(x=q('#mapMe'))track('ve_vi_tri_toi',{});
  else if(x=q('#mapG'))track('mo_google_maps',{});
  else if(x=q('[data-mf]'))track('loc_ban_do',{bo_loc:x.textContent.trim()});
  else if(x=q('[data-mh]'))track('loc_noi_cau',{noi_cau:x.textContent.trim()});
  else if(x=q('[data-gt]'))gaPage('guide',x.dataset.gt,x.textContent.trim());
  else if(x=q('[data-day]'))track('chon_ngay_du_bao',{ngay:+x.dataset.day});
  else if(x=q('[data-w]'))track('chon_loai_nuoc',{nuoc:x.dataset.w});
  else if(x=q('[data-f]'))track('chon_loai_ca',{loai:FISH[x.dataset.f]?FISH[x.dataset.f].n:x.dataset.f});
  else if(x=q('[data-m]'))track('chon_cach_cau',{cach:METHODS[x.dataset.m]?METHODS[x.dataset.m].n:x.dataset.m});
  else if(x=q('details > summary'))track('mo_rong_muc',{muc:x.textContent.trim()});
  else if(x=q('a[href^="http"]'))track('mo_lien_ket',{link_domain:(()=>{try{return new URL(x.href).hostname}catch(e){return''}})()});
}catch(err){}},true);
// tìm kiếm (gửi khi ngừng gõ 1,5 s)
{let tm;document.addEventListener('input',e=>{const el=e.target;if(!el.matches('#gq,#spotSearch,input[type=search],.search input'))return;clearTimeout(tm);
  tm=setTimeout(()=>{const v=el.value.trim();if(v.length>=2)track('search',{search_term:v,o:el.id||'tim_kiem'})},1500)},true)}
// đọc: thời gian xem chi tiết (bảng chi tiết mở ≥ 10 s)
{let t0=0,title='';new MutationObserver(()=>{const d=document.getElementById('detSheet');if(!d)return;const open=!d.classList.contains('hidden');
  if(open&&!t0){t0=Date.now();title=(document.getElementById('detTitle')||{}).textContent||''}
  else if(!open&&t0){const s=Math.round((Date.now()-t0)/1000);if(s>=10)track('doc_chi_tiet',{muc:title,giay:s});t0=0}}).observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['class']})}
document.addEventListener('DOMContentLoaded',()=>gaStart()); // lượt xem trang đầu do show('dash') lúc khởi động gửi
// ---- Cẩm nang → Nguồn ảnh: thông báo & nút tắt/bật thống kê ----
(function(){const f=window.renderGuide;if(typeof f!=='function')return;window.renderGuide=function(...a){const r=f.apply(this,a);
  if(typeof guideTab!=='undefined'&&guideTab==='photo'&&GA_ID){const el=document.getElementById('guideBody');if(el&&!document.getElementById('gaCard'))el.insertAdjacentHTML('beforeend',
    `<div class="card guide" id="gaCard"><h4>📊 Thống kê sử dụng</h4><p>Con Nước dùng Google Analytics để đếm số người dùng, lượt dùng mỗi ngày và tính năng, loài cá, điểm câu được xem nhiều – để biết nên cải thiện gì. Không gửi toạ độ, vị trí bạn nhập, ảnh hay thông tin cá nhân.</p>
    <button class="btn ghost sm" id="gaToggle">${GA.off?'Bật lại thống kê':'Tắt thống kê trên máy này'}</button></div>`)}
  return r}})();
document.addEventListener('click',e=>{const b=e.target.closest('#gaToggle');if(!b)return;gaOptOut(!GA.off);b.textContent=GA.off?'Bật lại thống kê':'Tắt thống kê trên máy này'});
