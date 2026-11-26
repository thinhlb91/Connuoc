// Con Nước – service worker: mở được app khi mất mạng.
// VERSION do build.py thay bằng mã băm của bản build, đổi mỗi lần index.html đổi.
const V='/*VERSION*/';
const SHELL='cn-shell-'+V, FONTS='cn-fonts', IMG='cn-img', IMG_MAX=60, NET_TIMEOUT=4000;
// assets/*: tên có mã băm nội dung (build.py điền danh sách) – không bao giờ đổi nội dung, dùng bản lưu mãi
const ASSETS=['/*ASSETS*/'];
const SHELL_FILES=['./','index.html','manifest.webmanifest','icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png',...ASSETS];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(SHELL).then(c=>c.addAll(SHELL_FILES.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('cn-shell-')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

// Trang chính: ưu tiên mạng (để luôn có bản mới), sóng yếu quá 4 giây hoặc mất mạng thì dùng bản đã lưu.
function page(req,e){
  // cache:'no-cache' – hỏi lại máy chủ (GitHub Pages để max-age 10 phút) để bản mới lên ngay
  const net=fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).catch(()=>fetch(req)).then(r=>{if(r&&r.ok){const cp=r.clone();e.waitUntil(caches.open(SHELL).then(c=>c.put('index.html',cp)))}return r});
  const cached=()=>caches.match('index.html',{cacheName:SHELL}).then(r=>r||caches.match('./',{cacheName:SHELL}));
  const timer=new Promise(res=>setTimeout(res,NET_TIMEOUT)).then(cached);
  return Promise.race([net.catch(cached),timer.then(r=>r||net)]).then(r=>r||net).catch(cached);
}
// Font Google: dùng bản lưu ngay, cập nhật ngầm.
function swr(req,e,name){
  return caches.open(name).then(c=>c.match(req).then(hit=>{
    const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))e.waitUntil(c.put(req,r.clone()));return r});
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net;
  }));
}
// Ảnh Wikimedia: lưu khi đã xem, giữ tối đa IMG_MAX ảnh gần nhất.
function img(req,e){
  return caches.open(IMG).then(c=>c.match(req).then(hit=>hit||fetch(req).then(r=>{
    if(r&&(r.ok||r.type==='opaque'))e.waitUntil(c.put(req,r.clone()).then(()=>c.keys()).then(ks=>Promise.all(ks.slice(0,Math.max(0,ks.length-IMG_MAX)).map(k=>c.delete(k)))));
    return r;
  })));
}

self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const u=new URL(req.url);
  if(req.mode==='navigate'&&u.origin===location.origin){e.respondWith(page(req,e));return}
  if(u.origin===location.origin){
    e.respondWith(caches.match(req,{ignoreSearch:true}).then(r=>r||fetch(req).then(res=>{
      if(res&&res.ok&&u.pathname.includes('/assets/')){const cp=res.clone();e.waitUntil(caches.open(SHELL).then(c=>c.put(req,cp)))}return res})));return;
  }
  if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){e.respondWith(swr(req,e,FONTS));return}
  if(u.hostname==='upload.wikimedia.org'||u.hostname==='thumb.wikimedia.org'||u.hostname==='inaturalist-open-data.s3.amazonaws.com'){e.respondWith(img(req,e));return}
  // Còn lại (API thời tiết, bản đồ, GBIF…) đi thẳng ra mạng như bình thường.
});
