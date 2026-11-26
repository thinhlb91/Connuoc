// ================= APP DI ĐỘNG (Capacitor) – PHẦN CHẠY TRƯỚC MỌI SCRIPT =================
// Chạy trên trình duyệt thường thì đoạn này không làm gì. Trong app iOS/Android (Capacitor):
// • dữ liệu data/…, tides/…: datasrc.js lấy bản mới nhất từ CSDL Supabase, lỗi/mất mạng thì dùng bản đóng gói sẵn trong app
// • vị trí, rung, chia sẻ dùng API gốc của máy (hỏi quyền bằng hộp thoại hệ thống, rung Taptic trên iPhone)
(function(){const C=window.Capacitor;if(!C||!C.isNativePlatform||!C.isNativePlatform())return;
  window.CN_NATIVE=C.getPlatform();const P=C.Plugins||{};
  if(P.Geolocation){const G=P.Geolocation;const conv=p=>({coords:p.coords,timestamp:p.timestamp});
    const geo={getCurrentPosition(ok,err,o){G.getCurrentPosition({enableHighAccuracy:!!(o&&o.enableHighAccuracy),timeout:(o&&o.timeout)||15000,maximumAge:(o&&o.maximumAge)||0})
        .then(p=>ok(conv(p))).catch(e=>err&&err({code:/denied|permission/i.test(e&&e.message)?1:2,message:(e&&e.message)||'Không lấy được vị trí'}))},
      watchPosition(ok,err,o){let id=null;G.watchPosition(o||{},(p,e)=>{if(e)err&&err(e);else if(p)ok(conv(p))}).then(x=>id=x);return{clear:()=>id&&G.clearWatch({id})}},
      clearWatch(w){w&&w.clear&&w.clear()}};
    try{Object.defineProperty(navigator,'geolocation',{value:geo,configurable:true})}catch(e){}}
  if(P.Haptics){const H=P.Haptics;try{Object.defineProperty(navigator,'vibrate',{value:ms=>{H.impact({style:(+ms||0)>30?'HEAVY':'MEDIUM'}).catch(()=>{});return true},configurable:true})}catch(e){}}
  if(P.Share){const Sh=P.Share;try{Object.defineProperty(navigator,'share',{value:d=>Sh.share({title:d.title,text:d.text,url:d.url,dialogTitle:'Chia sẻ'}),configurable:true});
    Object.defineProperty(navigator,'canShare',{value:d=>!(d&&d.files),configurable:true})}catch(e){}}
  document.documentElement.classList.add('native',C.getPlatform());
})();
