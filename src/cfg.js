// ================= CẤU HÌNH MÁY CHỦ / CSDL =================
// Repo công khai → KHÔNG ghi địa chỉ thật ở đây. Ba chỗ giữ chỗ dưới được thay lúc triển khai
// (node server/config.js apply …: GitHub Pages, app Android/iOS); máy chủ API và test cấp sẵn qua __CN_CFG;
// trang web chạy thử có thể đặt window.CONNUOC_CFG={db,key,api} trước khi tải. Xem server/config.js.
var CN_CFG=(function(){const ph={db:'__CN_SUPABASE_URL__',key:'__CN_SUPABASE_KEY__',api:'__CN_API_URL__'},o={};
  let ov=null;try{ov=(typeof __CN_CFG!=='undefined'&&__CN_CFG)||(typeof window!=='undefined'&&window.CONNUOC_CFG)||null}catch(e){}
  for(const k in ph){const v=String((ov&&ov[k])||ph[k]);o[k]=/^__CN_/.test(v)?'':v.replace(/\/+$/,'')}
  return o})();
