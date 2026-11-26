// ================= HIỆU CHỈNH TỪ DỮ LIỆU LỚN (app_data.calib) =================
// Job máy chủ tools/calib_build.js học từ ~22.000 pha bắt có giờ câu: mỗi loài được câu nhiều/ít hơn mức CHUNG vào giờ nào
// (đã khử thói quen giờ đi câu của người câu), kiểm định ngược trên dữ liệu chưa học; chỉ phần có ích mới bật (use).
// evalFish (app.js) nhân hệ số này vào điểm cá ăn và ghi lý do. Chưa tải được → không hiệu chỉnh (mô hình gốc).
var CALIB=null;
function loadCalib(){try{const c=store.get('calib');if(c&&c.v===1&&!CALIB)CALIB=c}catch(e){}
  return fetch(COMM.url+'/rest/v1/app_data?key=eq.calib&select=data',{headers:{apikey:COMM.key}}).then(r=>r.json()).then(j=>{
    if(j[0]&&j[0].data&&j[0].data.v===1){CALIB=j[0].data;try{store.set('calib',CALIB)}catch(e){}}}).catch(()=>{})}
loadCalib();
// hệ số cho loài k lúc t (ms) – null nếu loài chưa đủ dữ liệu
function calibFactor(k,t){const C=CALIB&&CALIB.sp&&CALIB.sp[k];if(!C)return null;const u=CALIB.use||{hour:true},d=new Date(t+7*3600e3);
  let f=1;if(u.hour!==false)f*=C.h[d.getUTCHours()];if(u.month)f*=C.m[d.getUTCMonth()];return{f,n:C.n,h:d.getUTCHours()}}
