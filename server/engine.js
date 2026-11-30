// TỰ SINH bởi src/build.py – đừng sửa tay. Engine đầy đủ cho máy chủ (server/api.js).

//@@MODULE headless
// ================= CHẠY MÃ WEB "KHÔNG GIAO DIỆN" TRONG JavaScriptCore (app iOS native) =================
// build.py đặt file này ĐẦU TIÊN trong ios-native/ConNuoc/Resources/engine.js, rồi ghép nguyên các mô-đun web.
// Phần tính toán & tải dữ liệu chạy y như trên web; phần vẽ giao diện (DOM) đụng vào đối tượng "trơ" bên dưới nên không làm gì.
// Swift cung cấp: __nativeFetch, __nativeTimer, __nativeStoreGet/Set, __nativeLog (xem Engine.swift).
var window=globalThis;
var CN_HEADLESS=true;
// ---- DOM trơ: mọi thuộc tính / lời gọi đều trả về chính nó, không lỗi, không làm gì ----
var INERT=new Proxy(function(){},{
  get(t,k){if(k===Symbol.toPrimitive)return()=>'';if(k===Symbol.iterator)return function*(){};if(k==='length')return 0;if(k==='then')return undefined;
    if(k==='toString'||k==='valueOf')return()=>'';return INERT},
  set(){return true},apply(){return INERT},construct(){return INERT},has(){return true},deleteProperty(){return true}});
var document=INERT, location={protocol:'app:',hostname:'app',href:'app://connuoc/',origin:'app://connuoc'};
var navigator={userAgent:'ConNuoc iOS',onLine:true,language:'vi-VN'};
var addEventListener=function(){}, removeEventListener=function(){};
var requestAnimationFrame=f=>setTimeout(f,16), cancelAnimationFrame=id=>clearTimeout(id);
var MutationObserver=function(){return{observe(){},disconnect(){}}};
var DOMParser=function(){return{parseFromString:s=>({body:{textContent:String(s||'').replace(/<[^>]*>/g,' ')}})}};
var Response=function(body,init){init=init||{};const t=body==null?'':String(body);this.status=init.status||200;this.ok=this.status>=200&&this.status<300;
  this.text=async()=>t;this.json=async()=>JSON.parse(t);this.headers={get:()=>null};this.clone=()=>this};
var console=globalThis.console||{log:(...a)=>__nativeLog(a.join(' ')),warn:(...a)=>__nativeLog('warn '+a.join(' ')),error:(...a)=>__nativeLog('error '+a.join(' '))};
// ---- hẹn giờ (Swift chạy lại trên hàng đợi engine) ----
var __timers=new Map(),__tid=0;
function setTimeout(f,ms,...a){const id=++__tid;__timers.set(id,{f,a});__nativeTimer(id,Math.max(0,+ms||0));return id}
function clearTimeout(id){__timers.delete(id)}
function setInterval(f,ms,...a){const id=++__tid;ms=Math.max(1000,+ms||0);__timers.set(id,{f,a,ms,rep:true});__nativeTimer(id,ms);return id}
var clearInterval=clearTimeout;
function __fireTimer(id){const t=__timers.get(id);if(!t)return;if(!t.rep)__timers.delete(id);try{t.f(...t.a)}catch(e){__nativeLog('timer: '+e)}if(t.rep&&__timers.has(id))__nativeTimer(id,t.ms)}
// ---- localStorage lưu bền trong máy (Swift) ----
var localStorage={getItem:k=>{const v=__nativeStoreGet(String(k));return v==null?null:v},setItem:(k,v)=>__nativeStoreSet(String(k),String(v)),removeItem:k=>__nativeStoreSet(String(k),null)};
// ---- AbortController / URL / TextDecoder tối thiểu ----
if(typeof AbortController==='undefined'){
  var AbortController=function(){const sig={aborted:false,_l:[],addEventListener(t,f){this._l.push(f)},removeEventListener(){}};
    return{signal:sig,abort(){if(sig.aborted)return;sig.aborted=true;sig._l.forEach(f=>{try{f()}catch(e){}})}}};
}
if(typeof URL==='undefined'){
  var URL=function(u,base){const m=String(u).match(/^([a-z]+:)\/\/([^/?#:]+)(:\d+)?([^?#]*)(\?[^#]*)?(#.*)?$/i);if(!m)throw new TypeError('URL không hợp lệ');
    this.href=String(u);this.protocol=m[1];this.hostname=m[2];this.host=m[2]+(m[3]||'');this.pathname=m[4]||'/';this.search=m[5]||'';this.hash=m[6]||'';this.origin=m[1]+'//'+this.host};
}
if(typeof TextDecoder==='undefined'){
  var TextDecoder=function(){return{decode(b){b=b||new Uint8Array(0);let s='',i=0;while(i<b.length){let c=b[i++];
    if(c>0xBF&&c<0xE0)c=(c&31)<<6|b[i++]&63;else if(c>0xDF&&c<0xF0)c=(c&15)<<12|(b[i++]&63)<<6|b[i++]&63;else if(c>0xEF){c=((c&7)<<18|(b[i++]&63)<<12|(b[i++]&63)<<6|b[i++]&63)-0x10000;s+=String.fromCharCode(0xD800+(c>>10),0xDC00+(c&1023));continue}
    s+=String.fromCharCode(c)}return s}}};
}
// base64 → Uint8Array: bảng tra, giải thẳng ra mảng byte (trước: atob ghép chuỗi từng ký tự rồi chép lại – chậm ~20 lần với ô bản đồ)
var __B64=(()=>{const t=new Uint8Array(128).fill(255),A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';for(let i=0;i<64;i++)t[A.charCodeAt(i)]=i;t[45]=62;t[95]=63;return t})();
function __b64bytes(s){s=s||'';const T=__B64;let n=s.length;while(n&&s.charCodeAt(n-1)===61)n--;const out=new Uint8Array(n*3>>2);let o=0,acc=0,bits=0;
  for(let i=0;i<n;i++){const c=s.charCodeAt(i),v=c<128?T[c]:255;if(v===255)continue;acc=(acc<<6|v)&0xFFFFFF;bits+=6;if(bits>=8){bits-=8;out[o++]=acc>>bits&255}}
  return o===out.length?out:out.slice(0,o)}
// ---- fetch: Swift tải bằng URLSession. Đường dẫn tương đối (data/…, tides/…) không có máy chủ nào:
//      datasrc.js đã lấy bản mới từ CSDL Supabase trước; tới đây nghĩa là CSDL lỗi → báo lỗi ngay để mô-đun dùng bản lưu trên máy ----
var __fetchCbs=new Map(),__fid=0;
function fetch(input,opt){opt=opt||{};let url=typeof input==='string'?input:String(input&&input.url||input);
  if(!/^[a-z]+:/i.test(url))return Promise.reject(new TypeError('Không có tệp '+url+' (dùng CSDL hoặc bản lưu trên máy)'));
  if(/^data:/.test(url))return Promise.reject(new TypeError('data: URL không hỗ trợ'));
  return new Promise((res,rej)=>{const id=++__fid;
    const sig=opt.signal;if(sig){if(sig.aborted){const e=new Error('Đã huỷ');e.name='AbortError';return rej(e)}sig.addEventListener('abort',()=>{if(__fetchCbs.delete(id)){const e=new Error('Đã huỷ');e.name='AbortError';rej(e)}})}
    __fetchCbs.set(id,(err,status,text,b64,hdr)=>{
      if(err){rej(new TypeError(err));return}
      let H={};try{H=JSON.parse(hdr||'{}')}catch(e){}
      let u8=null;const bytes=()=>u8||(u8=__b64bytes(b64));
      res({ok:status>=200&&status<300,status,url,headers:{get:k=>H[String(k).toLowerCase()]??null},
        text:async()=>text!=null?text:new TextDecoder().decode(bytes()),json:async()=>JSON.parse(text!=null?text:new TextDecoder().decode(bytes())),
        arrayBuffer:async()=>bytes().buffer,clone(){return this}})});
    const h={};const src=opt.headers||{};if(typeof src.forEach==='function'&&!Array.isArray(src))src.forEach((v,k)=>h[k]=v);else Object.assign(h,src);
    const binary=/\.(pbf|mvt|png|jpg|jpeg|webp)(\?|$)/i.test(url)||/vector|tiles?\//i.test(url);
    __nativeFetch(id,url,String(opt.method||'GET'),JSON.stringify(h),opt.body==null?null:String(opt.body),binary)})}
function __fetchDone(id,err,status,text,b64,hdr){const cb=__fetchCbs.get(id);if(!cb)return;__fetchCbs.delete(id);cb(err,status,text,b64,hdr)}


//@@MODULE cfg
// ================= CẤU HÌNH MÁY CHỦ / CSDL =================
// Repo công khai → KHÔNG ghi địa chỉ thật ở đây. Ba chỗ giữ chỗ dưới được thay lúc triển khai
// (node server/config.js apply …: GitHub Pages, app Android/iOS); máy chủ API và test cấp sẵn qua __CN_CFG;
// trang web chạy thử có thể đặt window.CONNUOC_CFG={db,key,api} trước khi tải. Xem server/config.js.
var CN_CFG=(function(){const ph={db:'__CN_SUPABASE_URL__',key:'__CN_SUPABASE_KEY__',api:'__CN_API_URL__'},o={};
  let ov=null;try{ov=(typeof __CN_CFG!=='undefined'&&__CN_CFG)||(typeof window!=='undefined'&&window.CONNUOC_CFG)||null}catch(e){}
  for(const k in ph){const v=String((ov&&ov[k])||ph[k]);o[k]=/^__CN_/.test(v)?'':v.replace(/\/+$/,'')}
  return o})();


//@@MODULE datasrc
// ================= NGUỒN DỮ LIỆU: CSDL SUPABASE (GitHub chỉ giữ code) =================
// Mọi chỗ trong app vẫn gọi fetch('data/….json') / fetch('tides/kttv.json') như cũ; đoạn này trả dữ liệu từ CSDL
// (khoá publishable, chỉ đọc). CSDL lỗi / mất mạng → thử tệp cũ (bản đóng gói trong app) → các module tự dùng bản lưu trên máy.
(function(){const SB={url:CN_CFG.db,key:CN_CFG.key};
  const SNAP={'data/fresh.json':'fresh','data/occ_vn.json':'occ_vn','data/basins.json':'basins','data/salinity.json':'salinity','tides/kttv.json':'kttv','data/water_species.json':'water_species','data/congdong.json':'congdong'};
  const f0=window.fetch.bind(window);
  const q=async(p,ms=9000)=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
    try{const r=await f0(SB.url+'/rest/v1/'+p,{headers:{apikey:SB.key},signal:c.signal,cache:'no-store'});if(!r.ok)throw new Error('CSDL '+r.status);return await r.json()}finally{clearTimeout(t)}};
  const polEv=r=>r.raw||{id:r.id,kind:r.kinds||[],date:r.date,title:r.title,source:r.source,url:r.url,province:r.province||'',place_text:r.place_text||'',
    place:r.lat!=null?{name:r.place_text,lat:r.lat,lon:r.lon,via:r.geo_via}:null,species:r.species||[],sources:r.sources||[],geom:r.geom||undefined};
  async function fromDB(rel){
    if(SNAP[rel]){const j=await q(`app_data?key=eq.${SNAP[rel]}&select=data`);if(!j[0])throw new Error('trống');return j[0].data}
    if(rel==='data/stocking.json'){const j=await q('stocking_news?select=raw&order=date.desc&limit=2000');if(!j.length)throw new Error('trống');
      return{updated:new Date().toISOString(),source:'CSDL Con Nước – tin thả cá tái tạo (job RSS hằng ngày)',events:j.map(r=>r.raw)}}
    if(rel==='data/pollution.json'){const j=await q('pollution_news?select=raw,id,kinds,date,title,source,url,province,place_text,lat,lon,geo_via,species,sources,geom&order=date.desc&limit=2000');
      if(!j.length)throw new Error('trống');return{updated:new Date().toISOString(),source:'CSDL Con Nước – tin ô nhiễm nguồn nước (job RSS 2 lần/ngày)',events:j.map(polEv)}}
    return null}
  // Nguồn dữ liệu công cộng (thời tiết, iNaturalist, GBIF, OBIS, Overpass) đi QUA máy chủ Con Nước (bộ đệm dùng chung, nhanh hơn);
  // máy chủ lỗi → gọi thẳng như cũ. Không áp dụng trong engine chạy trên máy chủ (có __nativeFetch) để khỏi tự gọi vòng.
  const PROXY=/^https:\/\/((api|marine-api|flood-api)\.open-meteo\.com|api\.inaturalist\.org|api\.gbif\.org|api\.obis\.org|overpass-api\.de|overpass\.private\.coffee|overpass\.kumi\.systems)\//;
  const viaApi=typeof __nativeFetch==='undefined';let API=null;try{API=JSON.parse(localStorage.getItem('connuoc_api'))}catch(e){}API=API||CN_CFG.api;
  // chỉ đi qua máy chủ khi nó trả lời /health (≤ 3 s) – máy chủ chưa chạy / bị chặn thì gọi thẳng, không bắt người dùng chờ
  let apiOk=false;const ping=()=>{const c=new AbortController();setTimeout(()=>c.abort(),3000);return f0(API+'/health',{signal:c.signal,cache:'no-store'}).then(r=>{apiOk=r.ok},()=>{apiOk=false})};
  if(viaApi)ping();
  if(viaApi)setTimeout(()=>q('app_data?key=eq.cfg&select=data').then(j=>{if(j[0]&&j[0].data&&j[0].data.api){API=j[0].data.api.replace(/\/$/,'');try{localStorage.setItem('connuoc_api',JSON.stringify(API))}catch(e){}ping()}}).catch(()=>{}),1500);
  window.fetch=function(u,o){if(typeof u==='string'){if(viaApi&&apiOk&&PROXY.test(u))return f0(API+'/v1/fetch?u='+encodeURIComponent(u),o).then(r=>r.status>=500?f0(u,o):r,()=>f0(u,o));const rel=u.replace(/^\.\//,'').split('?')[0];
      if(SNAP[rel]||rel==='data/stocking.json'||rel==='data/pollution.json')
        return fromDB(rel).then(d=>new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}})).catch(()=>f0(u,o))}
    return f0(u,o)};
})();
// Cấu hình CSDL dùng chung cho các mô-đun đọc dữ liệu (khoá publishable, chỉ đọc – quyền do RLS quyết định)
const COMM=Object.assign({url:CN_CFG.db,key:CN_CFG.key},window.CONNUOC_COMM||{});
function commH(){return{apikey:COMM.key,'Content-Type':'application/json'}}


//@@MODULE suncalc.min
!function(){"use strict";var n=Math.PI,t=Math.sin,e=Math.cos,r=Math.tan,a=Math.asin,u=Math.atan2,o=Math.acos,i=n/180,c=864e5,d=2440588,s=2451545;function f(n){return new Date((n+.5-d)*c)}function l(n){return function(n){return n.valueOf()/c-.5+d}(n)-s}var h=23.4397*i;function M(n,a){return u(t(n)*e(h)-r(a)*t(h),e(n))}function v(n,r){return a(t(r)*e(h)+e(r)*t(h)*t(n))}function g(n,a,o){return u(t(n),e(n)*t(a)-r(o)*e(a))}function w(n,r,u){return a(t(r)*t(u)+e(r)*e(u)*e(n))}function m(n,t){return i*(280.16+360.9856235*n)-t}function p(n){return i*(357.5291+.98560028*n)}function D(e){return e+i*(1.9148*t(e)+.02*t(2*e)+3e-4*t(3*e))+102.9372*i+n}function P(n){var t=D(p(n));return{dec:v(t,0),ra:M(t,0)}}var y={getPosition:function(n,t,e){var r=i*-e,a=i*t,u=l(n),o=P(u),c=m(u,r)-o.ra;return{azimuth:g(c,a,o.dec),altitude:w(c,a,o.dec)}}},b=y.times=[[-.833,"sunrise","sunset"],[-.3,"sunriseEnd","sunsetStart"],[-6,"dawn","dusk"],[-12,"nauticalDawn","nauticalDusk"],[-18,"nightEnd","night"],[6,"goldenHourEnd","goldenHour"]];y.addTime=function(n,t,e){b.push([n,t,e])};var H=9e-4;function T(t,e,r){return H+(t+e)/(2*n)+r}function E(n,e,r){return s+n+.0053*t(e)-.0069*t(2*r)}function I(n,r,a,u,i,c,d){var s=function(n,r,a){return o((t(n)-t(r)*t(a))/(e(r)*e(a)))}(n,a,u);return E(T(s,r,i),c,d)}function k(n){var r=i*(134.963+13.064993*n),a=i*(93.272+13.22935*n),u=i*(218.316+13.176396*n)+6.289*i*t(r),o=5.128*i*t(a),c=385001-20905*e(r);return{ra:M(u,o),dec:v(u,o),dist:c}}function q(n,t){return new Date(n.valueOf()+t*c/24)}y.getTimes=function(t,e,r,a){var u,o,c,d,s,h=i*-r,M=i*e,g=function(n){return-2.076*Math.sqrt(n)/60}(a=a||0),w=function(t,e){return Math.round(t-H-e/(2*n))}(l(t),h),m=T(0,h,w),P=p(m),y=D(P),k=v(y,0),q=E(m,P,y),x={solarNoon:f(q),nadir:f(q-.5)};for(u=0,o=b.length;u<o;u+=1)s=q-((d=I(((c=b[u])[0]+g)*i,h,M,k,w,P,y))-q),x[c[1]]=f(s),x[c[2]]=f(d);return x},y.getMoonPosition=function(n,a,o){var c=i*-o,d=i*a,s=l(n),f=k(s),h=m(s,c)-f.ra,M=w(h,d,f.dec),v=u(t(h),r(d)*e(f.dec)-t(f.dec)*e(h));return M+=function(n){return n<0&&(n=0),2967e-7/Math.tan(n+.00312536/(n+.08901179))}(M),{azimuth:g(h,d,f.dec),altitude:M,distance:f.dist,parallacticAngle:v}},y.getMoonIllumination=function(n){var r=l(n||new Date),a=P(r),i=k(r),c=149598e3,d=o(t(a.dec)*t(i.dec)+e(a.dec)*e(i.dec)*e(a.ra-i.ra)),s=u(c*t(d),i.dist-c*e(d)),f=u(e(a.dec)*t(a.ra-i.ra),t(a.dec)*e(i.dec)-e(a.dec)*t(i.dec)*e(a.ra-i.ra));return{fraction:(1+e(s))/2,phase:.5+.5*s*(f<0?-1:1)/Math.PI,angle:f}},y.getMoonTimes=function(n,t,e,r){var a=new Date(n);r?a.setUTCHours(0,0,0,0):a.setHours(0,0,0,0);for(var u,o,c,d,s,f,l,h,M,v,g,w,m,p=.133*i,D=y.getMoonPosition(a,t,e).altitude-p,P=1;P<=24&&(u=y.getMoonPosition(q(a,P),t,e).altitude-p,h=((s=(D+(o=y.getMoonPosition(q(a,P+1),t,e).altitude-p))/2-u)*(l=-(f=(o-D)/2)/(2*s))+f)*l+u,v=0,(M=f*f-4*s*u)>=0&&(g=l-(m=Math.sqrt(M)/(2*Math.abs(s))),w=l+m,Math.abs(g)<=1&&v++,Math.abs(w)<=1&&v++,g<-1&&(g=w)),1===v?D<0?c=P+g:d=P+g:2===v&&(c=P+(h<0?w:g),d=P+(h<0?g:w)),!c||!d);P+=2)D=o;var b={};return c&&(b.rise=q(a,c)),d&&(b.set=q(a,d)),c||d||(b[h>0?"alwaysUp":"alwaysDown"]=!0),b},"object"==typeof exports&&"undefined"!=typeof module?module.exports=y:"function"==typeof define&&define.amd?define(y):window.SunCalc=y}();

//@@MODULE ref
// ================= DỮ LIỆU THAM KHẢO (CSDL app_data.ref) =================
// Loài cá, tập tính, kiểu ăn mồi, điểm câu biên soạn, khảo sát, tên khoa học, ảnh loài, trạm KTTV: sửa ở refdata/*.js,
// tools/ref_build.js đẩy lên CSDL. App KHÔNG đóng gói dữ liệu này: mở app → dùng bản lưu trên máy (nếu có) ngay,
// rồi hỏi CSDL bản mới ở nền (áp dụng lần mở sau). Lần đầu chưa có bản lưu → tải đồng bộ từ CSDL (cần mạng).
// Máy chủ tính toán / test truyền sẵn dữ liệu qua biến toàn cục __REF.
const REF=(function(){const LS='connuoc_ref2',U=COMM.url+'/rest/v1/app_data?key=eq.ref&select=data,updated_at';
  if(typeof __REF!=='undefined'&&__REF)return __REF.json?JSON.parse(__REF.json):__REF;
  let c=null;try{c=JSON.parse(localStorage.getItem(LS))}catch(e){}
  if(!c||!c.d){
    try{const x=new XMLHttpRequest();x.open('GET',U,false);x.setRequestHeader('apikey',COMM.key);x.send();
      if(x.status===200){const j=JSON.parse(x.responseText)[0];if(j){c={d:JSON.parse(j.data.json),at:j.updated_at};try{localStorage.setItem(LS,JSON.stringify(c))}catch(e){}}}}catch(e){}
    if(!c){try{document.body.insertAdjacentHTML('afterbegin','<div style="padding:40px 20px;text-align:center;color:#fff">Cần kết nối mạng để tải dữ liệu lần đầu. Hãy bật mạng rồi mở lại app.</div>')}catch(e){}
      throw new Error('Chưa tải được dữ liệu tham khảo (lần đầu cần mạng)')}}
  else setTimeout(()=>{const h={headers:{apikey:COMM.key}};
    fetch(COMM.url+'/rest/v1/app_data?key=eq.ref&select=updated_at',h).then(r=>r.json()).then(j=>{if(!j[0]||j[0].updated_at===c.at)return;
      return fetch(U,h).then(r=>r.json()).then(k=>{if(k[0])try{localStorage.setItem(LS,JSON.stringify({d:JSON.parse(k[0].data.json),at:k[0].updated_at}))}catch(e){}})}).catch(()=>{})},5000);
  return c.d})();
const WATERS=REF.WATERS,METHODS=REF.METHODS,FISH=REF.FISH,SPOTS=REF.SPOTS,RULES=REF.RULES,BEHAV=REF.BEHAV,
  BITE_TYPES=REF.BITE_TYPES,BITE=REF.BITE,BITE_NOTE=REF.BITE_NOTE,SCI=REF.SCI,SURVEYS=REF.SURVEYS,KTTV_TIDE=REF.KTTV_TIDE,FPHOTO=REF.FPHOTO;
function sciLinks(k){const s=SCI[k];if(!s)return'';const [,rank,names,db]=s;
  const q=encodeURIComponent(names[0]);
  const gb=`<a href="https://www.gbif.org/species/search?q=${q}" target="_blank" rel="noopener">GBIF</a>`;
  if(rank==='species'){const base=db==='slb'?'https://www.sealifebase.se':'https://www.fishbase.se';return`<a href="${base}/summary/${names[0].replace(/ /g,'-')}.html" target="_blank" rel="noopener">${db==='slb'?'SeaLifeBase':'FishBase'}</a> · ${gb}`}
  return gb;
}
function kttvBulletinUrl(){const n=new Date();if(n.getHours()<10)n.setDate(n.getDate()-1);return`https://kttv.gov.vn/upload/haivan/${n.getFullYear()}/${n.getMonth()+1}/${n.getDate()}/dbqg-tthv-${n.getFullYear()}${String(n.getMonth()+1).padStart(2,'0')}${String(n.getDate()).padStart(2,'0')}_0930.pdf`}


//@@MODULE app
"use strict";
// ================= TIỆN ÍCH =================
// @engine-start  (từ đây tới @engine-end: phần tính toán không dùng DOM – build.py chép sang app iOS native)
const S={water:null,fish:[],methods:[],loc:null,wx:null,mar:null,online:false,lastUpd:0,manual:{sky:'may',wind:'nhe',pres:'on',wt:'27'},day:0,hour:null,tab:'dash'};
const store={get(k){try{return JSON.parse(localStorage.getItem('connuoc_'+k))}catch(e){return null}},set(k,v){try{localStorage.setItem('connuoc_'+k,JSON.stringify(v))}catch(e){}}};
const $=id=>document.getElementById(id);
const H=3600e3,MIN=60e3,DAY=24*H,REFRESH=10*MIN;
const pad=n=>String(n).padStart(2,'0');
const hm=d=>d&&!isNaN(d)?pad(new Date(d).getHours())+':'+pad(new Date(d).getMinutes()):'—';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const WD=['CN','T2','T3','T4','T5','T6','T7'],WDL=['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'];
const fmtDate=t=>{const d=new Date(t);return`${pad(d.getDate())}/${pad(d.getMonth()+1)}`};
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2200)}
function dist(a,b,c,d){const R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function dayStart(t){const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()}
function loading(on,t){$('loading').classList.toggle('hidden',!on);if(t)$('loadTxt').textContent=t}
const WMO={0:['Trời quang','☀️'],1:['Ít mây','🌤️'],2:['Có mây','⛅'],3:['Nhiều mây','☁️'],45:['Sương mù','🌫️'],48:['Sương mù','🌫️'],51:['Mưa phùn nhẹ','🌦️'],53:['Mưa phùn','🌦️'],55:['Mưa phùn dày','🌧️'],61:['Mưa nhỏ','🌦️'],63:['Mưa vừa','🌧️'],65:['Mưa to','🌧️'],80:['Mưa rào nhẹ','🌦️'],81:['Mưa rào','🌧️'],82:['Mưa rào rất to','⛈️'],95:['Dông','⛈️'],96:['Dông, mưa đá','⛈️'],99:['Dông mạnh','⛈️']};
const wmo=c=>WMO[c]||(c>=95?WMO[95]:c>=80?WMO[81]:c>=61?WMO[63]:c>=51?WMO[53]:WMO[2]);
const LAYER=['Tầng mặt','Tầng giữa','Tầng đáy'],LAYIC=['⬆️','↔️','⬇️'];

// ================= THIÊN VĂN =================
const astroCache={};
function astro(day0){
  const key=day0+'|'+S.loc.lat.toFixed(3)+'|'+S.loc.lon.toFixed(3);if(astroCache[key])return astroCache[key];
  const {lat,lon}=S.loc;const st=SunCalc.getTimes(new Date(day0+12*H),lat,lon);const mt=SunCalc.getMoonTimes(new Date(day0),lat,lon);
  let up=null,dn=null,maxA=-9,minA=9;const sm=[];for(let t=day0;t<=day0+DAY;t+=6*MIN)sm.push([t,SunCalc.getMoonPosition(new Date(t),lat,lon).altitude]);
  for(let i=1;i<sm.length-1;i++){const a=sm[i][1];if(a>sm[i-1][1]&&a>=sm[i+1][1]&&a>maxA){maxA=a;up=sm[i][0]}if(a<sm[i-1][1]&&a<=sm[i+1][1]&&a<minA){minA=a;dn=sm[i][0]}}
  const ill=SunCalc.getMoonIllumination(new Date(day0+12*H));
  const r={sunrise:st.sunrise.getTime(),sunset:st.sunset.getTime(),dawn:st.dawn,dusk:st.dusk,golden:st.goldenHour,goldenEnd:st.goldenHourEnd,moonrise:mt.rise,moonset:mt.set,ill,
    wins:[...[up,dn].filter(Boolean).map(c=>({c,type:'major'})),...[mt.rise,mt.set].filter(Boolean).map(d=>({c:d.getTime(),type:'minor'}))]};
  return astroCache[key]=r;
}
function solWindows(t){const d=dayStart(t);return[-1,0,1].flatMap(o=>astro(d+o*DAY).wins)}
function moonName(p){return p<.03||p>.97?'Trăng non (không trăng)':p<.22?'Trăng lưỡi liềm đầu tháng':p<.28?'Trăng thượng huyền':p<.47?'Trăng gần tròn':p<.53?'Trăng tròn':p<.72?'Trăng khuyết dần':p<.78?'Trăng hạ huyền':'Lưỡi liềm cuối tháng'}
function moonIc(p){return['🌑','🌒','🌓','🌔','🌕','🌖','🌗','🌘'][Math.round(p*8)%8]}
// Âm lịch (Hồ Ngọc Đức, UTC+7)
function jdFromDate(dd,mm,yy){const a=Math.floor((14-mm)/12),y=yy+4800-a,m=mm+12*a-3;let jd=dd+Math.floor((153*m+2)/5)+365*y+Math.floor(y/4)-Math.floor(y/100)+Math.floor(y/400)-32045;if(jd<2299161)jd=dd+Math.floor((153*m+2)/5)+365*y+Math.floor(y/4)-32083;return jd}
function newMoon(k){const T=k/1236.85,T2=T*T,T3=T2*T,dr=Math.PI/180,s=Math.sin;let J=2415020.75933+29.53058868*k+0.0001178*T2-0.000000155*T3;J+=0.00033*s((166.56+132.87*T-0.009173*T2)*dr);const M=359.2242+29.10535608*k-0.0000333*T2-0.00000347*T3,Mp=306.0253+385.81691806*k+0.0107306*T2+0.00001236*T3,F=21.2964+390.67050646*k-0.0016528*T2-0.00000239*T3;let C=(0.1734-0.000393*T)*s(M*dr)+0.0021*s(2*dr*M);C-=0.4068*s(Mp*dr)+0.0161*s(dr*2*Mp);C-=0.0004*s(dr*3*Mp);C+=0.0104*s(dr*2*F)-0.0051*s(dr*(M+Mp));C-=0.0074*s(dr*(M-Mp))+0.0004*s(dr*(2*F+M));C-=0.0004*s(dr*(2*F-M))-0.0006*s(dr*(2*F+Mp));C+=0.0010*s(dr*(2*F-Mp))+0.0005*s(dr*(2*Mp+M));const dt=T<-11?0.001+0.000839*T+0.0002261*T2-0.00000845*T3-0.000000081*T*T3:-0.000278+0.000265*T+0.000262*T2;return J+C-dt}
function lunarDay(date){const dn=jdFromDate(date.getDate(),date.getMonth()+1,date.getFullYear());const k=Math.floor((dn-2415021.076998695)/29.530588853);let ms=Math.floor(newMoon(k+1)+0.5+7/24);if(ms>dn)ms=Math.floor(newMoon(k)+0.5+7/24);return dn-ms+1}
function conNuoc(ld){
  if(ld>=28||ld<=4||(ld>=13&&ld<=19))return{n:'Nước rong (triều cường)',s:'Nước rong',d:'Biên độ triều lớn, nước chảy mạnh – cá săn mồi ở cửa sông, cửa cống, mũi đá hoạt động mạnh.',lvl:3};
  if((ld>=7&&ld<=10)||(ld>=22&&ld<=25))return{n:'Nước kém (triều kém)',s:'Nước kém',d:'Nước chảy yếu, biên độ nhỏ – hợp câu đáy, câu rạn; cá săn mồi kém hơn.',lvl:1};
  return ld<7||(ld>19&&ld<22)?{n:'Nước giảm dần',s:'Nước giảm',d:'Con nước yếu dần về nước kém.',lvl:2}:{n:'Nước lớn dần',s:'Nước lớn dần',d:'Con nước mạnh dần lên nước rong – cá bắt đầu vào bờ, vào cửa.',lvl:2};
}

// ================= CHUỖI DỮ LIỆU =================
const serCache={};
// S.tideShift (ms): dời giờ đường triều mô hình theo bản tin KTTV (kttv.js); 0 = không chỉnh
function series(src,key){if(!src||!src.hourly||!src.hourly[key])return null;const sh=src===S.mar&&key==='sea_level_height_msl'?(S.tideShift||0):0;const id=(src===S.wx?'w':'m')+key+S.lastUpd+'|'+sh;if(serCache[id])return serCache[id];const t=src.hourly.time.map(x=>x*1000+sh);return serCache[id]={t,v:src.hourly[key]}}
function at(sr,t){if(!sr)return null;const {t:T,v}=sr;if(t<T[0]||t>T[T.length-1])return null;let i=Math.min(T.length-2,Math.max(0,Math.floor((t-T[0])/H)));while(i>0&&T[i]>t)i--;while(i<T.length-2&&T[i+1]<t)i++;const a=v[i],b=v[i+1];if(a==null||b==null)return a??b;return a+(b-a)*(t-T[i])/(T[i+1]-T[i])}
function sumRange(sr,a,b){if(!sr)return 0;let s=0;for(let i=0;i<sr.t.length;i++)if(sr.t[i]>a&&sr.t[i]<=b)s+=sr.v[i]||0;return s}
function nearestV(sr,t){if(!sr)return null;let bi=0,bd=1e15;for(let i=0;i<sr.t.length;i++){const d=Math.abs(sr.t[i]-t);if(d<bd){bd=d;bi=i}}return sr.v[bi]}
function tideExtremes(sr,from,to){if(!sr)return[];const out=[],{t,v}=sr;for(let i=1;i<v.length-1;i++){if(v[i-1]==null||v[i]==null||v[i+1]==null)continue;const hi=v[i]>v[i-1]&&v[i]>=v[i+1],lo=v[i]<v[i-1]&&v[i]<=v[i+1];if(!hi&&!lo)continue;const den=v[i-1]-2*v[i]+v[i+1];const off=den?0.5*(v[i-1]-v[i+1])/den:0;const tt=t[i]+off*H;if(tt>=from&&tt<=to)out.push({t:tt,h:v[i]-0.25*(v[i-1]-v[i+1])*off,hi})}return out}
const hasTide=()=>S.water!=='ngot'&&S.mar&&series(S.mar,'sea_level_height_msl')&&series(S.mar,'sea_level_height_msl').v.some(v=>v!=null);
// HIỂN THỊ triều (giờ nước lớn / ròng, trạm KTTV) cả khi chọn "nước ngọt" nếu là kênh rạch / sông VÙNG TRIỀU (ĐBSCL, TP.HCM… – tidalAt):
// kênh nước ngọt vẫn lên xuống theo con nước. Hồ câu, ao, hồ chứa, suối miền núi: không. Mô hình điểm cá ăn vẫn chỉ dùng hasTide() (đã hiệu chỉnh).
const TIDE_STILL=['hocau','ao','hochua','suoi'];
function freshTidal(){if(S.water!=='ngot'||!S.loc||typeof tidalAt!=='function')return false;const h=typeof currentHab==='function'?currentHab().hab:null;
  return !(h&&TIDE_STILL.includes(h))&&tidalAt(S.loc.lat,S.loc.lon,{})}
const tideShow=()=>S.water!=='ngot'||freshTidal();
const hasTideData=()=>!!(S.mar&&series(S.mar,'sea_level_height_msl')&&series(S.mar,'sea_level_height_msl').v.some(v=>v!=null));
const rateCache={};
function tideMaxRate(d0){const k=d0+'|'+S.lastUpd;if(rateCache[k]!=null)return rateCache[k];const sl=series(S.mar,'sea_level_height_msl');let m=0;for(let t=d0;t<d0+DAY;t+=H){const a=at(sl,t-30*MIN),b=at(sl,t+30*MIN);if(a!=null&&b!=null)m=Math.max(m,Math.abs(b-a))}return rateCache[k]=m}
function waterTemp(t){
  if(!S.online)return +S.manual.wt;
  if(S.water!=='ngot'&&S.mar){const v=at(series(S.mar,'sea_surface_temperature'),t);if(v!=null)return v}
  const T=series(S.wx,'temperature_2m');if(!T)return null;let s=0,n=0;for(let i=0;i<T.t.length;i++)if(T.t[i]<=t&&T.t[i]>t-48*H&&T.v[i]!=null){s+=T.v[i];n++}return n?s/n-0.5:null;
}

// ================= ĐIỀU KIỆN TẠI 1 THỜI ĐIỂM =================
const condCache={};
function cond(t){
  const key=t+'|'+S.lastUpd+'|'+(S.online?'':JSON.stringify(S.manual))+S.water;if(condCache[key])return condCache[key];
  const a=astro(dayStart(t)),hr=new Date(t).getHours();
  const tw=Math.min(Math.abs(t-a.sunrise),Math.abs(t-a.sunset))/MIN;
  const night=t<a.sunrise-30*MIN||t>a.sunset+30*MIN;
  let sol=null;for(const w of solWindows(t)){const d=Math.abs(t-w.c)/MIN;if(w.type==='major'&&d<=60)sol='major';else if(w.type==='minor'&&d<=45&&sol!=='major')sol='minor'}
  const c={t,hr,tw,night,sol,ill:a.ill.fraction,phase:a.ill.phase,ld:lunarDay(new Date(t))};c.cn=conNuoc(c.ld);
  if(hasTide()){const sl=series(S.mar,'sea_level_height_msl');const h1=at(sl,t-30*MIN),h2=at(sl,t+30*MIN);if(h1!=null&&h2!=null){const mx=tideMaxRate(dayStart(t));c.tide={n:mx?Math.abs(h2-h1)/mx:0,up:h2>h1,h:(h1+h2)/2}}}
  if(S.online&&S.wx){const g=k=>at(series(S.wx,k),t);c.p=g('precipitation')||0;c.w=g('wind_speed_10m')||0;c.g=g('wind_gusts_10m')||0;c.cl=g('cloud_cover')||0;c.temp=g('temperature_2m');c.pp=g('precipitation_probability');
    const pr=g('pressure_msl'),pr3=at(series(S.wx,'pressure_msl'),t-3*H);c.pr=pr;c.dp=pr!=null&&pr3!=null?pr-pr3:0;c.code=nearestV(series(S.wx,'weather_code'),t);c.rain6=sumRange(series(S.wx,'precipitation'),t-6*H,t-H);c.src='live'}
  else{const M=S.manual;c.p={nang:0,may:0,mua:1,giong:5}[M.sky];c.w={lang:2,nhe:10,vua:22,manh:35}[M.wind];c.g=c.w*1.4;c.cl={nang:15,may:80,mua:90,giong:100}[M.sky];c.code=M.sky==='giong'?95:M.sky==='mua'?61:M.sky==='may'?3:1;c.dp={giam:-1.5,on:0,tang:2}[M.pres];c.rain6=0;c.src='manual'}
  c.wt=waterTemp(t);
  // câu biển từ bờ: sóng hiệu dụng, gió vào/ra bờ, độ trong, nhiệt độ biển đổi (shore.js)
  if(S.online&&S.water!=='ngot'&&typeof shoreCond==='function')c.shore=shoreCond(t);
  return condCache[key]=c;
}

// ================= MÔ HÌNH XÁC SUẤT CÁ ĂN =================
function evalFish(k,t){
  const F=FISH[k],B=BEHAV[k],c=cond(t),R=[];let s=26;
  const add=(v,txt)=>{v=Math.round(v);if(v){s+=v;R.push([v,txt])}};
  const nm=F.n;
  // 1. Solunar
  if(c.sol==='major')add(B.prey?20:16,'Giờ solunar chính (trăng ở đỉnh/đáy bầu trời): lực hấp dẫn mặt trăng mạnh nhất, cá theo lý thuyết solunar hoạt động cao điểm.');
  else if(c.sol==='minor')add(10,'Giờ solunar phụ (trăng mọc/lặn): thời điểm cá thường có một đợt ăn ngắn.');
  // 2. Ánh sáng
  const midday=!c.night&&c.hr>=10&&c.hr<=15,clear=c.cl<35,overcast=c.cl>=70;
  if(c.tw<=60){if(B.light==='low')add(16,`Chạng vạng: ánh sáng yếu giúp ${nm} rời chỗ ẩn${B.prey?' săn mồi':' kiếm ăn'}, cá mồi cũng hoạt động mạnh.`);else if(B.light==='any')add(8,'Chạng vạng: thời điểm chuyển giao ngày–đêm, cá tăng hoạt động.');else add(3,'Chạng vạng: cá bắt đầu kiếm ăn.')}
  else if(c.night){if(F.t==='night')add(14,`Ban đêm: ${nm} là loài kiếm ăn đêm${B.prey?', săn mồi tự tin trong bóng tối':''}.`);else if(B.light==='low')add(6,'Ban đêm: loài này vẫn kiếm ăn khi tối.');else if(B.light==='bright')add(-14,`Ban đêm: ${nm} chủ yếu ăn ban ngày, đêm gần như nghỉ.`);else add(-3,'Ban đêm: cá ăn chậm hơn ban ngày.')}
  else{if(F.t==='day')add(6,`Ban ngày: giờ ăn chính của ${nm}.`);
    if(midday&&clear){if(B.light==='low')add(-10,`Nắng gắt giữa trưa: ${nm} rút vào bóng râm, chỗ sâu – ít ăn.`);else if(B.light==='bright')add(3,'Trời nắng ấm: loài này ăn đều.')}
    else if(overcast&&B.light==='low')add(7,`Trời âm u giảm ánh sáng: ${nm} ăn mạnh hơn ngày nắng, kể cả giữa ngày.`);}
  // 3. Trăng
  if(c.night){if(B.moon==='dark')add((1-c.ill)*12-5,c.ill<.35?'Đêm trăng tối: cá/mực tập trung về nguồn sáng & săn mồi gần bờ.':'Trăng sáng: cá tản rộng, ít tập trung về đèn/bờ.');else if(B.moon==='full')add(c.ill*8-3,c.ill>.6?'Trăng sáng: loài này kiếm ăn nhờ ánh trăng.':'Trăng tối.')}
  if(c.ill>.9||c.ill<.1)add(3,c.ill>.9?'Gần trăng tròn: thuỷ triều lớn, cá hoạt động mạnh.':'Gần trăng non: thuỷ triều lớn, cá hoạt động mạnh.');
  // 4. Thuỷ triều
  if(S.water!=='ngot'){
    if(c.tide){const n=c.tide.n,up=c.tide.up;
      if(B.tide==='move')add(20*n-7,n>.55?`Nước đang ${up?'lên':'rút'} mạnh: dòng chảy cuốn mồi trôi qua chỗ phục kích – ${nm} ăn mạnh.`:n<.25?`Nước đứng (chuyển con): dòng chảy yếu, ${nm} ít di chuyển.`:`Nước ${up?'lên':'rút'} vừa: cá bắt đầu đi ăn.`);
      else if(B.tide==='flood')add(up?8+8*n:-5,up?`Nước lên: ${nm} theo nước vào bãi/mép bờ kiếm ăn.`:`Nước rút: ${nm} rút ra xa bờ.`);
      else if(B.tide==='ebb')add(!up?8+8*n:-4,!up?`Nước ròng: ${nm} ra mép bãi kiếm ăn.`:`Nước lên ngập bãi: ${nm} rút về hang.`);
      else if(B.tide==='slack')add(n<.3?10:-3,n<.3?`Nước đứng: ${nm} yên tâm gặm mồi quanh kè, đá.`:'Nước chảy mạnh: cá dìa khó giữ vị trí ăn.');
    }else if(c.cn.lvl===3&&B.tide==='move')add(6,'Con nước rong (theo âm lịch): dòng chảy mạnh trong ngày.');
    else if(c.cn.lvl===1&&B.tide==='move')add(-4,'Con nước kém (theo âm lịch): nước chảy yếu cả ngày.');
  }else if(B.tide==='move'&&c.cn.lvl===3&&k!=='loc')add(3,'Nước rong: sông gần biển chảy mạnh hơn, cá đi ăn theo con nước.');
  // 5. Thời tiết
  if(c.code>=95)add(-30,'Có dông sét: nguy hiểm cho người câu, cá cũng ăn thất thường.');
  else{
    if(c.p>=6)add(B.rain>0?-5:-14,`Mưa to: nước đục, dòng chảy mạnh${B.rain>0?' – loài này vẫn có thể ăn ven bờ':' – cá ăn kém'}.`);
    else if(c.p>=2)add(B.rain>0?6:-6,B.rain>0?`Mưa vừa: nước mát, mồi trôi – ${nm} được kích thích.`:'Mưa vừa: cá giảm ăn.');
    else if(c.p>=.2)add(B.rain>0?10:B.rain<0?-4:2,B.rain>0?`Mưa nhẹ: nước mát, oxy tăng, côn trùng/mồi trôi xuống – ${nm} ăn rất mạnh.`:B.rain<0?`Mưa nhẹ: ${nm} không thích nước bị khuấy.`:'Mưa nhẹ: oxy hoà tan tăng.');
    if(c.rain6>3&&B.rain>0&&c.p<2)add(6,'Vừa mưa xong: nước mới chảy về mang theo mồi, cá đi ăn.');
    if(c.w>40)add(-20,'Gió rất mạnh: sóng lớn, khó câu và nguy hiểm.');
    else if(c.w>28)add(B.wind<0?-14:-8,'Gió mạnh: sóng gió làm khó kiểm soát mồi.');
    else if(c.w>=6&&c.w<=22)add(B.wind>0?8:B.wind<0?-3:3,B.wind>0?'Gió nhẹ: mặt nước gợn che bóng người câu, gió dồn mồi về bờ cuối gió – cá theo vào.':B.wind<0?'Có gió: loài này ưa mặt nước êm.':'Gió nhẹ, mặt nước gợn – cá bớt cảnh giác.');
    else if(c.w<4&&!c.night&&clear)add(-2,'Mặt nước lặng, trời trong: cá dễ thấy bóng người và dây câu.');
  }
  if(c.dp<=-3)add(-3*B.pres,'Áp suất tụt nhanh: dấu hiệu dông bão sắp tới, cá bất an.');
  else if(c.dp<=-0.7)add(4*B.pres,`Áp suất giảm nhẹ: trước khi đổi thời tiết cá thường "ăn dồn"${B.pres>=2?` – ${nm} nhạy với thay đổi này`:''}.`);
  else if(c.dp>=1.5)add(-3*B.pres,`Áp suất tăng nhanh (sau mưa bão): bong bóng cá chịu áp, ${nm} ăn dè dặt.`);
  else if(Math.abs(c.dp)<.5)add(2,'Áp suất ổn định: cá ăn đều.');
  // 6. Nhiệt độ nước
  if(c.wt!=null){const [lo,hi]=F.temp,mid=(lo+hi)/2;
    if(c.wt>=lo&&c.wt<=hi)add(Math.abs(c.wt-mid)<(hi-lo)/4?9:6,`Nhiệt độ nước ${c.wt.toFixed(1)}°C nằm trong khoảng ưa thích ${lo}–${hi}°C: trao đổi chất cao, cá cần ăn nhiều.`);
    else{const d=c.wt<lo?lo-c.wt:c.wt-hi;add(-Math.min(20,3.5*d),c.wt<lo?`Nước ${c.wt.toFixed(1)}°C lạnh hơn mức ưa thích (${lo}°C): cá chậm chạp, ăn ít.`:`Nước ${c.wt.toFixed(1)}°C nóng hơn mức ưa thích (${hi}°C): thiếu oxy, cá lừ đừ, xuống sâu.`)}}
  // 6b. Câu biển từ bờ: sóng tại bờ, gió so với hướng bờ, nhiệt độ biển đổi đột ngột, độ trong (shore.js)
  if(c.shore&&typeof shoreFactors==='function')shoreFactors(k,c,add);
  // 7. Hiệu chỉnh theo giờ từ dữ liệu lớn (calib.js – học từ pha bắt thực tế, đã khử thói quen giờ đi câu, kiểm định ngược)
  if(typeof calibFactor==='function'){const cf=calibFactor(k,t);if(cf){const v=s*(cf.f-1);
    if(Math.abs(v)>=1)add(v,`${cf.n.toLocaleString('vi-VN')} pha bắt thực tế: ${nm} lúc ${cf.h}h được câu ${cf.f>1?'nhiều':'ít'} hơn mức chung ~${Math.round(Math.abs(cf.f-1)*100)}%.`)}}
  const p=Math.max(3,Math.min(95,Math.round(s)));
  return{p,R,layer:layerFor(k,c)};
}
function layerFor(k,c){
  const F=FISH[k],B=BEHAV[k];let i=B.L;const why=[];
  const lowLight=c.night||c.tw<=60;const midday=!c.night&&c.hr>=10&&c.hr<=15&&c.cl<35;
  if(lowLight&&B.up&&i>0){i--;why.push('ánh sáng yếu, cá lên nông săn mồi')}
  if(midday&&B.light!=='bright'&&i<2){i++;why.push('nắng gắt, cá xuống sâu tránh sáng')}
  if(c.wt!=null&&c.wt>F.temp[1]&&i<2){i++;why.push('nước nóng, cá xuống tầng mát')}
  if(c.wt!=null&&c.wt<F.temp[0]&&i<2){i++;why.push('nước lạnh, cá xuống đáy ít di chuyển')}
  if(c.dp<=-0.7&&c.dp>-3&&B.prey&&i>0){i--;why.push('áp suất giảm, cá hoạt động lên cao')}
  if(c.dp>=1.5&&i<2){i++;why.push('áp suất tăng, cá xuống sâu')}
  if(c.w>28&&i===0){i=1;why.push('sóng gió lớn, cá tránh mặt nước')}
  if(c.p>=.2&&c.p<6&&B.rain>0&&i>0&&!midday){i--;why.push('mưa nhẹ, mồi trôi trên mặt')}
  return{i,name:LAYER[i],range:B.d[i],why:why.length?why.join('; '):'tầng ưa thích thường ngày'};
}
// Không chọn loài → "giờ cá ăn chung": trung bình 10 loài phổ biến nhất của loại nước (đếm số điểm câu có loài đó trong SPOTS)
const commonCache={};
function commonFish(w){if(commonCache[w])return commonCache[w];const n={};SPOTS.filter(s=>s[4]===w).forEach(s=>s[5].forEach(k=>{if(FISH[k]&&FISH[k].w.includes(w))n[k]=(n[k]||0)+1}));
  return commonCache[w]=Object.entries(n).sort((a,b)=>b[1]-a[1]).slice(0,10).map(x=>x[0])}
const evalList=()=>S.fish.length?S.fish:commonFish(S.water||'ngot');
function hourEval(t){const fk=evalList();const per=fk.map(k=>[k,evalFish(k,t)]);const p=per.length?Math.round(per.reduce((a,[,e])=>a+e.p,0)/per.length):0;return{t,p,per}}
const dayCache={};
function dayEval(d0){const k=d0+'|'+S.lastUpd+'|'+S.fish.join()+'|'+(S.online?'':JSON.stringify(S.manual))+S.water;if(dayCache[k])return dayCache[k];const hrs=[];for(let h=0;h<24;h++)hrs.push(hourEval(d0+h*H+30*MIN));return dayCache[k]=hrs}
const label=s=>s>=70?['Rất cao','#4FE3C1']:s>=52?['Cao','#7CC8FF']:s>=36?['Trung bình','#FFC36B']:['Thấp','#FF8A65'];
function bestWindows(vals,d0,from){
  const arr=vals.map((s,h)=>({h,s})).filter(x=>d0+(x.h+1)*H>from);if(!arr.length)return[];
  const top=Math.max(...arr.map(x=>x.s));const th=Math.max(40,top-10);const wins=[];let cur=null;
  for(const x of arr){if(x.s>=th){if(cur&&cur.e===x.h){cur.e=x.h+1;cur.sum+=x.s;cur.n++}else{cur={b:x.h,e:x.h+1,sum:x.s,n:1};wins.push(cur)}}else cur=null}
  return wins.map(w=>({...w,avg:Math.round(w.sum/w.n)})).sort((a,b)=>b.avg-a.avg).slice(0,3).sort((a,b)=>a.b-b.b);
}
// ---- Nguồn & độ tin cậy của dự báo (dùng chung web / máy chủ / iOS) ----
// Điểm cá ăn là CHỈ SỐ 0–100 từ tập tính loài, KHÔNG phải xác suất đã kiểm chứng. Hàm này nói rõ từng đầu vào đo hay ước tính,
// cũ hay mới, và loài nào đã được hiệu chỉnh bằng pha bắt thật – để giao diện không trình bày ước tính như số đo.
// Mức: 'cao' (thời tiết trực tuyến mới + mọi loài có hiệu chỉnh), 'vừa', 'thấp' (điều kiện nhập tay / bản lưu quá 1 ngày).
function forecastTrust(now){now=now||Date.now();const ks=evalList();
  const wxAge=S.online&&S.lastUpd?now-S.lastUpd:null;
  const wx=!S.online?{src:'manual',txt:'Thời tiết do bạn chọn (không có dữ liệu trực tuyến)'}
    :S.cachedAt?{src:'cache',at:S.cachedAt,txt:'Thời tiết từ bản lưu (ngoại tuyến)'}
    :{src:'live',at:S.lastUpd||null,txt:'Thời tiết mô hình Open-Meteo'};
  const sea=S.water!=='ngot'&&S.mar&&series(S.mar,'sea_surface_temperature');
  const wt=!S.online?{src:'manual',txt:'Nhiệt độ nước bạn nhập'}:sea?{src:'model_sst',txt:'Nhiệt độ mặt biển (mô hình)'}:{src:'estimated',txt:'Nhiệt độ nước ước tính từ nhiệt độ không khí 48 giờ'};
  let tide=null;if(tideShow()){const c=S.tideCal;
    tide=hasTideData()?(c&&c.ok?{src:'model_kttv',txt:`Triều mô hình, dời giờ theo bản tin KTTV (${c.st||'trạm gần'})`}:{src:'model',txt:'Triều mô hình Open-Meteo (chưa đối chiếu KTTV)'})
      :{src:'lunar',txt:'Chỉ có con nước theo âm lịch (không có đường triều)'}}
  const cal=ks.map(k=>{const C=typeof CALIB!=='undefined'&&CALIB&&CALIB.sp&&CALIB.sp[k];return{key:k,name:FISH[k]?FISH[k].n:k,n:C?C.n:0}});
  const nCal=cal.filter(x=>x.n).length;
  let lv=wx.src==='manual'||(wx.src==='cache'&&now-wx.at>DAY)?0:wx.src==='live'&&wxAge!=null&&wxAge<6*H&&ks.length&&nCal===ks.length?2:1;
  const lvl=[['Thấp','#FF8A65'],['Vừa','#FFC36B'],['Cao','#4FE3C1']][lv];
  return{level:lv,label:lvl[0],color:lvl[1],isIndex:true,
    note:'Chỉ số 0–100 so sánh giờ/ngày tốt hơn hay kém hơn, không phải xác suất câu được.',
    wx,waterTemp:wt,tide,calib:{n:nCal,of:ks.length,species:cal},
    evidence:nCal?`${nCal}/${ks.length} loài đã hiệu chỉnh giờ ăn bằng pha bắt thật`:'Chưa loài nào được hiệu chỉnh bằng pha bắt thật – chỉ dựa trên tập tính loài'}}

// @engine-end
// ================= SETUP =================
function renderSetup(){
  $('waters').innerHTML=Object.entries(WATERS).map(([k,v])=>`<div class="wcard ${S.water===k?'on':''}" data-w="${k}"><div class="ic">${v.ic}</div><b>${v.name}</b><span>${v.desc}</span></div>`).join('');
  const fishes=Object.entries(FISH).filter(([,f])=>!S.water||f.w.includes(S.water)).sort((a,b)=>a[1].n.localeCompare(b[1].n,'vi'));S.fish=S.fish.filter(k=>fishes.some(([kk])=>kk===k));
  const q=($('fishQ').value||'').trim().toLowerCase();const shown=fishes.filter(([k,f])=>!q||S.fish.includes(k)||f.n.toLowerCase().includes(q));
  $('fishSrc').innerHTML=S.water?'Danh sách loài theo vùng nước do Con Nước tổng hợp. Bấm <b>i</b> ở mỗi loài để xem tên khoa học và nguồn kiểm chứng (FishBase, GBIF). Sau khi chọn vị trí, app sẽ cho biết loài nào thực sự được ghi nhận ở đó (GBIF).':'';
  $('fishCount').textContent=S.water?`${fishes.length} loài · ${S.fish.length?'đã chọn '+S.fish.length:'không bắt buộc'}`:'không bắt buộc';
  $('fishChips').innerHTML=S.water?(shown.map(([k,f])=>`<button class="chip ${S.fish.includes(k)?'on':''}" data-f="${k}">${fishArt(k,40)}${f.n}<span class="info" data-fishinfo="${k}" title="Thông tin loài">i</span></button>`).join('')||'<div class="hint" style="margin:0">Không có loài phù hợp.</div>'):'<div class="hint" style="margin:0">Chọn vùng nước trước.</div>';
  const rec=new Set(S.fish.flatMap(k=>FISH[k].m));const ms=Object.entries(METHODS).filter(([,m])=>!S.water||m.w.includes(S.water));S.methods=S.methods.filter(k=>ms.some(([kk])=>kk===k));
  $('methodChips').innerHTML=S.water?ms.map(([k,m])=>`<button class="chip ${S.methods.includes(k)?'on':''} ${rec.has(k)?'rec':''}" data-m="${k}">${rec.has(k)?'<span class="dot"></span>':''}${m.n}</button>`).join(''):'';
  $('methodHint').classList.toggle('hidden',!S.fish.length);const ok=!!S.water;$('goBtn').disabled=!ok;$('pickBtn').disabled=!ok;
  const bd=$('backDash');bd.classList.toggle('hidden',!S.loc);if(S.loc){bd.textContent=`📈 Xem dự báo tại ${S.loc.name}`;$('goBtn').className='btn ghost';$('goBtn').style.marginTop='10px'}else{$('goBtn').className='btn';$('goBtn').style.marginTop=''}
}
function saveSel(){store.set('sel',{water:S.water,fish:S.fish,methods:S.methods});for(const k in dayCache)delete dayCache[k]}

// ================= ĐIỀU HƯỚNG =================
function show(tab){
  if(tab!=='lens'){if(typeof lensSmartStop==='function')lensSmartStop();if(typeof lensFlowStop==='function')lensFlowStop();if(typeof lensARStop==='function')lensARStop()}
  S.tab=tab;document.querySelectorAll('.page').forEach(p=>p.classList.add('hidden'));
  if(tab==='dash'&&!S.loc){$('setup').classList.remove('hidden')}
  else $(tab).classList.remove('hidden');
  document.querySelectorAll('.tabs button[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  scrollTo(0,0);
  // đổi tab ngay (nút sáng lên, trang mới hiện), phần vẽ nặng chạy ở khung hình kế tiếp để chạm có phản hồi tức thì
  const run=()=>{if(S.tab!==tab)return;if(tab==='dash'&&S.loc)renderDash();if(tab==='map')renderMap();if(tab==='guide')renderGuide();if(tab==='lens'&&typeof renderLens==='function')renderLens();if(tab==='setup'){$('setup').classList.remove('hidden');renderSetup()}};
  if(tab==='map'&&typeof L==='undefined'&&typeof loadLeaflet==='function'){loadLeaflet().then(run,run);return}
  if(show.booted&&(tab==='map'||tab==='guide'))requestAnimationFrame(()=>setTimeout(run));else run();show.booted=true;
}

// ================= VỊ TRÍ & DỮ LIỆU =================
function openLocSheet(msg){$('gpsErr').textContent=msg||'';$('gpsErr').classList.toggle('hidden',!msg);$('spotSearch').value='';renderSpotPicker('');$('locSheet').classList.remove('hidden')}
function renderSpotPicker(q){q=q.toLowerCase();
  const list=SPOTS.map((s,i)=>[s,i]).filter(([s])=>!q||(s[0]+' '+s[1]+' '+s[5].map(k=>FISH[k].n).join(' ')).toLowerCase().includes(q))
    .sort((a,b)=>(b[0][4]===S.water)-(a[0][4]===S.water)||(S.fish.filter(k=>b[0][5].includes(k)).length-S.fish.filter(k=>a[0][5].includes(k)).length)).slice(0,q?200:80);
  $('spots').innerHTML=list.map(([s,i])=>`<div class="spot" data-pick="${i}">${esc(s[0])}<small>${WATERS[s[4]].ic} ${esc(s[1])}</small></div>`).join('')||'<div class="hint">Không tìm thấy.</div>';
}
function getGPS(){return new Promise((res,rej)=>{if(!navigator.geolocation)return rej(new Error('nogeo'));let done=false;const tm=setTimeout(()=>{if(!done){done=true;rej(new Error('timeout'))}},20000);
  try{navigator.geolocation.getCurrentPosition(p=>{if(done)return;done=true;clearTimeout(tm);res(p.coords)},e=>{if(done)return;done=true;clearTimeout(tm);rej(e)},{enableHighAccuracy:true,timeout:15000,maximumAge:60000})}catch(e){clearTimeout(tm);rej(e)}})}
async function useGPS(){loading(true,'Đang lấy vị trí chính xác…');
  try{const c=await getGPS();await setLoc({lat:c.latitude,lon:c.longitude,acc:c.accuracy,name:'Vị trí của bạn',src:'GPS'})}
  catch(e){loading(false);openLocSheet(e&&e.code===1?'Quyền vị trí bị chặn. Vào Cài đặt > Safari > Vị trí để cho phép, hoặc chọn điểm câu bên dưới.':'Không lấy được GPS. Hãy chọn điểm câu hoặc dán toạ độ.')}}
async function getJSON(url,ms=10000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(url,{signal:c.signal,cache:'no-store'});if(!r.ok)throw new Error(r.status);return await r.json()}finally{clearTimeout(t)}}
async function fetchData(){
  const L=S.loc;if(!L)return;const q=`latitude=${L.lat.toFixed(4)}&longitude=${L.lon.toFixed(4)}&timezone=auto&timeformat=unixtime`;
  const wxP=getJSON(`https://api.open-meteo.com/v1/forecast?${q}&past_days=2&forecast_days=8&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,weather_code,pressure_msl,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max`);
  const marP=getJSON(`https://marine-api.open-meteo.com/v1/marine?${q}&past_days=1&forecast_days=8&current=sea_level_height_msl,sea_surface_temperature,wave_height&hourly=sea_level_height_msl,sea_surface_temperature,wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,ocean_current_velocity,ocean_current_direction`);
  const [wx,mar]=await Promise.allSettled([wxP,marP]);
  if(wx.status==='fulfilled'&&wx.value&&wx.value.hourly){S.wx=wx.value;S.online=true;S.cachedAt=0}else if(!S.wx)S.online=false;
  if(mar.status==='fulfilled'&&mar.value&&mar.value.hourly){const h=mar.value.hourly;const sea=(h.sea_level_height_msl||[]).some(v=>v!=null)||(h.sea_surface_temperature||[]).some(v=>v!=null);S.mar=sea?mar.value:null;S.coastal=sea}else if(mar.status==='fulfilled'){S.mar=null;S.coastal=false}
  // Lưu dự báo gần nhất để dùng khi mất mạng (ra hồ không có sóng); chỉ dùng lại nếu cùng chỗ (≤ 3 km) và chưa quá 7 ngày.
  if(wx.status==='fulfilled'&&S.wx){store.set('wxcache',{at:Date.now(),lat:L.lat,lon:L.lon,wx:S.wx,mar:mar.status==='fulfilled'?S.mar:null,coastal:!!S.coastal})}
  else if(!S.wx){const c=store.get('wxcache');if(c&&c.wx&&Date.now()-c.at<7*DAY&&Math.abs(c.lat-L.lat)<.027&&Math.abs(c.lon-L.lon)<.03){S.wx=c.wx;S.mar=c.mar;S.coastal=c.coastal;S.cachedAt=c.at;S.online=true}}
  for(const c of [condCache,dayCache,serCache,rateCache])for(const k in c)delete c[k];S.lastUpd=Date.now();S.fetchOk=wx.status==='fulfilled';
  // câu biển: hướng bờ từ OSM (tải nền, xong thì tính lại) – shore.js
  if(typeof coastFetch==='function'&&S.water!=='ngot'&&S.coastal!==false)coastFetch();
}
async function setLoc(loc,go=true){
  S.loc=loc;store.set('loc',loc);S.wx=null;S.mar=null;S.cachedAt=0;S.coastal=undefined;S.online=false;S.day=0;S.hour=null;
  loading(true,'Đang tải thời tiết, thuỷ triều…');await fetchData();
  if(loc.src==='GPS'||loc.src==='Toạ độ nhập tay'){const sp=nearestSpot(loc.lat,loc.lon);
    try{const g=await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${loc.lat}&longitude=${loc.lon}&localityLanguage=vi`,6000);const nm=[g.locality,g.city||g.principalSubdivision].filter(Boolean);if(nm.length){loc.name=[...new Set(nm)].join(', ');store.set('loc',loc)}}catch(e){if(sp&&sp.d<3){loc.name=sp.s[0]}}}
  loading(false);if(go)show('dash');S.gbif=null;fetchGBIF();
}
function nearestSpot(lat,lon){let best=null;SPOTS.forEach((s,i)=>{const d=dist(lat,lon,s[2],s[3]);if(!best||d<best.d)best={s,i,d}});return best}
async function refresh(manual){if(!S.loc)return;if(manual)loading(true,'Đang cập nhật…');await fetchData();loading(false);if(S.tab==='dash')renderDash();if(typeof lensARWxReady==='function')lensARWxReady();if(manual)toast(S.fetchOk?'Đã cập nhật dữ liệu mới':'Không kết nối được – dùng dữ liệu cũ')}

// ================= DỰ BÁO =================
function renderDash(){
  if(!S.loc)return;const now=Date.now(),d00=dayStart(now),d0=d00+S.day*DAY;
  $('locName').textContent=S.loc.name;
  $('locSub').innerHTML=`${S.loc.lat.toFixed(4)}, ${S.loc.lon.toFixed(4)} · ${esc(S.loc.src)}${S.loc.acc?` ±${Math.round(S.loc.acc)} m`:''}<br>${S.online&&!S.cachedAt?`🟢 Cập nhật ${hm(S.lastUpd)} · tự làm mới 10 phút/lần <a href="#" id="refNow">Làm mới</a>`:(S.cachedAt?`⚪ Ngoại tuyến – dùng dự báo đã lưu lúc ${hm(S.cachedAt)} ${new Date(S.cachedAt).getDate()}/${new Date(S.cachedAt).getMonth()+1}`:'⚪ Ngoại tuyến – dùng điều kiện bạn nhập')}`;
  const rn=$('refNow');if(rn)rn.onclick=e=>{e.preventDefault();refresh(true)};
  $('selSummary').innerHTML=[`<span>${WATERS[S.water].ic} ${WATERS[S.water].name}</span>`,...(S.fish.length?S.fish.map(k=>`<span>${FISH[k].n}</span>`):[`<span>Giờ cá ăn chung</span>`]),...S.methods.map(k=>`<span>${METHODS[k].n}</span>`)].join('');
  $('manualCard').classList.toggle('hidden',S.online);
  renderDays(d00);
  const hrs=dayEval(d0),vals=hrs.map(x=>x.p);
  const isToday=S.day===0;let heroT=now;
  if(!isToday){const bi=vals.indexOf(Math.max(...vals));heroT=d0+bi*H+30*MIN}
  const he=isToday?hourEval(now):hrs[new Date(heroT).getHours()];const [lb,col]=label(he.p);
  $('ring').innerHTML=ring(he.p,col);
  $('nowLbl').innerHTML=`<span style="color:${col}">${lb}</span>`;
  $('nowLbl').previousElementSibling.textContent=isToday?'Chỉ số cá ăn lúc này':`Cao nhất ${WDL[new Date(d0).getDay()]} ${fmtDate(d0)} (lúc ${pad(new Date(heroT).getHours())}h)`;
  const wins=bestWindows(vals,d0,isToday?now:d0);
  $('bestWins').previousElementSibling.textContent=isToday?'Khung giờ đẹp nhất hôm nay':'Khung giờ đẹp nhất trong ngày';
  const topW=wins.length?wins.reduce((m,w)=>w.avg>m.avg?w:m,wins[0]):null;
  $('bestWins').innerHTML=wins.length?wins.map(w=>`<span class="pill ${w===topW?'hot':''}">${pad(w.b)}:00–${pad(w.e%24)}:00 · ${w.avg}%</span>`).join(''):'<span style="color:var(--mute)">Các khung tốt hôm nay đã qua – xem ngày mai.</span>';
  drawHours(hrs,d0,now);
  renderTrust(now);
  if(S.hour==null||S.hourDay!==S.day){S.hour=isToday?new Date(now).getHours():(wins[0]?wins[0].b:6);S.hourDay=S.day}
  showHour(S.hour);
  renderAlerts(now);renderWx(now,d0);renderWater(now);renderTide(now,d0);renderMoon(d0);renderSun(d0);renderFishAdvice(now,d0,hrs);if(typeof renderShore==='function')renderShore(now,d0);renderSpotInfo();renderFishHere();renderDepthCard();
  $('foot').innerHTML=S.online?`Thời tiết & biển: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a> (mô hình toàn cầu). Mặt trời, mặt trăng, solunar, âm lịch tính tại máy. Chỉ số cá ăn là ước tính dựa trên tập tính loài, không phải xác suất câu được – dùng để so sánh giờ/ngày.`:`Ngoại tuyến: mặt trời, mặt trăng, solunar và con nước tính tại máy; thời tiết theo điều kiện bạn chọn.`;
}
// nguồn & độ tin cậy (forecastTrust) – 1 dòng gọn, mở ra mới thấy chi tiết (progressive disclosure)
function renderTrust(now){const el=$('trustLine');if(!el)return;const T=forecastTrust(now);
  const items=[T.wx.txt+(T.wx.at?` · ${hm(T.wx.at)} ${new Date(T.wx.at).getDate()}/${new Date(T.wx.at).getMonth()+1}`:''),T.waterTemp.txt,T.tide&&T.tide.txt,T.evidence].filter(Boolean);
  el.innerHTML=`<details><summary>Độ tin cậy: <b style="color:${T.color}">${T.label}</b> · ${esc(T.note)}</summary><ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`}
function ring(v,col){const r=74,c=2*Math.PI*r,o=c*(1-v/100);return`<svg width="190" height="190" viewBox="0 0 190 190" aria-hidden="true"><circle cx="95" cy="95" r="${r}" fill="none" stroke="#1A2440" stroke-width="16"/><circle cx="95" cy="95" r="${r}" fill="none" stroke="${col}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${o}" transform="rotate(-90 95 95)"/></svg><div class="v"><div><b>${v}<span style="font-size:22px">/100</span></b><small>chỉ số cá ăn</small></div></div>`}
function renderDays(d00){
  const D=S.online&&S.wx&&S.wx.daily;let h='';
  for(let i=0;i<7;i++){const day=d00+i*DAY;const vals=dayEval(day).map(x=>x.p).sort((a,b)=>b-a);const v=Math.round(vals.slice(0,4).reduce((a,b)=>a+b,0)/4);const [,col]=label(v);
    let ic=moonIc(astro(day).ill.phase),sub=lunarDay(new Date(day))+' âm';
    if(D){const j=D.time.findIndex(x=>Math.abs(x*1000-day)<14*H);if(j>=0){ic=wmo(D.weather_code[j])[1];sub=`${Math.round(D.temperature_2m_min[j])}–${Math.round(D.temperature_2m_max[j])}°`}}
    h+=`<div class="day" data-day="${i}" style="cursor:pointer;${S.day===i?'background:#4FE3C1;color:#0A1020':''}"><div>${i?WD[new Date(day).getDay()]:'Nay'}</div><small style="${S.day===i?'color:#0A1020':''}">${fmtDate(day)}</small><div class="ic">${ic}</div><b style="color:${S.day===i?'#0A1020':col}">${v}%</b><small>${sub}</small></div>`}
  $('days').innerHTML=h;
  $('daysHint').textContent='Chạm vào một ngày để xem dự báo từng giờ. % ngày = trung bình 4 giờ tốt nhất.';
}
function drawHours(hrs,d0,now){
  const W=720,Hh=170,top=14,bot=136,bw=W/24;let g='';
  for(const w of solWindows(d0+12*H)){const half=(w.type==='major'?60:45)*MIN;const x1=Math.max(0,(w.c-half-d0)/H*bw),x2=Math.min(W,(w.c+half-d0)/H*bw);if(x2>x1)g+=`<rect x="${x1}" y="${top}" width="${x2-x1}" height="${bot-top}" fill="${w.type==='major'?'#4FE3C1':'#8C97B2'}" opacity="${w.type==='major'?.18:.12}" rx="4"/>`}
  hrs.forEach((x,h)=>{const bh=(bot-top)*x.p/100;const past=d0+(h+1)*H<now;g+=`<rect x="${h*bw+3}" y="${bot-bh}" width="${bw-6}" height="${bh}" rx="4" fill="${label(x.p)[1]}" opacity="${past?.35:.95}"/>`;
    if(S.hour===h&&S.hourDay===S.day)g+=`<rect x="${h*bw+1}" y="${top-2}" width="${bw-2}" height="${bot-top+4}" rx="5" fill="none" stroke="#fff" stroke-width="2"/>`;
    g+=`<rect data-h="${h}" x="${h*bw}" y="0" width="${bw}" height="${Hh}" fill="transparent" style="cursor:pointer"/>`;if(h%3===0)g+=`<text x="${h*bw+bw/2}" y="${bot+18}" fill="#8C97B2" font-size="12" text-anchor="middle">${pad(h)}h</text>`});
  const a=astro(d0);for(const [d,ic] of [[a.sunrise,'☀'],[a.sunset,'☾']]){const x=(d-d0)/H*bw;g+=`<line x1="${x}" x2="${x}" y1="${top}" y2="${bot}" stroke="#FFC36B" stroke-dasharray="3 4" opacity=".6"/><text x="${x}" y="${top-2}" fill="#FFC36B" font-size="11" text-anchor="middle">${ic}</text>`}
  if(now>=d0&&now<d0+DAY){const xn=(now-d0)/H*bw;g+=`<line x1="${xn}" x2="${xn}" y1="${top-4}" y2="${bot+4}" stroke="#fff" stroke-width="2"/><text x="${Math.min(W-34,xn+4)}" y="${Hh-4}" fill="#fff" font-size="11">bây giờ</text>`}
  $('hourChart').innerHTML=g;
}
function condLine(c){const p=[];
  if(c.temp!=null)p.push(`🌡️ ${Math.round(c.temp)}°C`);if(c.wt!=null)p.push(`💧 nước ${c.wt.toFixed(1)}°`);
  p.push(`${wmo(c.code)[1]} ${wmo(c.code)[0]}${c.pp!=null?` (${Math.round(c.pp)}% mưa)`:''}`);p.push(`💨 ${Math.round(c.w)} km/h`);
  if(c.pr!=null)p.push(`⏲️ ${Math.round(c.pr)} hPa ${c.dp<=-0.7?'↘':c.dp>=1?'↗':'→'}`);
  if(c.tide)p.push(`🌊 ${c.tide.n<.25?'nước đứng':c.tide.up?'nước lên':'nước rút'}${c.tide.n>.55?' mạnh':''}`);
  if(c.shore)p.push(`🏄 sóng bờ ${c.shore.eff.toFixed(1)} m${c.shore.wind?' · gió '+WREL[c.shore.wind.k]:''}`);
  p.push(`${moonIc(c.phase)} ${c.ld} âm · ${c.cn.s}`);if(c.sol)p.push(c.sol==='major'?'⭐ solunar chính':'✦ solunar phụ');
  return p.join(' · ')}
function showHour(h){
  S.hour=h;S.hourDay=S.day;const d0=dayStart(Date.now())+S.day*DAY;const x=dayEval(d0)[h];const [lb,col]=label(x.p);const c=cond(x.t);
  let out=`<div style="margin-top:6px"><b style="color:${col};font-size:15px">${WD[new Date(d0).getDay()]} ${fmtDate(d0)} · ${pad(h)}:00–${pad((h+1)%24)}:00 · ${x.p}% (${lb})</b><div style="color:var(--mute);font-size:12.5px;margin-top:4px">${condLine(c)}</div></div>`;
  out+=!S.fish.length?`<div class="hint">Giờ cá ăn chung: trung bình ${x.per.length} loài phổ biến. Chọn loài để xem lý do và tầng nước từng loài.</div>`:x.per.map(([k,e])=>{const [l2,c2]=label(e.p);const pos=e.R.filter(r=>r[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,4),neg=e.R.filter(r=>r[0]<0).sort((a,b)=>a[0]-b[0]).slice(0,3);
    return`<div class="tip" style="border-left-color:${c2}"><div class="row" style="justify-content:space-between"><b style="display:inline-flex;align-items:center;gap:6px">${fishArt(k,44)}${FISH[k].n} <span class="info" data-fishinfo="${k}" title="Thông tin loài">i</span></b><b style="color:${c2}">${e.p}% · ${l2}</b></div>
    ${(()=>{const li=speciesLayerAt(k,x.t);return`<div style="margin-top:4px">${LAYIC[li.layer.i]} <b>${li.layer.name}</b>: ${esc(li.range)} <span style="color:var(--mute)">– ${esc(li.layer.why)}</span></div>${li.set?`<div style="margin-top:2px;font-size:13px">🎯 ${li.set.txt}</div>`:''}`})()}${(()=>{const t=BITE_TYPES[BITE[k]],sg=biteSignals(k,true)[0];return t?`<div style="margin-top:4px;font-size:13px">${t.ic} <b>${t.n}</b>${sg?` · ${METHODS[sg[0]].n}: ${esc(sg[1])}`:''}</div>`:''})()}
    ${pos.length?`<div style="margin-top:6px;font-size:13px">${pos.map(r=>`<div><span style="color:#4FE3C1">▲ +${r[0]}</span> ${esc(r[1])}</div>`).join('')}</div>`:''}
    ${neg.length?`<div style="margin-top:4px;font-size:13px">${neg.map(r=>`<div><span style="color:#FF8A65">▼ ${r[0]}</span> ${esc(r[1])}</div>`).join('')}</div>`:''}</div>`}).join('');
  $('hourTip').innerHTML=out;drawHours(dayEval(d0),d0,Date.now());
  if(typeof renderDepthCard==='function'&&$('fishAdvice').innerHTML){renderFishAdvice(Date.now(),d0,dayEval(d0));renderDepthCard()}
}
function compass(d){return['Bắc','Đông Bắc','Đông','Đông Nam','Nam','Tây Nam','Tây','Tây Bắc'][Math.round(d/45)%8]}
function renderAlerts(now){
  const A=[];
  if(S.online&&S.wx){const G=series(S.wx,'wind_gusts_10m'),C=series(S.wx,'weather_code');let mg=0,th=null;for(let i=0;i<G.t.length;i++){if(G.t[i]>=now&&G.t[i]<=now+12*H){mg=Math.max(mg,G.v[i]||0);if(C.v[i]>=95&&!th)th=G.t[i]}}
    if(th)A.push(`⛈️ Có khả năng dông lúc ~${hm(th)}. Dông có sét – rời bãi, không cầm cần carbon ngoài trời.`);
    if(mg>=45)A.push(`💨 Gió giật tới ${Math.round(mg)} km/h trong 12 giờ tới. ${S.water==='man'?'Hạn chế ra khơi/ghềnh đá.':'Cẩn thận khi đứng mép bờ.'}`)}
  if(S.mar){const Wv=series(S.mar,'wave_height');let mw=0;if(Wv)for(let i=0;i<Wv.t.length;i++)if(Wv.t[i]>=now&&Wv.t[i]<=now+12*H)mw=Math.max(mw,Wv.v[i]||0);if(mw>=1.5&&S.water==='man')A.push(`🌊 Sóng cao tới ${mw.toFixed(1)} m. Câu ghềnh đá/thuyền nhỏ rất nguy hiểm.`)}
  if(S.water!=='ngot'&&typeof shoreSafety==='function'&&S.online&&S.mar){let w=null;for(let t=now;t<=now+12*H;t+=H){const sf=shoreSafety(t);if(sf.lv===2){w={t,sf};break}}
    if(w)A.push(`⛔ ${dayStart(w.t)===dayStart(now)&&w.t-now<H?'Lúc này':'Từ ~'+hm(w.t)}: ${w.sf.why.join(', ')}. Không nên đứng ghềnh đá, mỏm kè hay mép sóng.`)}
  if(!S.online&&S.manual.sky==='giong')A.push('⛈️ Có dông – tìm chỗ trú, không câu khi có sét.');
  const sp=S.loc&&nearestSpot(S.loc.lat,S.loc.lon);if(sp&&sp.d<5&&sp.s[8])A.push(`🏝️ Gần ${sp.s[0]}: có khu bảo tồn/vùng cấm. ${sp.s[6]}`);
  $('alerts').innerHTML=A.map(t=>`<div class="tip warn" style="margin-top:12px">${esc(t)}</div>`).join('');
}
function renderWx(now,d0){
  if(!(S.online&&S.wx)){$('wxBody').innerHTML=`<div style="color:var(--mute);font-size:13.5px">Không có dữ liệu trực tuyến. Đang dùng điều kiện bạn chọn.</div>`;return}
  const C=S.wx.current||{};const g=k=>C[k]!=null?C[k]:at(series(S.wx,k),now);const [txt,ic]=wmo(g('weather_code'));
  const pr=g('pressure_msl'),pr3=at(series(S.wx,'pressure_msl'),now-3*H);const dp=pr!=null&&pr3!=null?pr-pr3:0;
  const PP=series(S.wx,'precipitation_probability');let pmax=0;for(let i=0;i<PP.t.length;i++)if(PP.t[i]>=now&&PP.t[i]<=now+6*H)pmax=Math.max(pmax,PP.v[i]||0);
  let h=`<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span style="font-size:34px">${ic}</span><div><b style="font-size:26px">${Math.round(g('temperature_2m'))}°C</b><div style="color:var(--mute);font-size:12.5px">${txt} · cảm giác ${Math.round(g('apparent_temperature'))}° · ${C.time?'đo lúc '+hm(C.time*1000):''}</div></div></div>
  <div class="kv"><div><small>Gió</small><b>${Math.round(g('wind_speed_10m'))}</b> <i>km/h · ${compass(g('wind_direction_10m'))}</i></div><div><small>Gió giật</small><b>${Math.round(g('wind_gusts_10m'))}</b> <i>km/h</i></div>
  <div><small>Áp suất</small><b>${Math.round(pr)}</b> <i>hPa ${dp<=-0.7?'↘ giảm':dp>=1?'↗ tăng':'→ ổn định'} (${dp>0?'+':''}${dp.toFixed(1)}/3h)</i></div><div><small>Mưa 6 giờ tới</small><b>${pmax}%</b></div>
  <div><small>Mây</small><b>${Math.round(g('cloud_cover'))}%</b></div><div><small>Độ ẩm</small><b>${Math.round(g('relative_humidity_2m'))}%</b></div></div>`;
  h+=`<div class="hint">Nguồn: Open-Meteo (tổng hợp mô hình ECMWF, GFS, ICON…). Bản tin & cảnh báo chính thức Việt Nam (bão, áp thấp, gió mạnh trên biển): <a href="https://nchmf.gov.vn" target="_blank" rel="noopener">nchmf.gov.vn</a> – Trung tâm Dự báo KTTV Quốc gia.</div>`;
  if(S.day>0){const D=S.wx.daily;const j=D.time.findIndex(x=>Math.abs(x*1000-d0)<14*H);if(j>=0)h+=`<div class="tip sun">${WDL[new Date(d0).getDay()]} ${fmtDate(d0)}: ${wmo(D.weather_code[j]).join(' ')} · ${Math.round(D.temperature_2m_min[j])}–${Math.round(D.temperature_2m_max[j])}°C · mưa ${D.precipitation_sum[j].toFixed(1)} mm · gió tối đa ${Math.round(D.wind_speed_10m_max[j])} km/h</div>`}
  $('wxBody').innerHTML=h;
}
function renderWater(now){
  const wt=waterTemp(now);const isSea=S.online&&S.water!=='ngot'&&S.mar&&at(series(S.mar,'sea_surface_temperature'),now)!=null;
  let h=`<div class="kv"><div><small>Nhiệt độ nước</small><b>${wt!=null?wt.toFixed(1)+'°C':'—'}</b><i>${S.online?(isSea?' mặt biển':' ước tính'):' bạn chọn'}</i></div>`;
  if(S.mar){const wv=at(series(S.mar,'wave_height'),now),wp=at(series(S.mar,'wave_period'),now);if(wv!=null)h+=`<div><small>Sóng</small><b>${wv.toFixed(1)} m</b><i> ${wp?Math.round(wp)+' s':''}</i></div>`}
  h+='</div>';if(wt!=null&&S.fish.length)h+=`<div class="hint">${S.fish.map(k=>{const [lo,hi]=FISH[k].temp;return`${FISH[k].n}: ưa ${lo}–${hi}° ${wt<lo?'❄️ hơi lạnh':wt>hi?'🔥 hơi nóng':'✅ hợp'}`}).join('<br>')}</div>`;
  if(S.online&&!isSea)h+=`<div class="hint">Nước ngọt: ước tính từ nhiệt độ không khí trung bình 48 giờ qua.</div>`;$('waterBody').innerHTML=h;
}
function renderTide(now,d0){
  const ld=lunarDay(new Date(d0+12*H)),cn=conNuoc(ld);let h=`<div class="tip sun" style="margin-top:0"><b>Ngày ${ld} âm lịch · ${cn.n}</b><br>${cn.d}</div>`;
  const ft=freshTidal();
  if(S.water==='ngot'&&!ft){$('tideTag').textContent='nước ngọt';h+=`<div class="hint">Sông gần biển (miền Tây, Sài Gòn…) vẫn chịu ảnh hưởng con nước: nước rong cá vào kênh rạch, nước ròng cá ra sông lớn. Chọn "Nước lợ" để xem giờ triều chi tiết.</div>`;$('tideBody').innerHTML=h;return}
  if(ft)h+=`<div class="hint">Nước ngọt vùng triều: kênh rạch vẫn lên xuống theo con nước – nước rong cá vào kênh, nước ròng cá ra sông lớn.</div>`;
  if(!hasTideData()){$('tideTag').textContent=S.online?'không có dữ liệu':'ngoại tuyến';h+=`<div class="hint">${S.online?'Điểm này nằm sâu trong đất liền nên mô hình biển không có mực nước. Thử chọn điểm sát cửa sông/bờ biển hơn.':'Giờ nước lớn/ròng cần dữ liệu trực tuyến. Con nước theo âm lịch ở trên vẫn dùng được.'}</div>`;$('tideBody').innerHTML=h;return}
  $('tideTag').textContent='cập nhật '+hm(S.lastUpd);const sl=series(S.mar,'sea_level_height_msl');
  const st=KTTV_TIDE.map(s=>[s,dist(S.loc.lat,S.loc.lon,s[1],s[2])]).sort((x,y)=>x[1]-y[1])[0];
  const W=720,Hh=150,top=12,bot=118;const vals=[];for(let t=d0;t<=d0+DAY;t+=20*MIN){const v=at(sl,t);if(v!=null)vals.push([t,v])}
  if(vals.length>2){const mn=Math.min(...vals.map(x=>x[1])),mx=Math.max(...vals.map(x=>x[1])),rg=mx-mn||1;const X=t=>(t-d0)/DAY*W,Y=v=>bot-(v-mn)/rg*(bot-top);const p=vals.map(([t,v],i)=>(i?'L':'M')+X(t).toFixed(1)+' '+Y(v).toFixed(1)).join(' ');
    let g=`<path d="${p} L${W} ${bot} L0 ${bot} Z" fill="#163B47"/><path d="${p}" fill="none" stroke="#4FE3C1" stroke-width="2.5"/>`;
    for(const e of tideExtremes(sl,d0,d0+DAY))g+=`<circle cx="${X(e.t)}" cy="${Y(e.h)}" r="4" fill="${e.hi?'#4FE3C1':'#FFC36B'}"/><text x="${X(e.t)}" y="${e.hi?Y(e.h)-8:Y(e.h)+16}" fill="#EEF2FA" font-size="11" text-anchor="middle">${hm(e.t)}</text>`;
    for(let hh=0;hh<=24;hh+=6)g+=`<text x="${Math.min(W-14,Math.max(10,hh/24*W))}" y="${Hh-6}" fill="#8C97B2" font-size="11" text-anchor="middle">${pad(hh%24)}h</text>`;
    if(now>=d0&&now<d0+DAY)g+=`<line x1="${X(now)}" x2="${X(now)}" y1="${top}" y2="${bot}" stroke="#fff" stroke-width="2"/>`;h+=`<svg class="chart" viewBox="0 0 ${W} ${Hh}">${g}</svg>`}
  const from=S.day===0?now:d0;const ex=tideExtremes(sl,from,from+30*H).slice(0,4);const cur=at(sl,now),nx=at(sl,now+30*MIN);
  h+=`<div class="tlist">${S.day===0&&cur!=null?`<div>Hiện tại<b>${nx>cur?'↗ Nước lên':'↘ Nước rút'}</b><span style="color:var(--mute);font-size:11.5px">${cur>0?'+':''}${cur.toFixed(2)} m</span></div>`:''}${ex.map(e=>`<div>${e.hi?'Nước lớn':'Nước ròng'}<b>${hm(e.t)}</b><span style="color:var(--mute);font-size:11.5px">${dayStart(e.t)!==dayStart(from)?fmtDate(e.t)+' · ':''}${e.h>0?'+':''}${e.h.toFixed(2)} m</span></div>`).join('')}</div>
  <div class="tip sun" style="font-size:12.5px"><b>Nguồn chính thức Việt Nam:</b> trạm triều gần nhất là <b>${st[0][0]}</b> (cách ~${Math.round(st[1])} km) trong <a href="${kttvBulletinUrl()}" target="_blank" rel="noopener">Bản tin dự báo thuỷ triều 10 ngày</a> của Trung tâm Dự báo KTTV Quốc gia (phát 9:30 hằng ngày, PDF). Đồ thị trên dùng mô hình toàn cầu Open-Meteo (~5–8 km, tự cập nhật 10 phút/lần) – có thể lệch 30–60 phút so với KTTV, nhất là trong sông/rạch. Khi đi ghềnh, đảo: đối chiếu với bản tin KTTV.</div>`;
  $('tideBody').innerHTML=h;
}
function renderMoon(d0){const a=astro(d0),p=a.ill.phase;const ws=a.wins.filter(w=>w.c>=d0&&w.c<d0+DAY).sort((x,y)=>x.c-y.c);
  $('moonBody').innerHTML=`<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><span style="font-size:34px">${moonIc(p)}</span><div><b>${moonName(p)}</b><div style="color:var(--mute);font-size:12.5px">Sáng ${Math.round(a.ill.fraction*100)}% · ngày ${lunarDay(new Date(d0+12*H))} âm</div></div></div>
  <div class="kv"><div><small>Trăng mọc</small><b>${hm(a.moonrise)}</b></div><div><small>Trăng lặn</small><b>${hm(a.moonset)}</b></div></div>
  <div class="tlist">${ws.map(w=>{const half=(w.type==='major'?60:45)*MIN;return`<div>${w.type==='major'?'⭐ Giờ chính':'Giờ phụ'}<b>${hm(w.c-half)}–${hm(w.c+half)}</b></div>`}).join('')}</div>`}
function renderSun(d0){const a=astro(d0);$('sunBody').innerHTML=`<div class="kv"><div><small>Bình minh</small><b>${hm(a.sunrise)}</b><i> rạng đông ${hm(a.dawn)}</i></div><div><small>Hoàng hôn</small><b>${hm(a.sunset)}</b><i> tối hẳn ${hm(a.dusk)}</i></div><div><small>Giờ vàng sáng</small><b>${hm(a.sunrise)}–${hm(a.goldenEnd)}</b></div><div><small>Giờ vàng chiều</small><b>${hm(a.golden)}–${hm(a.sunset)}</b></div></div>`}
function renderFishAdvice(now,d0,hrs){
  $('fishAdvice').innerHTML=S.fish.map((k,idx)=>{const F=FISH[k],B=BEHAV[k];
    const vals=hrs.map(x=>x.per[idx][1].p);const best=bestWindows(vals,d0,S.day===0?now:d0)[0];
    const bt=best?d0+best.b*H+30*MIN:null;const be=bt?evalFish(k,bt):null;
    const fit=F.m.filter(m=>S.methods.includes(m)),alt=F.m.filter(m=>!S.methods.includes(m));
    const L=[];
    L.push(`<b>Giờ đẹp nhất ${S.day===0?'hôm nay':fmtDate(d0)}:</b> ${best?`${pad(best.b)}:00–${pad(best.e%24)}:00 · ${best.avg}%`:'đã qua – xem ngày mai'}`);
    {const li=speciesLayerAt(k,selT());L.push(`<b>Thả mồi lúc ${selLabel()}:</b> ${LAYIC[li.layer.i]} ${li.layer.name}: ${esc(li.range)} – ${esc(li.layer.why)}${li.set?`<br>🎯 ${li.set.txt}`:''}`)}
    L.push(`<b>Tập tính ăn:</b> ${esc(B.feed)}`);
    L.push(biteHTML(k,2));
    L.push(`<b>Mồi:</b> ${esc(F.bait)}`);
    L.push(`<b>Cách câu:</b> ${fit.length?fit.map(m=>METHODS[m].n).join(', ')+' ✅':'Hình thức bạn chọn ít hiệu quả với loài này.'}${alt.length?` <span style="color:var(--mute)">· Nên thử: ${alt.map(m=>METHODS[m].n).join(', ')}</span>`:''}`);
    L.push(`<b>Vị trí:</b> ${esc(F.where)}`);if(F.tide&&S.water!=='ngot')L.push(`<b>Con nước:</b> ${esc(F.tide)}`);
    const nowE=S.day===0?evalFish(k,now):be;const [,col]=label(nowE?nowE.p:0);
    return`<div class="species"><h4>${fishArt(k,56)}${F.n} <span class="info" data-fishinfo="${k}" title="Thông tin loài">i</span><span class="sc" style="color:${col}">${S.day===0?'Bây giờ':'Cao nhất'}: ${nowE?nowE.p:0}%</span></h4><ul>${L.map(x=>`<li>${x}</li>`).join('')}</ul></div>`}).join('')||`<div class="hint">Đang xem <b>giờ cá ăn chung</b> – trung bình ${commonFish(S.water).length} loài ${WATERS[S.water].name.toLowerCase()} phổ biến (${commonFish(S.water).map(k=>FISH[k].n).join(', ')}). Chọn loài để biểu đồ tính riêng cho loài đó và có gợi ý mồi, tầng nước.</div><button class="btn ghost sm" data-gosetup="1" style="margin-top:8px">🐟 Chọn loài cá</button>`;
}
function renderSpotInfo(){const sp=nearestSpot(S.loc.lat,S.loc.lon);if(!sp||sp.d>3){$('spotInfo').innerHTML='';return}const s=sp.s;
  $('spotInfo').innerHTML=`<div class="card"><h3>Điểm câu: ${esc(s[0])} <span class="tag">${esc(s[1])}</span></h3><div style="font-size:13.8px">${esc(s[6])}</div><div class="hint">🗓️ Mùa đẹp: ${esc(s[7])} · Loài: ${s[5].map(k=>FISH[k].n).join(', ')}</div></div>`}

// ================= BẢN ĐỒ =================
let map=null,spotLayer=null,catchLayer=null,meMarker=null,baseOSM=null,baseSat=null,useSat=false,mapFilter='all';
function renderMap(){
  const f=[['all','Tất cả'],['mine','Hợp loài tôi chọn'],['ngot','🏞️ Ngọt'],['lo','🌿 Lợ'],['man','🌊 Mặn'],['catch','🎣 Pha bắt (dữ liệu)'],['occ','🐟 Ghi nhận cá']];
  $('mapFilter').innerHTML=f.map(([k,n])=>`<button data-mf="${k}" class="${mapFilter===k?'on':''}">${n}</button>`).join('');
  if(typeof L==='undefined'&&typeof loadLeaflet==='function'&&!loadLeaflet.failed){loadLeaflet().then(()=>{if(S.tab==='map')renderMap()},()=>{loadLeaflet.failed=true;if(S.tab==='map')renderMap()});return}
  if(typeof L==='undefined'){$('mapNote').textContent='Không tải được thư viện bản đồ.';$('mapNote').classList.remove('hidden');return}
  if(!map){map=L.map('mapBox',{zoomControl:true,attributionControl:true}).setView(S.loc?[S.loc.lat,S.loc.lon]:[14.5,107.5],S.loc?12:5);
    baseOSM=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',className:'osm-dark'});
    baseSat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Ảnh vệ tinh © Esri'});
    let errs=0;const onErr=()=>{if(++errs===4){$('mapNote').innerHTML='Không tải được nền bản đồ (mất mạng hoặc nhà cung cấp chặn). Các điểm câu vẫn hiển thị – có thể bấm <b>Google Maps</b> để xem.';$('mapNote').classList.remove('hidden')}};baseOSM.on('tileerror',onErr);baseSat.on('tileerror',onErr);
    baseOSM.addTo(map);spotLayer=L.layerGroup().addTo(map);catchLayer=L.layerGroup().addTo(map);
    $('mapLayer').onclick=()=>{useSat=!useSat;if(useSat){map.removeLayer(baseOSM);baseSat.addTo(map);$('mapLayer').textContent='🗺️ Bản đồ'}else{map.removeLayer(baseSat);baseOSM.addTo(map);$('mapLayer').textContent='🛰️ Vệ tinh'}};
    $('mapMe').onclick=async()=>{try{const g=await getGPS();map.setView([g.latitude,g.longitude],13);if(meMarker)meMarker.remove();meMarker=L.marker([g.latitude,g.longitude],{icon:L.divIcon({className:'',html:'<div class="mepin"></div>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(map)}catch(e){toast('Không lấy được GPS')}};
    $('mapG').onclick=()=>{const c=map.getCenter();window.open(`https://www.google.com/maps/@${c.lat.toFixed(5)},${c.lng.toFixed(5)},${map.getZoom()}z`,'_blank','noopener')};}
  setTimeout(()=>map.invalidateSize(),60);
  spotLayer.clearLayers();catchLayer.clearLayers();
  // có dữ liệu cộng đồng (catchdata.js) thì lớp đó tự vẽ điểm & danh sách – bỏ qua để không tạo rồi xoá hàng nghìn marker
  if(typeof cdActive==='function'&&cdActive())return
  const list=SPOTS.map((s,i)=>[s,i]).filter(([s])=>mapFilter==='occ'?false:mapFilter==='all'||mapFilter==='catch'?mapFilter!=='catch':mapFilter==='mine'?S.fish.some(k=>s[5].includes(k)):s[4]===mapFilter);
  list.forEach(([s,i])=>{const ic=L.divIcon({className:'',html:`<div class="pin" style="background:${WATERS[s[4]].col}"><i>${s[8]?'🛡':''}</i></div>`,iconSize:[26,26],iconAnchor:[13,26]});L.marker([s[2],s[3]],{icon:ic}).on('click',()=>openSpot(i)).addTo(spotLayer)});
  if(S.loc){if(meMarker)meMarker.remove();meMarker=L.marker([S.loc.lat,S.loc.lon],{icon:L.divIcon({className:'',html:'<div class="mepin"></div>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(map)}
  const ref=S.loc||{lat:14.5,lon:107.5};
  const show=mapFilter==='catch'||mapFilter==='occ'?[]:list.map(([s,i])=>[s,i,dist(ref.lat,ref.lon,s[2],s[3])]).sort((a,b)=>a[2]-b[2]);
  $('spotList').innerHTML=(mapFilter==='occ'?(typeof occListHTML==='function'?occListHTML():''):mapFilter==='catch'?'':show.map(([s,i,d])=>`<div class="item" data-spot="${i}"><div class="ph">${fishArt(s[5][0],70)}</div><div style="min-width:0"><b>${esc(s[0])}</b><small>${WATERS[s[4]].ic} ${esc(s[1])}${S.loc?` · cách ${d<10?d.toFixed(1):Math.round(d)} km`:''}</small><div class="meta">${s[5].slice(0,4).map(k=>`<span style="display:inline-flex;align-items:center;gap:4px">${fishArt(k,28)}${FISH[k].n}</span>`).join('')}${s[8]?'<span style="color:#ffb4aa">Khu bảo tồn</span>':''}</div></div></div>`).join(''));
}
function openSpot(i){const s=SPOTS[i];
  $('detTitle').textContent=s[0];
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${WATERS[s[4]].ic} ${WATERS[s[4]].name} · ${esc(s[1])} · ${s[2].toFixed(4)}, ${s[3].toFixed(4)}</div>
  ${s[8]?`<div class="tip warn">🛡 Khu bảo tồn / có vùng cấm khai thác. Hỏi ban quản lý, tuân thủ biển báo.</div>`:''}
  <div class="tip">${esc(s[6])}</div><div class="tip sun">🗓️ Mùa đẹp: ${esc(s[7])}</div>
  <h4 style="margin-top:14px">Loài thường gặp <span style="font-size:11.5px;color:var(--mute);font-weight:500">· nguồn: Con Nước tổng hợp</span></h4><div class="chips" style="margin-top:6px">${s[5].map(k=>`<button class="chip sm" data-fishinfo="${k}">${fishArt(k,36)}${FISH[k].n}</button>`).join('')}</div>
  <h4 style="margin-top:14px">Mồi gợi ý</h4><div style="font-size:13.5px;margin-top:4px">${s[5].slice(0,3).map(k=>`<div>• <b>${FISH[k].n}:</b> ${esc(FISH[k].bait)}</div>`).join('')}</div>
  <div class="hint">Toạ độ là khu vực tham khảo – kiểm tra đường đi, quy định địa phương trước khi đến.</div>
  <button class="btn" data-fc="${i}">📈 Xem dự báo tại đây</button>
  <div class="row" style="margin-top:10px"><a class="btn ghost" style="margin:0;text-align:center;text-decoration:none" href="https://www.google.com/maps/dir/?api=1&destination=${s[2]},${s[3]}" target="_blank" rel="noopener">🧭 Chỉ đường</a></div>`;
  $('detSheet').classList.remove('hidden');
}

// ================= CẨM NANG =================
let guideTab='fish',guideQ='',guideW=null;
function behavLines(k){const B=BEHAV[k],F=FISH[k];const t={dd:'Bình minh & hoàng hôn',night:'Ban đêm',day:'Ban ngày',all:'Cả ngày đêm'}[F.t];
  return[['Thức ăn tự nhiên',B.diet],['Giờ ăn chính',t],['Ánh sáng',{low:'Ưa ánh sáng yếu (chạng vạng, âm u, đêm)',any:'Ít bị ảnh hưởng',bright:'Ưa ngày nắng ấm'}[B.light]],
  ['Áp suất',['','Ít nhạy','Khá nhạy','Rất nhạy'][B.pres]+' – ăn dồn khi áp suất giảm nhẹ, kém khi áp suất tăng nhanh sau bão'],
  ['Mưa',{1:'Thích mưa nhẹ, nước mới',0:'Trung tính','-1':'Không thích mưa, nước đục'}[B.rain]],['Gió',{1:'Thích gió nhẹ, mặt nước gợn',0:'Trung tính','-1':'Ưa mặt nước êm'}[B.wind]],
  ['Thuỷ triều',{move:'Ăn khi nước chảy (lên/rút mạnh)',flood:'Ăn khi nước lên',ebb:'Ăn khi nước ròng',slack:'Ăn khi nước đứng',none:'Không phụ thuộc (nước ngọt)',any:'Ít phụ thuộc'}[B.tide]],
  ['Trăng',{dark:'Đêm trăng tối tốt hơn',full:'Đêm trăng sáng tốt hơn',any:'Ít phụ thuộc'}[B.moon]],['Nhiệt độ nước ưa thích',`${F.temp[0]}–${F.temp[1]} °C`],
  ['Tầng nước',B.d.map((d,i)=>`${LAYER[i]}: ${d}`).join(' · ')+` (thường ở ${LAYER[B.L].toLowerCase()}${B.up?', lên nông khi trời tối':''})`]]}
function fishCard(k){const F=FISH[k],B=BEHAV[k];
  return`<div class="card guide"><div style="margin-bottom:10px">${fishArt(k,220).replace('class="pimg"','class="pimg big"')}${photoCredit(k)}</div><h4>${F.n} <span class="info" data-fishinfo="${k}" title="Thông tin loài">i</span> <span style="margin-left:auto;font-size:12px;color:var(--mute);font-weight:500">${F.w.map(w=>WATERS[w].ic).join(' ')}</span></h4>
  <p style="color:var(--mute)">${esc(F.size)} · ${esc(F.season)}</p><p><span class="k">Tập tính ăn:</span> ${esc(B.feed)}</p>${BITE[k]?`<p><span class="k">Kiểu ăn:</span> ${BITE_TYPES[BITE[k]].ic} ${BITE_TYPES[BITE[k]].n} – ${esc(BITE_TYPES[BITE[k]].d)}</p>`:''}
  ${behavLines(k).map(([a,b])=>`<p><span class="k">${a}:</span> ${esc(b)}</p>`).join('')}
  <p><span class="k">Mồi:</span> ${esc(F.bait)}</p><p><span class="k">Cách câu:</span> ${F.m.map(m=>METHODS[m].n).join(', ')}</p><p><span class="k">Vị trí:</span> ${esc(F.where)}</p>${F.tide?`<p><span class="k">Con nước:</span> ${esc(F.tide)}</p>`:''}
  <p><span class="k">Điểm câu tiêu biểu:</span> ${SPOTS.filter(s=>s[5].includes(k)).slice(0,5).map(s=>s[0]).join(', ')||'—'}</p></div>`}
function renderGuide(){
  document.querySelectorAll('#guideTabs button').forEach(b=>b.classList.toggle('on',b.dataset.gt===guideTab));const el=$('guideBody');
  if(guideTab==='fish'){el.innerHTML=`<div class="search" style="margin-top:10px"><input type="text" id="gq" placeholder="Tìm loài cá…" value="${esc(guideQ)}"></div><div class="subtabs" id="gw">${[['all','Tất cả'],...Object.entries(WATERS).map(([k,v])=>[k,v.ic+' '+v.name])].map(([k,n])=>`<button data-gw="${k}" class="${guideW===k?'on':''}">${n}</button>`).join('')}</div><div id="gl"></div>`;listFishGuide();$('gq').oninput=e=>{guideQ=e.target.value;listFishGuide()}}
  else if(guideTab==='method')el.innerHTML=Object.entries(METHODS).map(([k,m])=>`<div class="card guide"><h4>${m.n} <span style="margin-left:auto;font-size:12px;color:var(--mute);font-weight:500">${m.w.map(w=>WATERS[w].ic).join(' ')}</span></h4><p><span class="k">Đồ nghề:</span> ${esc(m.gear)}</p><p><span class="k">Cách câu:</span> ${esc(m.how)}</p><p><span class="k">Loài phù hợp:</span> ${Object.entries(FISH).filter(([,f])=>f.m.includes(k)).map(([,f])=>f.n).join(', ')}</p></div>`).join('');
  else if(guideTab==='law')el.innerHTML=RULES.map(([t,d])=>`<div class="card guide"><h4>${t}</h4><p>${esc(d)}</p></div>`).join('')+`<div class="hint">Thông tin tóm tắt để tham khảo, không thay thế văn bản pháp luật. Văn bản: Luật Thuỷ sản 2017; Nghị định 26/2019, 37/2024, 38/2024, 309/2025; Thông tư 01/2022/TT-BNNPTNT. Quy định có thể thay đổi – kiểm tra tại thuvienphapluat.vn hoặc cơ quan thuỷ sản địa phương.</div>`;
  else if(guideTab==='photo'){el.innerHTML=`<div class="card guide"><h4>📷 Nguồn ảnh</h4><p>Ảnh các loài lấy từ <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a> qua bài Wikipedia của loài, chỉ dùng ảnh có giấy phép tự do (CC BY, CC BY-SA, public domain). Tác giả & giấy phép từng ảnh:</p></div><div class="list">${Object.keys(FISH).sort((x,y)=>FISH[x].n.localeCompare(FISH[y].n,'vi')).map(k=>`<div class="item" style="cursor:default">${fishArt(k,72)}<div style="min-width:0"><b>${FISH[k].n}</b>${photoCredit(k)}</div></div>`).join('')}</div><div class="hint">Loài không có ảnh: chưa tìm được ảnh có giấy phép tự do phù hợp.</div>`}
  else el.innerHTML=`<div class="card guide"><h4>🌊 Con nước theo âm lịch</h4><p><span class="k">Nước rong (triều cường):</span> khoảng 28 – 4 và 13 – 19 âm lịch, sau trăng non/trăng tròn 1–3 ngày. Biên độ lớn, nước chảy mạnh – tốt cho cá săn mồi ở cửa sông, cửa cống, mũi đá.</p><p><span class="k">Nước kém:</span> khoảng 7 – 10 và 22 – 25 âm lịch (trăng thượng/hạ huyền). Nước chảy yếu – hợp câu đáy, câu rạn.</p><p>Bờ biển miền Bắc (Hải Phòng, Quảng Ninh) chủ yếu nhật triều – 1 lần nước lớn/ngày; Nam Bộ (Vũng Tàu, Cần Giờ) bán nhật triều không đều – 2 lần lên xuống/ngày.</p></div>
  <div class="card guide"><h4>🎣 Các kiểu ăn mồi</h4>${Object.values(BITE_TYPES).map(t=>`<p><span class="k">${t.ic} ${t.n}:</span> ${esc(t.d)}</p>`).join('')}</div>
  <div class="card guide"><h4>⭐ Solunar</h4><p>Giờ chính (~2 tiếng) khi mặt trăng ở đỉnh hoặc đáy bầu trời; giờ phụ (~1,5 tiếng) khi trăng mọc/lặn. Khi trùng với bình minh/hoàng hôn là "giờ vàng".</p></div>
  <div class="card guide"><h4>⏲️ Áp suất khí quyển</h4><p>Áp suất giảm nhẹ trước khi đổi thời tiết: cá thường ăn dồn. Áp suất tụt mạnh (dông bão): cá bất an. Sau bão áp suất tăng nhanh, trời trong: cá ăn dè dặt 1–2 ngày.</p></div>
  <div class="card guide"><h4>📊 Cách app tính chỉ số cá ăn</h4><p>Mỗi giờ, app so tập tính của từng loài với: giờ solunar, ánh sáng (bình minh, hoàng hôn, đêm, nắng gắt, âm u), pha trăng, thuỷ triều (nước lên/rút/đứng, tốc độ chảy), mưa (đang mưa, vừa mưa), gió, xu hướng áp suất 3 giờ, nhiệt độ nước so với khoảng ưa thích. Tổng điểm là <b>chỉ số 0–100</b> kèm lý do – dùng để so giờ/ngày tốt hơn hay kém hơn, <b>không phải xác suất câu được</b>. Tầng nước gợi ý dựa trên tầng ưa thích của loài, điều chỉnh theo ánh sáng, nhiệt độ, áp suất, sóng gió.</p><p><b>Đã kiểm chứng tới đâu (11/2026):</b> đối chiếu với ~21.800 pha bắt thật, phần <i>hiệu chỉnh giờ ăn theo loài</i> (học từ pha bắt) giúp dự báo giờ tốt hơn một chút; riêng giờ solunar và pha trăng <b>chưa thấy tác dụng đo được</b> trong dữ liệu này. Mưa, gió, áp suất chưa kiểm chứng được vì thiếu dữ liệu thời tiết lịch sử. Mỗi dự báo có dòng “Độ tin cậy” ghi rõ đầu vào nào là đo, ước tính hay nhập tay.</p><p style="color:var(--mute)">Đây là mô hình ước tính dựa trên kinh nghiệm câu cá phổ biến, không phải đảm bảo – hãy kết hợp với kinh nghiệm của chính bạn.</p></div>`;
}
function listFishGuide(){const q=guideQ.toLowerCase();if(guideW==null)guideW=S.water||'all';const ks=Object.keys(FISH).filter(k=>(guideW==='all'||FISH[k].w.includes(guideW))&&(!q||FISH[k].n.toLowerCase().includes(q)));$('gl').innerHTML=`<div class="hint">${ks.length} loài</div>`+ks.sort((a,b)=>(S.fish.includes(b)-S.fish.includes(a))).map(fishCard).join('')}

// ================= SỰ KIỆN =================
document.addEventListener('click',async e=>{
  const T=e.target;const q=s=>T.closest(s);let x;
  if(x=q('[data-fishinfo]')){e.stopPropagation();openFishInfo(x.dataset.fishinfo);return}
  if(x=q('[data-w]')){S.water=x.dataset.w;renderSetup();return}
  if(x=q('[data-f]')){const k=x.dataset.f;S.fish=S.fish.includes(k)?S.fish.filter(y=>y!==k):[...S.fish,k];renderSetup();return}
  if(x=q('[data-m]')){const k=x.dataset.m;S.methods=S.methods.includes(k)?S.methods.filter(y=>y!==k):[...S.methods,k];renderSetup();return}
  if(x=q('.seg[data-k] button')){const k=x.parentNode.dataset.k;S.manual[k]=x.dataset.v;store.set('manual',S.manual);syncSeg();renderDash();return}
  if(x=q('[data-pick]')){const s=SPOTS[+x.dataset.pick];$('locSheet').classList.add('hidden');setLoc({lat:s[2],lon:s[3],name:s[0],src:s[1]});return}
  if(x=q('[data-h]')){showHour(+x.dataset.h);return}
  if(x=q('[data-day]')){S.day=+x.dataset.day;S.hour=null;renderDash();$('ring').scrollIntoView({behavior:'smooth',block:'center'});return}
  if(x=q('[data-tab]')){show(x.dataset.tab);return}
  if(x=q('[data-close]')){$(x.dataset.close).classList.add('hidden');return}
  if(x=q('[data-mf]')){mapFilter=x.dataset.mf;renderMap();return}
  if(x=q('[data-spot]')){openSpot(+x.dataset.spot);return}
  if(x=q('[data-fc]')){const s=SPOTS[+x.dataset.fc];$('detSheet').classList.add('hidden');if(S.water!==s[4]){S.water=s[4];S.fish=S.fish.filter(k=>FISH[k].w.includes(s[4]));saveSel()}await setLoc({lat:s[2],lon:s[3],name:s[0],src:s[1]});return}
  if(x=q('[data-gw]')){guideW=x.dataset.gw;renderGuide();return}
  if(x=q('[data-gt]')){guideTab=x.dataset.gt;renderGuide();return}
});
$('goBtn').onclick=()=>{saveSel();useGPS()};
$('backDash').onclick=()=>{saveSel();show('dash')};
$('pickBtn').onclick=()=>{saveSel();openLocSheet()};
$('chgSel').onclick=()=>show('setup');
$('chgLoc').onclick=()=>openLocSheet();
$('gpsBtn').onclick=()=>{$('locSheet').classList.add('hidden');useGPS()};
$('fishQ').oninput=()=>renderSetup();
$('spotSearch').oninput=e=>renderSpotPicker(e.target.value);
$('coordGo').onclick=()=>{const v=$('coordIn').value.trim();const m=v.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/)||v.match(/[?&](?:q|ll|query|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/)||v.match(/(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)/);
  if(!m||Math.abs(+m[1])>90||Math.abs(+m[2])>180){$('coordErr').textContent='Không đọc được toạ độ. Ví dụ: 10.346, 107.084';$('coordErr').classList.remove('hidden');return}
  $('coordErr').classList.add('hidden');$('locSheet').classList.add('hidden');setLoc({lat:+m[1],lon:+m[2],name:'Điểm đã nhập',src:'Toạ độ nhập tay'})};
function syncSeg(){document.querySelectorAll('.seg[data-k]').forEach(s=>s.querySelectorAll('button').forEach(b=>b.classList.toggle('on',S.manual[s.dataset.k]===b.dataset.v)))}
// ================= KHỞI ĐỘNG & TỰ CẬP NHẬT =================
// Chờ mọi script (photos.js, where.js, depth.js…) nạp xong mới khởi động, vì chúng định nghĩa/ghi đè hàm mà init dùng.
document.addEventListener('DOMContentLoaded',async function init(){
  const sel=store.get('sel');if(sel&&WATERS[sel.water]){S.water=sel.water;S.fish=(sel.fish||[]).filter(k=>FISH[k]);S.methods=sel.methods||[]}
  const m=store.get('manual');if(m)Object.assign(S.manual,m);syncSeg();renderSetup();
  const loc=store.get('loc');
  if(!S.water){S.water='ngot';saveSel()}syncSeg();renderSetup();
  if(loc){S.loc=loc;show('dash');await fetchData();renderDash();if(typeof lensARWxReady==='function')lensARWxReady();fetchGBIF()}else{show('dash');useGPS()}
  setInterval(()=>{if(S.loc)refresh(false)},REFRESH);
  setInterval(()=>{if(S.loc&&S.tab==='dash'&&!document.hidden)renderDash()},MIN);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S.loc&&Date.now()-S.lastUpd>REFRESH)refresh(false)});
});
// PWA: service worker cho phép mở app khi mất mạng (chỉ chạy trên HTTPS hoặc localhost).
if('serviceWorker' in navigator&&!window.CN_NATIVE&&(location.protocol==='https:'||location.hostname==='localhost'))window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})});
window.addEventListener('online',()=>{if(S.loc&&(!S.online||S.cachedAt))refresh(false)});


// ================= TÍN HIỆU CẮN CÂU =================
function biteSignals(k,onlySel){const t=BITE_TYPES[BITE[k]];if(!t)return[];const F=FISH[k];
  let ms=F.m.filter(m=>t.s[m]);const sel=ms.filter(m=>S.methods.includes(m));if(onlySel&&sel.length)ms=sel;
  ms.sort((a,b)=>S.methods.includes(b)-S.methods.includes(a));return ms.map(m=>[m,t.s[m]])}
function biteHTML(k,compact){const t=BITE_TYPES[BITE[k]];if(!t)return'';const note=BITE_NOTE[k];
  if(compact){const sg=biteSignals(k,true).slice(0,compact);return`<b>Kiểu ăn:</b> ${t.ic} ${t.n} – ${esc(t.d)}`+sg.map(([m,s])=>`<br><b>Tín hiệu (${METHODS[m].n}):</b> ${esc(s)}`).join('')+(note?`<br><span style="color:var(--sun)">💡 ${esc(note)}</span>`:'')}
  return`<p><b style="font-size:15px">${t.ic} ${t.n}</b></p><p>${esc(t.d)}</p>${biteSignals(k).map(([m,s])=>`<div class="tip" style="margin-top:6px"><b>${METHODS[m].n}${S.methods.includes(m)?' ✅':''}</b><br>${esc(s)}</div>`).join('')}${note?`<div class="tip sun" style="margin-top:6px">💡 ${esc(note)}</div>`:''}`}


// ================= CÁ CÓ Ở KHU VỰC (GBIF) =================
function gbifBox(lat,lon,d){return{a:lat-d,b:lat+d,c:lon-d,e:lon+d,d}}
function gbifWebUrl(bx){const p=`POLYGON((${bx.c.toFixed(3)} ${bx.a.toFixed(3)},${bx.e.toFixed(3)} ${bx.a.toFixed(3)},${bx.e.toFixed(3)} ${bx.b.toFixed(3)},${bx.c.toFixed(3)} ${bx.b.toFixed(3)},${bx.c.toFixed(3)} ${bx.a.toFixed(3)}))`;return`https://www.gbif.org/occurrence/search?${GBIF_FISH.replace(/taxonKey/g,'taxon_key')}&geometry=${encodeURIComponent(p)}`}
// GBIF: từ 2025 các bộ cá không còn nối vào lớp Actinopterygii (taxonKey 204) trong hệ phân loại GBIF → lọc theo các bộ cá
// (Perciformes, Cypriniformes, Siluriformes, Osteoglossiformes, Synbranchiformes, Characiformes, Gonorynchiformes, Anguilliformes,
//  Tetraodontiformes, Salmoniformes, Mugiliformes, Clupeiformes, Pleuronectiformes, Beloniformes, Scorpaeniformes, Elopiformes)
const GBIF_FISH='taxonKey=587&taxonKey=1153&taxonKey=708&taxonKey=1069&taxonKey=889&taxonKey=537&taxonKey=1164&taxonKey=495&taxonKey=772&taxonKey=1313&taxonKey=1067&taxonKey=538&taxonKey=588&taxonKey=498&taxonKey=590&taxonKey=1162';
async function gbifPage(bx,extra,offset){const u=`https://api.gbif.org/v1/occurrence/search?decimalLatitude=${bx.a.toFixed(3)},${bx.b.toFixed(3)}&decimalLongitude=${bx.c.toFixed(3)},${bx.e.toFixed(3)}&hasCoordinate=true&hasGeospatialIssue=false&occurrenceStatus=PRESENT&limit=300&offset=${offset}&${extra}`;return getJSON(u,15000)}
async function fetchGBIF(){
  const L=S.loc;if(!L)return;const key=S.water+'|'+L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const cached=store.get('gbif4_'+key);if(cached&&Date.now()-cached.at<7*DAY){S.gbif=cached;renderFishHere();return}
  S.gbif={status:'loading'};renderFishHere();
  try{
    const W=S.water;let bx=gbifBox(L.lat,L.lon,.25);
    let p1=await gbifPage(bx,GBIF_FISH,0);
    if(p1.count<40&&W!=='ngot'&&S.coastal!==false){bx=gbifBox(L.lat,L.lon,.45);p1=await gbifPage(bx,GBIF_FISH,0)}
    const pages=[p1];if(p1.count>300){try{pages.push(await gbifPage(bx,GBIF_FISH,300))}catch(e){}}
    if(W!=='ngot'&&S.coastal!==false){try{pages.push(await gbifPage(bx,'scientificName=Cephalopoda',0))}catch(e){}}
    if(W!=='man'){try{pages.push(await gbifPage(bx,'scientificName=Macrobrachium%20rosenbergii',0))}catch(e){}}
    const recs=pages.flatMap(p=>p.results||[]);
    let obisN=0;
    if(S.water!=='ngot'){try{const poly=`POLYGON((${bx.c.toFixed(3)} ${bx.a.toFixed(3)},${bx.e.toFixed(3)} ${bx.a.toFixed(3)},${bx.e.toFixed(3)} ${bx.b.toFixed(3)},${bx.c.toFixed(3)} ${bx.b.toFixed(3)},${bx.c.toFixed(3)} ${bx.a.toFixed(3)}))`;
      const ob=await getJSON(`https://api.obis.org/v3/checklist?geometry=${encodeURIComponent(poly)}&size=1000`,15000);
      for(const t of (ob.results||[])){if(!/Actinopter|Teleostei|Cephalopoda/i.test((t.class||'')+' '+(t.superclass||'')+' '+(t.infraclass||'')))continue;obisN++;
        for(let i=0;i<Math.min(t.records||1,20);i++)recs.push({species:t.species||t.scientificName,genus:t.genus,family:t.family,datasetKey:'obis',year:null})}}catch(e){}}
    const matched={},others={},ds=new Set(),ylast={};let yr=[9999,0];
    for(const r of recs){ds.add(r.datasetKey);if(r.year){yr[0]=Math.min(yr[0],r.year);yr[1]=Math.max(yr[1],r.year)}
      let hit=false;
      const k0=speciesFor(r.species||'')||(r.genus?speciesFor(r.genus+' sp'):null)||(r.family?Object.keys(SCI).find(k=>SCI[k][1]==='family'&&SCI[k][2].includes(r.family)):null);
      if(k0){matched[k0]=(matched[k0]||0)+1;hit=true;if(r.year&&r.year>(ylast[k0]||0))ylast[k0]=r.year}
      if(!hit&&r.species){const o=others[r.species]||(others[r.species]={n:0,fam:r.family||'',v:r.vernacularName||''});o.n++}}
    S.gbif={status:'ok',water:W,obis:obisN,at:Date.now(),key,bx,total:p1.count,used:recs.length,datasets:ds.size,yr,matched,ylast,
      others:Object.entries(others).sort((a,b)=>b[1].n-a[1].n).slice(0,15).map(([n,o])=>({n,c:o.n,fam:o.fam,v:o.v})),url:gbifWebUrl(bx)};
    store.set('gbif4_'+key,S.gbif);
  }catch(e){S.gbif={status:'err'}}
  renderFishHere();
}
function placeKey(){const sp=nearestSpot(S.loc.lat,S.loc.lon);return sp&&sp.d<3?'spot:'+sp.s[0]:'ll:'+S.loc.lat.toFixed(2)+','+S.loc.lon.toFixed(2)}
function myPlaceFish(){return(store.get('myplace')||{})[placeKey()]||[]}
function setMyPlaceFish(arr){const m=store.get('myplace')||{};m[placeKey()]=arr;store.set('myplace',m)}
function surveysHere(){return Object.values(SURVEYS).filter(s=>dist(S.loc.lat,S.loc.lon,s.lat,s.lon)<=s.r)}
function renderFishHere(){
  const el=$('fishHere');if(!el||!S.loc)return;const G=S.gbif||{status:'none'};
  const chip=(k,extra)=>`<button class="chip sm ${S.fish.includes(k)?'on':''}" data-fishinfo="${k}" style="${FISH[k].w.includes(S.water)?'':'opacity:.6'}">${fishArt(k,36)}${FISH[k].n}${extra?` · ${extra}`:''}<span class="info">i</span></button>`;
  const sec=(t,src,body)=>`<div style="margin-top:14px"><div style="font-size:13.5px;font-weight:800">${t}</div><div class="chips" style="margin-top:8px">${body}</div><div class="hint" style="margin-top:6px">${src}</div></div>`;
  let h=`<div class="card"><h3>Ở đây có cá gì? <span class="tag">${esc(S.loc.name)}</span></h3>`;
  // 1. của bạn
  const mineAll=myPlaceFish();
  h+=mineAll.length?sec('🎣 Bạn đánh dấu','Danh sách bạn tự đánh dấu cho điểm này – ưu tiên cao nhất.',mineAll.map(k=>chip(k,'')).join('')):'';
  h+=`<button class="btn ghost sm" data-editplace="1" style="margin-top:10px">✏️ ${mineAll.length?'Sửa':'Đánh dấu'} loài bạn câu được ở đây</button>`;
  // 2. khảo sát VN
  for(const s of surveysHere())h+=sec(`🔬 Khảo sát khoa học – ${esc(s.n)}`,`Nguồn: <a href="${s.url}" target="_blank" rel="noopener">${esc(s.src)}</a>`,s.sp.filter(k=>FISH[k]).map(k=>chip(k)).join(''));
  // 3. GBIF / OBIS
  if(G.status==='loading')h+=`<div class="hint" style="margin-top:14px">Đang tra GBIF/OBIS…</div>`;
  else if(G.status==='ok'){const all=Object.entries(G.matched).sort((a,b)=>b[1]-a[1]);const m=all.filter(([k])=>FISH[k].w.includes(S.water)),off=all.filter(([k])=>!FISH[k].w.includes(S.water));const km=Math.round(G.bx.d*2*111);
    h+=sec('🌐 Ghi nhận trong cơ sở dữ liệu quốc tế',`Nguồn: <a href="${G.url}" target="_blank" rel="noopener">GBIF.org</a>${G.obis?` + <a href="https://obis.org" target="_blank" rel="noopener">OBIS</a> (${G.obis} loài biển)`:''} – ${G.total.toLocaleString('vi-VN')} bản ghi cá, ${G.datasets} bộ dữ liệu${G.yr[1]?`, ${G.yr[0]}–${G.yr[1]}`:''}, khung ~${km}×${km} km quanh điểm, chỉ hiện loài ${WATERS[S.water].name.toLowerCase()}.${off.length?` Ẩn ${off.length} loài khác vùng nước.`:''} Dữ liệu khảo sát/mẫu bảo tàng, thường thưa ở Việt Nam – chỉ cho biết loài <i>từng</i> được ghi nhận.`,
      m.length?m.map(([k,n])=>chip(k,n)).join(''):`<span class="hint" style="margin:0">${G.total?'Không có bản ghi khớp loài câu phổ biến của vùng nước này.':'Chưa có bản ghi nào quanh điểm này – dữ liệu quốc tế rất thưa ở đây, xem nguồn khảo sát Việt Nam hoặc tự đánh dấu.'}</span>`);
    if(G.others.length)h+=`<details style="margin-top:8px"><summary style="font-size:12.5px;color:var(--mute);cursor:pointer">Loài khác được ghi nhận (${G.others.length})</summary><div style="font-size:12.5px;color:#C9D1E4;margin-top:6px;line-height:1.7">${G.others.map(o=>`<i>${esc(o.n)}</i> <span style="color:var(--mute)">· ${o.c}</span>`).join('<br>')}</div></details>`}
  else if(G.status==='err')h+=`<div class="hint" style="margin-top:14px">Không kết nối được GBIF/OBIS.</div>`;
  // 4. điểm câu
  const sp=nearestSpot(S.loc.lat,S.loc.lon);
  if(sp&&sp.d<5)h+=sec(`📍 Điểm câu "${esc(sp.s[0])}"`,'Nguồn: Con Nước tổng hợp từ kinh nghiệm câu phổ biến – chưa kiểm chứng, độ tin cậy thấp nhất.',sp.s[5].map(k=>chip(k)).join(''));
  el.innerHTML=h+'</div>';
}
function openPlaceEditor(){
  const cur=new Set(myPlaceFish());const ks=Object.keys(FISH).filter(k=>FISH[k].w.includes(S.water)).sort((a,b)=>FISH[a].n.localeCompare(FISH[b].n,'vi'));
  $('detTitle').textContent='Loài bạn câu được ở đây';
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${esc(S.loc.name)} · chọn các loài bạn thực sự câu được. App sẽ ưu tiên danh sách này khi hiện "Ở đây có cá gì?". Chỉ lưu trên máy bạn.</div><div class="chips" style="margin-top:12px" id="peChips">${ks.map(k=>`<button class="chip ${cur.has(k)?'on':''}" data-pe="${k}">${FISH[k].n}</button>`).join('')}</div><button class="btn" data-pesave="1">Lưu</button>`;
  $('detSheet').classList.remove('hidden');
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-editplace]')){openPlaceEditor();return}
  const p=e.target.closest('[data-pe]');if(p){p.classList.toggle('on');return}
  if(e.target.closest('[data-pesave]')){setMyPlaceFish([...document.querySelectorAll('#peChips .chip.on')].map(b=>b.dataset.pe));$('detSheet').classList.add('hidden');renderFishHere();toast('Đã lưu loài cho điểm này')}
});

// ================= THÔNG TIN ĐẦY ĐỦ 1 LOÀI =================
function openFishInfo(k){
  const F=FISH[k],B=BEHAV[k];if(!F)return;
  const spots=SPOTS.map((s,i)=>[s,i]).filter(([s])=>s[5].includes(k));
  const sec=(t,h)=>`<div class="card guide" style="margin-top:10px"><h4>${t}</h4>${h}</div>`;
  const p=(a,b)=>`<p><span class="k">${a}:</span> ${b}</p>`;
  let today='';
  if(S.loc&&F.w.includes(S.water)){const now=Date.now(),d0=dayStart(now);const vals=[];for(let h=0;h<24;h++)vals.push(evalFish(k,d0+h*H+30*MIN).p);
    const e=evalFish(k,now);const bw=bestWindows(vals,d0,now)[0];const [lb,col]=label(e.p);
    const days=[];for(let i=0;i<7;i++){const dd=d0+i*DAY;const v=[];for(let h=0;h<24;h++)v.push(evalFish(k,dd+h*H+30*MIN).p);v.sort((a,b)=>b-a);days.push([dd,Math.round((v[0]+v[1]+v[2]+v[3])/4)])}
    today=sec(`📈 Dự báo tại ${esc(S.loc.name)}`,p('Bây giờ',`<b style="color:${col}">${e.p}% · ${lb}</b>`)+p('Tầng nước lúc này',`${LAYIC[e.layer.i]} ${e.layer.name}: ${esc(e.layer.range)} – ${esc(e.layer.why)}`)+p('Giờ đẹp nhất hôm nay',bw?`${pad(bw.b)}:00–${pad(bw.e%24)}:00 · ${bw.avg}%`:'đã qua')+
      `<div class="days" style="margin-top:8px">${days.map(([dd,v],i)=>`<div class="day"><div>${i?WD[new Date(dd).getDay()]:'Nay'}</div><b style="color:${label(v)[1]}">${v}%</b><small>${fmtDate(dd)}</small></div>`).join('')}</div>`+
      `<div style="margin-top:8px;font-size:13px">${e.R.slice().sort((a,b)=>Math.abs(b[0])-Math.abs(a[0])).slice(0,5).map(r=>`<div><span style="color:${r[0]>0?'#4FE3C1':'#FF8A65'}">${r[0]>0?'▲ +':'▼ '}${r[0]}</span> ${esc(r[1])}</div>`).join('')}</div>`)}
  else if(S.loc)today=sec('📈 Dự báo',`<p style="color:var(--mute)">Loài này sống ở ${F.w.map(w=>WATERS[w].name.toLowerCase()).join(', ')} – khác vùng nước bạn đang chọn (${WATERS[S.water].name.toLowerCase()}).</p>`);
  const t={dd:'Bình minh & hoàng hôn',night:'Ban đêm',day:'Ban ngày',all:'Cả ngày đêm'}[F.t];
  $('detTitle').textContent=F.n;
  const sc=SCI[k];const gn=S.gbif&&S.gbif.status==='ok'?S.gbif.matched[k]||0:null;
  $('detBody').innerHTML=`<div style="margin-top:10px">${fishArt(k,300).replace('class="pimg"','class="pimg big"')}${photoCredit(k)}</div>${sc?`<div style="margin-top:8px;font-size:13px;color:var(--mute)"><i>${esc(sc[0])}</i> · ${sciLinks(k)}</div>`:''}${gn!=null?`<div class="tip sun" style="font-size:12.5px">${gn?`📍 ${gn} bản ghi GBIF quanh ${esc(S.loc.name)}`:`Chưa có bản ghi GBIF quanh ${esc(S.loc.name)}`} · <a href="${S.gbif.url}" target="_blank" rel="noopener">xem trên GBIF</a></div>`:''}<div class="sel" style="margin-top:6px">${F.w.map(w=>`<span>${WATERS[w].ic} ${WATERS[w].name}</span>`).join('')}<span>📏 ${esc(F.size)}</span><span>🕐 ${t}</span><span>🌡️ ${F.temp[0]}–${F.temp[1]}°C</span></div>
  ${sec('🍽️ Tập tính ăn',`<p>${esc(B.feed)}</p>`+p('Thức ăn tự nhiên',esc(B.diet))+p('Kiểu kiếm ăn',B.prey?'Săn mồi chủ động (cá dữ) – mồi sống, mồi giả hiệu quả':'Ăn tạp / ăn lọc / ăn thực vật – mồi tự nhiên, thính, cám hiệu quả')+p('Mùa',esc(F.season)))}
  ${sec('🎣 Kiểu ăn mồi & tín hiệu cắn câu',biteHTML(k))}
  ${sec('🌦️ Phản ứng với môi trường',behavLines(k).filter(([a])=>!/Thức ăn|Tầng nước|Nhiệt độ/.test(a)).map(([a,b])=>p(a,esc(b))).join('')+p('Nhiệt độ nước ưa thích',`${F.temp[0]}–${F.temp[1]} °C · dưới ${F.temp[0]}°C cá chậm chạp, trên ${F.temp[1]}°C cá xuống sâu tìm nước mát`))}
  ${sec('🌊 Tầng nước',B.d.map((d,i)=>p(`${LAYIC[i]} ${LAYER[i]}${i===B.L?' (thường ở)':''}`,esc(d))).join('')+`<p style="color:var(--mute)">${B.up?'Lên tầng nông hơn khi trời tối, chạng vạng hoặc âm u. ':''}Xuống sâu hơn khi nắng gắt, nước quá nóng/lạnh hoặc áp suất tăng.</p>`)}
  ${sec('🪝 Mồi & cách câu',p('Mồi',esc(F.bait))+F.m.map(m=>`<p><span class="k">${METHODS[m].n}${S.methods.includes(m)?' ✅':''}:</span> ${esc(METHODS[m].how)}<br><span style="color:var(--mute)">Đồ nghề: ${esc(METHODS[m].gear)}</span></p>`).join('')+p('Vị trí',esc(F.where))+(F.tide?p('Con nước',esc(F.tide)):''))}
  ${today}
  ${sec(`📍 Điểm câu tiêu biểu (${spots.length})`,spots.length?`<div class="chips" style="margin-top:4px">${spots.map(([s,i])=>`<button class="chip sm" data-spot="${i}">${esc(s[0])}</button>`).join('')}</div>`:'<p style="color:var(--mute)">Chưa có trong danh sách điểm câu – thường gặp ở các vùng nước phù hợp kể trên.</p>')}
    <div class="hint">Nguồn: tập tính, mồi, cách câu do Con Nước tổng hợp từ kinh nghiệm câu phổ biến ở Việt Nam. Tên khoa học, phân bố, sinh học: ${sciLinks(k)||'—'}.</div>
  ${F.w.includes(S.water)?`<button class="btn ${S.fish.includes(k)?'ghost':''}" data-togglefish="${k}">${S.fish.includes(k)?'Bỏ khỏi danh sách theo dõi':'＋ Theo dõi dự báo loài này'}</button>`:''}`;
  $('detSheet').classList.remove('hidden');$('detSheet').querySelector('.in').scrollTop=0;
}
document.addEventListener('click',e=>{const x=e.target.closest('[data-togglefish]');if(!x)return;const k=x.dataset.togglefish;S.fish=S.fish.includes(k)?S.fish.filter(y=>y!==k):[...S.fish,k];saveSel();renderSetup();openFishInfo(k);if(S.tab==='dash'&&S.loc)renderDash()});


document.addEventListener('click',e=>{if(e.target.closest('[data-gosetup]')){e.preventDefault();show('setup')}});


//@@MODULE calib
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


//@@MODULE photos
// ================= ẢNH THẬT =================
// Nguồn chính: FPHOTO (src/fishphotos.js, sinh bằng tools/photo_build.js) – ảnh iNaturalist giấy phép Creative Commons, link ảnh tĩnh,
// không phải gọi API lúc chạy (Wikimedia hay trả 429 và từ chối ảnh thu nhỏ khác kích thước chuẩn).
// Dự phòng: Wikipedia (tiếng Anh) theo PHOTO_Q – thử lần lượt.
const PHOTO_Q={
  bangchai:['Halichoeres','Wrasse'],sonda:['Sargocentron','Squirrelfish'],lich:['Gymnothorax','Moray_eel'],moi:['Synodus_variegatus','Lizardfish'],chimdoi:['Platax_teira','Platax'],
  loc:['Channa_striata'],bong:['Channa_micropeltes'],rophi:['Nile_tilapia'],chep:['Common_carp'],tram:['Grass_carp'],me:['Silver_carp','Bighead_carp'],
  thatlat:['Notopterus_notopterus','Chitala_ornata'],tre:['Clarias_batrachus','Clarias_macrocephalus'],rodong:['Climbing_perch','Anabas_testudineus'],diec:['Carassius_auratus','Crucian_carp'],
  lang:['Hemibagrus_nemurus','Hemibagrus_wyckioides','Mystus_wolffii'],chien:['Bagarius_yarrelli','Bagarius_bagarius'],tra:['Iridescent_shark','Pangasius_bocourti'],bongtuong:['Marble_goby','Oxyeleotris_marmorata'],
  tramden:['Black_carp'],troi:['Cirrhinus_cirrhosus','Labeo_rohita'],chay:['Squaliobarbus_curriculus'],muong:['Hemiculter_leucisculus'],ngao:['Chanodichthys_erythropterus','Culter_alburnus'],
  sacran:['Snakeskin_gourami'],tren:['Ompok_bimaculatus','Kryptopterus_bicirrhis'],leo:['Wallago_attu'],linh:['Henicorhynchus_siamensis','Henicorhynchus'],he:['Tinfoil_barb','Barbonymus_schwanenfeldii'],
  mevinh:['Barbonymus_gonionotus','Silver_barb'],chach:['Mastacembelus_armatus','Macrognathus_siamensis'],luon:['Asian_swamp_eel','Monopterus_albus'],dieuhong:['Red_tilapia','Oreochromis_mossambicus'],
  chimtrang:['Piaractus_brachypomus'],nganh:['Cranoglanis_bouderius','Cranoglanis'],bongcat:['Glossogobius_giuris','Glossogobius_aureus'],taituong:['Giant_gourami'],hoivan:['Rainbow_trout'],
  tomcang:['Macrobrachium_rosenbergii'],chinh:['Anguilla_marmorata','Anguilla_bicolor'],
  chem:['Barramundi'],doi:['Flathead_grey_mullet','Mugil_cephalus'],dia:['Siganus_guttatus','Siganus_fuscescens'],keo:['Pseudapocryptes_elongatus','Pseudapocryptes'],
  hong_lo:['Mangrove_red_snapper','Lutjanus_argentimaculatus'],cang:['Terapon_jarbua'],du:['Johnius_belangerii','Nibea_albiflora'],mangsua:['Milkfish'],nau:['Spotted_scat'],
  dua:['Pangasius_krempfi','Pangasius_polyuranodon'],ngat:['Plotosus_canius','Plotosus_lineatus'],uc:['Arius_maculatus','Arius_arius'],chet:['Eleutheronema_tetradactylum','Fourfinger_threadfin'],
  liet:['Leiognathus_equula','Leiognathus_equulus'],mom:['Gerres_filamentosus','Gerres_oyena'],trap:['Acanthopagrus_latus','Acanthopagrus_berda'],
  mu:['Orange-spotted_grouper','Epinephelus_coioides'],hong:['Lutjanus_erythropterus','Lutjanus_malabaricus'],thu:['Narrow-barred_Spanish_mackerel'],ngu:['Mackerel_tuna','Euthynnus_affinis'],
  be:['Giant_trevally'],nhong:['Great_barracuda','Sphyraena_obtusata'],song:['Decapterus_macrosoma','Decapterus_maruadsi','Selar_crumenophthalmus'],muc:['Uroteuthis_duvaucelii','Loliginidae'],
  bop:['Cobia'],cam:['Greater_amberjack'],thungang:['Wahoo'],co:['Indo-Pacific_sailfish','Sailfish'],nucheo:['Mahi-mahi'],khe:['Golden_trevally'],he_bien:['Lethrinus_nebulosus','Spangled_emperor'],
  phen:['Upeneus_sulphureus','Parupeneus_indicus'],dong:['Nemipterus_japonicus','Nemipterus_virgatus'],trac:['Priacanthus_macracanthus','Priacanthus_tayenus'],bo:['Abalistes_stellatus','Balistidae'],
  chim:['Silver_pomfret','Pampus_argenteus'],ho:['Largehead_hairtail'],kem:['Plectorhinchus_lineatus','Plectorhinchus_gibbosus'],mo:['Scarus_ghobban','Blue-barred_parrotfish'],
  chivang:['Yellowstripe_scad','Selaroides_leptolepis'],sao:['Pomadasys_argenteus','Pomadasys_kaakan'],mucla:['Bigfin_reef_squid'],mucong:['Uroteuthis_duvaucelii','Uroteuthis_chinensis']
};
const PH={mem:{},pending:{}};
const strip=h=>{try{return(new DOMParser().parseFromString(h||'','text/html').body.textContent||'').trim().replace(/\s+/g,' ')}catch(e){return''}};
// Wikimedia giới hạn tần suất (429): gọi tối đa 3 yêu cầu cùng lúc, thử lại 2 lần khi 429/5xx.
try{localStorage.removeItem('connuoc_photos');localStorage.removeItem('connuoc_photos2')}catch(e){} // bản cũ có thể nhớ link ảnh 800px bị Wikimedia từ chối // bộ nhớ ảnh cũ (bản lỗi ?utm_ nhớ nhầm "không có ảnh")
const PQ={n:0,q:[]};
function pslot(fn){return new Promise((res,rej)=>{const go=()=>{PQ.n++;fn().then(res,rej).finally(()=>{PQ.n--;const nx=PQ.q.shift();if(nx)nx()})};PQ.n<3?go():PQ.q.push(go)})}
const pwait=ms=>new Promise(r=>setTimeout(r,ms));
async function wfetch(u){for(let i=0;;i++){const r=await pslot(()=>fetch(u));if((r.status===429||r.status>=500)&&i<2){await pwait(1500*(i+1)*(i+1));continue}return r}}
// Tên file Commons từ URL ảnh (bỏ ?utm_… và tiền tố 330px-), nhận cả upload. lẫn thumb.wikimedia.org
function commonsFile(src){try{const u=new URL(src);if(!/^(upload|thumb)\.wikimedia\.org$/.test(u.hostname)||!u.pathname.startsWith('/wikipedia/commons/'))return null;return decodeURIComponent(u.pathname.split('/').pop()).replace(/^\d+px-/,'')}catch(e){return null}}
async function loadPhoto(k){
  if(PH.mem[k]!==undefined)return PH.mem[k];
  const fp=typeof FPHOTO!=='undefined'&&FPHOTO[k];
  if(fp){const lic=fp[2]==='cc0'?'CC0':'CC '+fp[2].slice(3).toUpperCase();
    return PH.mem[k]={thumb:fp[0],page:'https://www.inaturalist.org/taxa/'+fp[3],artist:fp[1],license:lic,lurl:fp[2]==='cc0'?'https://creativecommons.org/publicdomain/zero/1.0/':`https://creativecommons.org/licenses/${fp[2].replace(/^cc-/,'')}/4.0/`,src:'iNaturalist'}}
  if(PH.pending[k])return PH.pending[k];
  const c=(store.get('photos3')||{})[k];if(c&&Date.now()-c.at<(c.v?30:7)*DAY){PH.mem[k]=c.v;return c.v}
  PH.pending[k]=(async()=>{let v=null,transient=false;
    for(const t of (PHOTO_Q[k]||[])){
      try{const r=await wfetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(t)}`);if(!r.ok){if(r.status!==404)transient=true;continue}const j=await r.json();
        const src=(j.originalimage&&j.originalimage.source)||(j.thumbnail&&j.thumbnail.source)||'';
        const file=commonsFile(src);if(!file)continue; // chỉ ảnh trên Commons (giấy phép tự do)
        const qr=await wfetch(`https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=800&titles=${encodeURIComponent('File:'+file)}`);if(!qr.ok){transient=true;continue}
        const q=await qr.json();const pg=Object.values(q.query.pages)[0];const ii=pg.imageinfo&&pg.imageinfo[0];if(!ii)continue;const m=ii.extmetadata||{};
        const lic=(m.LicenseShortName&&m.LicenseShortName.value)||'';if(!/CC|Public domain|PD|GFDL|^Attribution$/i.test(lic))continue; // Attribution = tự do, chỉ cần ghi tên tác giả
        v={thumb:(j.thumbnail&&j.thumbnail.source)||src,src:'Wikimedia Commons',page:ii.descriptionurl,artist:strip(m.Artist&&m.Artist.value)||'Không rõ',license:lic,lurl:m.LicenseUrl&&m.LicenseUrl.value||'',wiki:'https://en.wikipedia.org/wiki/'+t};break;
      }catch(e){transient=true}
    }
    delete PH.pending[k];
    // Lỗi mạng/429 thì không nhớ "không có ảnh" – lần sau thử lại.
    if(v||!transient){PH.mem[k]=v;const all=store.get('photos3')||{};all[k]={at:Date.now(),v};store.set('photos3',all)}
    return v})();
  return PH.pending[k];
}
function fishArt(k,w=120){return`<span class="pimg" data-pimg="${k}" style="width:${w}px;height:${Math.round(w*0.62)}px"></span>`}
function photoCredit(k){return`<div class="pcredit" data-pcredit="${k}"></div>`}
async function hydratePhotos(root){
  for(const el of (root||document).querySelectorAll('.pimg:not([data-done])')){el.dataset.done='1';const k=el.dataset.pimg;
    loadPhoto(k).then(v=>{if(v){el.innerHTML=`<img src="${v.thumb}" alt="Ảnh ${esc(FISH[k]?FISH[k].n:'')}" loading="lazy" referrerpolicy="no-referrer">`;el.classList.add('ok');el.firstChild.onerror=()=>{el.classList.remove('ok');el.innerHTML='<span class="pfb">🐟</span>'}}else if(el.parentElement&&el.parentElement.classList.contains('ph'))el.outerHTML='🐟';else el.remove()})}
  for(const el of (root||document).querySelectorAll('.pcredit:not([data-done])')){el.dataset.done='1';const k=el.dataset.pcredit;
    loadPhoto(k).then(v=>{el.innerHTML=v?`Ảnh: ${esc(v.artist)} · <a href="${v.lurl||v.page}" target="_blank" rel="noopener">${esc(v.license)}</a> · <a href="${v.page}" target="_blank" rel="noopener">${v.src||'Wikimedia Commons'}</a>`:''})}
}
(function(){let q=false;const run=()=>{q=false;hydratePhotos(document)};new MutationObserver(()=>{if(!q){q=true;requestAnimationFrame(run)}}).observe(document.documentElement,{childList:true,subtree:true})})();


//@@MODULE where
// ================= "Ở ĐÂY CÓ CÁ GÌ?" – KẾT HỢP NHIỀU BẰNG CHỨNG =================
const HABS={
  hocau:{n:'Hồ câu dịch vụ',ic:'🎣',w:'ngot',d:'Cá do chủ hồ thả – loài phụ thuộc hồ, hỏi chủ hồ là chính xác nhất.'},
  ao:{n:'Ao, ruộng, mương',ic:'🌾',w:'ngot'},kenh:{n:'Kênh rạch, sông nhỏ',ic:'〰️',w:'ngot'},song:{n:'Sông lớn',ic:'🏞️',w:'ngot'},
  hochua:{n:'Hồ chứa, hồ lớn',ic:'💧',w:'ngot'},suoi:{n:'Suối, sông miền núi',ic:'⛰️',w:'ngot'},
  rnm:{n:'Rừng ngập mặn, kênh lợ',ic:'🌿',w:'lo'},cuasong:{n:'Cửa sông, đầm phá, cầu cảng',ic:'⚓',w:'lo'},
  baicat:{n:'Bãi biển cát',ic:'🏖️',w:'man'},ghenh:{n:'Ghềnh đá, kè đá biển',ic:'🪨',w:'man'},dao:{n:'Đảo, rạn (đi ghe)',ic:'🏝️',w:'man'},xakhoi:{n:'Xa bờ',ic:'🌊',w:'man'}
};
const HAB={bexuoc:'cuasong ghenh dao',thoiloi:'rnm',trich:'cuasong dao',bacma:'dao xakhoi',thonbon:'cuasong baicat',
  coc:'song kenh hochua',hoangde:'hocau hochua',danh:'song kenh hochua',laukinh:'kenh song ao',muonghoa:'suoi',mangsong:'song hochua',ngua:'song suoi hochua',romo:'suoi song hochua hocau',chaydat:'suoi song hochua',chot:'song kenh hochua cuasong',hosiam:'hocau',longtong:'kenh ao song',mehoi:'song kenh hochua',ven:'song hochua',caho:'song kenh',son:'kenh ao rnm',hongvi:'hocau',heo:'suoi song',nguaxam:'suoi song hochua',tam:'hocau',duc:'baicat cuasong',robien:'cuasong rnm dao',maoech:'cuasong rnm ghenh',nhoi:'cuasong ghenh dao baicat',map:'xakhoi dao cuasong',duoi:'baicat cuasong dao',chai:'cuasong rnm baicat',mangro:'rnm cuasong kenh',noc:'cuasong rnm ghenh kenh',lac:'dao cuasong xakhoi',chimvang:'baicat ghenh dao',
  bangchai:'dao ghenh',sonda:'dao ghenh',lich:'ghenh dao',moi:'baicat dao cuasong',chimdoi:'dao ghenh cuasong',loc:'ao kenh song hochua hocau',bong:'hochua song kenh',rophi:'ao kenh song hochua hocau cuasong',chep:'ao song hochua hocau',tram:'ao hochua hocau song',me:'hochua ao hocau song',
  thatlat:'kenh song hochua ao',tre:'ao kenh hocau song',rodong:'ao kenh',diec:'ao hochua song',lang:'song hochua hocau',chien:'song suoi hochua',tra:'song hocau kenh',bongtuong:'song kenh hochua hocau',
  tramden:'hochua song hocau',troi:'ao hochua song hocau',chay:'song suoi hochua',muong:'hochua song',ngao:'hochua song',sacran:'ao kenh',tren:'song kenh hochua',leo:'song hochua',linh:'song kenh',
  he:'song kenh hochua hocau',mevinh:'kenh song ao hochua hocau',chach:'song suoi kenh hochua',luon:'ao kenh',dieuhong:'hocau ao song',chimtrang:'hocau ao',nganh:'song suoi',bongcat:'song cuasong kenh',
  taituong:'ao hocau kenh',hoivan:'hocau suoi',tomcang:'song kenh cuasong hocau',chinh:'song suoi cuasong',
  chem:'cuasong rnm ghenh baicat',doi:'cuasong rnm baicat',dia:'ghenh cuasong dao',keo:'rnm cuasong',hong_lo:'rnm cuasong ghenh',cang:'cuasong baicat rnm',du:'cuasong baicat',mangsua:'cuasong rnm',
  nau:'cuasong rnm ghenh',dua:'cuasong song',ngat:'rnm cuasong',uc:'cuasong rnm baicat',chet:'cuasong baicat',liet:'cuasong baicat',mom:'cuasong baicat',trap:'cuasong ghenh',
  mu:'ghenh dao',hong:'dao',thu:'dao xakhoi',ngu:'xakhoi dao',be:'ghenh dao',nhong:'dao ghenh',song:'dao ghenh cuasong',muc:'dao ghenh xakhoi',bop:'dao xakhoi',cam:'dao xakhoi',thungang:'xakhoi',co:'xakhoi',
  nucheo:'xakhoi',khe:'ghenh dao baicat',he_bien:'dao ghenh',phen:'baicat dao',dong:'dao xakhoi',trac:'dao',bo:'dao ghenh',chim:'xakhoi dao',ho:'dao cuasong xakhoi',kem:'dao ghenh',mo:'dao ghenh',
  chivang:'dao cuasong',sao:'ghenh cuasong baicat',mucla:'ghenh dao',mucong:'xakhoi dao'};
const STOCKED=['chimtrang','rophi','dieuhong','tra','chep','tram','me','lang','taituong','tre','loc','troi','mevinh','he','bongtuong','tramden','diec','hoivan','hoangde','hongvi','hosiam','tam'];
const REGION={mangsong:'N',romo:'N',chaydat:'N',ven:'N',coc:'S',danh:'S',hosiam:'S',caho:'S',mehoi:'S',tramden:'N',chay:'N',muong:'N',ngao:'N',chien:'N',diec:'N',linh:'S',he:'S',sacran:'S',tren:'S',leo:'S',bong:'S',dua:'S',keo:'S',tra:'S',bongtuong:'S',thatlat:'S',taituong:'S'};
const GENUS_ALIAS={tra:['Helicophagus'],sacran:['Trichopodus','Trichogaster','Trichopsis'],be:['Alectis'],thatlat:['Chitala'],bangchai:['Halichoeres','Cheilinus','Thalassoma','Coris','Bodianus','Choerodon','Stethojulis','Anampses','Hemigymnus','Oxycheilinus'],sonda:['Sargocentron','Myripristis','Neoniphon'],doi:['Mugil','Planiliza','Chelon','Crenimugil','Osteomugil','Moolgarda','Liza'],du:['Johnius','Nibea','Otolithes','Pennahia','Umbrina','Protonibea','Dendrophysa','Larimichthys'],
  uc:['Arius','Netuma','Osteogeneiosus','Plicofollis','Cephalocassis','Hexanematichthys','Hemipimelodus','Cryptarius'],chet:['Eleutheronema','Polynemus','Polydactylus'],liet:['Leiognathus','Secutor','Equulites','Photopectoralis','Nuchequula','Gazza','Karalla','Eubleekeria'],
  muc:['Uroteuthis','Loligo','Sepia','Sepioteuthis','Photololigo'],co:['Istiophorus','Makaira','Istiompax'],phen:['Upeneus','Parupeneus','Mulloidichthys'],bo:['Abalistes','Sufflamen','Balistapus','Balistoides','Monacanthus','Aluterus','Stephanolepis'],
  mo:['Scarus','Chlorurus','Leptoscarus'],ngu:['Thunnus','Euthynnus','Auxis','Katsuwonus'],hong:['Lutjanus','Pristipomoides'],mu:['Epinephelus','Cephalopholis','Plectropomus','Aethaloperca'],song:['Decapterus','Selar','Trachurus','Atule','Megalaspis'],
  cang:['Terapon','Pelates'],mom:['Gerres'],nhong:['Sphyraena'],trap:['Acanthopagrus'],sao:['Pomadasys'],kem:['Plectorhinchus'],dia:['Siganus'],tre:['Clarias'],lang:['Hemibagrus','Mystus'],
  tren:['Ompok','Kryptopterus','Belodontichthys'],chach:['Mastacembelus','Macrognathus'],me:['Hypophthalmichthys','Aristichthys'],troi:['Cirrhinus','Labeo','Morulius','Prochilodus','Catla'],ngao:['Culter','Chanodichthys','Cultrichthys'],linh:['Henicorhynchus','Labiobarbus'],
  bongcat:['Glossogobius','Butis','Eleotris'],chinh:['Anguilla'],cam:['Seriola','Elagatis'],khe:['Gnathanodon','Carangoides','Uraspis'],he_bien:['Lethrinus'],dong:['Nemipterus','Scolopsis'],trac:['Priacanthus'],chim:['Pampus'],ho:['Trichiurus'],chien:['Bagarius'],nganh:['Cranoglanis']};
function speciesFor(name){if(!name)return null;const g=name.split(' ')[0];
  for(const k in SCI){if(SCI[k][2].includes(name))return k}
  for(const k in GENUS_ALIAS)if(GENUS_ALIAS[k].includes(g))return k;
  for(const k in SCI){const s=SCI[k];if(s[1]==='genus'&&s[2].includes(g))return k}
  return null}

// ---- Overpass (OpenStreetMap): nhiều máy chủ công cộng, tự chuyển khi lỗi / quá giờ; nhớ máy chủ chạy được gần nhất ----
const OVP_HOSTS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
// race=true: hỏi song song 2 máy chủ đầu, lấy kết quả về trước; hỏng cả hai thì thử lần lượt các máy chủ còn lại.
// OVP_DIAG: lỗi từng máy chủ của lần gọi gần nhất (hiện cho người dùng để biết vì sao không tải được)
let OVP_DIAG=[];
async function ovpOne(h,q,ms){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(h,{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:c.signal});
    if(!r.ok)throw new Error(r.status===429?'quá tải (429)':r.status===504?'quá giờ (504)':'HTTP '+r.status);
    const j=await r.json();if(j.remark&&/runtime error|timed out|out of memory/i.test(j.remark)&&!(j.elements||[]).length)throw new Error('máy chủ báo quá giờ');store.set('ovp_ok',h);return j}
  catch(e){throw new Error(new URL(h).host+': '+(e.name==='AbortError'?'hết '+Math.round(ms/1000)+' s':e.message||'lỗi mạng'))}finally{clearTimeout(t)}}
async function overpass(q,ms=12000,race=false){let order=[...OVP_HOSTS];const ok=store.get('ovp_ok');if(ok&&order.includes(ok))order=[ok,...order.filter(h=>h!==ok)];OVP_DIAG=[];
  if(race){try{return await Promise.any(order.slice(0,2).map(h=>ovpOne(h,q,ms)))}catch(e){(e.errors||[e]).forEach(x=>OVP_DIAG.push(x.message))}order=order.slice(2)}
  for(const h of order){try{return await ovpOne(h,q,ms)}catch(e){OVP_DIAG.push(e.message)}}
  throw new Error(OVP_DIAG.join(' · ')||'Overpass')}
// ---- Nhận diện môi trường bằng OpenStreetMap (Overpass) ----
async function fetchHabitat(){
  const L=S.loc;if(!L)return;const key=L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const c=(store.get('osmhab')||{})[key];if(c){S.osm=c;renderFishHere();return}
  S.osm={status:'loading'};
  const q=`[out:json][timeout:20];(nwr(around:600,${L.lat},${L.lon})["leisure"="fishing"];nwr(around:500,${L.lat},${L.lon})["name"~"[Hh]ồ câu|[Cc]âu cá|[Cc]âu [Cc]á"];nwr(around:400,${L.lat},${L.lon})["natural"="water"];nwr(around:400,${L.lat},${L.lon})["waterway"~"^(river|canal|stream|ditch|drain)$"];nwr(around:600,${L.lat},${L.lon})["landuse"="aquaculture"];nwr(around:1500,${L.lat},${L.lon})["wetland"="mangrove"];nwr(around:1500,${L.lat},${L.lon})["natural"~"^(beach|bare_rock|cliff)$"];way(around:4000,${L.lat},${L.lon})["natural"="coastline"];);out tags center 80;`;
  try{const j=await overpass(q);
    const els=j.elements||[];const has=f=>els.find(e=>f(e.tags||{}));let hab=null,why='',name='';
    const fishing=has(t=>t.leisure==='fishing'||/hồ câu|câu cá/i.test(t.name||''));
    const mangrove=has(t=>t.wetland==='mangrove');const coast=has(t=>t.natural==='coastline');
    const beach=has(t=>t.natural==='beach'),rock=has(t=>t.natural==='bare_rock'||t.natural==='cliff');
    const river=has(t=>t.waterway==='river'||t.water==='river'),canal=has(t=>/canal|ditch|drain|stream/.test(t.waterway||'')||t.water==='canal');
    const lake=has(t=>t.water==='reservoir'||t.water==='lake'||t.landuse==='reservoir'),pond=has(t=>t.water==='pond'||t.water==='fishpond'||t.landuse==='aquaculture');
    if(fishing){hab='hocau';name=fishing.tags.name||'';why=`OSM ghi nhận điểm câu cá${name?` "${name}"`:''} trong 600 m`}
    else if(mangrove){hab=coast?'rnm':'rnm';why='Có rừng ngập mặn trong 1,5 km'}
    else if(coast&&rock){hab='ghenh';why='Bờ biển có ghềnh đá/vách đá gần đây'}
    else if(coast&&river){hab='cuasong';why='Gần bờ biển và có sông chảy ra'}
    else if(coast){hab=beach?'baicat':'baicat';why='Cách bờ biển dưới 4 km'}
    else if(lake){hab='hochua';name=lake.tags.name||'';why=`Hồ${name?` "${name}"`:''} trong 400 m`}
    else if(river){hab='song';name=river.tags.name||'';why=`Sông${name?` "${name}"`:''} trong 400 m`}
    else if(pond){hab='ao';why='Ao/hồ nhỏ/khu nuôi thuỷ sản trong 400–600 m'}
    else if(canal){hab='kenh';name=canal.tags.name||'';why=`Kênh rạch${name?` "${name}"`:''} trong 400 m`}
    S.osm={status:'ok',hab,why,name};const all=store.get('osmhab')||{};all[key]=S.osm;store.set('osmhab',all);
  }catch(e){S.osm={status:'err'}}
  renderFishHere();
}
function habKey(){return 'hab:'+placeKey()}
function effWater(){return S.coastal===false?'ngot':S.water}
function currentHab(){const u=(store.get('habpick')||{})[habKey()];if(u)return{hab:u,src:'user'};if(S.osm&&S.osm.hab&&!(S.coastal===false&&HABS[S.osm.hab].w!=='ngot'))return{hab:S.osm.hab,src:'osm'};return{hab:null,src:null}}

// ---- iNaturalist: ảnh cộng đồng gần đây ----
async function fetchINat(){
  const L=S.loc;if(!L)return;const key=S.water+'|'+L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const c=(store.get('inat')||{})[key];if(c&&Date.now()-c.at<3*DAY){S.inat=c;renderFishHere();return}
  S.inat={status:'loading'};
  try{const go=async rad=>{const u=`https://api.inaturalist.org/v1/observations/species_counts?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii${S.water!=='ngot'?',Mollusca':''}&verifiable=true&locale=vi&per_page=200`;const j=await getJSON(u,15000);return j.results||[]};
    let rad=5,res=await go(5);if(res.length<5){rad=12;res=await go(12)}
    const matched={},others=[];
    for(const r of res){const t=r.taxon||{};const k=speciesFor(t.name);
      if(k){matched[k]=(matched[k]||0)+r.count}
      else if(t.iconic_taxon_name==='Actinopterygii'||/Sepi|Loligin|Teuth/i.test(t.name||''))others.push({n:t.name,v:t.preferred_common_name||'',c:r.count,img:t.default_photo&&t.default_photo.square_url,att:t.default_photo&&t.default_photo.attribution,id:t.id})}
    S.inat={status:'ok',at:Date.now(),rad,matched,others:others.slice(0,12),url:`https://www.inaturalist.org/observations?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii&subview=grid`};
    const all=store.get('inat')||{};all[key]=S.inat;store.set('inat',all);
  }catch(e){S.inat={status:'err'}}
  renderFishHere();
}
(function(){const f=fetchGBIF;fetchGBIF=function(){S.osm=null;S.inat=null;fetchHabitat();fetchINat();return f()}})();

// ---- Chấm điểm & hiển thị ----
function evidence(){
  const ev={};const add=(k,pts,tag,u,last,old)=>{if(!FISH[k])return;const e=ev[k]||(ev[k]={s:0,t:[],last:0,oldY:0});e.s+=pts;e.t.push(tag);if(u)e.u=1;if(last&&last>e.last)e.last=last;if(old&&old>e.oldY)e.oldY=old};
  const yr=s=>{const m=(s.src||'').match(/\((\d{4})\)/);return m?+m[1]:0};
  const H=currentHab().hab;const lat=S.loc.lat;
  myPlaceFish().forEach(k=>add(k,100,'🎣 Bạn đã đánh dấu',1));
  const pond=H==='hocau';// hồ câu: cá do chủ hồ thả – dữ liệu cá tự nhiên quanh đó ít liên quan
  const fr=S.inatFresh&&S.inatFresh.status==='ok'?S.inatFresh.sp:null;
  if(fr)Object.entries(fr).forEach(([k,v])=>add(k,pond?15:60,`📷 ${v.n} ảnh iNaturalist ≤ 6 tháng (${S.inatFresh.rad} km)`,0,v.last));
  else{const sh=typeof snapHere==='function'&&snapHere(S.loc.lat,S.loc.lon);if(sh)Object.entries(sh.p.sp||{}).forEach(([k,v])=>{const t=Date.parse(v.last);if(isFresh(t))add(k,pond?15:50,`📷 ${v.n} ghi nhận ≤ 6 tháng (${sh.p.n}, ảnh chụp ${fmtD(Date.parse(FRESH.snap.updated))})`,0,t)})}
  if(S.inat&&S.inat.status==='ok')Object.entries(S.inat.matched).forEach(([k,n])=>{if(fr&&fr[k])return;add(k,pond?5:20,`📷 ${n} ảnh iNaturalist cũ hơn 6 tháng`,0,0,1)});
  surveysHere().filter(s=>!H||(s.habs||[]).includes(H)).forEach(s=>s.sp.forEach(k=>add(k,40,`🔬 Khảo sát ${s.n}${yr(s)?' ('+yr(s)+')':''}`,0,0,yr(s)||1)));
  if(S.gbif&&S.gbif.status==='ok')Object.entries(S.gbif.matched).forEach(([k,n])=>{const y=(S.gbif.ylast||{})[k];add(k,pond?5:25,`🌐 ${n} bản ghi GBIF/OBIS${y?' (mới nhất '+y+')':''}`,0,0,y||1)});
  if(typeof srcEvidence==='function')srcEvidence(add,pond);
  if(typeof cdEvidence==='function')cdEvidence(add,S.loc.lat,S.loc.lon,5,pond,S.loc.name);
  const sp=nearestSpot(S.loc.lat,S.loc.lon);if(sp&&sp.d<5)(typeof cdOwnSp==='function'?cdOwnSp(sp.s):sp.s[5]).forEach(k=>add(k,15,`📍 Điểm câu ${sp.s[0]} (tổng hợp, không ghi ngày)`,0,0,1));
  if(pond)STOCKED.forEach((k,i)=>add(k,i<4?85:60,'🎣 Thường được thả ở hồ câu dịch vụ'));
  // môi trường: cộng nhẹ cho loài hợp, loại loài không hợp (trừ khi bạn đã câu được)
  for(const k in FISH){const hs=(HAB[k]||'').split(' ');const reg=REGION[k];const regOk=!reg||(reg==='N'?lat>=15.5:lat<16.5);
    const okW=FISH[k].w.includes(effWater());const okH=H?hs.includes(H):okW;
    if(ev[k]&&ev[k].u)continue;
    if(!okH||!okW){delete ev[k];continue}
    if(k==='hoivan'&&H!=='hocau'&&H!=='suoi'){delete ev[k];continue}
    if(!regOk){if(ev[k])ev[k].s-=20;continue}
    if(H&&!ev[k])add(k,8,`${HABS[H].ic} Hợp môi trường ${HABS[H].n.toLowerCase()}`);
    else if(H&&ev[k])ev[k].s+=8;}
  if(typeof fuseEvidence==='function')fuseEvidence(ev);
  for(const k in ev)ev[k].fresh=isFresh(ev[k].last);
  return Object.entries(ev).filter(([,e])=>e.s>0).sort((a,b)=>(b[1].u||0)-(a[1].u||0)||(b[1].fresh-a[1].fresh)||b[1].s-a[1].s);
}
const CONF=e=>e.u?['Chắc chắn','#4FE3C1']:e.fresh&&e.s>=90?['Rất có thể','#7CC8FF']:e.s>=45?(e.fresh?['Có thể','#FFC36B']:['Có thể · dữ liệu cũ','#C9A86B']):e.t.some(t=>!/Hợp môi trường/.test(t))?['Ít bằng chứng','#8C97B2']:['Hợp môi trường','#8C97B2'];
function renderFishHere(){
  const el=$('fishHere');if(!el||!S.loc)return;const {hab:H,src}=currentHab();
  const loading=[S.osm,S.inat,S.inatFresh,S.gbif].some(x=>x&&x.status==='loading');
  let h=`<div class="card"><h3>Ở đây có cá gì? <span class="tag">${loading?'đang phân tích…':esc(S.loc.name)}</span></h3>`;
  // môi trường
  h+=`<div style="font-size:13px;color:var(--mute)">Bạn đang câu ở đâu? ${src==='osm'?`<span style="color:var(--text)">Tự nhận diện: ${esc(S.osm.why)}</span>`:src==='user'?'<span style="color:var(--text)">Theo lựa chọn của bạn</span>':S.osm&&S.osm.status==='loading'?'đang dò bản đồ…':'chưa xác định – hãy chọn'}</div>
  <div class="chips" style="margin-top:8px">${Object.entries(HABS).filter(([,v])=>v.w===effWater()).map(([k,v])=>`<button class="chip sm ${H===k?'on':''}" data-hab="${k}">${v.ic} ${v.n}</button>`).join('')}</div>`;
  if(S.coastal===false&&S.water!=='ngot')h+=`<div class="tip warn" style="font-size:13px">📍 Vị trí này nằm <b>trong đất liền, không giáp biển</b> (mô hình biển không có dữ liệu ở đây) – nên chỉ hiện cá nước ngọt. Bạn đang chọn ${WATERS[S.water].name.toLowerCase()}: <a href="#" data-setwater="ngot">chuyển sang nước ngọt</a> để dự báo đúng loài.</div>`;
  const osmW=S.osm&&S.osm.hab&&HABS[S.osm.hab].w;
  if(osmW&&osmW!==S.water&&src!=='user'&&S.coastal!==false)h+=`<div class="tip warn" style="font-size:13px">Vị trí này có vẻ là <b>${WATERS[osmW].name.toLowerCase()}</b> (${esc(S.osm.why)}) nhưng bạn đang chọn ${WATERS[S.water].name.toLowerCase()}. <a href="#" data-setwater="${osmW}">Chuyển sang ${WATERS[osmW].name.toLowerCase()}</a></div>`;
  if(H&&HABS[H].d)h+=`<div class="tip sun" style="font-size:13px">${HABS[H].d}</div>`;
  // danh sách
  const list=evidence();
  if(list.length){const nf=list.filter(([,e])=>e.fresh).length;h+=`<div class="freshsum"><b>${nf}</b> loài có ghi nhận trong 6 tháng qua · ${list.length-nf} loài chỉ có dữ liệu cũ${snapNote()}</div>`}
  if(!list.length)h+=`<div class="hint">Chưa đủ dữ liệu – chọn loại nơi câu ở trên, hoặc đánh dấu loài bạn câu được.</div>`;
  else{h+=`<div class="list" style="margin-top:12px">${list.slice(0,14).map(([k,e])=>{const [cl,cc]=CONF(e);
    return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card2)">${fishArt(k,64)}<div style="min-width:0;flex:1"><div class="row" style="justify-content:space-between"><b style="font-size:15px">${FISH[k].n}</b><span style="font-size:12px;font-weight:800;color:${cc};white-space:nowrap">${cl}</span></div><div style="font-size:11.5px;color:var(--mute);margin-top:3px;line-height:1.5">${[...new Set(e.t)].slice(0,3).map(esc).join(' · ')}</div>${freshLine(e)}</div></div>`}).join('')}</div>`;
    if(list.length>14)h+=`<div class="hint">+${list.length-14} loài khác ít bằng chứng hơn.</div>`}
  if(typeof stockCard==='function')h+=stockCard();
  h+=`<button class="btn ghost sm" data-editplace="1" style="margin-top:12px">✏️ ${myPlaceFish().length?'Sửa':'Đánh dấu'} loài bạn câu được ở đây</button>`;
  // iNat khác
  if(S.inat&&S.inat.status==='ok'&&S.inat.others.length)h+=`<details style="margin-top:12px"><summary style="font-size:13px;font-weight:700;cursor:pointer">Loài khác người dân chụp được gần đây (${S.inat.others.length})</summary><div class="list" style="margin-top:8px">${S.inat.others.map(o=>`<a class="item" style="padding:8px;text-decoration:none;color:inherit;align-items:center" href="https://www.inaturalist.org/taxa/${o.id}" target="_blank" rel="noopener">${o.img?`<img src="${o.img}" alt="" style="width:48px;height:48px;border-radius:10px;object-fit:cover;flex:none" referrerpolicy="no-referrer">`:''}<div style="min-width:0"><b style="font-size:13.5px">${esc(o.v||o.n)}</b><small><i>${esc(o.n)}</i> · ${o.c} ảnh</small></div></a>`).join('')}</div></details>`;
  // nguồn
  const src2=[];
  src2.push('🎣 <b>Bạn</b>: loài bạn đã đánh dấu ở đây (ưu tiên cao nhất)');
  if(S.inatFresh&&S.inatFresh.status==='ok')src2.push(`📷 <a href="${S.inatFresh.url}" target="_blank" rel="noopener">iNaturalist 6 tháng gần nhất</a>: ${S.inatFresh.total} lượt quan sát cá trong ${S.inatFresh.rad} km (tính từ ${fmtD(freshCut())})`);
  if(S.inat&&S.inat.status==='ok')src2.push(`📷 <a href="${S.inat.url}" target="_blank" rel="noopener">iNaturalist</a>: ảnh người dân/người câu chụp & cộng đồng định danh trong ${S.inat.rad} km`);
  if(surveysHere().length)src2.push(...surveysHere().filter(s=>!currentHab().hab||(s.habs||[]).includes(currentHab().hab)).map(s=>`🔬 <a href="${s.url}" target="_blank" rel="noopener">${esc(s.src)}</a>`));
  if(S.gbif&&S.gbif.status==='ok')src2.push(`🌐 <a href="${S.gbif.url}" target="_blank" rel="noopener">GBIF</a>${S.gbif.obis?' + OBIS':''}: mẫu bảo tàng & khảo sát quốc tế`);
  if(typeof cdNear==='function'){const m=cdNear(S.loc.lat,S.loc.lon,5,S.loc.name),n=Object.values(m).reduce((a,e)=>a+e.n,0);if(n)src2.push(`🐠 <b>Pha bắt</b>: ${n} pha bắt có ngày giờ trong 5 km, ${Object.values(m).reduce((a,e)=>a+e.nf,0)} pha trong 6 tháng qua (dữ liệu câu cá cộng đồng)`)}
  if(typeof basinsAt==='function'){const bs=basinsAt(S.loc.lat,S.loc.lon);if(bs.length)src2.push(`📚 <a href="${XSRC.basins.url}" target="_blank" rel="noopener">Lưu vực ${bs.map(b=>esc(b.n)).join(', ')}</a>: ${esc(XSRC.basins.source)} – CC0, dữ liệu cũ (cấp lưu vực)`)}
  if(typeof stockNear==='function'&&stockNear(S.loc.lat,S.loc.lon).length)src2.push('🐟 Thả giống: tin báo chí về thả cá tái tạo nguồn lợi trong 15–20 km, 2 năm (tự động đọc RSS hằng ngày)');
  src2.push('✔ Gộp nguồn: mỗi nhóm nguồn độc lập cùng xác nhận một loài được cộng điểm');
  src2.push('🗺️ Môi trường: <a href="https://www.openstreetmap.org/#map=16/'+S.loc.lat+'/'+S.loc.lon+'" target="_blank" rel="noopener">OpenStreetMap</a> + đặc điểm sống của loài (FishBase, Con Nước tổng hợp)');
  h+=`<details style="margin-top:12px"><summary style="font-size:12.5px;color:var(--mute);cursor:pointer">Cách xác định & nguồn dữ liệu</summary><div class="hint" style="line-height:1.6">Mức độ: <b style="color:#4FE3C1">Chắc chắn</b> = bạn đã câu/đánh dấu · <b style="color:#7CC8FF">Rất có thể</b> = nhiều nguồn cùng xác nhận (ảnh gần đây, khảo sát, hồ câu thả) + hợp môi trường · <b style="color:#FFC36B">Có thể</b> = có ghi nhận trong vùng · <b>Hợp môi trường</b> = chỉ suy từ loại nơi câu. Loài không hợp môi trường (vd: mực ở ao) bị loại.<br>${src2.join('<br>')}</div></details>`;
  el.innerHTML=h+'</div>';
}
document.addEventListener('click',e=>{
  const hb=e.target.closest('[data-hab]');if(hb){const m=store.get('habpick')||{};const k=habKey();m[k]=m[k]===hb.dataset.hab?null:hb.dataset.hab;if(!m[k])delete m[k];store.set('habpick',m);renderFishHere();return}
  const sw=e.target.closest('[data-setwater]');if(sw){e.preventDefault();S.water=sw.dataset.setwater;S.fish=S.fish.filter(k=>FISH[k].w.includes(S.water));saveSel();renderSetup();setLoc(S.loc)}
});

function freshLine(e){const fz=typeof fuseNote==='function'?fuseNote(e):'';if(e.fresh)return`<div style="font-size:11.5px;margin-top:2px;color:var(--teal)">🕒 Ghi nhận gần nhất ${fmtD(e.last)}${fz}</div>`;
  return`<div style="font-size:11.5px;margin-top:2px;color:#C9A86B">🕒 Chưa có ghi nhận trong 6 tháng${e.oldY>1?` · nguồn gần nhất năm ${e.oldY}`:''}${e.last?` · lần cuối ${fmtD(e.last)}`:''}${fz}</div>`}
function snapNote(){const a=typeof snapAge==='function'?snapAge():null;if(a==null)return'';
  return a>FRESH_DAYS*DAY?` · <span style="color:var(--coral)">ảnh chụp dữ liệu quá 6 tháng – cần cập nhật</span>`:` · ảnh chụp tuần cập nhật ${fmtD(Date.parse(FRESH.snap.updated))}`}


//@@MODULE shore
"use strict";
// ================= CÂU BIỂN TỪ BỜ (câu lure bãi cát, ghềnh đá, kè, cửa sông) =================
// Bổ sung cho mô hình cá ăn (app.js → cond/evalFish) những thứ người câu lure bờ biển cần mà mô hình chung chưa có:
//  • Hướng bờ (OSM natural=coastline: đất bên TRÁI, biển bên PHẢI hướng vẽ) → gió thổi VÀO bờ / RA khơi / DỌC bờ,
//    sóng đánh TRỰC DIỆN hay bờ KHUẤT sóng (sóng hiệu dụng ở bờ ≠ sóng ngoài khơi của mô hình).
//  • Sóng lừng (swell) cao/chu kỳ dài – nguy hiểm ghềnh đá; sóng gió; dòng chảy biển (Open-Meteo Marine).
//  • Độ trong của nước ước tính (mưa 48 giờ, sóng khuấy, cửa sông) → màu & kiểu mồi.
//  • Nhiệt độ mặt biển đổi đột ngột trong 24 giờ (nước trồi, gió mùa Đông Bắc).
//  • Hệ số triều (biên độ ngày so với trung bình), giai đoạn con nước (giờ thứ mấy của nước lên/rút).
//  • Mức an toàn đứng ghềnh / bãi theo giờ, gợi ý mồi lure (loại, nặng, màu, cách kéo, chỗ ném).
// Hàm thuần (coastNormal, angDiff, windRel…) không dùng DOM – chạy được trên máy chủ (headless) và test.

const SHORE_ROCK=['ghenh','dao'],SHORE_EXPO={rnm:0,cuasong:.6,baicat:1,ghenh:1,dao:1,xakhoi:1};
// hiệu số góc 0–180°
function angDiff(a,b){const d=((a-b)%360+360)%360;return d>180?360-d:d}
function shBearing(la1,lo1,la2,lo2){const r=Math.PI/180,y=Math.sin((lo2-lo1)*r)*Math.cos(la2*r),x=Math.cos(la1*r)*Math.sin(la2*r)-Math.sin(la1*r)*Math.cos(la2*r)*Math.cos((lo2-lo1)*r);return(Math.atan2(y,x)/r+360)%360}
// khoảng cách (m) từ điểm tới đoạn AB trên mặt phẳng địa phương
function shSegDist(lat,lon,a,b){const kx=111320*Math.cos(lat*Math.PI/180),ky=110540;
  const ax=(a.lon-lon)*kx,ay=(a.lat-lat)*ky,bx=(b.lon-lon)*kx,by=(b.lat-lat)*ky,dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy;
  let u=L2?-(ax*dx+ay*dy)/L2:0;u=Math.max(0,Math.min(1,u));const px=ax+u*dx,py=ay+u*dy;return{d:Math.hypot(px,py),len:Math.sqrt(L2)}}
// Hướng nhìn ra biển (độ, 0 = Bắc) từ các đường bờ OSM quanh điểm: trung bình véc-tơ pháp tuyến phía biển của các đoạn gần,
// trọng số = chiều dài / (khoảng cách + 60 m)². ways: [[{lat,lon},…],…]. Trả null nếu không có bờ trong maxD.
function coastNormal(ways,lat,lon,maxD=3000){let sx=0,sy=0,tot=0,best=1e9,nseg=0;
  for(const g of ways||[])for(let i=1;i<g.length;i++){const a=g[i-1],b=g[i];if(!a||!b)continue;const {d,len}=shSegDist(lat,lon,a,b);if(d>maxD||len<1)continue;
    const n=(shBearing(a.lat,a.lon,b.lat,b.lon)+90)%360,w=len/((d+60)**2),r=n*Math.PI/180;sx+=Math.sin(r)*w;sy+=Math.cos(r)*w;tot+=w;best=Math.min(best,d);nseg++}
  if(!nseg)return null;const R=Math.hypot(sx,sy);
  // độ tập trung hướng (0–1): bờ cong/mũi đá nhiều hướng → thấp → kết luận gió vào/ra bờ kém chắc chắn
  return{normal:Math.round((Math.atan2(sx,sy)*180/Math.PI+360)%360),dist:Math.round(best),conc:tot?Math.round(R/tot*100)/100:0,n:nseg}}
// gió/sóng (hướng TỚI TỪ, theo quy ước khí tượng) so với hướng nhìn ra biển
function windRel(dirFrom,normal){if(dirFrom==null||normal==null)return null;const d=angDiff(dirFrom,normal);return{ang:Math.round(d),k:d<=50?'on':d>=130?'off':'cross'}}
const WREL={on:'thổi vào bờ',off:'thổi ra khơi',cross:'thổi dọc bờ'};
// hệ số sóng tới bờ theo góc: trực diện 1, chéo cos, từ phía sau bờ (bờ khuất) còn 0,2 (sóng nhiễu xạ vòng qua mũi)
const waveExpo=ang=>ang==null?1:ang>=100?.2:Math.max(.2,Math.cos(ang*Math.PI/180)**.7);

// ---- tải đường bờ OSM (cache theo ô ~1 km trên máy) ----
function coastKey(lat,lon){return(Math.round(lat*100)/100).toFixed(2)+','+(Math.round(lon*100)/100).toFixed(2)}
// Trả Promise của lượt tải đang chạy (máy chủ chờ được trước khi trả dự báo – app iOS nhận luôn kết quả có hướng bờ).
function coastFetch(){const L=S.loc;if(!L||S.water==='ngot'||S.coastal===false)return Promise.resolve();const key=coastKey(L.lat,L.lon);
  const all=store.get('coast')||{};const c=all[key];if(c&&Date.now()-c.at<60*DAY){S.coast=c.v?{...c.v,lat:L.lat,lon:L.lon}:null;return Promise.resolve()}
  if(S.coastLoading===key&&S.coastP)return S.coastP;
  if(S.coastFail&&S.coastFail.k===key&&Date.now()-S.coastFail.at<10*MIN)return Promise.resolve();S.coastLoading=key;
  const d=.03,bb=`${(L.lat-d).toFixed(4)},${(L.lon-d).toFixed(4)},${(L.lat+d).toFixed(4)},${(L.lon+d).toFixed(4)}`;
  const same=()=>S.loc&&coastKey(S.loc.lat,S.loc.lon)===key;
  return S.coastP=(async()=>{try{const j=await overpass(`[out:json][timeout:15];way(around:3000,${L.lat},${L.lon})["natural"="coastline"];out geom(${bb});`,9000,true);
    const ways=(j.elements||[]).map(e=>(e.geometry||[]).filter(Boolean)).filter(g=>g.length>1);
    const v=coastNormal(ways,L.lat,L.lon);const all2=store.get('coast')||{};all2[key]={at:Date.now(),v};
    const ks=Object.keys(all2);if(ks.length>60)ks.sort((a,b)=>all2[a].at-all2[b].at).slice(0,ks.length-60).forEach(k=>delete all2[k]);store.set('coast',all2);
    if(same()){S.coast=v?{...v,lat:L.lat,lon:L.lon}:null;for(const x of [condCache,dayCache])for(const k in x)delete x[k];
      if(typeof renderDash==='function'&&S.tab==='dash')try{renderDash()}catch(e){}}}
  catch(e){S.coastFail={k:key,at:Date.now()}}finally{if(S.coastLoading===key){S.coastLoading=null;S.coastP=null}}})()}   // lỗi mạng: thử lại sau 10 phút
// hướng bờ hợp lệ cho vị trí hiện tại (≤ 3 km, cùng chỗ)
function coastHere(){const c=S.coast;if(!c||!S.loc||c.dist>3000)return null;if(Math.abs(c.lat-S.loc.lat)>.015||Math.abs(c.lon-S.loc.lon)>.015)return null;return c}

// ---- điều kiện biển tại bờ, 1 thời điểm (gắn vào cond(t).shore) ----
function shoreHab(){const h=typeof currentHab==='function'?currentHab().hab:null;return h&&SHORE_EXPO[h]!=null?h:(S.water==='man'?'baicat':'cuasong')}
function shoreCond(t){if(S.water==='ngot'||!S.mar)return null;const M=k=>at(series(S.mar,k),t);
  const wave=M('wave_height');if(wave==null)return null;const hab=shoreHab(),expo=SHORE_EXPO[hab]??1,co0=coastHere(),co=co0&&co0.conc>=.35?co0:null;   // mũi đá / bờ cong nhiều hướng: không kết luận gió vào/ra bờ
  const wdir=M('wave_direction'),sw=M('swell_wave_height'),swp=M('swell_wave_period'),swd=M('swell_wave_direction'),ww=M('wind_wave_height'),cur=M('ocean_current_velocity'),curd=M('ocean_current_direction');
  const wvRel=co?windRel(wdir,co.normal):null,swRel=co&&sw!=null?windRel(swd,co.normal):null;
  // sóng hiệu dụng ở bờ: sóng gió theo hướng sóng chung, sóng lừng theo hướng lừng (tổng năng lượng, H ~ √ΣH²)
  let eff=wave*(wvRel?waveExpo(wvRel.ang):1);
  if(sw!=null&&ww!=null&&co){const a=sw*waveExpo(swRel?swRel.ang:null),b=ww*(wvRel?waveExpo(wvRel.ang):1);eff=Math.sqrt(a*a+b*b)}
  eff*=expo;
  const wx=S.online&&S.wx?(k=>at(series(S.wx,k),t)):(()=>null);const wd=wx('wind_direction_10m'),ws=wx('wind_speed_10m');
  const wind=co&&ws!=null&&ws>=5?windRel(wd,co.normal):null;
  const sst=M('sea_surface_temperature'),sst24=at(series(S.mar,'sea_surface_temperature'),t-24*H);const dSst=sst!=null&&sst24!=null?sst-sst24:null;
  // độ trong: 0 trong · 1 hơi đục · 2+ đục
  const rain48=S.online&&S.wx?sumRange(series(S.wx,'precipitation'),t-48*H,t):0;let turb=0;const tw=[];
  if(rain48>=40){turb+=2;tw.push(`mưa ${Math.round(rain48)} mm/48 giờ`)}else if(rain48>=15){turb+=1;tw.push(`mưa ${Math.round(rain48)} mm/48 giờ`)}
  if(hab==='cuasong'||hab==='rnm'){turb+=1;tw.push('cửa sông/nước lợ');if(rain48>=15)turb+=1}
  if(eff>=1.2){turb+=1;tw.push('sóng lớn khuấy cát')}else if(eff>=.8&&hab==='baicat'){turb+=1;tw.push('sóng vỗ bãi cát')}
  const clar=turb>=2?2:turb;
  return{hab,rock:SHORE_ROCK.includes(hab),coast:co0,coastOk:!!co,wave,eff,wdir,wvRel,sw,swp,swd,swRel,ww,cur,curd,wind,windSpd:ws,sst,dSst,rain48,clar,clarWhy:tw}}
const CLAR=['Nước trong','Nước hơi đục','Nước đục'];

// ---- an toàn đứng bờ theo giờ: 0 tương đối an toàn · 1 cẩn thận · 2 nguy hiểm ----
function shoreSafety(t){const c=cond(t),s=c.shore;const why=[];let lv=0;const up=v=>{lv=Math.max(lv,v)};
  if(c.code>=95){up(2);why.push('dông sét')}
  if(c.g>=50){up(2);why.push(`gió giật ${Math.round(c.g)} km/h`)}else if(c.g>=38){up(1);why.push(`gió giật ${Math.round(c.g)} km/h`)}
  if(s){const h=s.eff;
    if(h>=2){up(2);why.push(`sóng ở bờ ~${h.toFixed(1)} m`)}else if(h>=1.4){up(s.rock?2:1);why.push(`sóng ở bờ ~${h.toFixed(1)} m`)}else if(h>=1&&s.rock){up(1);why.push(`sóng ~${h.toFixed(1)} m vỗ ghềnh`)}
    if(s.sw!=null&&s.swp>=11&&s.sw>=.8&&(!s.swRel||s.swRel.ang<100)){up(s.sw>=1.5&&s.rock?2:1);why.push(`sóng lừng ${s.sw.toFixed(1)} m chu kỳ ${Math.round(s.swp)} s – có đợt sóng cao bất chợt`)}
    if(s.rock&&c.tide&&c.tide.up&&c.tide.n>.5){up(1);why.push('nước đang lên nhanh – để ý đường lui khỏi mỏm đá')}}
  return{lv,label:['Tương đối an toàn','Cẩn thận','Nguy hiểm – không nên ra ghềnh/mép sóng'][lv],color:['#4FE3C1','#FFC36B','#FF8A65'][lv],why}}

// ---- điểm cộng/trừ cho mô hình cá ăn (gọi từ evalFish) ----
function shoreFactors(k,c,add){const s=c.shore;if(!s)return;const F=FISH[k],B=BEHAV[k],nm=F.n,lure=F.m.includes('lure'),prey=!!B.prey;
  const day=!c.night&&c.tw>60,h=s.eff;
  // 1. sóng tại bờ
  if(SHORE_EXPO[s.hab]>0){
    if(h>=2)add(-25,`Sóng ở bờ ~${h.toFixed(1)} m: không câu được từ bờ và rất nguy hiểm.`);
    else if(h>=1.4)add(-12,`Sóng lớn ~${h.toFixed(1)} m: khó giữ mồi, dây bị sóng cuốn${s.rock?', ghềnh đá nguy hiểm':''}.`);
    else if(h>=.4){if(prey)add(B.wind>0?8:5,`Sóng vừa ~${h.toFixed(1)} m tạo bọt trắng: cá mồi bị đánh dạt, ${nm} vào sát bờ săn mồi.`);else add(-3,`Sóng ~${h.toFixed(1)} m: ${nm} ưa nước êm hơn.`)}
    else if(h<.25&&day&&c.cl<35&&prey)add(-4,`Biển phẳng lặng, nắng trong: ${nm} cảnh giác, ít vào sát bờ ban ngày.`);
    if(s.sw!=null&&s.swp>=11&&s.sw>=.8&&(!s.swRel||s.swRel.ang<100))add(-5,`Sóng lừng chu kỳ dài (${Math.round(s.swp)} s): sóng dồn từng đợt, khó đứng câu sát mép.`)}
  // 2. gió so với hướng bờ
  if(s.wind){const w=s.windSpd;
    if(s.wind.k==='on'){if(w>=10&&w<=28&&prey)add(B.wind>0?7:4,`Gió ${Math.round(w)} km/h ${WREL.on}: dồn cá mồi, bọt nước về phía bờ – ${nm} theo vào.`);else if(w>28)add(-4,'Gió mạnh thổi thẳng vào bờ: ném ngược gió, mồi nhẹ không ra xa.')}
    else if(s.wind.k==='off'&&w>=6){if(w<=25)add(prey&&B.light==='low'?-2:2,`Gió ${WREL.off}: sát bờ êm, nước trong – ném xa dễ, hợp mồi mặt; cá mồi bị đẩy ra xa bờ.`);else add(-3,'Gió mạnh thổi ra khơi: mồi bị thổi lệch, khó cảm nhận cá cắn.')}}
  // 3. nhiệt độ mặt biển đổi đột ngột
  if(s.dSst!=null){if(s.dSst<=-1)add(-Math.min(10,Math.round(6*-s.dSst)),`Nhiệt độ mặt biển giảm ${(-s.dSst).toFixed(1)}°C trong 24 giờ (nước trồi/gió mùa): cá thường bỏ ăn 1–2 ngày.`);
    else if(s.dSst>=.8&&c.wt!=null&&c.wt<=F.temp[1])add(3,`Nước biển ấm lên ${s.dSst.toFixed(1)}°C trong 24 giờ: cá hoạt động mạnh hơn.`)}
  // 4. độ trong – ảnh hưởng cá săn bằng mắt & mồi giả
  if(lure&&prey){if(s.clar===2)add(-6,`Nước đục (${s.clarWhy.join(', ')}): ${nm} khó thấy mồi giả – dùng mồi rung/lắc mạnh, màu sáng hoặc đậm.`);
    else if(s.clar===1&&day)add(2,'Nước hơi đục: cá săn bạo hơn ban ngày, ít nhận ra dây và mồi giả.');
    else if(s.clar===0&&day&&c.cl<35&&h<.4)add(-3,'Nước rất trong, trời nắng: cá dễ nhận ra mồi giả – dùng thẻo nhỏ, màu tự nhiên, ném xa.')}
  // 5. dòng chảy biển (mô hình thô, chỉ cộng nhẹ)
  if(s.cur!=null&&s.cur>=1.5&&B.tide==='move')add(3,`Dòng chảy ven bờ ~${s.cur.toFixed(1)} km/h: nước chuyển động, mồi trôi – cá săn tích cực.`)}

// ---- hệ số triều (biên độ ngày / trung bình các ngày có dữ liệu × 70, giống hệ số triều của Pháp: 45 kém · 70 TB · 100 cường) ----
const coefCache={};
function tideCoef(d0){if(!hasTideData())return null;const k=d0+'|'+S.lastUpd+'|'+(S.tideShift||0);if(coefCache[k]!==undefined)return coefCache[k];
  const sl=series(S.mar,'sea_level_height_msl');const rng=a=>{const e=tideExtremes(sl,a,a+DAY);const hi=e.filter(x=>x.hi).map(x=>x.h),lo=e.filter(x=>!x.hi).map(x=>x.h);return hi.length&&lo.length?Math.max(...hi)-Math.min(...lo):null};
  const t0=dayStart(sl.t[0])+DAY,t1=sl.t[sl.t.length-1]-DAY;const all=[];for(let a=t0;a<=t1;a+=DAY){const r=rng(a);if(r!=null)all.push(r)}
  const r=rng(d0);if(r==null||all.length<3)return coefCache[k]=null;const mean=all.reduce((a,b)=>a+b,0)/all.length;
  const v=Math.max(20,Math.min(120,Math.round(70*r/mean)));
  return coefCache[k]={v,range:Math.round(r*100)/100,label:v>=90?'Triều cường':v>=70?'Triều khá lớn':v>=45?'Triều trung bình':'Triều kém'}}
// giai đoạn con nước: giờ thứ mấy của nước lên/rút (quy tắc 1/12: giờ 3–4 chảy mạnh nhất)
function tideStage(t){if(!hasTideData())return null;const sl=series(S.mar,'sea_level_height_msl');const ex=tideExtremes(sl,t-15*H,t+15*H);
  let p=null,n=null;for(const e of ex){if(e.t<=t)p=e;else if(!n)n=e}if(!p||!n)return null;
  const dur=(n.t-p.t)/H,el=(t-p.t)/H,hr=Math.min(Math.ceil(el)||1,Math.max(1,Math.round(dur)));const up=!p.hi;
  return{up,hour:hr,of:Math.max(1,Math.round(dur)),next:n.t,nextHi:n.hi,txt:`Giờ thứ ${hr}/${Math.max(1,Math.round(dur))} của nước ${up?'lên':'rút'}${hr>=2&&hr<=Math.round(dur)-1?' – nước chảy mạnh':hr===1?' – vừa chuyển con':' – sắp đứng nước'}`}}

// ---- gợi ý mồi lure cho 1 loài tại 1 thời điểm ----
function lureAdvice(k,t){const F=FISH[k],B=BEHAV[k];if(!F||!F.m.includes('lure')&&!F.m.includes('muc'))return null;
  const c=cond(t),s=c.shore||{},L=layerFor(k,c).i,low=c.night||c.tw<=60,w=c.w||0,h=s.eff||0;let type,why;
  if(k.startsWith('muc'))[type,why]=['Mồi egi 2.5–3.5','mực ôm mồi tôm giả chìm chậm'];
  else if(c.night)[type,why]=L===0?['Minnow nổi / sinking pencil kéo chậm','đêm cá lên nông, mồi tạo vệt sóng nhẹ']:['Mồi mềm (shad/grub) + đầu chì 7–14 g, kéo chậm sát đáy','đêm cá rình sát đáy, cần mồi chậm'];
  else if(low&&L===0&&h<1.2)[type,why]=['Popper / stickbait (mồi mặt)','chạng vạng cá săn tầng mặt – đòn táp mạnh'];
  else if(L===2)[type,why]=['Mồi mềm + đầu chì / metal jig chạm đáy rồi giật','cá đang ở tầng đáy'];
  else if(w>20||s.hab==='baicat'&&h>=.5)[type,why]=['Metal jig / casting jig','nặng, ném xa xuyên gió, qua được vùng sóng vỡ'];
  else[type,why]=['Minnow chìm/lặn 1–2 m, hoặc thìa (spoon)','cá ở tầng giữa, cần mồi bơi ổn định'];
  const onWind=s.wind&&s.wind.k==='on'&&w>12;const weight=w<12&&h<.6?'10–20 g':(w<25&&!onWind)?'20–30 g':'30–40 g trở lên';
  const color=c.night?'Tối (đen, tím) tạo bóng trên nền trời – hoặc dạ quang':s.clar===2?'Chartreuse, cam, trắng; mồi có rung/lục lạc':s.clar===1||c.cl>=70||low?'Ánh vàng/đồng, hồng, bạc lấp lánh':'Tự nhiên: bạc, lưng xanh, trong suốt';
  const act=c.wt!=null&&c.wt>=F.temp[0]&&c.wt<=F.temp[1];
  const retrieve=!act?'Chậm, dừng lâu (nước không hợp nhiệt độ, cá lười)':low||(s.eff>=.4)?'Nhanh, giật quãng (jerk) rồi dừng 1–2 giây':'Vừa, đổi nhịp liên tục, thỉnh thoảng dừng';
  const where={ghenh:'Ném dọc mép bọt trắng quanh mỏm đá, chỗ nước xoáy sau tảng đá; nước lên ném sát chân đá.',baicat:'Tìm rãnh sâu giữa luống sóng (nước xanh đậm, sóng không vỡ) và dòng rút; ném chéo theo hướng dòng.',
    cuasong:'Ranh giới nước đục – trong, chân cầu, cửa cống; mạnh nhất lúc nước rút đẩy mồi ra cửa.',rnm:'Mép đước, rễ cây, cửa lạch khi nước bắt đầu rút.',dao:'Mũi đá, chỗ dòng chảy va vào rạn, quanh đàn cá mồi sủi mặt.',xakhoi:'Quanh chim lặn, đàn cá mồi sủi mặt, vật nổi.'}[s.hab]||F.where;
  const leader=k==='nhong'?'Thẻo thép hoặc fluoro 40 lb (răng sắc)':['be','mu','hong_lo','chem'].includes(k)?'Thẻo fluoro 30–60 lb (cá kéo vào đá/hàu)':'Thẻo fluoro 16–25 lb';
  if(k.startsWith('muc'))return{type,why,weight:w>15||h>=.6?'Egi 3.0–3.5 (chìm nhanh, giữ đáy khi gió/sóng)':'Egi 2.5–3.0',
    color:c.night?(c.ill<.35?'Đêm tối: đáy đỏ/tím, hoặc dạ quang':'Trăng sáng: đáy vàng/bạc phản quang'):s.clar>=1?'Nước đục: cam, hồng, đáy vàng':'Nước trong: vải nâu/xanh tự nhiên, đáy bạc',
    retrieve:'Để egi chìm sát đáy (đếm giây), giật 2–3 nhịp mạnh rồi để chìm 5–10 giây – mực ôm mồi lúc chìm',where:'Quanh đá có rong, cỏ biển, cầu cảng có đèn; nước trong, sóng êm.',leader:'Thẻo fluoro 8–12 lb'};
  return{type,why,weight,color,retrieve,where:where+(onWind?' Gió vào bờ: đứng phía đón gió, cá mồi dồn về đây.':''),leader}}

// ---- dữ liệu thẻ "Câu lure bờ biển" (web vẽ bằng renderShore, iOS nhận JSON qua ios-engine) ----
// d0: đầu ngày đang xem; t: giờ đang chọn; hrs: dayEval(d0)
function shoreData(d0,t,hrs){if(S.water==='ngot'||!S.online||!S.mar||!hasTideData()&&at(series(S.mar,'wave_height'),t)==null)return null;
  if(!coastHere())coastFetch();   // đổi sang nước mặn sau khi đã chọn vị trí: tải hướng bờ (có cache, không gọi trùng)
  const c=cond(t),s=c.shore;if(!s)return null;const safe=shoreSafety(t);const r1=v=>v==null?null:Math.round(v*10)/10;
  const hours=Array.from({length:24},(_,h)=>{const tt=d0+h*H+30*MIN,sf=shoreSafety(tt),cc=cond(tt).shore;return{h,lv:sf.lv,color:sf.color,eff:cc?r1(cc.eff):null,p:hrs&&hrs[h]?hrs[h].p:null}});
  // khung giờ đẹp khi loại giờ nguy hiểm
  const vals=hours.map(x=>x.lv>=2?0:(x.p||0));const now=Date.now();const wins=bestWindows(vals,d0,dayStart(now)===d0?now:d0).map(w=>({b:w.b,e:w.e,avg:w.avg}));
  const co=s.coast,coef=tideCoef(d0),stage=tideStage(t);
  const ks=(S.fish.length?S.fish:evalList()).filter(k=>FISH[k]&&(FISH[k].m.includes('lure')||FISH[k].m.includes('muc'))).slice(0,S.fish.length?6:3);
  const lures=ks.map(k=>({key:k,name:FISH[k].n,...lureAdvice(k,t)})).filter(x=>x.type);
  return{t,hab:s.hab,habName:HABS[s.hab]?HABS[s.hab].n:'',safety:{lv:safe.lv,label:safe.label,color:safe.color,why:safe.why},
    coast:co?{normal:co.normal,dir:compass(co.normal),dist:co.dist,ok:s.coastOk}:null,coastLoading:!!S.coastLoading,
    wave:r1(s.wave),eff:r1(s.eff),waveDir:s.wdir!=null?compass(s.wdir):null,waveRel:s.wvRel?s.wvRel.k:null,
    swell:s.sw!=null?{h:r1(s.sw),p:s.swp!=null?Math.round(s.swp):null,dir:s.swd!=null?compass(s.swd):null,rel:s.swRel?s.swRel.k:null}:null,windWave:r1(s.ww),
    wind:s.wind?{k:s.wind.k,txt:WREL[s.wind.k],spd:Math.round(s.windSpd)}:null,
    sst:r1(s.sst),dSst:r1(s.dSst),clar:s.clar,clarTxt:CLAR[s.clar],clarWhy:s.clarWhy,cur:r1(s.cur),curDir:s.curd!=null?compass(s.curd):null,
    coef,stage:stage?{txt:stage.txt,up:stage.up,next:stage.next,nextHi:stage.nextHi}:null,hours,wins,lures}}
const RELTXT={on:'đánh thẳng vào bờ',off:'từ phía sau bờ (bờ khuất)',cross:'chéo/dọc bờ'};
function shoreLines(D){const L=[];
  L.push(['Sóng tại bờ',`${D.eff.toFixed(1)} m`,`ngoài khơi ${D.wave.toFixed(1)} m${D.waveRel?' · '+RELTXT[D.waveRel]:''}`]);
  if(D.swell)L.push(['Sóng lừng',`${D.swell.h.toFixed(1)} m`,`${D.swell.p?D.swell.p+' s':''}${D.swell.dir?' · từ '+D.swell.dir:''}${D.swell.p>=11?' ⚠️ chu kỳ dài':''}`]);
  L.push(['Gió so với bờ',D.wind?D.wind.txt:'—',D.wind?`${D.wind.spd} km/h`:(D.coast&&!D.coast.ok?'bờ cong/mũi đá – không rõ':D.coastLoading?'đang xác định hướng bờ…':'gió lặng hoặc chưa rõ hướng bờ')]);
  L.push(['Độ trong',D.clarTxt,D.clarWhy.length?D.clarWhy.join(', '):'ít mưa, sóng nhỏ']);
  if(D.sst!=null)L.push(['Mặt biển',`${D.sst.toFixed(1)}°C`,D.dSst!=null?`${D.dSst>0?'+':''}${D.dSst.toFixed(1)}° / 24 giờ${D.dSst<=-1?' ❄️ lạnh đột ngột':''}`:'']);
  if(D.coef)L.push(['Hệ số triều',String(D.coef.v),`${D.coef.label} · biên độ ${D.coef.range.toFixed(2)} m`]);
  if(D.stage)L.push(['Con nước',D.stage.up?'↗ Lên':'↘ Rút',D.stage.txt.replace(/^Giờ/,'giờ')]);
  if(D.cur!=null)L.push(['Dòng chảy biển',`${D.cur.toFixed(1)} km/h`,`${D.curDir?'về '+D.curDir+' · ':''}mô hình thô`]);
  return L}
function renderShore(now,d0){const el=$('shoreCard');if(!el)return;const D=shoreData(d0,typeof selT==='function'?selT():now,dayEval(d0));
  if(!D){el.classList.add('hidden');return}el.classList.remove('hidden');
  $('shoreTag').textContent=D.habName+(D.coast?` · bờ nhìn ra ${D.coast.dir}`:'');
  let h=`<div class="tip" style="margin-top:0;border-left-color:${D.safety.color}"><b style="color:${D.safety.color}">${D.safety.lv===2?'⛔':D.safety.lv===1?'⚠️':'✅'} ${esc(D.safety.label)}</b>${D.safety.why.length?`<br><span style="font-size:13px">${esc(D.safety.why.join(' · '))}</span>`:''}</div>`;
  h+=`<div class="kv">${shoreLines(D).map(([k,v,i])=>`<div><small>${k}</small><b>${esc(v)}</b><i> ${esc(i)}</i></div>`).join('')}</div>`;
  const bw=30;h+=`<svg class="chart" viewBox="0 0 720 46" aria-label="An toàn theo giờ">${D.hours.map(x=>`<rect x="${x.h*bw+1}" y="4" width="${bw-2}" height="18" rx="3" fill="${x.color}" opacity="${x.lv?0.95:0.55}"/>${x.h%3===0?`<text x="${x.h*bw+bw/2}" y="40" fill="#8C97B2" font-size="12" text-anchor="middle">${pad(x.h)}h</text>`:''}`).join('')}</svg>`;
  h+=`<div class="hint" style="margin-top:2px">Dải màu: an toàn đứng bờ theo giờ (xanh · vàng cẩn thận · đỏ nguy hiểm). ${D.wins.length?`<b>Khung câu lure đẹp (bỏ giờ nguy hiểm):</b> ${D.wins.map(w=>`${pad(w.b)}–${pad(w.e%24)}h · ${w.avg}%`).join(', ')}`:'Không có khung giờ đủ an toàn và tốt trong ngày.'}</div>`;
  h+=D.lures.map(x=>`<div class="tip"><b>${esc(x.name)} – ${esc(x.type)}</b> <span style="color:var(--mute)">(${esc(x.why)})</span><div style="font-size:13px;margin-top:4px">⚖️ ${esc(x.weight)} · 🎨 ${esc(x.color)}<br>🌀 Kéo: ${esc(x.retrieve)}<br>📍 ${esc(x.where)}<br>🧵 ${esc(x.leader)}</div></div>`).join('');
  if(!D.lures.length)h+=`<div class="hint">Chọn loài săn mồi (cá chẽm, cá bè, cá nhồng, cá mú…) để có gợi ý mồi lure cụ thể.</div>`;
  h+=`<div class="hint">Sóng, sóng lừng, nhiệt độ biển, dòng chảy: Open-Meteo Marine (mô hình ~5–25 km) – sát bờ, trong vịnh có thể khác thực tế. Hướng bờ: đường bờ biển OpenStreetMap. Luôn quan sát sóng thật vài phút trước khi ra ghềnh; mặc áo phao, giày đinh.</div>`;
  $('shoreBody').innerHTML=h}


//@@MODULE depth
// ================= ĐỘ SÂU DÒ ĐÁY (CÂU ĐÀI) =================
const fmtM=x=>(Math.round(x*10)/10).toLocaleString('vi-VN',{minimumFractionDigits:1,maximumFractionDigits:1});
function depthKey(){return'depth:'+placeKey()}
function getDepthRec(){return (store.get('depth')||{})[depthKey()]||null}
function tideAt(t){if(!hasTide())return null;return at(series(S.mar,'sea_level_height_msl'),t)}
// độ sâu tại thời điểm t (điều chỉnh theo triều nếu có)
function depthAt(t){const r=getDepthRec();if(!r)return null;const h0=r.h0,h=tideAt(t);
  let d=r.d;if(h0!=null&&h!=null)d=Math.max(0.2,r.d+(h-h0));return d}
function layerRanges(D){const top=Math.max(0.3,Math.min(1,D*0.25)),bot=Math.max(top+0.2,D*0.7);
  return[[0,Math.min(top,D)],[Math.min(top,D),Math.min(bot,D)],[Math.min(bot,D),D]]}
// gợi ý độ sâu thả mồi (khoảng cách phao → lưỡi) theo tầng & kiểu ăn
function baitSetting(k,i,D){const R=layerRanges(D);const bt=BITE[k];
  if(i===2){if(bt==='hut'||bt==='gam'||bt==='loc')return{m:D,txt:`câu <b>chạm đáy</b>: lưỡi dưới chạm đáy, phao cách lưỡi ≈ <b>${fmtM(D)} m</b>`};
    if(bt==='nuot')return{m:D,txt:`mồi <b>nằm đáy</b> (cá đáy ngậm mồi rồi chạy): phao cách lưỡi ≈ <b>${fmtM(D)} m</b>, để dây hơi chùng`};
    const m=Math.max(R[2][0],D-0.15);return{m,txt:`thả <b>sát đáy, cách đáy 10–20 cm</b>: phao cách lưỡi ≈ <b>${fmtM(m)} m</b>`}}
  if(i===1){const m=(R[1][0]+R[1][1])/2;return{m,txt:`câu <b>lơ lửng tầng giữa</b>: phao cách lưỡi ≈ <b>${fmtM(m)} m</b> (dò thêm ±0,3 m theo đàn cá)`}}
  const m=Math.min(Math.max(0.3,R[0][1]*0.6),D);return{m,txt:`câu <b>tầng mặt</b>: phao cách lưỡi ≈ <b>${fmtM(m)} m</b>`}}
function layerRangeText(i,D){const r=layerRanges(D)[i];return`${fmtM(r[0])}–${fmtM(r[1])} m`}
// mô tả tầng nước cho 1 loài tại thời điểm t (dùng chung ở mọi nơi)
function layerInfo(k,lay,t){const D=depthAt(t);if(!D)return{range:lay.range,set:null,D:null};
  const s=baitSetting(k,lay.i,D);return{range:`${layerRangeText(lay.i,D)} (đáy ${fmtM(D)} m)`,set:s,D}}
function selT(){const d0=dayStart(Date.now())+S.day*DAY;return S.hour!=null&&S.hourDay===S.day?d0+S.hour*H+30*MIN:Date.now()}
function selLabel(){const t=selT();return`${pad(new Date(t).getHours())}:00${S.day?` · ${WD[new Date(t).getDay()]} ${fmtDate(t)}`:''}`}
// MỘT nguồn dữ liệu tầng nước cho mọi nơi
function speciesLayerAt(k,t){const e=evalFish(k,t);const li=layerInfo(k,e.layer,t);return{e,layer:e.layer,range:li.range,set:li.set,D:li.D}}
function parseDepth(v){const d=parseFloat(String(v).trim().replace(/\s/g,'').replace(',','.'));return d>0.1&&d<100?Math.round(d*10)/10:null}
function saveDepth(d){const all=store.get('depth')||{};all[depthKey()]={d,at:Date.now(),h0:tideAt(Date.now())};store.set('depth',all);renderDash()}
function renderDepthCard(){
  const el=$('depthCard');if(!el||!S.loc)return;const r=getDepthRec();const now=selT();const Dn=depthAt(now);
  const keep=document.activeElement&&document.activeElement.id==='depthIn';if(keep)return; // đang gõ thì không vẽ lại
  let h=`<div class="card" style="padding:14px 16px"><div class="row" style="justify-content:space-between"><b style="font-size:14px">📏 Độ sâu đáy dò được</b><span style="font-size:12px;color:var(--mute)">${r?(hasTide()&&r.h0!=null?'tự chỉnh theo triều':'lưu cho điểm này'):'câu đài / câu phao'}</span></div>
  <div class="row" style="margin-top:10px"><button class="dstep" data-dstep="-0.1" aria-label="Giảm 0,1 m">−</button><input type="text" id="depthIn" inputmode="decimal" autocomplete="off" placeholder="vd: 2,4" value="${r?fmtM(r.d):''}" style="flex:1;text-align:center;font-size:20px!important;font-weight:800"><button class="dstep" data-dstep="0.1" aria-label="Tăng 0,1 m">+</button><button class="btn sm" id="depthSave" style="padding:12px 14px">Lưu</button></div>
  <div class="chips" style="margin-top:8px">${[0.5,1,1.5,2,2.5,3,4,5,7,10].map(v=>`<button class="chip sm ${r&&Math.abs(r.d-v)<0.05?'on':''}" data-dq="${v}">${fmtM(v)} m</button>`).join('')}${r?'<button class="chip sm" id="depthClear">Xoá</button>':''}</div>`;
  if(r&&Dn){const R=layerRanges(Dn);
    h+=`<div class="kv" style="margin-top:12px;grid-template-columns:repeat(3,minmax(0,1fr))"><div><small>⬆️ Mặt</small><b style="font-size:15px">${fmtM(R[0][0])}–${fmtM(R[0][1])} m</b></div><div><small>↔️ Giữa</small><b style="font-size:15px">${fmtM(R[1][0])}–${fmtM(R[1][1])} m</b></div><div><small>⬇️ Đáy</small><b style="font-size:15px">${fmtM(R[2][0])}–${fmtM(R[2][1])} m</b></div></div>`;
    if(r.h0!=null&&Math.abs(Dn-r.d)>=0.1)h+=`<div class="hint">Lúc này ≈ <b>${fmtM(Dn)} m</b> (dò ${fmtM(r.d)} m lúc ${hm(r.at)}, nước đã ${Dn>r.d?'lên':'rút'} ${fmtM(Math.abs(Dn-r.d))} m).</div>`;
    h+=`<div style="margin-top:12px;font-size:13px;font-weight:800">Chỉnh phao lúc ${selLabel()} <span style="font-weight:500;color:var(--mute)">· chạm giờ khác trên biểu đồ để đổi</span></div>`;
    h+=S.fish.map(k=>{const x=speciesLayerAt(k,now);return`<div style="display:flex;gap:10px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)">${fishArt(k,48)}<div style="min-width:0;font-size:13.5px"><b>${FISH[k].n}</b> · ${LAYIC[x.layer.i]} ${x.layer.name}: ${esc(x.range)}<br>🎯 ${x.set.txt}<br><span style="color:var(--mute);font-size:12px">${esc(x.layer.why)}</span></div></div>`}).join('');
    if(Dn<1.2)h+=`<div class="tip warn" style="font-size:13px">Nước nông (&lt;1,2 m): trưa nắng cá dồn về chỗ sâu/bóng râm – dò tìm hố sâu hơn hoặc câu sáng sớm, chiều tối.</div>`;
  }else h+=`<div class="hint">Nhập độ sâu tại ổ câu để app tính tầng nước theo mét thật và gợi ý chỉnh phao cho từng loài.</div>`;
  el.innerHTML=h+'</div>';
  const inp=$('depthIn');
  $('depthSave').onclick=()=>{const d=parseDepth(inp.value);if(!d){toast('Nhập độ sâu hợp lệ, vd: 2,4');return}inp.blur();saveDepth(d);toast('Đã lưu '+fmtM(d)+' m')};
  inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('depthSave').click()}};
  inp.oninput=()=>{inp.value=inp.value.replace(/[^0-9.,]/g,'')};
  el.querySelectorAll('[data-dstep]').forEach(b=>b.onclick=()=>{const cur=parseDepth(inp.value)||(r?r.d:1);const d=Math.max(0.2,Math.round((cur+parseFloat(b.dataset.dstep))*10)/10);saveDepth(d)});
  el.querySelectorAll('[data-dq]').forEach(b=>b.onclick=()=>saveDepth(parseFloat(b.dataset.dq)));
  const cl=$('depthClear');if(cl)cl.onclick=()=>{const all=store.get('depth')||{};delete all[depthKey()];store.set('depth',all);renderDash()};
}


//@@MODULE kttv
// ================= THUỶ TRIỀU KTTV (bản tin chính thức) =================
// tides/kttv.json do GitHub Actions tạo mỗi ngày từ "Bản tin dự báo thủy triều 10 ngày" (PDF) của
// Trung tâm Dự báo KTTV Quốc gia – xem tools/kttv_tide.py và .github/workflows/kttv-tide.yml.
const KTTV={data:null,at:0};
const KTTV_FAR=150, KTTV_NEAR=50;   // km: xa hơn thì không hiện; xa hơn NEAR thì cảnh báo lệch giờ
async function loadKTTV(){
  if(KTTV.data&&Date.now()-KTTV.at<H)return KTTV.data;
  try{const r=await fetch('tides/kttv.json',{cache:'no-cache'});if(r.ok){const j=await r.json();if(j&&Array.isArray(j.stations)){KTTV.data=j;KTTV.at=Date.now();store.set('kttv',j)}}}catch(e){}
  if(!KTTV.data){const c=store.get('kttv');if(c&&Array.isArray(c.stations)){KTTV.data=c;KTTV.at=Date.now()}}
  return KTTV.data;
}
function kttvNear(lat,lon){const D=KTTV.data;if(!D)return null;let b=null;
  for(const s of D.stations){if(s.lat==null)continue;const d=dist(lat,lon,s.lat,s.lon);if(!b||d<b.d)b={s,d}}return b}
const kttvT=(d,t)=>Date.parse(`${d}T${t}:00+07:00`);
function kttvEvents(s){const out=[];for(const day of s.days)for(const [k,hi] of [['hi',true],['lo',false]]){const e=day[k];out.push({t:kttvT(day.d,e.t),hi,h:e.h,edge:!!e.edge,d:day.d})}return out.sort((a,b)=>a.t-b.t)}
const kttvM=cm=>(cm/100).toFixed(2).replace('.',',')+' m';
const kttvDay=t=>{const x=new Date(t);return pad(x.getDate())+'/'+pad(x.getMonth()+1)};
function kttvHTML(d0){
  const D=KTTV.data;if(!D||!S.loc||!tideShow())return'';const n=kttvNear(S.loc.lat,S.loc.lon);if(!n||n.d>KTTV_FAR)return'';
  const ev=kttvEvents(n.s);const day=ev.filter(e=>e.t>=d0&&e.t<d0+DAY);const issued=D.issued?new Date(D.issued):null;
  const row=e=>`<div>${e.hi?'Nước lớn':'Nước ròng'}<b>${e.edge?'~':''}${hm(e.t)}</b><span style="color:var(--mute);font-size:11.5px">${kttvM(e.h)}${e.edge?' · biên ngày':''}</span></div>`;
  const next=[];for(let i=1;i<=3;i++){const a=d0+i*DAY;const es=ev.filter(e=>e.t>=a&&e.t<a+DAY);if(es.length)next.push(`<div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px;padding:3px 0"><span style="color:var(--mute)">${kttvDay(a)}</span><span>${es.map(e=>`${e.hi?'↑':'↓'} ${e.edge?'~':''}${hm(e.t)} · ${kttvM(e.h)}`).join('&nbsp;&nbsp;')}</span></div>`)}
  const stale=issued&&Date.now()-issued>2*DAY;
  return`<div class="kttvbox"><div class="row" style="justify-content:space-between;align-items:baseline"><b>Bản tin KTTV · trạm ${esc(n.s.name)}</b><small style="color:var(--mute)">cách ${n.d<10?n.d.toFixed(1):Math.round(n.d)} km</small></div>
  ${day.length?`<div class="tlist" style="margin-top:8px">${day.map(row).join('')}</div>`:`<div class="hint">Bản tin hiện có chưa gồm ngày này (từ ${kttvDay(kttvT(D.start,'00:00'))}, 10 ngày).</div>`}
  ${next.length?`<div style="margin-top:8px">${next.join('')}</div>`:''}
  ${n.d>KTTV_NEAR?`<div class="tip warn" style="font-size:12.5px">Trạm cách ~${Math.round(n.d)} km – giờ triều tại chỗ bạn có thể lệch đáng kể.</div>`:''}
  ${stale?`<div class="tip warn" style="font-size:12.5px">Bản tin đã cũ (phát ${hm(issued)} ${kttvDay(issued)}) – chưa cập nhật được bản mới.</div>`:''}
  <div class="hint" style="line-height:1.55">Nguồn: <a href="${esc(D.url)}" target="_blank" rel="noopener">Bản tin dự báo thủy triều 10 ngày</a> – Trung tâm Dự báo KTTV Quốc gia${issued?`, phát ${hm(issued)} ${kttvDay(issued)}`:''}. Độ cao tính từ số 0 của trạm (khác mốc của đồ thị). Mỗi ngày bản tin chỉ nêu nước lớn cao nhất và nước ròng thấp nhất; nơi có 2 lần triều/ngày, đỉnh/đáy phụ xem ở đồ thị. “~ · biên ngày”: đỉnh/đáy thật rơi sát nửa đêm.</div></div>`;
}
// ---- Hiệu chỉnh giờ đường triều mô hình theo KTTV ----
// So nước lớn/ròng của KTTV với cực trị của Open-Meteo NGAY TẠI TOẠ ĐỘ TRẠM → độ lệch của mô hình ở vùng đó.
// Chỉ áp dụng khi bạn cách trạm ≤ KTTV_NEAR km, có ≥ 6 cặp so được và độ lệch ổn định (lệch chuẩn ≤ 35 phút).
function omExtremes(T,V){const ex=[];for(let i=1;i<V.length-1;i++){if(V[i-1]==null||V[i]==null||V[i+1]==null)continue;const hi=V[i]>V[i-1]&&V[i]>=V[i+1],lo=V[i]<V[i-1]&&V[i]<=V[i+1];if(!hi&&!lo)continue;
  const den=V[i-1]-2*V[i]+V[i+1];const off=den?.5*(V[i-1]-V[i+1])/den:0;ex.push({t:(T[i]+off*3600)*1000,hi})}return ex}
function kttvCalibFrom(s,T,V){const ex=omExtremes(T,V);const offs=[];
  for(const e of kttvEvents(s)){if(e.edge)continue;let best=null;for(const x of ex)if(x.hi===e.hi&&Math.abs(x.t-e.t)<6*H&&(!best||Math.abs(x.t-e.t)<Math.abs(best.t-e.t)))best=x;if(best)offs.push((e.t-best.t)/MIN)}
  if(offs.length<6)return{n:offs.length,ok:false};offs.sort((a,b)=>a-b);const med=offs[offs.length>>1];const mean=offs.reduce((a,b)=>a+b,0)/offs.length;
  const sd=Math.sqrt(offs.reduce((a,b)=>a+(b-mean)**2,0)/offs.length);return{n:offs.length,med:Math.round(med/5)*5,sd:Math.round(sd),ok:sd<=35}}
async function kttvCalib(s){const D=KTTV.data;const key=s.name+'|'+D.issued;const c=store.get('kttvcal');if(c&&c.key===key)return c.v;
  const last=s.days[s.days.length-1].d;
  const j=await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${s.lat}&longitude=${s.lon}&hourly=sea_level_height_msl&timeformat=unixtime&timezone=Asia%2FBangkok&start_date=${D.start}&end_date=${last}&cell_selection=sea`,15000);
  if(!j||!j.hourly||!(j.hourly.sea_level_height_msl||[]).some(v=>v!=null))return null;
  const v=kttvCalibFrom(s,j.hourly.time,j.hourly.sea_level_height_msl);store.set('kttvcal',{key,v});return v}
async function kttvApplyShift(){
  const prev=S.tideShift||0;S.tideShift=0;S.tideCal=null;
  if(S.loc&&S.mar&&KTTV.data&&S.water!=='ngot'){const n=kttvNear(S.loc.lat,S.loc.lon);
    if(n&&n.d<=KTTV_NEAR){try{const v=await kttvCalib(n.s);if(v){S.tideCal={...v,st:n.s.name};if(v.ok)S.tideShift=v.med*MIN}}catch(e){}}}
  if(S.tideShift!==prev){for(const c of [condCache,dayCache,serCache,rateCache])for(const k in c)delete c[k];if(S.tab==='dash'&&S.loc)renderDash()}
}
// app iOS (headless): không bắt chờ KTTV – dự báo hiện ngay, đường triều tự dời khi bản tin về (renderDash báo vẽ lại)
(function(){const f=fetchData;fetchData=async function(){await f();const k=(async()=>{await loadKTTV();await kttvApplyShift()})();if(typeof CN_HEADLESS==='undefined')await k}})();
function kttvCalNote(){const c=S.tideCal;if(!c)return'';
  if(c.ok)return`<div class="tip" style="font-size:12.5px">Đồ thị đã <b>dời ${c.med>0?'+':''}${c.med} phút</b> theo KTTV: so ${c.n} lần nước lớn/ròng tại trạm ${esc(c.st)}, mô hình Open-Meteo ${c.med>0?'sớm':'muộn'} hơn ổn định (lệch chuẩn ${c.sd} phút).</div>`;
  return`<div class="tip warn" style="font-size:12.5px">Không dời đồ thị: tại trạm ${esc(c.st)} mô hình và KTTV lệch không ổn định (${c.n} lần so${c.sd!=null?`, lệch chuẩn ${c.sd} phút`:''}). Ưu tiên giờ trong bản tin KTTV.</div>`}

// Gắn vào thẻ thuỷ triều (app.js renderTide)
(function(){const f=renderTide;renderTide=function(now,d0){f(now,d0);const h=kttvHTML(d0);if(!h)return;const el=$('tideBody');if(!el)return;
  el.querySelectorAll('.tip.sun').forEach(t=>{if(/Nguồn chính thức Việt Nam/.test(t.textContent))t.remove()});
  el.insertAdjacentHTML('beforeend',h.replace('<div class="hint" style="line-height:1.55">',(hasTide()?kttvCalNote():'')+'<div class="hint" style="line-height:1.55">'));if(!hasTide())$('tideTag').textContent='bản tin KTTV'}})();
document.addEventListener('DOMContentLoaded',()=>{loadKTTV().then(d=>{if(d&&S.tab==='dash'&&S.loc)renderDash()})});
(function(){const f=refresh;refresh=async function(m){await loadKTTV();return f(m)}})();


//@@MODULE fresh
// ================= ĐỘ MỚI DỮ LIỆU LOÀI (≤ 6 tháng) =================
// Mỗi bằng chứng "loài X có ở đây" mang ngày ghi nhận gần nhất. Chỉ ghi nhận trong FRESH_DAYS ngày mới được coi
// là dữ liệu hiện tại; khảo sát khoa học, GBIF và danh sách tổng hợp là dữ liệu cũ (vẫn hiện, ghi rõ năm).
const FRESH_DAYS=183;
const freshCut=()=>Date.now()-FRESH_DAYS*DAY;
const isFresh=t=>t&&t>=freshCut();
const fmtD=t=>{const d=new Date(t);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()};
const isoDay=t=>new Date(t).toISOString().slice(0,10);

// ---- iNaturalist 6 tháng gần nhất: số lượt & ngày quan sát gần nhất cho từng loài ----
async function fetchINatFresh(){
  const L=S.loc;if(!L)return;const key=S.water+'|'+L.lat.toFixed(3)+','+L.lon.toFixed(3);
  const c=(store.get('inatfresh')||{})[key];if(c&&Date.now()-c.at<DAY){S.inatFresh=c;renderFishHere();return}
  S.inatFresh={status:'loading'};
  try{const rad=12;const sp={};let total=0;
    for(let page=1;page<=3;page++){
      const j=await getJSON(`https://api.inaturalist.org/v1/observations?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii${S.water!=='ngot'?',Mollusca':''}&verifiable=true&d1=${isoDay(freshCut())}&order_by=observed_on&order=desc&per_page=200&page=${page}`,15000);
      total=j.total_results||0;
      for(const o of j.results||[]){const k=speciesFor(o.taxon&&o.taxon.name);const t=Date.parse(o.observed_on||o.time_observed_at||'');if(!k||!t)continue;const e=sp[k]||(sp[k]={n:0,last:0});e.n++;if(t>e.last)e.last=t}
      if(page*200>=total)break}
    S.inatFresh={status:'ok',at:Date.now(),rad,total,sp,url:`https://www.inaturalist.org/observations?lat=${L.lat}&lng=${L.lon}&radius=${rad}&iconic_taxa=Actinopterygii&d1=${isoDay(freshCut())}&subview=grid`};
    const all=store.get('inatfresh')||{};all[key]=S.inatFresh;store.set('inatfresh',all);
  }catch(e){S.inatFresh={status:'err'}}
  renderFishHere();
}
(function(){const f=fetchGBIF;fetchGBIF=function(){S.inatFresh=null;fetchINatFresh();return f()}})();

// ---- Ảnh chụp hằng tuần (data/fresh.json – GitHub Actions, tools/fresh_species.js) ----
const FRESH={snap:null};
async function loadFreshSnap(){
  try{const r=await fetch('data/fresh.json',{cache:'no-cache'});if(r.ok){const j=await r.json();if(j&&j.places){FRESH.snap=j;store.set('freshsnap',j)}}}catch(e){}
  if(!FRESH.snap){const c=store.get('freshsnap');if(c&&c.places)FRESH.snap=c}
  return FRESH.snap;
}
// Nơi trong ảnh chụp bao phủ vị trí (điểm câu ≤ r km, vùng khảo sát ≤ r km); ưu tiên nơi gần nhất
function snapHere(lat,lon){const D=FRESH.snap;if(!D)return null;let b=null;
  for(const [id,p] of Object.entries(D.places)){const d=dist(lat,lon,p.lat,p.lon);if(d<=p.r&&(!b||d<b.d))b={id,p,d}}return b}
function snapAge(){const D=FRESH.snap;return D&&D.updated?Date.now()-Date.parse(D.updated):null}
document.addEventListener('DOMContentLoaded',()=>{loadFreshSnap().then(d=>{if(d&&S.tab==='dash'&&S.loc)renderFishHere()})});


//@@MODULE sources
// ================= NGUỒN BỔ SUNG & GỘP NGUỒN =================
// • Lưu vực: data/basins.json – Tedesco et al. 2017 (CC0), loài theo lưu vực sông (dữ liệu cũ, lớp nền)
// • Thả giống: data/stocking.json – tin thả cá tái tạo nguồn lợi (GitHub Actions đọc RSS hằng ngày)
// • Gộp nguồn: mỗi nhóm nguồn độc lập xác nhận cùng một loài → cộng điểm; hiện "✔ N nguồn độc lập".
const XSRC={basins:null,stock:null};
async function loadXSrc(){
  for(const [k,f] of [['basins','data/basins.json'],['stock','data/stocking.json']]){
    try{const r=await fetch(f,{cache:'no-cache'});if(r.ok){XSRC[k]=await r.json();store.set('x_'+k,XSRC[k])}}catch(e){}
    if(!XSRC[k])XSRC[k]=store.get('x_'+k)}
}
// điểm trong đa giác (ray casting); poly: [[ [lon,lat],… ]] (vòng ngoài)
function inRing(lon,lat,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi)+xi))c=!c}return c}
function basinsAt(lat,lon){const B=XSRC.basins;if(!B)return[];return B.basins.filter(b=>b.poly.some(p=>inRing(lon,lat,p[0])))}
const STOCK_R={hồ:15,'vịnh':20,'đầm':15,'đầm phá':20,'phá':20,'vùng biển':20};
function stockNear(lat,lon,days=730){const D=XSRC.stock;if(!D)return[];const cut=Date.now()-days*DAY;
  return D.events.filter(e=>e.place&&e.place.lat!=null&&Date.parse(e.date)>=cut&&dist(lat,lon,e.place.lat,e.place.lon)<=(STOCK_R[e.place.type]||15))}
// tin thả cá trên một con sông/hồ cùng tên với điểm câu (không có toạ độ chính xác)
function stockSameWater(name){const D=XSRC.stock;if(!D)return[];const f=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();const n=f(name);
  return D.events.filter(e=>!e.place&&e.place_text&&n.includes(f(e.place_text)))}
const stockLabel=e=>`🐟 Thả giống ${fmtD(Date.parse(e.date))}${e.count?` (${e.count.v.toLocaleString('vi-VN')} ${e.count.u})`:''}`;

// Bằng chứng cho "Ở đây có cá gì?" (gọi từ where.js evidence)
function srcEvidence(add,pond){if(!S.loc)return;
  for(const b of basinsAt(S.loc.lat,S.loc.lon))for(const [k,st] of Object.entries(b.sp))add(k,10,`📚 Lưu vực ${b.n} – ${st} (Tedesco 2017)`,0,0,2017);
  for(const e of stockNear(S.loc.lat,S.loc.lon))for(const k of e.species)add(k,isFresh(Date.parse(e.date))?30:12,`${stockLabel(e)} – ${e.place.name}`,0,Date.parse(e.date));
}
// Gộp: số nhóm nguồn độc lập (theo biểu tượng đầu nhãn) → cộng điểm
const SRC_CAT={'🎣':'Bạn','📷':'iNaturalist','🔬':'Khảo sát','🌐':'GBIF/OBIS','📍':'Điểm câu','🐠':'Pha bắt','🐟':'Thả giống','📚':'Lưu vực'};
function srcCats(tags){return[...new Set(tags.map(t=>[...t.trim()][0]).filter(c=>SRC_CAT[c]))]}
function fuseEvidence(ev){for(const k in ev){const e=ev[k];const c=srcCats(e.t);e.n=c.length;e.cats=c.map(x=>SRC_CAT[x]);if(c.length>1)e.s+=Math.min(36,(c.length-1)*12)}}
const fuseNote=e=>e.n>=2?`<span style="color:var(--teal);font-weight:700"> · ✔ ${e.n} nguồn độc lập</span>`:'';
function stockCard(){if(!S.loc)return'';const ev=stockNear(S.loc.lat,S.loc.lon,365);const sp=nearestSpot(S.loc.lat,S.loc.lon);const same=sp&&sp.d<5?stockSameWater(sp.s[0]):[];
  const all=[...ev,...same.filter(x=>!ev.includes(x))].slice(0,4);if(!all.length)return'';
  return`<div class="tip" style="font-size:12.5px;margin-top:10px"><b>🐟 Thả cá tái tạo gần đây</b>${all.map(e=>`<div style="margin-top:4px">${fmtD(Date.parse(e.date))} · ${esc(e.place?e.place.name:e.place_text)}${e.province?' ('+esc(e.province)+')':''}${e.count?` · ${e.count.v.toLocaleString('vi-VN')} ${e.count.u}`:''}${e.species.length?' · '+e.species.map(k=>FISH[k].n).join(', '):''} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source||'nguồn')}</a>${e.place?'':' <span style="color:var(--mute)">(cùng tên sông/hồ, chưa rõ đoạn)</span>'}</div>`).join('')}<div style="color:var(--mute);margin-top:4px">Nguồn: tin báo chí, tự động đọc hằng ngày. Cá giống thả cần 1–2 năm mới đạt cỡ câu.</div></div>`}
document.addEventListener('DOMContentLoaded',()=>{loadXSrc().then(()=>{if(S.tab==='dash'&&S.loc)renderFishHere()})});


//@@MODULE spots
// ================= ĐIỂM CÂU: ẢNH VỆ TINH THẬT & NGUỒN LOÀI CÁ =================
// Ảnh: ghép ô ảnh vệ tinh Esri World Imagery quanh toạ độ điểm câu (ảnh thật của nơi đó, không phải ảnh cá).
function satThumb(lat,lon,w,h,z=15,dot=true){
  const T=128,Z=z+1,n=2**Z*T;                       // ô 128px ở mức zoom z+1 = sắc nét trên màn hình retina
  const px=(lon+180)/360*n,la=lat*Math.PI/180,py=(1-Math.log(Math.tan(la)+1/Math.cos(la))/Math.PI)/2*n;
  const x0=Math.floor((px-w/2)/T),x1=Math.floor((px+w/2)/T),y0=Math.floor((py-h/2)/T),y1=Math.floor((py+h/2)/T);let g='';
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)g+=`<img src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Z}/${y}/${x}" alt="" loading="lazy" referrerpolicy="no-referrer" style="position:absolute;left:${Math.round(x*T-px+w/2)}px;top:${Math.round(y*T-py+h/2)}px;width:${T}px;height:${T}px;max-width:none">`;
  return`<div class="sat" style="width:${w}px;height:${h}px">${g}${dot?'<i class="satdot"></i>':''}</div>`;
}
const SAT_CREDIT='Ảnh vệ tinh © Esri World Imagery';
(function(){const f=renderMap;renderMap=function(){f();
  document.querySelectorAll('#spotList [data-spot] .ph').forEach(ph=>{const s=SPOTS[+ph.closest('[data-spot]').dataset.spot];if(s)ph.innerHTML=satThumb(s[2],s[3],72,72,14)});
  const sl=$('spotList');if(sl&&sl.querySelector('.sat')&&!sl.querySelector('.satcredit'))sl.insertAdjacentHTML('beforeend',`<div class="hint satcredit">${SAT_CREDIT} – ảnh chụp từ trên cao của khu vực điểm câu.</div>`)}})();

// ---- Nguồn cho danh sách loài ở từng điểm câu ----
const SPOT_R=10; // km
async function spotEvidence(i){
  const s=SPOTS[i],lat=s[2],lon=s[3],key='sp'+i;const all=store.get('spotev2')||{};const c=all[key];if(c&&Date.now()-c.at<DAY)return c;
  // inat/comm: ghi nhận ≤ 6 tháng (có ngày) · gbif: lịch sử (năm mới nhất)
  const ev={at:Date.now(),inat:{},gbif:{},gy:{},comm:{},last:{},inatOk:false,gbifOk:false,commOk:false};
  const seen=(k,t)=>{if(t&&t>(ev.last[k]||0))ev.last[k]=t};
  const jobs=[];
  jobs.push((async()=>{const j=await getJSON(`https://api.inaturalist.org/v1/observations?lat=${lat}&lng=${lon}&radius=${SPOT_R}&iconic_taxa=Actinopterygii${s[4]!=='ngot'?',Mollusca':''}&verifiable=true&d1=${isoDay(freshCut())}&order_by=observed_on&order=desc&per_page=200`,15000);
    for(const o of j.results||[]){const k=speciesFor(o.taxon&&o.taxon.name);const t=Date.parse(o.observed_on||'');if(!k||!t)continue;ev.inat[k]=(ev.inat[k]||0)+1;seen(k,t)}ev.inatOk=true})().catch(()=>{}));
  jobs.push((async()=>{const d=SPOT_R/111;const bx=gbifBox(lat,lon,d);const j=await gbifPage(bx,GBIF_FISH,0);ev.gbifUrl=gbifWebUrl(bx);
    for(const r of j.results||[]){const k=speciesFor(r.species||'')||(r.genus?speciesFor(r.genus+' sp'):null);if(k){ev.gbif[k]=(ev.gbif[k]||0)+1;if(r.year>(ev.gy[k]||0))ev.gy[k]=r.year}}ev.gbifOk=true})().catch(()=>{}));
  await Promise.all(jobs);
  // Mất mạng: dùng ảnh chụp hằng tuần (data/fresh.json) cho phần ≤ 6 tháng
  if(!ev.inatOk&&FRESH.snap){const p=FRESH.snap.places['spot:'+s[0]];if(p){ev.snap=FRESH.snap.updated;for(const [k,v] of Object.entries(p.sp||{})){const t=Date.parse(v.last);if(isFresh(t)){ev.inat[k]=v.n;seen(k,t)}}}}
  if(ev.inatOk||ev.gbifOk){all[key]=ev;store.set('spotev2',all)}
  return ev;
}
function spotSurveys(s){return Object.values(SURVEYS).filter(v=>dist(s[2],s[3],v.lat,v.lon)<=v.r)}
const svYear=v=>{const m=(v.src||'').match(/\((\d{4})\)/);return m?+m[1]:0};
function spotFishHTML(i,ev){
  const s=SPOTS[i];const sv=spotSurveys(s);const ks=[...new Set(s[5])];const cd=typeof cdNear==='function'?cdNear(s[2],s[3],SPOT_R,s[0]):{};
  if(ev){const extra=new Set([...Object.keys(ev.inat),...Object.keys(ev.gbif),...Object.keys(ev.comm)]);sv.forEach(v=>v.sp.forEach(k=>extra.add(k)));
    [...extra].filter(k=>FISH[k]&&!ks.includes(k)&&FISH[k].w.includes(s[4])&&(ev.inat[k]||ev.comm[k]||(ev.gbif[k]||0)>=2)).sort((a,b)=>((ev.inat[b]||0)+(ev.comm[b]||0)*3+(ev.gbif[b]||0))-((ev.inat[a]||0)+(ev.comm[a]||0)*3+(ev.gbif[a]||0))).slice(0,6).forEach(k=>ks.push(k))}
  Object.keys(cd).filter(k=>!ks.includes(k)&&FISH[k].w.includes(s[4])).sort((a,b)=>cd[b].nf-cd[a].nf||cd[b].n-cd[a].n).slice(0,8).forEach(k=>ks.push(k));
  // pha bắt ≤ 6 tháng tính là ghi nhận mới
  const last=k=>Math.max(ev&&ev.last[k]||0,cd[k]&&cd[k].nf?cd[k].last:0);
  const fresh=k=>isFresh(last(k));const cdn=k=>cd[k]?cd[k].nf*1e4+cd[k].n:0;
  ks.sort((a,b)=>fresh(b)-fresh(a)||cdn(b)-cdn(a));
  const nf=ks.filter(fresh).length;
  const rows=ks.map(k=>{const t=[];let oldY=0;
    sv.filter(v=>v.sp.includes(k)).forEach(v=>{const y=svYear(v);oldY=Math.max(oldY,y);t.push(`🔬 <a href="${v.url}" target="_blank" rel="noopener">${esc(v.n)}</a>${y?' ('+y+')':''}`)});
    if(ev&&ev.inat[k])t.push(`📷 iNaturalist ${ev.inat[k]}`);if(ev&&ev.gbif[k]){oldY=Math.max(oldY,ev.gy[k]||0);t.push(`🌐 GBIF ${ev.gbif[k]}${ev.gy[k]?' (mới nhất '+ev.gy[k]+')':''}`)}if(ev&&ev.comm[k])t.push(`👥 ${ev.comm[k]} pha bắt`);
    if(cd[k]){t.push(`🐠 ${cd[k].n} pha bắt${cd[k].nf?` (${cd[k].nf} trong 6 tháng)`:''}`);if(!cd[k].nf)oldY=Math.max(oldY,new Date(cd[k].last).getFullYear())}
    if(typeof basinsAt==='function'){for(const b of basinsAt(s[2],s[3]))if(b.sp[k])t.push(`📚 Lưu vực ${esc(b.n)} (${b.sp[k]})`);for(const e of stockNear(s[2],s[3]))if(e.species.includes(k)){t.push(stockLabel(e));if(ev&&isFresh(Date.parse(e.date))&&Date.parse(e.date)>(ev.last[k]||0))ev.last[k]=Date.parse(e.date)}}
    const nc=typeof srcCats==='function'?srcCats(t.map(x=>x.replace(/<[^>]+>/g,''))).length:0;
    const inList=s[5].includes(k);
    const fl=!ev&&!cd[k]?'':fresh(k)?`<div style="font-size:11.5px;color:var(--teal);margin-top:2px">🕒 Ghi nhận gần nhất ${fmtD(last(k))}</div>`:`<div style="font-size:11.5px;color:#C9A86B;margin-top:2px">🕒 Chưa có ghi nhận trong 6 tháng${oldY?' · nguồn gần nhất năm '+oldY:''}</div>`;
    const fz=nc>=2?`<div style="font-size:11.5px;color:var(--teal);font-weight:700;margin-top:2px">✔ ${nc} nguồn độc lập</div>`:'';
    return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card)">${fishArt(k,48)}<div style="min-width:0;flex:1"><b>${FISH[k].n}</b>
      <div style="font-size:11.5px;color:var(--mute);margin-top:2px;line-height:1.5">${t.length?t.join(' · '):ev?'Chưa có nguồn kiểm chứng – Con Nước tổng hợp':'Đang tra nguồn…'}${inList?'':' · <span style="color:var(--teal)">ghi nhận thêm</span>'}</div>${fl}${fz}</div></div>`}).join('');
  const src=[];
  sv.forEach(v=>src.push(`🔬 <a href="${v.url}" target="_blank" rel="noopener">${esc(v.src)}</a> <span style="color:#C9A86B">(dữ liệu cũ)</span>`));
  if(ev&&ev.inatOk)src.push(`📷 <a href="https://www.inaturalist.org/observations?lat=${s[2]}&lng=${s[3]}&radius=${SPOT_R}&iconic_taxa=Actinopterygii&d1=${isoDay(freshCut())}&subview=grid" target="_blank" rel="noopener">iNaturalist 6 tháng gần nhất</a>: ảnh người dân chụp & cộng đồng định danh trong ${SPOT_R} km (số = lượt quan sát, từ ${fmtD(freshCut())})`);
  else if(ev&&ev.snap)src.push(`📷 iNaturalist 6 tháng – theo ảnh chụp dữ liệu ngày ${fmtD(Date.parse(ev.snap))} (đang ngoại tuyến)`);
  if(ev&&ev.gbifOk&&ev.gbifUrl)src.push(`🌐 <a href="${ev.gbifUrl}" target="_blank" rel="noopener">GBIF</a>: mẫu bảo tàng & khảo sát quốc tế trong ~${SPOT_R} km – mọi năm (số = bản ghi, tối đa 300 bản ghi đầu)`);
  if(ev&&ev.commOk)src.push(`👥 Cộng đồng Con Nước: pha bắt người dùng chia sẻ trong ${SPOT_R} km, 6 tháng (chưa kiểm chứng)`);
  {const n=Object.values(cd).reduce((a,e)=>a+e.n,0);if(n)src.push(`🐠 Pha bắt: ${n} pha bắt có ngày giờ trong ${SPOT_R} km (dữ liệu câu cá cộng đồng, số = pha bắt)`)}
  src.push('📍 Con Nước tổng hợp: danh sách loài, mô tả và mùa câu ban đầu của điểm – tham khảo từ kinh nghiệm câu phổ biến, không có tài liệu gốc, không ghi ngày');
  if(ev&&!ev.inatOk&&!ev.gbifOk&&!ev.snap)src.push('⚠️ Không tra được iNaturalist/GBIF (mất mạng?) – thử lại sau');
  if(typeof basinsAt==='function'){const bs=basinsAt(s[2],s[3]);if(bs.length)src.splice(src.length-1,0,`📚 <a href="${XSRC.basins.url}" target="_blank" rel="noopener">Lưu vực ${bs.map(b=>esc(b.n)).join(', ')}</a> – Tedesco và cs. 2017 (CC0, dữ liệu cũ)`)}
  const stk=typeof stockNear==='function'?[...stockNear(s[2],s[3]),...stockSameWater(s[0])]:[];
  const stkHTML=stk.length?`<div class="tip" style="font-size:12.5px;margin-top:8px"><b>🐟 Thả cá tái tạo</b>${stk.slice(0,4).map(e=>`<div style="margin-top:3px">${fmtD(Date.parse(e.date))} · ${esc(e.place?e.place.name:e.place_text)}${e.province?' ('+esc(e.province)+')':''}${e.count?' · '+e.count.v.toLocaleString('vi-VN')+' '+e.count.u:''}${e.species.length?' · '+e.species.map(x=>FISH[x].n).join(', '):''} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source||'nguồn')}</a></div>`).join('')}</div>`:'';
  const sum=ev||Object.keys(cd).length?`<div class="freshsum"><b>${nf}</b>/${ks.length} loài có ghi nhận trong 6 tháng qua (tính từ ${fmtD(freshCut())})</div>`:'';
  return`${sum}<div class="list" style="margin-top:8px">${rows}</div>${stkHTML}<details style="margin-top:8px" open><summary style="font-size:12.5px;color:var(--mute);cursor:pointer">Nguồn dữ liệu</summary><div class="hint" style="line-height:1.6">${src.join('<br>')}</div></details>`;
}
(function(){const f=openSpot;openSpot=function(i){f(i);const body=$('detBody');const s=SPOTS[i];
  body.insertAdjacentHTML('afterbegin',`<div class="satwide">${satThumb(s[2],s[3],Math.min(body.clientWidth||340,560),170,15)}<small>${SAT_CREDIT}</small></div>`);
  const h4=[...body.querySelectorAll('h4')].find(x=>/Loài thường gặp/.test(x.textContent));
  if(h4){h4.innerHTML='Loài cá ở điểm này <span style="font-size:11.5px;color:var(--mute);font-weight:500">· kèm nguồn</span>';const ch=h4.nextElementSibling;
    const box=document.createElement('div');box.id='spotFish';box.innerHTML=spotFishHTML(i,null);ch.replaceWith(box);
    spotEvidence(i).then(ev=>{const b=$('spotFish');if(b&&!$('detSheet').classList.contains('hidden'))b.innerHTML=spotFishHTML(i,ev)})}
  const tipTxt=[...body.querySelectorAll('.tip')].find(x=>x.textContent.trim()===s[6]);if(tipTxt)tipTxt.insertAdjacentHTML('beforeend','<div style="font-size:11.5px;color:var(--mute);margin-top:4px">Mô tả: Con Nước tổng hợp</div>');
}})();


//@@MODULE mvt
// ================= GIẢI MÃ Ô BẢN ĐỒ VECTOR (Mapbox Vector Tile / protobuf) =================
// Dùng cho lớp sông/kênh/rạch từ OpenFreeMap (dữ liệu OpenStreetMap, schema OpenMapTiles) – không cần thư viện ngoài.
function mvtDecode(buf,z,x,y,want){const b=new Uint8Array(buf);let p=0;
  const varint=()=>{let r=0,s=0,c;do{c=b[p++];r+=(c&0x7f)*2**s;s+=7}while(c&0x80);return r};
  const skip=t=>{if(t===0)varint();else if(t===1)p+=8;else if(t===2){const l=varint();p+=l}else if(t===5)p+=4};
  const td=new TextDecoder(),str=e=>td.decode(b.subarray(p,e));
  const layers={};const end0=b.length;
  while(p<end0){const k=varint(),f=k>>3,t=k&7;if(f!==3||t!==2){skip(t);continue}const L=varint(),le=p+L;
    let name='',ext=4096;const keys=[],vals=[],feats=[];
    while(p<le){const k2=varint(),f2=k2>>3,t2=k2&7;
      // tên lớp đứng đầu (theo đặc tả) → lớp không cần thì nhảy qua luôn, khỏi giải mã đối tượng (ô thành phố có nhà, đường… nặng tới ~0,7 MB)
      if(f2===1&&t2===2){const l=varint();name=str(p+l);p+=l;if(want&&!want.includes(name)){p=le;break}}
      else if(f2===3&&t2===2){const l=varint();keys.push(str(p+l));p+=l}
      else if(f2===4&&t2===2){const l=varint(),ve=p+l;let v=null;while(p<ve){const k3=varint(),f3=k3>>3,t3=k3&7;
          if(f3===1){const l3=varint();v=str(p+l3);p+=l3}else if(f3===2){v=new DataView(b.buffer,b.byteOffset+p,4).getFloat32(0,true);p+=4}
          else if(f3===3){v=new DataView(b.buffer,b.byteOffset+p,8).getFloat64(0,true);p+=8}else if(f3===6){const n=varint();v=(n%2?-(n+1)/2:n/2)}else if(f3===4||f3===5){v=varint()}else if(f3===7){v=!!varint()}else skip(t3)}vals.push(v)}
      else if(f2===5&&t2===0)ext=varint();
      else if(f2===2&&t2===2){const l=varint(),fe=p+l;const ft={tags:[],type:0,geom:[]};
        while(p<fe){const k3=varint(),f3=k3>>3,t3=k3&7;
          if(f3===2&&t3===2){const l3=varint(),e3=p+l3;while(p<e3)ft.tags.push(varint())}
          else if(f3===3)ft.type=varint();else if(f3===4&&t3===2){const l3=varint(),e3=p+l3;while(p<e3)ft.geom.push(varint())}else skip(t3)}
        feats.push(ft)}
      else skip(t2)}
    if(want&&!want.includes(name))continue;
    const n2=2**z,toLL=(gx,gy)=>{const X=(x+gx/ext)/n2,Y=(y+gy/ext)/n2;return[+(Math.atan(Math.sinh(Math.PI*(1-2*Y)))*180/Math.PI).toFixed(6),+(X*360-180).toFixed(6)]};
    layers[name]=feats.map(ft=>{const props={};for(let i=0;i<ft.tags.length;i+=2)props[keys[ft.tags[i]]]=vals[ft.tags[i+1]];
      const parts=[];let cx=0,cy=0,cur=null,i=0;const g=ft.geom;
      while(i<g.length){const c=g[i++],id=c&7,cnt=c>>3;
        if(id===1||id===2){for(let j=0;j<cnt;j++){const dx=g[i++],dy=g[i++];cx+=(dx>>>1)^-(dx&1);cy+=(dy>>>1)^-(dy&1);if(id===1){cur=[];parts.push(cur)}cur.push(toLL(cx,cy))}}
        else if(id===7&&cur&&cur.length)cur.push(cur[0])}
      return{type:ft.type,props,parts}})}
  return layers}
const lon2tile=(lon,z)=>Math.floor((lon+180)/360*2**z),lat2tile=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z)};
if(0&&typeof module!=='undefined')module.exports={mvtDecode,lon2tile,lat2tile};


//@@MODULE osmtiles
// ================= SÔNG / KÊNH / RẠCH TỪ Ô BẢN ĐỒ VECTOR (OpenFreeMap – dữ liệu OpenStreetMap) =================
// Thay cho Overpass (hay quá tải trên mạng di động): ô tĩnh qua CDN, ~20 KB/ô, có waterway (river/canal/stream/drain/ditch
// kèm tên, giữ hướng vẽ = hướng chảy), water (mặt nước), landuse (khu công nghiệp, dân cư…). Mức chi tiết tối đa z14.
const VT={tpl:null,cache:new Map(),pending:new Map(),Z:14};
async function vtTemplate(){if(VT.tpl)return VT.tpl;const c=store.get('vt_tpl');
  try{const r=await fetch('https://tiles.openfreemap.org/planet',{cache:'no-cache'});const j=await r.json();VT.tpl=j.tiles[0];store.set('vt_tpl',VT.tpl)}catch(e){VT.tpl=c||'https://tiles.openfreemap.org/planet/20261101_080013_pt/{z}/{x}/{y}.pbf'}return VT.tpl}
async function vtTile(x,y,z=VT.Z){const k=z+'/'+x+'/'+y;if(VT.cache.has(k))return VT.cache.get(k);if(VT.pending.has(k))return VT.pending.get(k);
  const pr=(async()=>{const tpl=await vtTemplate();const c=new AbortController();const t=setTimeout(()=>c.abort(),12000);
    try{const r=await fetch(tpl.replace('{z}',z).replace('{x}',x).replace('{y}',y),{signal:c.signal});if(r.status===204||r.status===404)return{};if(!r.ok)throw new Error('ô bản đồ '+r.status);
      const L=mvtDecode(await r.arrayBuffer(),z,x,y,['waterway','water','landuse']);if(VT.cache.size>250)VT.cache.delete(VT.cache.keys().next().value);VT.cache.set(k,L);return L}
    finally{clearTimeout(t);VT.pending.delete(k)}})();
  VT.pending.set(k,pr);return pr}
function vtTilesFor(s,w,n,e,z=VT.Z){const x0=lon2tile(w,z),x1=lon2tile(e,z),y0=lat2tile(n,z),y1=lat2tile(s,z);const out=[];for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)out.push([x,y]);return out}
// Vùng nước trong khung: lines = đường sông/kênh/rạch (giữ hướng), polys = mặt nước
const VT_WW={river:'river',canal:'canal',stream:'stream',drain:'drain',ditch:'ditch'};
// mức ô lớn nhất ≤ z mà khung cần ≤ max ô (tránh "khung quá rộng" khi phần lẻ mức zoom làm số ô vượt ngưỡng)
function vtFitZ(s,w,n,e,z,max=36){while(z>9&&vtTilesFor(s,w,n,e,z).length>max)z--;return z}
async function vtWater(s,w,n,e,opt={}){let tz=opt.z||VT.Z;if(opt.fit)tz=vtFitZ(s,w,n,e,tz);const tiles=vtTilesFor(s,w,n,e,tz);if(tiles.length>36)throw new Error('khung quá rộng');
  const res=await Promise.allSettled(tiles.map(([x,y])=>vtTile(x,y,tz)));const lines=[],polys=[],land=[];let bad=0;
  for(let ti=0;ti<res.length;ti++){const r=res[ti];if(r.status!=='fulfilled'){bad++;continue}const L=r.value||{};
    // opt.clip (bản đồ): cắt đúng mép ô – ô vector có vùng đệm tràn sang ô bên cạnh → mặt nước chồng nhau, viền thẳng ngang/dọc
    const B=opt.clip?vtBounds(tiles[ti][0],tiles[ti][1],tz):null;
    for(const f of L.waterway||[]){const c=VT_WW[f.props.class];if(!c||(opt.big&&!['river','canal'].includes(c)))continue;const tags={waterway:c,name:f.props.name||f.props['name:latin']||''};
      for(const g0 of f.parts)for(const g of B?clipLine(g0,B):[g0])if(g.length>1)lines.push({tags,g})}
    for(const f of L.water||[]){const c=f.props.class;if(c==='swimming_pool'||c==='ocean')continue;
      // MVT: vòng ngoài & vòng trong (đảo) phân biệt theo chiều vẽ – tách thành nhiều đa giác (vòng ngoài + các lỗ của nó)
      for(const rings0 of B?mvtPolys(f.parts):[f.parts.filter(g=>g.length>3)]){if(!rings0.length)continue;const outer=B?clipRing(rings0[0],B):rings0[0];if(outer.length<4)continue;
        const rings=[outer,...rings0.slice(1).map(g=>B?clipRing(g,B):g).filter(g=>g.length>3)];polys.push({tags:{natural:'water',water:c==='lake'?'lake':c==='river'?'river':c==='pond'?'pond':c||'',name:f.props.name||''},rings})}}
    if(opt.land)for(const f of L.landuse||[]){const rings=f.parts.filter(g=>g.length>3);if(rings.length)land.push({cls:f.props.class,name:f.props.name||'',rings})}}
  if(bad===tiles.length)throw new Error('không tải được ô bản đồ vector');
  return{lines:opt.clip?stitchLines(lines):lines,polys,land,bad,z:tz}}
// ---- cắt theo mép ô (toạ độ [lat,lon]; mép ô Mercator là đường lat/lon hằng nên cắt thẳng trên lat/lon là đúng) ----
function vtBounds(x,y,z){const n=2**z,lat=t=>{const r=Math.PI*(1-2*t/n);return Math.atan(Math.sinh(r))*180/Math.PI};return{S:lat(y+1),N:lat(y),W:x/n*360-180,E:(x+1)/n*360-180}}
// Sutherland–Hodgman: vòng kín (đầu = cuối) → vòng kín đã cắt ([] nếu nằm ngoài)
function clipRing(r,B){let p=r.slice(0,r.length>1&&r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1]?-1:r.length);
  const E=[[q=>q[1]>=B.W,(a,b)=>{const t=(B.W-a[1])/(b[1]-a[1]);return[a[0]+t*(b[0]-a[0]),B.W]}],[q=>q[1]<=B.E,(a,b)=>{const t=(B.E-a[1])/(b[1]-a[1]);return[a[0]+t*(b[0]-a[0]),B.E]}],
    [q=>q[0]>=B.S,(a,b)=>{const t=(B.S-a[0])/(b[0]-a[0]);return[B.S,a[1]+t*(b[1]-a[1])]}],[q=>q[0]<=B.N,(a,b)=>{const t=(B.N-a[0])/(b[0]-a[0]);return[B.N,a[1]+t*(b[1]-a[1])]}]];
  for(const [ins,cut] of E){if(!p.length)break;const o=[];for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],ia=ins(a),ib=ins(b);if(ib){if(!ia)o.push(cut(a,b));o.push(b)}else if(ia)o.push(cut(a,b))}p=o}
  return p.length>2?[...p,p[0]]:[]}
// Liang–Barsky từng đoạn: đường → các phần nằm trong ô
function clipLine(g,B){const out=[];let cur=null;
  for(let i=1;i<g.length;i++){const a=g[i-1],b=g[i],dy=b[0]-a[0],dx=b[1]-a[1];let t0=0,t1=1,ok=true;
    for(const [p,q] of [[-dx,a[1]-B.W],[dx,B.E-a[1]],[-dy,a[0]-B.S],[dy,B.N-a[0]]]){if(p===0){if(q<0){ok=false;break}continue}const t=q/p;if(p<0){if(t>t1){ok=false;break}if(t>t0)t0=t}else{if(t<t0){ok=false;break}if(t<t1)t1=t}}
    if(!ok){cur=null;continue}const P=t=>t===0?a:t===1?b:[a[0]+t*dy,a[1]+t*dx];
    if(!cur||t0>0){cur=[P(t0)];out.push(cur)}cur.push(P(t1));if(t1<1)cur=null}
  return out.filter(c=>c.length>1)}
// MVT đa giác: vòng chiều dương (diện tích > 0 trên lưới ô, y hướng xuống ≡ lat hướng lên đảo dấu) = vòng ngoài, các vòng sau nó là lỗ
function mvtPolys(parts){const A=r=>{let s=0;for(let i=1;i<r.length;i++)s+=(r[i][1]-r[i-1][1])*(r[i][0]+r[i-1][0]);return s};const out=[];let sg=0;
  for(const r of parts){if(r.length<4)continue;const a=A(r);if(!out.length||(Math.sign(a)===sg)){if(!out.length)sg=Math.sign(a)||1;out.push([r])}else out[out.length-1].push(r)}return out}
// nối các phần cùng con sông bị cắt ở mép ô (đầu – cuối trùng nhau ≤ ~2 m)
function stitchLines(lines){const k=q=>q[0].toFixed(5)+','+q[1].toFixed(5),near=(a,b)=>Math.abs(a[0]-b[0])<2e-5&&Math.abs(a[1]-b[1])<2e-5;
  const same=(a,b)=>a.tags.waterway===b.tags.waterway&&a.tags.name===b.tags.name;const live=lines.map(l=>({tags:l.tags,g:l.g.slice()}));
  for(let pass=0;pass<2;pass++){const byStart=new Map();for(const l of live)if(l.g){const kk=k(l.g[0]);(byStart.get(kk)||byStart.set(kk,[]).get(kk)).push(l)}
    for(const l of live){if(!l.g)continue;for(let guard=0;guard<50;guard++){const e=l.g[l.g.length-1];const c=(byStart.get(k(e))||[]).find(m=>m!==l&&m.g&&same(m,l)&&near(m.g[0],e));if(!c)break;l.g.push(...c.g.slice(1));c.g=null}}}
  return live.filter(l=>l.g)}
// điểm trong đa giác nhiều vòng (chẵn–lẻ: vòng trong = đảo/cồn)
function inRings(p,rings){let c=false;for(const r of rings){for(let i=0,j=r.length-1;i<r.length;j=i++){const [yi,xi]=r[i],[yj,xj]=r[j];if(((yi>p[0])!==(yj>p[0]))&&(p[1]<(xj-xi)*(p[0]-yi)/(yj-yi)+xi))c=!c}}return c}
// điểm đại diện của đa giác (lấy mẫu đỉnh, để đo khoảng cách tới dòng chảy)
const ringPts=(rings,n=40)=>{const a=rings.flat();if(a.length<=n)return a;const st=a.length/n;return Array.from({length:n},(_,i)=>a[Math.floor(i*st)])};
const ringCenter=rings=>{const a=rings[0];let la=0,lo=0;for(const q of a){la+=q[0];lo+=q[1]}return[la/a.length,lo/a.length]};
// ---- mạng sông cho lớp "An toàn ăn cá" (bản đồ iOS) ----
// Vào: lines [{g,ww,name,…}], polys [{rings}]. Ra: lines tách thành các đoạn TRONG / NGOÀI mặt nước
//  · ip = chỉ số mặt nước chứa đoạn (−1: ngoài) – đường tim sông nằm trong đa giác sông không vẽ thành nét mảnh nữa,
//    mà dùng để tô dải màu bên trong mặt nước (đường tim nhánh sông chạy vào sông chính = vệt hoà trộn ở cửa nhánh);
//  · j0/j1 = chỗ nối ở đầu / cuối đoạn: [đoạn khác, đỉnh của nó, 1 = cùng dòng nước (nối tiếp) | 0 = nhánh đổ vào];
//  · polys thêm w = bề rộng ước lượng (m) = 2·diện tích / chu vi.
function waterTopo(lines,polys){const M=111320,cosL=Math.cos(((polys[0]&&polys[0].rings[0][0][0])||(lines[0]&&lines[0].g[0][0])||10)*Math.PI/180);
  const dm=(a,b)=>Math.hypot((a[0]-b[0])*M,(a[1]-b[1])*M*cosL);
  // chia nhỏ đoạn > 60 m (dải màu đổi dần theo khoảng cách cần đủ điểm)
  const dens=g=>{const o=[g[0]];for(let i=1;i<g.length;i++){const n=Math.ceil(dm(g[i-1],g[i])/60);for(let k=1;k<n;k++)o.push([+(g[i-1][0]+(g[i][0]-g[i-1][0])*k/n).toFixed(6),+(g[i-1][1]+(g[i][1]-g[i-1][1])*k/n).toFixed(6)]);o.push(g[i])}return o};
  // lưới bao các mặt nước (ô 0,01°)
  const C=.01,grid=new Map(),cell=(la,lo)=>Math.floor(la/C)+':'+Math.floor(lo/C);
  const pb=polys.map((p,i)=>{let s=90,w=180,n=-90,e=-180;for(const q of p.rings[0]){if(q[0]<s)s=q[0];if(q[0]>n)n=q[0];if(q[1]<w)w=q[1];if(q[1]>e)e=q[1]}
    for(let a=Math.floor(s/C);a<=Math.floor(n/C);a++)for(let b=Math.floor(w/C);b<=Math.floor(e/C);b++){const k=a+':'+b;(grid.get(k)||grid.set(k,[]).get(k)).push(i)}return[s,w,n,e]});
  const inPoly=q=>{for(const i of grid.get(cell(q[0],q[1]))||[]){const b=pb[i];if(q[0]<b[0]||q[0]>b[2]||q[1]<b[1]||q[1]>b[3])continue;if(inRings(q,polys[i].rings))return i}return-1};
  // bề rộng mặt nước
  for(const p of polys){const r=p.rings[0];let A=0,P=0;for(let i=1;i<r.length;i++){const x0=r[i-1][1]*M*cosL,y0=r[i-1][0]*M,x1=r[i][1]*M*cosL,y1=r[i][0]*M;A+=x0*y1-x1*y0;P+=Math.hypot(x1-x0,y1-y0)}
    p.w=Math.round(Math.max(5,Math.min(3000,P>0?Math.abs(A)/P*2:5)))}
  // tách đường theo trong / ngoài mặt nước (điểm cắt tìm bằng chia đôi đoạn)
  const out=[];
  lines.forEach((l,li)=>{const g=l.g,ins=g.map(inPoly);let cur=[g[0]],ip=ins[0];const runs=[];
    for(let i=1;i<g.length;i++){if(ins[i]===ip){cur.push(g[i]);continue}
      let a=g[i-1],b=g[i];for(let k=0;k<10;k++){const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(inPoly(m)===ip)a=m;else b=m}
      const x=[+a[0].toFixed(6),+a[1].toFixed(6)];cur.push(x);runs.push({g:cur,ip});cur=[x,g[i]];ip=ins[i]}
    runs.push({g:cur,ip});
    // bỏ mẩu ngắn < 15 m kẹp giữa (sai số mép) – gộp vào đoạn trước
    const rs=[];for(const r of runs){let L=0;for(let i=1;i<r.g.length;i++)L+=dm(r.g[i-1],r.g[i]);if(rs.length&&L<15){rs[rs.length-1].g.push(...r.g.slice(1));continue}rs.push(r)}
    rs.forEach((r,k)=>out.push({...l,g:dens(r.g),ip:r.ip,_o:li,_k:k}))});
  // chỗ nối: đầu/cuối mỗi đoạn ↔ đỉnh gần nhất (≤ 15 m) của đoạn khác
  const V=1.5e-4,vg=new Map(),vk=(la,lo)=>Math.floor(la/V)+':'+Math.floor(lo/V);
  out.forEach((l,li)=>l.g.forEach((q,vi)=>{const k=vk(q[0],q[1]);(vg.get(k)||vg.set(k,[]).get(k)).push([li,vi])}));
  const named=(a,b)=>a.name&&a.name===b.name;
  for(let li=0;li<out.length;li++){const l=out[li];
    for(const [end,vi] of [['j0',0],['j1',l.g.length-1]]){const q=l.g[vi];let best=null;const a=Math.floor(q[0]/V),b=Math.floor(q[1]/V);
      for(let x=a-1;x<=a+1;x++)for(let y=b-1;y<=b+1;y++)for(const [oi,ov] of vg.get(x+':'+y)||[]){if(oi===li)continue;const o=out[oi],d=dm(q,o.g[ov]);if(d>15)continue;
        const oEnd=ov===0||ov===o.g.length-1,sameLine=o._o===l._o&&Math.abs(o._k-l._k)===1;
        // ưu tiên: đoạn kề của chính con sông > cùng tên > nối đầu–cuối > gần nhất
        const sc=(sameLine?0:named(o,l)?1:oEnd?2:3)*100+d;if(!best||sc<best.sc)best={sc,oi,ov,same:sameLine||named(o,l)||(oEnd&&o.ww===l.ww&&!o.name&&!l.name)?1:0}}
      l[end]=best?[best.oi,best.ov,best.same]:null}}
  // đường tim kênh chạy vào lòng sông nhưng dừng trước tim sông chính (hay gặp ở OSM): nối tới đỉnh gần nhất của
  // đường tim khác cùng nằm trong mặt nước (≤ 2 lần bề rộng + 300 m, chỉ nối vào dòng rộng hơn) → có vệt hoà trộn thay vì nêm màu cụt
  const inner=out.map((l,i)=>[l,i]).filter(([l])=>l.ip>=0);
  for(const [l,li] of inner)for(const [end,vi] of [['j0',0],['j1',l.g.length-1]]){if(l[end])continue;const q=l.g[vi],lim=2*((polys[l.ip]||{}).w||100)+300;let best=null;
    const wl=egW(l,polys);for(const [o,oi] of inner){if(oi===li||o._o===l._o||egW(o,polys)<=wl)continue;for(let k=0;k<o.g.length;k++){const d=dm(q,o.g[k]);if(d<=lim&&(!best||d<best.d))best={d,oi,k}}}
    if(best)l[end]=[best.oi,best.k,0]}
  for(const l of out){delete l._o;delete l._k}
  return out}
// ---- dải màu PHA LOÃNG ô nhiễm (mô hình tham chiếu – Swift EatGrad.field làm y hệt; test m1 kiểm) ----
// Giá trị 0 = ít rủi ro · 1 = hạn chế · 2 = không nên ăn (kết quả eatAt từng đoạn mẫu ~1,2 km), base[đoạn][đỉnh] (null = chưa tính).
// Lưu lượng ước theo bề rộng (Q ~ W^1,5). Ở chỗ nhánh T đổ vào dòng nhận R:
//   nồng độ hoà trộn hoàn toàn c_mix = (Q_T·c_T + Q_R·c_R)/(Q_T + Q_R);
//   trên R: vệt nước nhánh chưa kịp hoà (~15 lần bề rộng nhánh, 300–1.500 m) + vùng hoà trộn (~10 lần bề rộng R, 0,5–4 km – vùng triều nước đẩy qua lại vài km), xuôi dòng mạnh, ngược dòng (triều) ½;
//   trên T: gần cửa nhánh tiến dần về c_mix (nước triều trộn ngược vào nhánh).
// Cùng một dòng nước (2 đoạn mẫu nối nhau): chuyển dần qua ~500 m thay vì đổi màu đột ngột.
const EG={W:{river:120,canal:25,stream:8,drain:4,ditch:3},LS:500};
// kênh/rạch đô thị OSM hay gắn waterway=river (Thị Nghè, Nhiêu Lộc…) → bề rộng theo tên
const egW=(l,polys)=>{const n=(l.name||'').toLowerCase(),d=/^(kênh|kinh|k\.)/.test(n)?25:/^(rạch|r\.|lạch|ngòi|mương)/.test(n)?15:EG.W[l.ww]||5;return d===120&&l.ip>=0&&polys[l.ip]?Math.max(d,polys[l.ip].w||0):d};
function eatGrad(lines,polys,base){const M=111320,cl=(x,a,b)=>Math.max(a,Math.min(b,x));
  const cum=lines.map(l=>{const c=[0],k=Math.cos(l.g[0][0]*Math.PI/180);for(let i=1;i<l.g.length;i++)c.push(c[i-1]+Math.hypot((l.g[i][0]-l.g[i-1][0])*M,(l.g[i][1]-l.g[i-1][1])*M*k));return c});
  const W=lines.map(l=>egW(l,polys)),Q=W.map(w=>w**1.5),at=(li,vi)=>base[li]?base[li][vi]:null;
  const inc=lines.map(()=>[]);   // nhánh đổ vào: [đỉnh nhận, nhánh, đỉnh cửa nhánh]
  lines.forEach((l,li)=>{for(const [j,vi] of [[l.j0,0],[l.j1,l.g.length-1]])if(j&&!j[2])inc[j[0]].push([j[1],li,vi])});
  return lines.map((l,li)=>{const b=base[li]||[],c=cum[li],n=l.g.length;
    const jt=[];for(let i=1;i<n;i++)if(b[i]!=null&&b[i-1]!=null&&b[i]!==b[i-1])jt.push(i);
    return l.g.map((_,g)=>{const s=b[g];if(s==null)return null;let v=s;
      for(const i of jt){const o=g<i?b[i]:b[i-1];v+=(o-s)*.5*Math.exp(-Math.abs(c[i]-c[g])/EG.LS)}
      for(const [j,vi] of [[l.j0,0],[l.j1,n-1]]){if(!j)continue;const o=at(j[0],j[1]),e=b[vi];if(o==null||e==null)continue;const d=Math.abs(c[g]-c[vi]);
        if(j[2])v+=(o-e)*.5*Math.exp(-d/EG.LS);
        else{const mix=(Q[li]*e+Q[j[0]]*o)/(Q[li]+Q[j[0]]);v+=(mix-e)*Math.exp(-d/cl(10*W[li],200,800))}}
      for(const [vi,t,tv] of inc[li]){const cT=at(t,tv),cR=b[vi];if(cT==null||cR==null)continue;const mix=(Q[t]*cT+Q[li]*cR)/(Q[t]+Q[li]);
        const d=Math.abs(c[g]-c[vi])/(g>=vi?1:.5);v+=(mix-cR)*Math.exp(-d/cl(10*W[li],500,4000))+(cT-mix)*.7*Math.exp(-d/cl(15*W[t],300,1500))}
      return Math.round(cl(v,0,2)*100)/100})})}


//@@MODULE think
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


//@@MODULE watermap
// ================= BẢN ĐỒ: GHI NHẬN CÁ & MỌI VÙNG NƯỚC (OSM) =================
// 🐟 Ghi nhận cá: data/occ_vn.json – mọi bản ghi cá có toạ độ ở VN (iNaturalist + GBIF), gộp ô ~2 km, cập nhật hằng tuần.
// 💧 Vùng nước: OpenStreetMap (Overpass) – sông, kênh, rạch, suối, mương, hồ, ao trong khung nhìn (zoom ≥ 13).
//    Chạm một vùng nước → suy ra loài cho đúng vùng nước đó: ghi nhận gần (iNat/GBIF), khảo sát, lưu vực, thả giống,
//    điểm câu, nhật ký của bạn, cộng đồng – lọc theo loại nước (rạch ≠ sông lớn ≠ hồ) và gộp nguồn.
const OCC={data:null,layer:null,on:(()=>{try{return localStorage.getItem('connuoc_occLayer')==='true'}catch(e){return false}})()};const WTR={layer:null,on:true,box:null,els:[],status:''};
async function loadOcc(){if(OCC.data)return OCC.data;try{const r=await fetch('data/occ_vn.json',{cache:'no-cache'});if(r.ok)OCC.data=await r.json()}catch(e){}return OCC.data}
const dParse=d=>!d?0:d.length===4?Date.parse(d+'-07-01'):Date.parse(d);
function mergeCells(cs){const sp={};let i=0,g=0,o=0;for(const c of cs){for(const [k,[n,d]] of Object.entries(c[2])){const e=sp[k]||(sp[k]=[0,'']);e[0]+=n;if(d>e[1])e[1]=d}i+=c[3];g+=c[4];o+=c[5]}return{sp,i,g,o}}
function occNear(lat,lon,km){const D=OCC.data;if(!D)return[];const dl=km/111,dn=dl/Math.cos(lat*Math.PI/180);return D.cells.filter(c=>Math.abs(c[0]-lat)<=dl&&Math.abs(c[1]-lon)<=dn&&dist(lat,lon,c[0],c[1])<=km)}

// ---- loại vùng nước từ thẻ OSM → loại nơi câu của app ----
function habFromTags(t){const ww=t.waterway,w=t.water,n=(t.name||'').toLowerCase();
  // tên tiếng Việt đáng tin hơn thẻ: rạch ở ĐBSCL/TP.HCM hay bị gắn waterway=stream
  if(ww||w==='river'||w==='canal'){if(/^(rạch|kênh|kinh|mương|lạch|ngòi)\b/.test(n))return'kenh';if(/^sông\b/.test(n))return'song';if(/^(suối|khe)\b/.test(n))return'suoi'}
  if(t.landuse==='aquaculture'||w==='fishpond')return/câu/.test(n)?'hocau':'ao';
  if(ww==='river'||w==='river')return'song';if(ww==='canal'||ww==='ditch'||ww==='drain'||w==='canal'||w==='ditch')return'kenh';
  if(ww==='stream')return'suoi';if(ww==='tidal_channel')return'rnm';if(w==='lagoon')return'cuasong';
  if(w==='reservoir'||t.landuse==='reservoir'||w==='lake')return'hochua';if(w==='pond'||t.landuse==='basin')return/câu/.test(n)?'hocau':'ao';
  return/^hồ/.test(n)?'hochua':'ao'}
const habWater=h=>h==='rnm'||h==='cuasong'?'lo':'ngot';
const OSM_KIND0={river:'Sông',canal:'Kênh',ditch:'Mương / rạch',drain:'Mương thoát nước',stream:'Suối',tidal_channel:'Rạch triều'};
// loại theo tên trước (Rạch…, Kênh…), không có tên mới theo thẻ OSM
function wwKind(t){const n=(t.name||'').toLowerCase(),m=n.match(/^(rạch|kênh|kinh|mương|lạch|ngòi|sông|suối|khe)\b/);if(t.waterway&&m)return m[1][0].toUpperCase()+m[1].slice(1);return OSM_KIND0[t.waterway]}

// ---- suy loài cho một vùng nước ----
async function waterSpecies(lat,lon,hab,name){
  const ev={};const add=(k,pts,tag,u,last,old)=>{if(!FISH[k])return;const e=ev[k]||(ev[k]={s:0,t:[],last:0,oldY:0});e.s+=pts;e.t.push(tag);if(u)e.u=1;if(last&&last>e.last)e.last=last;if(old&&old>e.oldY)e.oldY=old};
  const R=hab==='song'||hab==='kenh'||hab==='rnm'?4:hab==='hochua'?5:2;
  const cs=occNear(lat,lon,R);const m=mergeCells(cs);
  for(const [k,[n,d]] of Object.entries(m.sp)){const t=dParse(d);add(k,isFresh(t)?60:22,`📷 ${n} ghi nhận iNaturalist/GBIF trong ${R} km`,0,isFresh(t)?t:0,isFresh(t)?0:(t?new Date(t).getFullYear():1));if(t&&!isFresh(t)){const e=ev[k];e.lastOld=Math.max(e.lastOld||0,t)}}
  for(const v of Object.values(SURVEYS))if(dist(lat,lon,v.lat,v.lon)<=v.r&&(v.habs||[]).includes(hab)){const y=+((v.src.match(/\((\d{4})\)/)||[])[1]||0);v.sp.forEach(k=>add(k,40,`🔬 Khảo sát ${v.n}${y?' ('+y+')':''}`,0,0,y||1))}
  if(typeof basinsAt==='function')for(const b of basinsAt(lat,lon))for(const [k,st] of Object.entries(b.sp))add(k,10,`📚 Lưu vực ${b.n} – ${st} (Tedesco 2017)`,0,0,2017);
  if(typeof stockNear==='function'){const st=[...stockNear(lat,lon),...(name?stockSameWater(name):[])];for(const e of st)for(const k of e.species)add(k,isFresh(Date.parse(e.date))?30:12,`${stockLabel(e)} – ${e.place?e.place.name:e.place_text}`,0,Date.parse(e.date))}
  if(typeof cdEvidence==='function')cdEvidence(add,lat,lon,R,hab==='hocau',name);
  for(const s of SPOTS)if(dist(lat,lon,s[2],s[3])<=3)(typeof cdOwnSp==='function'?cdOwnSp(s):s[5]).forEach(k=>add(k,15,`📍 Điểm câu ${s[0]} (tổng hợp, không ghi ngày)`,0,0,1));
  // lọc theo môi trường sống của loài (trừ khi chính bạn đã câu được)
  const W=habWater(hab);
  for(const k in ev){const e=ev[k];if(e.u)continue;const hs=(HAB[k]||'').split(' ');if(!(hs.includes(hab)||(!HAB[k]&&FISH[k].w.includes(W))))delete ev[k]}
  if(typeof fuseEvidence==='function')fuseEvidence(ev);for(const k in ev)ev[k].fresh=isFresh(ev[k].last);
  return{list:Object.entries(ev).filter(([,e])=>e.s>0).sort((a,b)=>(b[1].u||0)-(a[1].u||0)||(b[1].fresh-a[1].fresh)||b[1].s-a[1].s),R,occ:m,W}}

function speciesRows(list,max=20){return list.slice(0,max).map(([k,e])=>{const [cl,cc]=CONF(e);
  return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card)">${fishArt(k,52)}<div style="min-width:0;flex:1"><div class="row" style="justify-content:space-between"><b>${FISH[k].n}</b><span style="font-size:12px;font-weight:800;color:${cc};white-space:nowrap">${cl}</span></div>
  <div style="font-size:11.5px;color:var(--mute);margin-top:2px;line-height:1.5">${[...new Set(e.t)].slice(0,3).map(esc).join(' · ')}</div>${freshLine(e)}</div></div>`}).join('')}
async function openWaterAt(lat,lon,hab,name,kindLabel){
  $('detTitle').textContent=name||kindLabel||HABS[hab].n;
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${HABS[hab].ic} ${HABS[hab].n}${kindLabel?' · '+esc(kindLabel):''} · ${WATERS[habWater(hab)].name} · ${lat.toFixed(4)}, ${lon.toFixed(4)}</div>${thinkHTML(['Đọc ghi nhận iNaturalist, GBIF quanh đây','Đối chiếu khảo sát khoa học, lưu vực sông','Lọc dữ liệu ≤ 6 tháng','Gộp nguồn, chấm điểm từng loài'],'Đang tìm hiểu vùng nước này')}`;thinkRun($('detBody'),['Đọc ghi nhận iNaturalist, GBIF quanh đây','Đối chiếu khảo sát khoa học, lưu vực sông','Lọc dữ liệu ≤ 6 tháng','Gộp nguồn, chấm điểm từng loài'],900);
  $('detSheet').classList.remove('hidden');
  const r=await waterSpecies(lat,lon,hab,name);const nf=r.list.filter(([,e])=>e.fresh).length;
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${HABS[hab].ic} ${HABS[hab].n}${kindLabel?' · '+esc(kindLabel):''} · ${WATERS[r.W].name} · nguồn hình học: OpenStreetMap</div>
  ${r.list.length?`<div class="freshsum"><b>${nf}</b>/${r.list.length} loài có ghi nhận trong 6 tháng · ${r.occ.i+r.occ.g} bản ghi cá trong ${r.R} km${r.occ.o?` (+${r.occ.o} loài khác ngoài danh sách app)`:''}</div><div class="list" style="margin-top:8px">${speciesRows(r.list)}</div>`:'<div class="tip">Chưa có nguồn nào ghi nhận loài phù hợp loại nước này quanh đây. Nếu bạn câu được, hãy ghi pha bắt – app sẽ nhớ cho vùng nước này.</div>'}
  <div class="hint" style="line-height:1.6">Suy luận cho đúng loại nước (${HABS[hab].n.toLowerCase()}) từ: ghi nhận iNaturalist/GBIF trong ${r.R} km, khảo sát khoa học, lưu vực (Tedesco 2017), tin thả cá tái tạo, pha bắt có ngày trong ${r.R} km, điểm câu, loài bạn đã đánh dấu. Loài không hợp loại nước bị loại. Càng nhiều nguồn độc lập cùng xác nhận càng đáng tin.</div>
  <div class="row" style="margin-top:10px"><button class="btn" style="margin:0" data-wgo="${lat},${lon}" data-whab="${hab}" data-wname="${esc(name||kindLabel||HABS[hab].n)}">📈 Dự báo tại đây</button><button class="btn ghost" style="margin:0" data-wlog="${lat},${lon}">🎣 Ghi pha bắt</button></div>`;
}
function openOccCell(cells,lat,lon){const m=mergeCells(cells);const ks=Object.entries(m.sp).sort((a,b)=>b[1][1].localeCompare(a[1][1])||b[1][0]-a[1][0]);
  $('detTitle').textContent='Ghi nhận cá quanh đây';
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${cells.length>1?`Gộp ${cells.length} ô ~2 km · `:'Ô ~2 km · '}${m.i} bản ghi iNaturalist · ${m.g} bản ghi GBIF${m.o?` · +${m.o} loài khác ngoài danh sách app`:''}</div>
  <div class="list" style="margin-top:8px">${ks.map(([k,[n,d]])=>{const t=dParse(d);return`<div class="item" data-fishinfo="${k}" style="padding:10px;gap:10px;align-items:center;background:var(--card)">${fishArt(k,48)}<div style="min-width:0;flex:1"><b>${FISH[k].n}</b><div style="font-size:11.5px;color:var(--mute)">${n} bản ghi</div><div style="font-size:11.5px;margin-top:2px;color:${isFresh(t)?'var(--teal)':'#C9A86B'}">🕒 ${t?(d.length===4?'năm '+d:'gần nhất '+fmtD(t)):'không rõ ngày'}${isFresh(t)?'':' · cũ hơn 6 tháng'}</div></div></div>`}).join('')}</div>
  <div class="hint">Nguồn: <a href="https://www.inaturalist.org/observations?lat=${lat}&lng=${lon}&radius=3&iconic_taxa=Actinopterygii" target="_blank" rel="noopener">iNaturalist</a> (ảnh người dân, cộng đồng định danh) · GBIF (mẫu bảo tàng, giải trình tự DNA…). Ảnh chụp dữ liệu ${OCC.data.updated?fmtD(Date.parse(OCC.data.updated)):''}, cập nhật hằng tuần.</div>
  <div class="row" style="margin-top:10px"><button class="btn" style="margin:0" data-wgo="${lat},${lon}" data-whab="" data-wname="Ghi nhận cá ${lat.toFixed(3)}, ${lon.toFixed(3)}">📈 Dự báo tại đây</button></div>`;
  $('detSheet').classList.remove('hidden')}

// ---- vẽ ----
function occDraw(){if(!OCC.layer)return;OCC.layer.clearLayers();if(!OCC.on||!OCC.data||!(mapFilter==='all'||mapFilter==='occ'))return;
  const b=map.getBounds().pad(.2),z=map.getZoom(),g=z<8?.4:z<10?.12:z<12?.05:0;const groups=new Map();
  for(const c of OCC.data.cells){if(!Object.keys(c[2]).length||c[0]<b.getSouth()||c[0]>b.getNorth()||c[1]<b.getWest()||c[1]>b.getEast())continue;
    const k=g?Math.floor(c[0]/g)+','+Math.floor(c[1]/g):c[0]+','+c[1];const x=groups.get(k)||[];x.push(c);groups.set(k,x)}
  for(const cs of groups.values()){const la=cs.reduce((a,c)=>a+c[0],0)/cs.length,lo=cs.reduce((a,c)=>a+c[1],0)/cs.length;const m=mergeCells(cs);const n=Object.keys(m.sp).length;
    const fresh=Object.values(m.sp).some(([,d])=>isFresh(dParse(d)));
    L.marker([la,lo],{icon:L.divIcon({className:'',html:`<div class="occpin ${fresh?'fresh':''}">${n}</div>`,iconSize:[22,22],iconAnchor:[11,11]})}).on('click',()=>openOccCell(cs,la,lo)).addTo(OCC.layer)}}
function mapStat(t,onTap){let el=document.getElementById('mapStat');if(!el){el=document.createElement('div');el.id='mapStat';el.className='mapstat';$('mapBox').appendChild(el);L.DomEvent.disableClickPropagation(el)}
  el.innerHTML=/^Đang/.test(t)?`<span class="orb sm"><i></i><i></i><i></i></span><span class="tks">${esc(t)}</span>`:esc(t);el.style.display=t?'block':'none';const n=$('mapNote');el.style.bottom=(n&&!n.classList.contains('hidden')&&n.offsetHeight?n.offsetHeight+18:26)+'px';el.style.pointerEvents=onTap?'auto':'none';el.onclick=onTap?(()=>{onTap()}):null}
let wTimer=null;
let wSeq=0;
async function waterDraw(force){if(!WTR.layer)return;if(!WTR.on){WTR.layer.clearLayers();mapStat('');return}
  const z=map.getZoom();if(z<9){WTR.layer.clearLayers();WTR.box=null;mapStat('Phóng to để hiện sông, kênh, rạch, hồ, ao – chạm vào để xem có cá gì');return}
  // ô vector theo mức zoom: z9–10 sông lớn, z11–12 thêm kênh, ≥ z12 đủ rạch, mương (ô chi tiết hơn bản đồ 1 mức, tối đa z14)
  const tz=Math.min(14,Math.round(z)+1);
  const b=map.getBounds();if(!force&&WTR.box&&WTR.box.contains(b)&&WTR.tz===tz)return;
  const q=b.pad(.08),small=tz>=13,my=++wSeq;
  // nguồn chính: ô bản đồ vector OpenFreeMap (CDN tĩnh, nhanh, ổn định); Overpass chỉ bổ sung ao nuôi/hồ chứa khi rảnh
  mapStat(small?'Đang tải sông, kênh, rạch, ao…':'Đang tải sông, kênh… (phóng to thêm để thấy rạch, mương nhỏ)');
  let T;try{T=await vtWater(q.getSouth(),q.getWest(),q.getNorth(),q.getEast(),{big:!small,z:tz,fit:true,clip:true})}catch(e){if(my!==wSeq)return;WTR.box=null;
    mapStat('Không tải được vùng nước – bấm vào đây để thử lại. ('+e.message+')',()=>waterDraw(true));return}
  if(my!==wSeq)return;if(!WTR.attr&&map.attributionControl){map.attributionControl.addAttribution('Sông, kênh: <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>');WTR.attr=1}WTR.layer.clearLayers();let n=0;const rd=WTR.rd||(WTR.rd=L.canvas({padding:.3,tolerance:8}));
  const add=(t,shape)=>{const hab=habFromTags(t);const kind=wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.water==='lake'?'Hồ':t.water==='river'?'Sông':'Mặt nước');
    shape.on('click',e=>{L.DomEvent.stopPropagation(e);openWaterAt(e.latlng.lat,e.latlng.lng,hab,t.name||'',kind)}).addTo(WTR.layer);n++};
  const k=z>=13?1:z>=11?.75:.55;const st=w=>({renderer:rd,color:'#5fb3ff',weight:Math.max(1.5,w*k),opacity:.85,fillColor:'#5fb3ff',fillOpacity:.25});
  // mặt nước: không viền (mép ô cắt thẳng sẽ lộ thành đường kẻ); đường tim sông nằm trong mặt nước thì không vẽ chồng lên
  for(const p of T.polys)add(p.tags,L.polygon(p.rings,{...st(1.5),stroke:false,fillOpacity:.3}));
  const LT=waterTopo(T.lines.map(l=>({g:l.g,ww:l.tags.waterway,name:l.tags.name,tags:l.tags})),T.polys);
  for(const l of LT){if(l.ip>=0){add(l.tags,L.polyline(l.g,{...st(5),opacity:0}));continue}   // vẫn chạm được (biết tên sông)
    const w=l.tags.waterway;add(l.tags,L.polyline(l.g,st(w==='river'?5:w==='canal'?4:w==='stream'?3:2.5)))}
  WTR.box=q;WTR.tz=tz;if(typeof cdFront==='function')cdFront();
  mapStat(n?`${n} đoạn sông, kênh, rạch, hồ, ao – chạm để xem có cá gì, bấm giữ để xem dòng chảy`+(T.bad?` (thiếu ${T.bad} ô – bấm để tải lại)`:''):'Không có vùng nước nào trên OpenStreetMap trong khung này',T.bad?()=>waterDraw(true):null)}
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||typeof L==='undefined')return;
  if(!WTR.layer){WTR.layer=L.layerGroup().addTo(map);OCC.layer=L.layerGroup().addTo(map);
    for(const [id,label,obj] of [['mapOcc','🐟 Ghi nhận cá',OCC],['mapWater','💧 Vùng nước',WTR]]){const btn=$('mapLayer').cloneNode(false);btn.id=id;btn.textContent=label;btn.classList.toggle('on',obj.on);btn.style.opacity=obj.on?1:.55;$('mapLayer').after(btn);
      btn.onclick=()=>{obj.on=!obj.on;btn.classList.toggle('on',obj.on);btn.style.opacity=obj.on?1:.55;if(obj===OCC){try{localStorage.setItem('connuoc_occLayer',String(OCC.on))}catch(e){}occDraw()}else{WTR.box=null;waterDraw()}}}
    map.on('moveend',()=>{clearTimeout(wTimer);wTimer=setTimeout(()=>{if(S.tab==='map'){occDraw();waterDraw()}},450)})}
  loadOcc().then(()=>{occDraw();if(mapFilter==='occ')$('spotList').innerHTML=occListHTML()});waterDraw()}})();
function occListHTML(){const D=OCC.data;if(!D)return'<div class="hint">Chưa tải được dữ liệu ghi nhận cá.</div>';const ref=S.loc||{lat:14.5,lon:107.5};
  const near=D.cells.filter(c=>Object.keys(c[2]).length).map(c=>[c,dist(ref.lat,ref.lon,c[0],c[1])]).sort((a,b)=>a[1]-b[1]).slice(0,30);
  return`<div class="list">${near.map(([c,d],i)=>{const ks=Object.entries(c[2]).sort((a,b)=>b[1][1].localeCompare(a[1][1]));return`<div class="item" data-occi="${c[0]},${c[1]}"><div class="ph">${satThumb(c[0],c[1],72,72,14)}</div><div style="min-width:0"><b>${ks.slice(0,3).map(([k])=>FISH[k].n).join(', ')}${ks.length>3?'…':''}</b><small>🐟 ${ks.length} loài · ${c[3]+c[4]} bản ghi · cách ${d<10?d.toFixed(1):Math.round(d)} km</small></div></div>`}).join('')}</div><div class="hint">${SAT_CREDIT}</div>`}
document.addEventListener('click',async e=>{
  const o=e.target.closest('[data-occi]');if(o){const [la,lo]=o.dataset.occi.split(',').map(Number);openOccCell(OCC.data.cells.filter(c=>c[0]===la&&c[1]===lo),la,lo);return}
  const g=e.target.closest('[data-wgo]');if(g){const [la,lo]=g.dataset.wgo.split(',').map(Number);const hab=g.dataset.whab;$('detSheet').classList.add('hidden');
    if(hab){S.water=habWater(hab);S.fish=S.fish.filter(k=>FISH[k].w.includes(S.water));saveSel()}
    await setLoc({lat:la,lon:lo,name:g.dataset.wname,src:'Bản đồ'});if(hab){const hp=store.get('habpick')||{};hp[habKey()]=hab;store.set('habpick',hp);renderFishHere()}return}
});


//@@MODULE entity
// ================= M2 – NHẬN DẠNG THỰC THỂ ĐỊA DANH (dùng chung app, máy chủ, job) =================
// Vấn đề: tên vùng nước trùng tên đơn vị hành chính ("sông Đồng Nai" ↔ "TP. Đồng Nai", "sông Cần Thơ" ↔ "TP Cần Thơ",
// "hồ Tây Ninh"…) → tin cá chết ở hồ thuỷ điện "lớn nhất TP.Đồng Nai" bị gán cho sông Đồng Nai (phát hiện 24/11/2026).
// Quy tắc: một lần xuất hiện tên được tính là VÙNG NƯỚC khi đứng sau từ chỉ loại nước (sông, kênh, rạch, hồ…);
// là ĐƠN VỊ HÀNH CHÍNH khi đứng sau tp/tỉnh/huyện/xã/phường… HOẶC là tên tỉnh/thành mà không có từ chỉ loại nước đứng trước.
// Không phụ thuộc mô-đun khác (chạy được trong trình duyệt, engine máy chủ và Node: require('src/entity.js')).
const ENT_FOLD=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
// từ chỉ loại vùng nước (đã bỏ dấu) → nhóm
const ENT_WATER={'song':'song','kenh':'kenh','kinh':'kenh','rach':'rach','ho':'ho','ho dieu hoa':'ho','ho thuy dien':'ho','ho chua':'ho','ao':'ao','muong':'muong',
  'suoi':'suoi','dam':'dam','vinh':'vinh','pha':'pha','lach':'lach','bau':'ho','vung':'vinh','cua song':'song','nhanh song':'song','k.':'kenh','r.':'rach'};
// dạng CÓ DẤU của từ chỉ loại nước – bỏ dấu thì "Vĩnh Long" = "vinh long" = "vịnh Long", "vùng" = "vũng", "hộ/họ" = "hồ" → phải soát dấu gốc
const ENT_WATER_VI={'song':['sông'],'kenh':['kênh'],'kinh':['kinh'],'rach':['rạch'],'ho':['hồ'],'ho dieu hoa':['hồ điều hòa','hồ điều hoà'],'ho thuy dien':['hồ thủy điện','hồ thuỷ điện'],
  'ho chua':['hồ chứa'],'ao':['ao'],'muong':['mương'],'suoi':['suối'],'dam':['đầm'],'vinh':['vịnh'],'pha':['phá'],'lach':['lạch'],'bau':['bàu','bầu'],'vung':['vũng'],
  'cua song':['cửa sông'],'nhanh song':['nhánh sông'],'k.':['k.'],'r.':['r.']};
// từ chỉ đơn vị hành chính
const ENT_ADMIN=['thanh pho','tp.','tp','t.p.','t.p','tinh','huyen','quan','thi xa','thi tran','xa','phuong','dac khu','tx.','tt.'];
// 34 tỉnh/thành sau sắp xếp 2025 (tên đã bỏ dấu) – một tên trơ (không có loại nước đứng trước) trùng tên này coi là hành chính
const ENT_PROVINCES=['ha noi','hue','lai chau','dien bien','son la','lang son','quang ninh','thanh hoa','nghe an','ha tinh','cao bang','tuyen quang','lao cai',
  'thai nguyen','phu tho','bac ninh','hung yen','hai phong','ninh binh','quang tri','da nang','quang ngai','gia lai','khanh hoa','lam dong','dak lak',
  'ho chi minh','dong nai','tay ninh','can tho','vinh long','dong thap','ca mau','an giang'];
const entEsc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const ENT_WRE=Object.keys(ENT_WATER).sort((a,b)=>b.length-a.length).map(entEsc).join('|');
const ENT_ARE=ENT_ADMIN.slice().sort((a,b)=>b.length-a.length).map(entEsc).join('|');

// Mọi lần xuất hiện tên lõi q (đã bỏ dấu, chữ thường) trong văn bản s → [{at, role:'water'|'admin'|'bare', type}]
function entOccurrences(s,q){const t=ENT_FOLD(s);q=ENT_FOLD(q).trim();if(!q)return[];const out=[];
  const re=new RegExp('(^|[^a-z0-9])('+entEsc(q)+')(?=[^a-z0-9]|$)','g');let m;
  while((m=re.exec(t))){const at=m.index+m[1].length;const before=t.slice(Math.max(0,at-24),at);
    const w=before.match(new RegExp('(?:^|[^a-z0-9.])('+ENT_WRE+')\\s*$'));
    const a=before.match(new RegExp('(?:^|[^a-z0-9])('+ENT_ARE+')\\s*$'));
    if(w)out.push({at,role:'water',type:ENT_WATER[w[1]]});
    else if(a)out.push({at,role:'admin'});
    else out.push({at,role:ENT_PROVINCES.includes(q)?'admin':'bare'})}
  return out}

// Tên vùng nước (vd "Sông Đồng Nai") → {core:'dong nai', type:'song'}
function entParseWater(name){const f=ENT_FOLD(name).split(/\s+[–—-]\s+|[,(]/)[0].trim();
  const m=f.match(new RegExp('^('+ENT_WRE+')\\s+(.+)$'));return m?{core:m[2].trim(),type:ENT_WATER[m[1]]}:{core:f,type:null}}

// Văn bản tin có nói về VÙNG NƯỚC tên này không (không phải đơn vị hành chính cùng tên)?
// → {ok, why}. Loại nước khác nhau (hồ X ≠ sông X) cũng không khớp.
function entMatchWater(text,name){const w=entParseWater(name);if(!w.core||w.core.length<2)return{ok:false,why:'tên quá ngắn'};
  const occ=entOccurrences(text,w.core);if(!occ.length)return{ok:false,why:'không nhắc tên'};
  const water=occ.filter(o=>o.role==='water');
  if(water.length){const same=water.filter(o=>!w.type||o.type===w.type||(w.type==='kenh'&&o.type==='rach')||(w.type==='rach'&&o.type==='kenh'));
    return same.length?{ok:true,why:'nhắc '+(same[0].type||'vùng nước')+' cùng tên'}:{ok:false,why:'nhắc vùng nước khác loại ('+water[0].type+')'}}
  if(occ.some(o=>o.role==='bare'))return{ok:true,why:'nhắc tên (không rõ loại)'};
  return{ok:false,why:'tên chỉ dùng như đơn vị hành chính'}}

// Trích các vùng nước được nhắc trong văn bản: [{type, core, text}] – loại nước + 1–4 từ viết hoa theo sau (văn bản gốc có dấu)
function entWaterMentions(s){const out=[];if(!s)return out;const f=ENT_FOLD(s);
  const re=new RegExp('(^|[^a-z0-9])('+ENT_WRE+')\\s+','g');let m;
  while((m=re.exec(f))){const st=m.index+m[0].length;const rest=s.slice(st);
    const word=s.slice(m.index+m[1].length,st).trim().toLowerCase();
    if(!(ENT_WATER_VI[m[2]]||[]).some(v=>word===v.normalize('NFC')))continue;   // "Vĩnh Long" không phải "vịnh Long"; "vùng biển" không phải "vũng"
    const NM=String.raw`((?:[\p{Lu}0-9][\p{L}\d.'-]*)(?:\s+[\p{Lu}0-9][\p{L}\d.'-]*){0,3})`;
    if(/^ho/.test(m[2])){
      // hồ (điều hoà) [trong/tại/ở] công viên X → hồ trong công viên X (OSM thường chỉ có tên công viên)
      const pk=rest.match(new RegExp(String.raw`^(?:(?:trong|tại|ở)\s+)?(?:[Cc]ông [Vv]iên|[Cc][Vv]\.?)\s+`+NM,'u'));
      if(pk){out.push({type:'ho',core:'cong vien '+ENT_FOLD(pk[1]).trim(),text:'hồ công viên '+pk[1],park:pk[1]});continue}
      // hồ chứa / hồ (Nhà máy) Thủy điện X → hồ thuỷ điện X
      const hy=rest.match(new RegExp(String.raw`^(?:(?:của\s+)?[Nn]hà [Mm]áy\s+)?[Tt]h(?:ủy|uỷ|uy) [Đđ]iện\s+`+NM,'u'));
      if(hy){out.push({type:'ho',core:ENT_FOLD(hy[1]).trim(),text:'hồ thủy điện '+hy[1],hydro:hy[1]});continue}}
    const nm=rest.replace(/^hào\s+/,'').match(new RegExp('^'+NM,'u'));   // "kênh hào Thành cổ Vinh"; chữ HOA đầu từ (\p{Lu} – không nuốt chữ thường có dấu)
    if(!nm)continue;const core=ENT_FOLD(nm[1]).replace(/[.]+$/,'').trim();if(core.length<2)continue;
    if(ENT_ADMIN.includes(core))continue;
    // "TP Hồ Chí Minh", "thành phố Hồ Chí Minh": chữ "Hồ" là tên người, không phải hồ nước
    if(m[2]==='ho'&&/^chi minh\b/.test(core))continue;
    if(new RegExp('(?:^|[^a-z0-9])('+ENT_ARE+')\\s*$').test(f.slice(Math.max(0,m.index+m[1].length-14),m.index+m[1].length)))continue;
    out.push({type:ENT_WATER[m[2]],core,text:s.slice(m.index+m[1].length,st)+nm[1]})}
  const seen=new Set();return out.filter(x=>{const k=x.type+'|'+x.core;if(seen.has(k))return false;seen.add(k);return true})}

// Khu vực hành chính / bờ biển được nhắc (dùng khi tin KHÔNG nêu tên vùng nước): xã/phường/thị trấn/đặc khu X, bãi biển/bãi tắm X,
// (vùng) biển X → [{kind:'admin'|'beach', name, text}]. Vị trí suy từ khu vực luôn phải qua người duyệt (không tự nhận).
function entAreaMentions(s){const out=[];if(!s)return out;const NM=String.raw`((?:\p{Lu}[\p{L}'-]*)(?:\s+\p{Lu}[\p{L}'-]*){0,2})`;   // không dấu chấm / số: "xã Đông Trạch. Theo", "biển Quảng Trị 03-10" 
  const re=new RegExp(String.raw`(^|[^\p{L}])([Xx]ã|[Pp]hường|[Tt]hị trấn|[Đđ]ặc khu|[Bb]ãi biển|[Bb]ãi tắm|[Vv]ùng biển|[Bb]iển)\s+(?:(xã|phường)\s+)?`+NM,'gu');let m;
  // "bờ biển xã X", "vùng biển phường X" → là XÃ / PHƯỜNG X (hỏi Nominatim theo địa giới)
  while((m=re.exec(s))){const w=(m[3]||m[2]).toLowerCase(),name=m[4];const f=ENT_FOLD(name);
    if(!/^(xã|phường|thị trấn|đặc khu)$/.test(w)&&ENT_PROVINCES.some(p=>f===p||f.startsWith(p+' ')))continue;   // "biển Quảng Trị (Cơ…)": cả tỉnh   // "biển Quảng Trị", "bãi biển Khánh Hòa": cả tỉnh – quá rộng
    if(/^(xa|phuong|thi tran|dac khu|tinh|thanh pho|tp)$/.test(f))continue;
    out.push({kind:/^(xã|phường|thị trấn|đặc khu)$/.test(w)?'admin':'beach',name,text:m[2]+' '+name,word:w})}
  const seen=new Set();return out.filter(x=>{const k=x.kind+'|'+ENT_FOLD(x.name);if(seen.has(k))return false;seen.add(k);return true})}

// Điểm tin cậy cho 1 vị trí ứng viên (0–1) – quy tắc minh bạch, không học máy:
//  tên khớp (0,45) · đúng loại nước (0,2) · đúng tỉnh (0,2) · duy nhất trong tỉnh (0,1) · có hình dạng đường/mặt nước (0,05)
function entScore(c){let s=0;const why=[];
  if(c.nameExact){s+=.45;why.push('trùng tên')}else if(c.nameSim>=.85){s+=.3;why.push('tên gần giống')}
  if(c.typeOk){s+=.2;why.push('đúng loại nước')}else if(c.typeOk===false){s-=.2;why.push('khác loại nước')}
  if(c.provOk){s+=.2;why.push('đúng tỉnh')}else if(c.provOk===false){s-=.3;why.push('khác tỉnh')}
  if(c.unique){s+=.1;why.push('duy nhất trong tỉnh')}
  if(c.hasGeom){s+=.05;why.push('có hình dạng')}
  return{score:Math.max(0,Math.min(1,+s.toFixed(2))),why}}
const ENT_AUTO=.85,ENT_REVIEW=.4;   // ≥ 0,85 tự nhận (gắn "suy luận"); 0,4–0,85 chờ người duyệt; < 0,4 bỏ
function entDecide(cands){const s=cands.slice().sort((a,b)=>b.score-a.score);const top=s[0];
  if(!top||top.score<ENT_REVIEW)return{status:'none',best:null};
  const close=s[1]&&s[1].score>=top.score-.1;
  return{status:top.score>=ENT_AUTO&&!close?'auto':'review',best:top}}

// độ giống tên (Dice trên cặp ký tự) – dùng khi không có pg_trgm
function entSim(a,b){a=ENT_FOLD(a).replace(/\s+/g,' ').trim();b=ENT_FOLD(b).replace(/\s+/g,' ').trim();if(a===b)return 1;if(a.length<2||b.length<2)return 0;
  const g=s=>{const m=new Map();for(let i=0;i<s.length-1;i++){const k=s.slice(i,i+2);m.set(k,(m.get(k)||0)+1)}return m};const A=g(a),B=g(b);let n=0;
  for(const [k,v] of A)n+=Math.min(v,B.get(k)||0);return 2*n/(a.length-1+b.length-1)}

if(typeof module!=='undefined'&&module.exports)module.exports={ENT_FOLD,ENT_PROVINCES,entOccurrences,entParseWater,entMatchWater,entWaterMentions,entAreaMentions,entScore,entDecide,entSim,ENT_AUTO,ENT_REVIEW};


//@@MODULE waterq
// ================= CHẤT LƯỢNG NƯỚC =================
// Không có nơi nào đo chất lượng nước cho từng kênh rạch nhỏ, nên app ghép các nguồn có thật, ghi rõ từng loại:
//  • Độ mặn ĐBSCL: data/salinity.json – bản tin xâm nhập mặn KTTV (10 ngày/lần mùa khô), Smax theo trạm (đo thật)
//  • Tin cá chết / ô nhiễm: data/pollution.json – báo chí, đọc RSS hằng ngày, khớp theo tên kênh/hồ trên OSM
//  • Nguy cơ ô nhiễm ước tính: khu công nghiệp, bãi rác, nhà máy xử lý nước thải, ao nuôi dày… quanh vùng nước (OSM) –
//    chỉ là ước tính từ bản đồ, KHÔNG phải số đo.
const WQ={pol:null,sal:null,layer:null,on:true};
// tải 1 lần, dùng chung cho mọi lượt gọi; làm mới sau 30 phút (trước đây tải lại ở MỖI lần đánh giá → chậm ~1 s mỗi lần)
let WQ_P=null,WQ_AT=0;
// Khoảng tin thực có: CSDL tin chỉ thu thập từ 5/2026 (giữ tối đa 2 năm) → ghi "từ tháng/năm" thay vì "2 năm" cho đúng
function polSince(){let m=Infinity;for(const e of (typeof WQ!=='undefined'&&WQ.pol&&WQ.pol.events)||[]){const t=Date.parse(e.date);if(t<m)m=t}
  if(!isFinite(m)||Date.now()-m>730*864e5)return'2 năm qua';const d=new Date(m);return'từ '+(d.getMonth()+1)+'/'+d.getFullYear()}
function loadWQ(){if(WQ_P&&Date.now()-WQ_AT<30*60e3)return WQ_P;WQ_AT=Date.now();
  WQ_P=(async()=>{await Promise.all([['pol','data/pollution.json'],['sal','data/salinity.json']].map(async([k,f])=>{try{const r=await fetch(f,{cache:'no-cache'});if(r.ok){WQ[k]=await r.json();store.set('wq_'+k,WQ[k])}}catch(e){}if(!WQ[k])WQ[k]=store.get('wq_'+k)}))})();
  return WQ_P}
const salLevel=v=>v==null?['không có số','#8C97B2']:v<1?['ngọt (< 1‰)','#4FE3C1']:v<4?['lợ nhẹ (1–4‰)','#FFC36B']:v<10?['lợ (4–10‰)','#FF8A65']:['mặn (≥ 10‰)','#E5534B'];
const fz=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();
// Tin ô nhiễm: hỏi CSDL Supabase (bảng pollution_news, job RSS cập nhật 2 lần/ngày) theo vị trí + tên vùng nước;
// mất mạng / CSDL lỗi thì dùng data/pollution.json (bản sao cùng job). Kết quả CSDL được gộp vào WQ.pol để dòng chảy dùng chung.
const POLDB=new Map();const polKey=name=>fz(name).split(/\s+[–—-]\s+|[,(]/)[0].replace(/^(ho dieu hoa|kenh|kinh|rach|song|ho|ao|muong|lach|suoi)\s+/,'').trim();
// khoá hỏi CSDL: tên lõi (≥ 4 ký tự) – tên lõi ngắn (sông Lam, sông Lừ, kênh Bắc…) dùng cả loại ("song lam") để không khớp nhầm chữ khác
const polQ=name=>{const k=polKey(name);if(/^(ho|song|kenh|kinh|rach|muong|lach|suoi|ao|dam|vinh|pha)$/.test(k))return'';if(k.length>=4)return k;const t=fz(name).split(/\s+[–—-]\s+|[,(]/)[0].replace(/^ho dieu hoa\s+/,'ho ').trim();return k.length>=2&&/\s/.test(t)?t:''};
// khớp nguyên từ (không khớp "lam" trong "lam dong", "song ma" trong "song mai")
const polHas=(s,q)=>!!q&&new RegExp('(^|[^a-z0-9])'+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)').test(fz(s));
// tin cùng tên: khớp nguyên từ trên nơi/tiêu đề, trừ khi tin nói về vùng nước tên DÀI hơn ("kênh Bắc" ≠ "kênh Bắc Hưng Hải")
const polName=(e,q)=>{if(!q||!(polHas(e.place_text,q)||polHas(e.title,q)))return false;
  // M2: tên chỉ xuất hiện như đơn vị hành chính ("TP.Đồng Nai", "tỉnh Cần Thơ") → không phải tin về vùng nước cùng tên
  if(typeof entOccurrences==='function'){const oc=[...entOccurrences(e.place_text||'',q),...entOccurrences(e.title||'',q)];if(oc.length&&oc.every(o=>o.role==='admin'))return false}
  return!(e.places||[e.place_text]).some(n=>{const f=fz(n||'').trim(),c=polKey(n||'');return f.startsWith(q+' ')||c.startsWith(q+' ')})};
// hồ, đầm, vịnh lớn (Trị An, Dầu Tiếng, Nha Phu…): tin trùng tên có toạ độ cách tới 30 km vẫn là cùng vùng nước; kênh rạch trùng tên > 8 km là nơi khác
const polFar=(name,e)=>/^(ho|dam|vinh|pha|bau|vung)\s/.test(fz(name).trim())||/^(ho|dam|vinh|pha|bau|vung)\s/.test(fz(e.place_text||'').trim())?30:8;
async function polFetch(lat,lon,name){const k=lat.toFixed(3)+','+lon.toFixed(3)+'|'+polQ(name);if(POLDB.has(k))return POLDB.get(k);
  let rows=null;const c=new AbortController();const t=setTimeout(()=>c.abort(),7000);
  try{const r=await fetch(COMM.url+'/rest/v1/rpc/pollution_for',{method:'POST',headers:commH(),signal:c.signal,body:JSON.stringify({p_lat:lat,p_lon:lon,p_key:polQ(name),p_km:3})});
    if(r.ok)rows=(await r.json()).map(e=>({id:e.id,kind:e.kinds||[],date:e.date,title:e.title,url:e.url,source:e.source,province:e.province,place_text:e.place_text||'',place:e.lat!=null?{lat:e.lat,lon:e.lon}:null,sources:e.sources,db:e.match||'db'}))}
  catch(e){}finally{clearTimeout(t)}
  POLDB.set(k,rows);if(rows&&rows.length){WQ.pol=WQ.pol||{events:[]};const have=new Set(WQ.pol.events.map(e=>e.id));for(const e of rows)if(!have.has(e.id))WQ.pol.events.push(e)}
  return rows}
// điểm của tin gần chỗ bấm nhất: hình kênh (geom) nếu job đã tìm được, không thì toạ độ đơn
function polNear(e,lat,lon){if(e.geom&&e.geom.length){let b=null;for(const q of e.geom){const d=dist(lat,lon,q[0],q[1]);if(!b||d<b.d)b={d,lat:q[0],lon:q[1]}}return{...e,place:{...(e.place||{}),lat:b.lat,lon:b.lon},_d:b.d}}
  return e.place?{...e,_d:dist(lat,lon,e.place.lat,e.place.lon)}:{...e,_d:null}}
function polFor(lat,lon,name){const D=WQ.pol;const n=polQ(name);
  const local=D?D.events.map(e=>polNear(e,lat,lon)).filter(e=>(e._d!=null&&e._d<=3)||polName(e,n)):[];
  const db=(POLDB.get(lat.toFixed(3)+','+lon.toFixed(3)+'|'+n)||[]).map(e=>polNear(e,lat,lon)).filter(e=>e._d!=null||polName(e,n));/* M2: tin chưa có toạ độ phải khớp tên VÙNG NƯỚC */const m=new Map();for(const e of [...db,...local])if(!m.has(e.id))m.set(e.id,e);
  // đã biết vị trí mà cách > 8 km (hồ/đầm/vịnh lớn: 30 km) → vùng nước trùng tên ở nơi khác: bỏ
  return[...m.values()].filter(e=>e._d==null||e._d<=polFar(name,e)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6)}
const polWhere=e=>e._d==null?' <span style="color:var(--mute)">(cùng tên, chưa rõ đoạn)</span>':e._d<.5?' <span style="color:var(--mute)">· ngay đoạn này</span>':` <span style="color:var(--mute)">· cách ~${e._d<10?e._d.toFixed(1).replace('.',','):Math.round(e._d)} km</span>`;
function salNear(lat,lon,km=25){const D=WQ.sal;if(!D)return null;let b=null;for(const s of D.stations){if(!s.loc)continue;const d=dist(lat,lon,s.loc.lat,s.loc.lon);if(d<=km&&(!b||d<b.d))b={s,d}}return b}
async function wqRiskRaw(lat,lon){const r=.007,bb=`${(lat-r).toFixed(4)},${(lon-r).toFixed(4)},${(lat+r).toFixed(4)},${(lon+r).toFixed(4)}`;
  // khu công nghiệp, khu dân cư: từ ô bản đồ vector (ổn định); bãi rác, nhà máy xử lý nước thải, ao nuôi: Overpass nếu trả lời kịp
  const [T,j]=await Promise.all([vtWater(lat-r,lon-r,lat+r,lon+r,{land:true}).catch(()=>null),
    overpass(`[out:json][timeout:12];(nwr["man_made"="wastewater_plant"](${bb});nwr["landuse"="landfill"](${bb});nwr["amenity"="waste_disposal"](${bb});nwr["landuse"="aquaculture"](${bb}););out tags center qt 200;`,7000,true).catch(()=>null)]);
  if(!T&&!j)throw new Error('mất mạng');
  const c={ind:0,wwtp:0,dump:0,aqua:0,res:0};const seen=new Set();
  for(const z of (T&&T.land)||[]){const k=z.cls+'|'+ringCenter(z.rings).map(v=>v.toFixed(3)).join();if(seen.has(k))continue;seen.add(k);if(z.cls==='industrial')c.ind++;else if(z.cls==='residential')c.res++}
  for(const e of (j&&j.elements)||[]){const t=e.tags||{};if(t.man_made==='wastewater_plant')c.wwtp++;else if(t.landuse==='landfill'||t.amenity==='waste_disposal')c.dump++;else if(t.landuse==='aquaculture')c.aqua++}
  const why=[];let sc=0;if(c.ind){sc+=2;why.push(`${c.ind} khu/cụm công nghiệp`)}if(c.dump){sc+=2;why.push(`${c.dump} bãi rác/điểm xử lý rác`)}if(c.wwtp){sc+=1;why.push(`${c.wwtp} nhà máy xử lý nước thải (điểm xả)`)}if(c.aqua>=3){sc+=1;why.push(`${c.aqua} khu ao nuôi`)}if(c.res>=4){sc+=1;why.push('khu dân cư dày')}
  return{sc,why,partial:!j,lvl:sc>=3?['Cao','#E5534B']:sc>=1?['Trung bình','#FFC36B']:['Thấp','#4FE3C1']}}
let wqRisk=wqRiskRaw;
async function wqSection(lat,lon,name,hab){const body=$('detBody');if(!body)return;
  // khung chất lượng nước đặt TRÊN CÙNG (ngay dưới dòng mô tả vùng nước), hiện ngay hiệu ứng đang phân tích
  const box=document.createElement('div');box.className='wqbox';const WQS=['Tra CSDL tin cá chết, ô nhiễm nguồn nước','Đọc bản tin độ mặn KTTV','So khớp tên kênh, đoạn sông'];
  box.innerHTML=`<div class="row" style="justify-content:space-between"><b>💧 Chất lượng nước</b></div>${thinkHTML(WQS)}`;
  const top=body.querySelector('.hint');if(top)top.after(box);else body.prepend(box);const stop=thinkRun(box,WQS,800);
  await loadWQ();const dbr=await polFetch(lat,lon,name);
  // sông/kênh/rạch: mọi đánh giá theo DÒNG CHẢY (nguồn mà nước đi qua trước khi tới đây), không theo khoảng cách đường chim bay
  let F=null;if(typeof flowFor==='function'){const st=box.querySelector('.tks');if(st)st.textContent='Lần theo dòng chảy tới chỗ này';try{F=await (typeof flowQuick==='function'?flowQuick:flowFor)(lat,lon,true)}catch(e){}}const FM=!!(F&&F.fa);stop();const pol=FM?flowNews(F,lat,lon,name):polFor(lat,lon,name);const sal=hab!=='hocau'&&salNear(lat,lon);
  let h=`<div class="row" style="justify-content:space-between"><b>💧 Chất lượng nước</b><small style="color:var(--mute)">ghép nhiều nguồn</small></div>`;
  if(pol.length)h+=`<div style="margin-top:8px;font-size:13px"><b style="color:#FF8A65">⚠️ Tin báo chí (${polSince()})</b> <span style="color:var(--mute);font-size:12px">${dbr?'· CSDL tin ô nhiễm':'· bản lưu offline'}</span>${pol.map(e=>`<div style="margin-top:3px">${fmtD(Date.parse(e.date))} · ${esc((e.kind||[]).join(', ')||'ô nhiễm')} – ${esc(e.title.slice(0,90))} · <a href="${esc(e.url)}" target="_blank" rel="noopener">${esc(e.source||'nguồn')}</a>${e._where||polWhere(e)}</div>`).join('')}</div>`;
  else h+=`<div style="margin-top:8px;font-size:13px;color:var(--mute)">Chưa thấy tin cá chết / ô nhiễm ${FM?'về vùng nước này hay dọc dòng chảy tới đây':'về vùng nước này'} ${polSince()} (${dbr?'tra CSDL tin ô nhiễm – báo chí, cập nhật 2 lần/ngày':'bản lưu offline – chưa hỏi được CSDL'}).</div>`;
  if(sal){const [lb,cc]=salLevel(sal.s.smax_gl);const age=(Date.now()-Date.parse(WQ.sal.issued))/DAY;
    h+=`<div style="margin-top:8px;font-size:13px"><b>🧂 Độ mặn</b> – trạm ${esc(sal.s.station)} (sông ${esc(sal.s.river)}, cách ~${Math.round(sal.d)} km): <b style="color:${cc}">${sal.s.smax_gl??'–'} g/l · ${lb}</b> (cao nhất kỳ ${esc((WQ.sal.table.match(/từ ngày ([^)]*)/i)||[])[1]||'')})${age>45?`<div style="color:var(--mute)">Bản tin gần nhất ${fmtD(Date.parse(WQ.sal.issued))} – ngoài mùa khô KTTV không phát bản tin mặn.</div>`:''}<div style="color:var(--mute)">Nguồn: <a href="${esc(WQ.sal.url)}" target="_blank" rel="noopener">Tin dự báo xâm nhập mặn Nam Bộ – KTTV</a>. Toạ độ trạm gần đúng theo địa danh.</div></div>`}
  h+=`<div id="wqRisk" style="margin-top:8px;font-size:13px;color:var(--mute)">${thinkHTML(FM?['Chấm nguy cơ theo nguồn dọc dòng chảy']:['Dò khu công nghiệp, dân cư trên bản đồ ~700 m','Tìm bãi rác, nhà máy xử lý nước thải','Chấm nguy cơ ô nhiễm'])}</div>`;
  box.innerHTML=h;
  let r=null;try{r=FM?flowRisk(F):await wqRisk(lat,lon)}catch(e){}
  const el=$('wqRisk');if(el){if(!r)el.textContent='Không ước tính được nguy cơ ô nhiễm (mất mạng).';
    else if(r.flow)el.innerHTML=`<b style="color:var(--text)">🌊 Nguy cơ ô nhiễm theo dòng chảy:</b> <b style="color:${r.lvl[1]}">${r.lvl[0]}</b> – ${r.here?`có ${r.here} tin ô nhiễm về chính kênh này${r.via.length?'; ':''}`:''}${r.via.length?'nước chảy tới đây đi qua '+r.via.join('; '):r.here?'':r.pre?'nguồn thải dọc dòng chảy tới đây chưa đủ lớn so với lưu lượng để vượt ngưỡng':`không thấy khu công nghiệp, bãi rác, điểm xả hay tin ô nhiễm trong 300 m dọc ${r.upKm.toFixed(1).replace('.',',')} km ngược dòng${r.tidal?' và '+r.downKm.toFixed(1).replace('.',',')+' km xuôi dòng':''}`}.<div style="color:var(--mute)">${r.pre?`Tính sẵn trên máy chủ${r.preAt?' ('+fmtD(Date.parse(r.preAt))+')':''} cho cả mạng sông kênh: tới ${r.upKm.toFixed(0)} km ngược dòng${r.tidal?` và ${r.downKm.toFixed(0)} km xuôi dòng (vùng triều)`:''}, cùng mô hình với bấm giữ – không tính theo khoảng cách trên bản đồ. Bấm giữ vào kênh để xem đường nước. Ước tính, không phải số đo.`:`Tính theo mạng lưới sông, kênh OpenStreetMap: đã lần ${r.upKm.toFixed(1).replace('.',',')} km ngược dòng${r.tidal?` và ${r.downKm.toFixed(1).replace('.',',')} km xuôi dòng (vùng triều, nước chảy hai chiều)`:''} – không tính theo khoảng cách trên bản đồ. Bấm giữ vào kênh để xem đường nước. Ước tính, không phải số đo.`}</div>`;
    else el.innerHTML=`<b style="color:var(--text)">🏭 Nguy cơ ô nhiễm (ước tính):</b> <b style="color:${r.lvl[1]}">${r.lvl[0]}</b>${r.why.length?' – trong ~700 m có '+r.why.join(', '):' – không thấy khu công nghiệp, bãi rác, điểm xả lớn trong ~700 m'}.<div style="color:var(--mute)">Hồ/ao không có hướng chảy nên ước tính theo bán kính ~700 m. Suy từ OpenStreetMap, không phải số đo. Quan trắc chính thức (VN_WQI) chỉ có ở sông lớn và kênh trọng điểm, công bố định kỳ dạng báo cáo.</div>`}
  if(!document.querySelector('#detBody .eatbox')){const hint=(document.querySelector('#detBody .hint')||{}).textContent||'';box.insertAdjacentHTML('afterend',eatHTML(eatAssess(hab,hint,name,pol,r)))}}
(function(){const f=openWaterAt;openWaterAt=async function(lat,lon,hab,name,kind){await f(lat,lon,hab,name,kind);wqSection(lat,lon,name,hab)}})();
// lớp bản đồ ⚠️ Nước: tin ô nhiễm có toạ độ + trạm đo mặn
function wqDraw(){if(!WQ.layer)return;WQ.layer.clearLayers();if(!WQ.on)return;
  for(const e of (WQ.pol&&WQ.pol.events)||[])if(e.place)L.marker([e.place.lat,e.place.lon],{icon:L.divIcon({className:'',html:'<div class="wqpin">⚠️</div>',iconSize:[24,24],iconAnchor:[12,12]})}).on('click',()=>openWaterAt(e.place.lat,e.place.lon,e.place.type==='sông'?'song':'hochua',e.place.name.replace(/^\S+\s+/,''),e.place.name)).addTo(WQ.layer);
  for(const s of (WQ.sal&&WQ.sal.stations)||[])if(s.loc){const cc=salLevel(s.smax_gl)[1];L.marker([s.loc.lat,s.loc.lon],{icon:L.divIcon({className:'',html:`<div class="salpin" style="background:${cc}">${s.smax_gl??'–'}</div>`,iconSize:[30,20],iconAnchor:[15,10]})}).on('click',()=>openWaterAt(s.loc.lat,s.loc.lon,'song',s.river,'Trạm đo mặn '+s.station)).addTo(WQ.layer)}}
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map)return;
  if(!WQ.layer){WQ.layer=L.layerGroup().addTo(map);const b=$('mapLayer').cloneNode(false);b.id='mapWQ';b.textContent='⚠️ Ô nhiễm & mặn';b.classList.add('on');$('mapLayer').after(b);
    b.onclick=()=>{WQ.on=!WQ.on;b.classList.toggle('on',WQ.on);b.style.opacity=WQ.on?1:.55;wqDraw()}}
  loadWQ().then(wqDraw)}})();

// ================= CÓ NÊN ĂN CÁ CÂU Ở ĐÂY? =================
// Không có xét nghiệm cá theo từng kênh rạch ở VN → app chỉ ĐÁNH GIÁ RỦI RO, thận trọng: thiếu dữ liệu không bao giờ ra mức thấp.
// Nguồn khuyến cáo: US EPA "Should I Eat the Fish I Catch?"; NY State Dept. of Health "Tips for healthier eating";
// bằng chứng VN: chì trong cá rô phi hồ kinh thành Huế vượt giới hạn Bộ Y tế; kim loại nặng kênh nội đô TP.HCM.
const EAT_SRC=`<a href="https://sites.nicholas.duke.edu/superfundcec/files/2019/09/EPA_Should_I_Eat_Fish_I_Catch_english.pdf" target="_blank" rel="noopener">US EPA – Should I Eat the Fish I Catch?</a> · <a href="https://healthweb-back.health.ny.gov/environmental/outdoors/fish/health_advisories/tips.htm" target="_blank" rel="noopener">NY Dept. of Health</a> · <a href="https://vjol.info.vn/vjfc/article/view/58573" target="_blank" rel="noopener">Chì trong cá rô phi hồ Huế</a> · <a href="https://doaj.org/article/7b417370da194267920971b6ac49a991" target="_blank" rel="noopener">Kim loại nặng kênh TP.HCM</a>`;
function eatAssess(hab,kind,name,pol,risk){const R=[],nm=fz(name+' '+(kind||''));let lv=1; // 0 rủi ro thấp hơn · 1 hạn chế · 2 không nên ăn
  // vùng triều (ĐBSCL, TP.HCM): OSM gắn waterway=stream cho rạch nhỏ, nước tù – không phải suối nước chảy sạch → xét như kênh rạch
  if(hab==='suoi'&&risk&&risk.tidal)hab='kenh';
  const big=['song','hochua','cuasong','dao','xakhoi','ghenh','baicat'].includes(hab);
  // sông/hồ lớn: tin chỉ TRÙNG TÊN, chưa rõ đoạn (vd. 1 con rạch ở nội thành mang tên sông) không đủ để kết luận cả con sông
  const vague=big?pol.filter(e=>e._vague):[];pol=pol.filter(e=>!vague.includes(e));
  const yr=Date.now()-365*DAY,bad=pol.filter(e=>(e.kind||[]).some(k=>/cá chết|xả thải|nước đen/.test(k)));
  if(/thoat nuoc|nuoc thai/.test(nm)){lv=2;R.push('mương / kênh thoát nước thải')}
  if(/dieu hoa/.test(nm)){lv=Math.max(lv,2);R.push('hồ điều hoà – nhận nước mưa, nước thải đô thị')}
  const recent=bad.filter(e=>Date.parse(e.date)>=yr);const toxic=recent.filter(e=>(e.kind||[]).some(k=>/xả thải|nước đen/.test(k)));
  if(toxic.length){lv=2;R.push(`${toxic.length} tin xả thải / nước đen trong 12 tháng`)}
  else if(recent.length&&!big){lv=2;R.push(`${recent.length} tin cá chết trong 12 tháng ở vùng nước nhỏ, tù`)}
  else if(recent.length){lv=Math.max(lv,1);R.push(`${recent.length} tin cá chết hàng loạt trong 12 tháng – ở hồ/sông lớn thường do thiếu ôxy (nuôi lồng, thời tiết), chưa chắc do độc chất; đọc tin để biết nguyên nhân`)}
  else if(bad.length){lv=Math.max(lv,1);R.push('từng có tin ô nhiễm (hơn 12 tháng trước)')}
  // tin chỉ gắn "rác, ô nhiễm" (vd. "rạch ô nhiễm nhất TP.HCM", dự án cải tạo kênh ô nhiễm) về chính kênh rạch nhỏ này
  const dirty=recent.length?[]:pol.filter(e=>Date.parse(e.date)>=yr&&(e.kind||[]).includes('rác, ô nhiễm'));
  if(dirty.length>=2&&!big){lv=2;R.push(`${dirty.length} tin báo chí trong 12 tháng nêu kênh rạch này ô nhiễm`)}else if(dirty.length){lv=Math.max(lv,1);R.push('có tin báo chí nêu ô nhiễm trong 12 tháng')}
  const vr=vague.filter(e=>Date.parse(e.date)>=yr&&(e.kind||[]).some(k=>/cá chết|xả thải|nước đen/.test(k)));
  if(vr.length){lv=Math.max(lv,1);R.push(`${vr.length} tin ô nhiễm cùng tên ${kind?kind.toLowerCase():'vùng nước'} nhưng chưa rõ đoạn nào – xem tin để biết có gần chỗ bạn không`)}
  if(risk&&risk.sc>=3){lv=2;R.push('gần '+risk.why.join(', '))}else if(risk&&risk.sc>=1){lv=Math.max(lv,1);R.push('gần '+risk.why.join(', '))}
  if(lv<2&&(hab==='kenh'||hab==='ao')&&(!risk||risk.sc>=1)){lv=Math.max(lv,1);R.push('kênh rạch / ao nhỏ, nước ít lưu thông')}
  if(hab==='hocau'){R.push('hồ câu dịch vụ – cá nuôi, hỏi chủ hồ về nguồn nước & thuốc')}
  if(!risk){lv=Math.max(lv,1);R.push('chưa đủ dữ liệu quanh đây – không thể kết luận an toàn')}
  if(lv===1&&!R.length)R.push('chưa có tin báo ô nhiễm hay xét nghiệm nước ở đây');
  if(lv===1&&risk&&risk.sc===0&&!bad.length&&!vr.length&&['song','hochua','suoi','dao','ghenh','baicat','xakhoi','cuasong','rnm'].includes(hab))lv=0;
  return{lv,R}}
function eatHTML(a){const L=[['Rủi ro thấp hơn','#4FE3C1','Không thấy dấu hiệu ô nhiễm từ các nguồn hiện có – vẫn không phải chứng nhận an toàn.'],['Hạn chế ăn','#FFC36B','Có yếu tố rủi ro hoặc chưa đủ dữ liệu: ăn ít, ưu tiên cá nhỏ, làm sạch kỹ.'],['Không nên ăn','#E5534B','Có dấu hiệu ô nhiễm rõ – nên câu giải trí rồi thả, không đem về ăn.']][a.lv];
  return`<div class="eatbox"><div class="row" style="justify-content:space-between;align-items:baseline"><b>🍽️ Có nên ăn cá câu ở đây?</b><b style="color:${L[1]}">${L[0]}</b></div>
  <div style="font-size:12.5px;margin-top:4px">${L[2]}</div>${a.R.length?`<div style="font-size:12.5px;margin-top:4px;color:var(--mute)">Lý do: ${a.R.map(esc).join(' · ')}</div>`:''}
  <details style="margin-top:6px"><summary style="font-size:12.5px;cursor:pointer;color:var(--teal)">Cách giảm rủi ro & dấu hiệu không nên ăn</summary><ul style="font-size:12.5px;margin:6px 0 0;padding-left:18px;line-height:1.55">
  <li>Bỏ da, mỡ bụng, mỡ lưng, đường mỡ sẫm hai bên thân, đầu và toàn bộ nội tạng – chất ô nhiễm hữu cơ (như PCB) tích ở mỡ và dưới da.</li>
  <li>Nướng hoặc hấp trên vỉ để mỡ chảy đi; không dùng nước mỡ chảy ra để làm nước sốt.</li>
  <li>Thuỷ ngân nằm trong thịt cá, không giảm khi làm sạch hay nấu – chỉ có cách ăn ít và không ăn thường xuyên từ cùng một chỗ.</li>
  <li>Trẻ em, phụ nữ mang thai hoặc cho con bú nên hạn chế nhất.</li>
  <li>Không ăn cá chết sẵn, cá nổi đầu, cá có vết loét, dị dạng, mùi dầu / hoá chất; nước có váng dầu, màu lạ, mùi hôi – không ăn cá ở đó.</li>
  <li>Kim loại nặng (chì, cadimi…) trong kênh hồ đô thị đã được ghi nhận vượt giới hạn Bộ Y tế ở một số nơi tại VN – không thấy, không ngửi được.</li></ul>
  <div style="font-size:11.5px;color:var(--mute);margin-top:4px">Nguồn: ${EAT_SRC}. App chỉ đánh giá rủi ro từ dữ liệu sẵn có, không thay cho xét nghiệm.</div></details></div>`}
// gắn vào mục Chất lượng nước (bản đồ)
(function(){const f=wqSection;wqSection=function(lat,lon,name,hab){WQ._hab=hab;return f(lat,lon,name,hab)}})();
// gắn vào "Ở đây có cá gì?" (tab Dự báo) cho vị trí đang xem
const EATC={};
(function(){const f=renderFishHere;renderFishHere=function(){f();const el=$('fishHere');if(!el||!S.loc)return;const card=el.querySelector('.card');if(!card)return;
  const H=(typeof currentHab==='function'&&currentHab().hab)||(S.water==='ngot'?'kenh':'cuasong');const key=S.loc.lat.toFixed(4)+','+S.loc.lon.toFixed(4)+'|'+H;
  const slot=document.createElement('div');slot.id='eatHere';card.insertBefore(slot,card.children[1]||null);
  const fill=()=>{const s=$('eatHere');if(s&&EATC[key]&&EATC[key].html)s.innerHTML=EATC[key].html};
  if(EATC[key]){fill();return}EATC[key]={};
  (async()=>{await loadWQ();await polFetch(S.loc.lat,S.loc.lon,S.loc.name||'');let r=null,F=null;try{F=typeof flowQuick==='function'?await flowQuick(S.loc.lat,S.loc.lon):typeof flowFor==='function'?await flowFor(S.loc.lat,S.loc.lon):null}catch(e){}
    try{r=F&&F.fa?flowRisk(F):await wqRisk(S.loc.lat,S.loc.lon)}catch(e){}
    EATC[key].html=eatHTML(eatAssess(H,'',S.loc.name||'',F&&F.fa?flowNews(F,S.loc.lat,S.loc.lon,S.loc.name||''):polFor(S.loc.lat,S.loc.lon,S.loc.name||''),r));fill()})()}})();


//@@MODULE wqmodel
// ================= MÔ HÌNH LAN TRUYỀN Ô NHIỄM THEO DÒNG NƯỚC (sàng lọc, cân bằng khối lượng) =================
// Dùng chung cho web và app iOS (flow.js gọi). Cơ sở: phương trình bình lưu – khuếch tán – phân huỷ bậc 1 (QUAL2K, Thomann & Mueller):
//  • Pha loãng: trộn đều thì nồng độ ≈ tải lượng / lưu lượng tại chỗ câu (W/Q) – yếu tố CHÍNH, không phải khoảng cách.
//  • Sông không triều, nguồn ở thượng nguồn: C = W/Q · e^(−k·t), t = thời gian nước chảy từ nguồn tới chỗ câu.
//  • Vùng triều (cửa sông, kênh rạch TP.HCM, ĐBSCL): nghiệm dừng cho cửa sông với dòng trôi ròng U, khuếch tán dọc E:
//      xuôi dòng (nguồn ở thượng nguồn): C = W/(Q·m)·e^(j2·x),  ngược dòng (nguồn ở hạ nguồn, triều đẩy lên): C = W/(Q·m)·e^(−j1·x)
//      m = √(1+4kE/U²), j1,2 = U/(2E)·(1 ± m). Chất bền (k=0): xuôi dòng KHÔNG giảm theo khoảng cách, ngược dòng giảm với thang E/U.
//  • Hai nhóm chất: phân huỷ được (hữu cơ, vi sinh, k≈0,35/ngày – trung vị đo ở sông nhiệt đới) và bền (kim loại, chất độc, k≈0)
//    – nhóm bền quyết định "có nên ăn cá" vì tích tụ trong bùn và trong cá.
//  • Gần điểm xả, chất bẩn chưa kịp trộn đều bề ngang → nồng độ sát bờ cao hơn W/Q (hệ số vùng gần).
// Lưu lượng Q: GloFAS (theo ngày) / HydroRIVERS (TB nhiều năm) khi có (wqFlow), không thì ước lượng theo loại sông/kênh trên OpenStreetMap.
// Đây là ước tính sàng lọc, không thay được quan trắc / xét nghiệm.

const WQM={
  K_DEG:0.35/86400,     // 1/s – phân huỷ chất hữu cơ, vi sinh (≈0,35/ngày)
  K_PER:0.01/86400,     // 1/s – chất bền: chỉ lắng rất chậm
  // tham số theo loại đường nước (OSM waterway): Q m³/s, u m/s (không triều), Ur dòng trôi ròng vùng triều m/s, E m²/s, Lm m chiều dài trộn ngang
  CLS:{
    river:{Q:40,u:0.4,Ur:0.05,E:150,Lm:2000,n:'sông'},
    canal:{Q:6,u:0.25,Ur:0.03,E:50,Lm:600,n:'kênh'},
    tidal_channel:{Q:4,u:0.2,Ur:0.03,E:40,Lm:400,n:'rạch triều'},
    stream:{Q:1.5,u:0.2,Ur:0.02,E:20,Lm:250,n:'rạch, suối'},
    drain:{Q:0.3,u:0.15,Ur:0.01,E:5,Lm:80,n:'mương thoát nước'},
    ditch:{Q:0.3,u:0.15,Ur:0.01,E:5,Lm:80,n:'mương'},
  },
  // ngưỡng mức (đơn vị chỉ số – hiệu chỉnh ở giai đoạn 3)
  T:{degHigh:4,degMid:0.8,perHigh:2,perMid:0.4},
  // khu dân cư / ha so với KCN đã xử lý (0,25/ha): đô thị VN ~300 người/ha × ~50 g BOD/người/ngày, bể tự hoại giảm một phần,
  // phần lớn chưa qua xử lý tập trung → ≈ 2 lần KCN / ha (hiệu chỉnh bằng bộ kiểm định tests/p3.test.js)
  RES_D:0.5,RES_P:0.003,
  QMIN:{river:2,canal:0.5,tidal_channel:0.5,stream:0.2,drain:0.05,ditch:0.05},   // chặn dưới: tránh khớp nhầm đoạn HydroRIVERS rất nhỏ
  QMAX:{canal:30,tidal_channel:20,stream:10,drain:1,ditch:1},
  hr:new Map(),   // ô HydroRIVERS đã tải
};

// ---- M3: công trình thuỷ lợi / thuỷ điện (sửa 25/11/2026) ----
// Phía trên đập hồ chứa KHÔNG chịu triều (đập chặn) dù nằm trong khung toạ độ ĐBSCL – TP.HCM hay ≤ 40 km trạm triều.
// Trước đây hồ Trị An bị tính "vùng triều, triều đẩy lên" (phát hiện 24/11/2026). Vùng: [tên, lat, lon, bán kính km, điều kiện thêm]
const WQ_DAM_ZONES=[
  ['Hồ Trị An (trên đập Trị An)',11.15,107.15,32,(la,lo)=>la>=11.0&&lo>=107.01],
  ['Hồ chứa Dầu Tiếng (trên đập)',11.37,106.33,20,()=>true],
  ['Hồ Phước Hòa (trên đập dâng Phước Hòa, sông Bé)',11.33,106.75,14,(la)=>la>=11.26],
];
function wqTidalExcluded(lat,lon,tags){tags=tags||{};
  if(tags.water==='reservoir'||tags.landuse==='reservoir'||tags.reservoir_type)return'hồ chứa (OSM)';
  for(const [n,a,b,r,f] of WQ_DAM_ZONES){const dk=Math.hypot((lat-a)*110.54,(lon-b)*111.32*Math.cos(a*Math.PI/180));if(dk<=r&&f(lat,lon))return n}
  return null}
// nhà máy thuỷ điện / nhiệt điện bị OSM gắn landuse=industrial → KHÔNG phải nguồn nước thải công nghiệp
// (trước đây "Nhà máy thủy điện Trị An – Khu/cụm công nghiệp" là nguồn ô nhiễm)
const wqIsPowerPlant=(name,tags)=>{tags=tags||{};if(tags.power==='plant'||tags.power==='generator'||/^(hydro|water)$/.test(tags['plant:source']||''))return true;
  const f=(name||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase();return/\b(thuy dien|hydro ?power|hydroelectric|tram bien ap|tram dien)\b/.test(f)};

// ---- Lưu lượng thật (giai đoạn 2) ----
// GloFAS (Open-Meteo Flood API, lưới 5 km, theo ngày – có mùa khô/mùa mưa) cho đường nước loại "sông";
// HydroRIVERS (HydroSHEDS, lưu lượng TB nhiều năm, ô 1° trong CSDL app_data hr_<lat>_<lon>) để đối chiếu, cho kênh rạch, và kiểm tra hướng chảy.
const wqTimeout=(p,ms)=>Promise.race([p,new Promise(r=>setTimeout(()=>r(null),ms))]);
async function wqGlofas(lat,lon){const k='glofas:'+lat.toFixed(2)+','+lon.toFixed(2)+':'+new Date().toISOString().slice(0,10);
  const c=store.get(k);if(c!=null)return c;
  try{const r=await fetch(`https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=river_discharge&past_days=1&forecast_days=1`);
    if(!r.ok)return null;const j=await r.json();const v=((j.daily||{}).river_discharge||[]).filter(x=>x!=null);const q=v.length?v[v.length-1]:null;store.set(k,q);return q}catch(e){return null}}
async function wqHrTile(la,lo){const key=`hr_${la}_${lo}`;if(WQM.hr.has(key))return WQM.hr.get(key);
  const pr=(async()=>{const c=store.get(key);if(c)return c;
    try{const r=await fetch(COMM.url+'/rest/v1/app_data?key=eq.'+key+'&select=data',{headers:{apikey:COMM.key}});if(!r.ok)return null;const j=await r.json();const d=j[0]?j[0].data:{r:[]};
      try{store.set(key,d)}catch(e){}return d}catch(e){return null}})();
  WQM.hr.set(key,pr);return pr}
// đoạn HydroRIVERS gần điểm (m) – trả [{q,ord,d,dir:[dlat,dlon]}]
async function wqHrNear(lat,lon,maxM){const ks=new Set();for(const a of [-.02,.02])for(const b of [-.02,.02])ks.add(Math.floor(lat+a)+'_'+Math.floor(lon+b));
  const ts=await Promise.all([...ks].map(k=>{const [a,b]=k.split('_');return wqHrTile(+a,+b)}));const out=[];
  for(const t of ts)for(const r of (t&&t.r)||[]){const f=r[5];let best=1e9,bi=0;for(let i=0;i<f.length-2;i+=2){const d=segDist([lat,lon],[f[i],f[i+1]],[f[i+2],f[i+3]]).d;if(d<best){best=d;bi=i}}
    if(f.length===2)best=mDist([lat,lon],[f[0],f[1]]);if(best<=maxM)out.push({id:r[0],q:r[2],ord:r[3],up:r[4],d:best,f,dir:f.length>=4?[f[bi+2]-f[bi],f[bi+3]-f[bi+1]]:null})}
  return out.sort((a,b)=>a.d-b.d)}
// ---- Nguồn thải tính sẵn: job 'Vùng nước ô nhiễm' (tools/pollution_zones_build.js, bản OSM Geofabrik) → app_data ps_<lat>_<lon> + ps_meta ----
async function wqAppData(key){const c=store.get(key);if(c&&c._at&&Date.now()-c._at<7*86400e3)return c;
  try{const r=await fetch(COMM.url+'/rest/v1/app_data?key=eq.'+key+'&select=data',{headers:{apikey:COMM.key}});if(!r.ok)return c||null;const j=await r.json();
    const d=j[0]?{...j[0].data,_at:Date.now()}:{_none:true,_at:Date.now()};try{store.set(key,d)}catch(e){}return d}catch(e){return c||null}}
// nguồn thải trong khung [s,w,n,e]; null = chưa có dữ liệu tính sẵn (dùng cách cũ: Overpass + ô bản đồ)
// null = chưa đủ dữ liệu tính sẵn cho vùng này (ô chưa quét) → nơi gọi tự hỏi Overpass
async function wqSources(s,w,n,e){const meta=await wqAppData('ps_meta');if(!meta||meta._none||meta.v!==2||!meta.done||!Array.isArray(meta.tiles))return null;
  const have=new Set(meta.tiles),keys=[];for(let a=Math.floor(s);a<=Math.floor(n);a++)for(let b=Math.floor(w);b<=Math.floor(e);b++){const k=`ps_${a}_${b}`;if(!meta.done[k])return null;if(have.has(k))keys.push(k)}
  const ts=await Promise.all(keys.map(wqAppData));if(ts.some(t=>!t))return null;const K={i:'industrial',l:'landfill',w:'wwtp',o:'outfall'};
  const IC={industrial:['🏭','Khu/cụm công nghiệp',3],landfill:['🗑️','Bãi rác / xử lý rác',3],outfall:['🚰','Điểm xả nước thải',3],wwtp:['💧','Nhà máy xử lý nước thải (điểm xả đã xử lý)',1]};
  const out=[];for(const t of ts)for(const x of t.s||[]){const [k,name,la,lo,ha,f]=x;if(la<s||la>n||lo<w||lo>e)continue;const kind=K[k];const pts=[];for(let i=0;i<(f||[]).length;i+=2)pts.push([f[i],f[i+1]]);
    out.push({kind,ha,c:[la,lo],pts:pts.length?pts:undefined,ic:IC[kind][0],n:(name?name+' – ':'')+IC[kind][1],w:IC[kind][2],pre:true})}
  return out}

// ---- GHÉP con sông OSM với đoạn HydroRIVERS (conflation) ----
// Cách làm chuẩn khi gắn điểm vào mạng sông (ECMWF/GloFAS station mapping; Burek & Smilovic – điểm trùng khớp không gian + diện tích lưu vực;
// GRASS r.stream.snap): KHÔNG chọn đoạn gần nhất hay Q lớn nhất trong bán kính – chọn đoạn CHẠY DỌC đúng con sông.
// Trước 24/11/2026 lấy Q lớn nhất trong 1,5 km → sông nhánh / kênh cạnh sông lớn nhận Q sông lớn (sông Cần Thơ 8.165 m³/s của sông Hậu,
// kênh Thị Nghè 82 m³/s của sông Sài Gòn) → luôn "Thấp"; còn lấy gần nhất thì bắt nhầm nhánh nhỏ (sông Lòng Tàu 3,2 thay vì 1.260).
// cands: [{q, up (km² lưu vực), d0 (m từ điểm bấm), near(lat,lon) → {d (m), dir:[dlat,dlon]}}]
// samples: [{p:[lat,lon], dir:[dlat,dlon]|null}] dọc CHÍNH con sông OSM (cùng tên, ±1,5 km, gồm điểm bấm) → {q, up, overlap, align, d0} hoặc null.
// Nhận 1 đoạn khi ≥ 60% điểm mẫu nằm trong ngưỡng lệch VÀ cùng hướng (|cos| trung bình ≥ 0,5 – sông khớp đúng 0,9; uốn khúc mạnh ~0,55 (Sài Gòn – Hoà Phú); nhánh cắt ngang ở ngã ba 0,1–0,3).
// Ngưỡng lệch theo cỡ lưu vực: lưới HydroRIVERS 15″ ≈ 460 m + sông lớn rộng hơn, đường đã giản lược (đo 24/11/2026: dòng chính sông Nhà Bè
// lệch đường tim OSM ~780 m, sông Sài Gòn ở Hoà Phú ~835 m) → 450 + 120·log10(lưu vực km²), tối đa 900 m.
// Nhiều đoạn cùng đạt → DÒNG CHÍNH (lưu vực lớn nhất – Burek & Smilovic ưu tiên UPA lớn hơn khi ngang điểm), ngang nhau (±5%) → gần hơn.
const WQ_CONF={minOv:.6,minAl:.5,minS:2,tol:up=>Math.min(900,450+120*Math.log10(Math.max(1,up||1)))};
function wqConflate(cands,samples){if(!cands||!cands.length||!samples||samples.length<WQ_CONF.minS)return null;let best=null;
  // các đoạn NỐI TIẾP của cùng 1 dòng (Q và lưu vực chênh ≤ 25%) mỗi đoạn chỉ phủ 1 phần chiều dài mẫu → gộp thành 1 đường rồi mới chấm
  const sim=(a,b)=>Math.max(a,b)<=1.25*Math.min(a,b),G=[];
  for(const c of [...cands].sort((x,y)=>x.d0-y.d0)){const g=G.find(g=>sim(g[0].q,c.q)&&sim(g[0].up||1,c.up||1));if(g)g.push(c);else G.push([c])}
  // chấm CẢ từng đoạn riêng lẻ lẫn nhóm: gộp 2 đoạn song song lệch hướng làm độ thẳng hướng của nhóm tụt dưới ngưỡng → loại mất
  // đoạn chính (sông Cần Giuộc: 10,48 m³/s đạt riêng 0,62/0,58 nhưng nhóm với 9,37 bị loại → nhận nhánh nhỏ 0,75; sửa 25/11/2026)
  cands=[...cands,...G.filter(g=>g.length>1).map(g=>({q:g[0].q,up:g[0].up,d0:g[0].d0,near:(la,lo)=>{let b=null;for(const c of g){const r=c.near(la,lo);if(!b||r.d<b.d)b=r}return b}}))];
  for(const c of cands){const tol=WQ_CONF.tol(c.up);let k=0,cs=0,nc=0;
    for(const s of samples){const r=c.near(s.p[0],s.p[1]);if(r.d>tol)continue;k++;
      if(s.dir&&r.dir){const n=Math.hypot(...s.dir)*Math.hypot(...r.dir);if(n>0){cs+=Math.abs(s.dir[0]*r.dir[0]+s.dir[1]*r.dir[1])/n;nc++}}}
    const ov=k/samples.length,al=nc?cs/nc:1;if(ov<WQ_CONF.minOv||al<WQ_CONF.minAl)continue;
    const o={q:c.q,up:c.up||0,overlap:ov,align:al,d0:c.d0};
    if(!best||o.up>best.up*1.05||(o.up>=best.up/1.05&&o.d0<best.d0))best=o}
  return best}
// điểm gần nhất trên đường gấp khúc phẳng [lat,lon,lat,lon,…] → {d (m), dir hướng đoạn đó}
function wqPolyNear(f,lat,lon){if(!f||f.length<2)return{d:1e9,dir:null};if(f.length===2)return{d:mDist([lat,lon],[f[0],f[1]]),dir:null};let b=1e9,bi=0;
  for(let i=0;i<f.length-2;i+=2){const d=segDist([lat,lon],[f[i],f[i+1]],[f[i+2],f[i+3]]).d;if(d<b){b=d;bi=i}}return{d:b,dir:[f[bi+2]-f[bi],f[bi+3]-f[bi+1]]}}
// chọn ban đầu khi CHƯA có điểm mẫu dọc sông: đoạn trong ngưỡng lệch, cùng hướng đoạn OSM; nhiều đoạn → lưu vực lớn nhất
function wqPickNear(hr,seg){const a=seg&&seg.B?[seg.B[0]-seg.A[0],seg.B[1]-seg.A[1]]:null;
  const al=x=>{if(!a||!x.dir)return 0;const n=Math.hypot(...a)*Math.hypot(...x.dir);return n>0?Math.abs(a[0]*x.dir[0]+a[1]*x.dir[1])/n:0};
  const ok=x=>!a||!x.dir||al(x)>=WQ_CONF.minAl,big=(p,q)=>(q.up||0)-(p.up||0);
  // trong ngưỡng lệch → chắc; không có → TẠM lấy dòng chính trong 1,5 km (sông rộng: đường HydroRIVERS có thể lệch ~1 km) – wqFlowAlong
  // ghép bằng mẫu dọc sông sẽ quyết định cuối: không khớp đoạn nào thì bỏ Q tạm (và GloFAS) về ước lượng theo loại
  return (hr||[]).filter(x=>x.d<=WQ_CONF.tol(x.up)&&ok(x)).sort(big)[0]||(hr||[]).filter(ok).sort(big)[0]||null}

// lưu lượng tại chỗ câu + nguồn số liệu; seg = đoạn OSM tại chỗ câu (để kiểm tra hướng chảy)
async function wqFlow(lat,lon,tags,seg){const c=wqCls(tags),isRiver=c===WQM.CLS.river;const w=wqWw(tags);
  const [g,hr]=await Promise.all([isRiver?wqTimeout(wqGlofas(lat,lon),4000):null,wqTimeout(wqHrNear(lat,lon,isRiver?1500:400),4000)]);
  const pick=isRiver?wqPickNear(hr,seg):null;const hrQ=hr&&hr.length?(isRiver?(pick?pick.q:null):hr[0].q):null;
  let Q=c.Q,src='ước lượng theo loại '+c.n;
  // GloFAS lưới 5 km: lưu vực nhỏ / gần ngã ba hay bắt nhầm sông lớn (ECMWF) → chỉ dùng khi khớp đoạn HydroRIVERS đã ghép (lệch ≤ 2 lần)
  if(isRiver){if(g!=null&&g>0&&hrQ!=null&&g>=hrQ*0.5&&g<=hrQ*2){Q=g;src='GloFAS hôm nay (mô hình thuỷ văn toàn cầu, lưới 5 km)'}
    else if(hrQ!=null&&hrQ>0){Q=hrQ;src='HydroRIVERS – lưu lượng trung bình nhiều năm'}}
  else if(hrQ!=null&&hrQ>0){Q=Math.min(WQM.QMAX[w]||10,hrQ);src='HydroRIVERS – đoạn gần nhất (trung bình nhiều năm)'}
  const qmin=WQM.QMIN[isRiver?'river':w]||0.2;if(Q<qmin){Q=qmin;src+=' (nâng lên mức tối thiểu cho loại '+c.n+')'}
  // hướng chảy: HydroRIVERS vẽ theo chiều nước chảy; OSM ngược chiều rõ rệt → nghi ngờ hướng, xét cả 2 phía
  let dirDoubt=false;if(seg&&hr&&hr.length&&hr[0].dir&&hr[0].d<300){const a=seg.B?[seg.B[0]-seg.A[0],seg.B[1]-seg.A[1]]:null;
    if(a){const dot=a[0]*hr[0].dir[0]+a[1]*hr[0].dir[1],n=Math.hypot(...a)*Math.hypot(...hr[0].dir);if(n>0&&dot/n<-0.5)dirDoubt=true}}
  return{Q,src,glofas:g,hrQ,dirDoubt,hr:isRiver?hr:null}}

// loại đường thuỷ hiệu dụng: OSM hay gắn kênh / rạch đô thị là waterway=river (Kênh Nhiêu Lộc, Kênh Thị Nghè…) → bị xét như sông:
// tra HydroRIVERS 1,5 km lấy Q LỚN NHẤT, GloFAS lưới 5 km, Q lớn nhất dọc cùng tên → bắt trúng sông Sài Gòn cạnh đó (Q 40–80 m³/s thay vì ~2),
// nước thải bị pha loãng hàng chục lần, kênh ô nhiễm nặng ra "Thấp". Tên nói rõ là kênh / rạch thì tin tên.
function wqWw(tags){const w=(tags&&tags.waterway)||'';if(w!=='river')return w;const n=((tags&&tags.name)||'').trim().toLowerCase();
  return /^(kênh|kinh)\s|^k\.\s?\S/.test(n)?'canal':/^rạch\s|^r\.\s?\S/.test(n)?'tidal_channel':w}   // cả viết tắt "K.", "R." (R.Bà Cua)
function wqCls(tags){const w=wqWw(tags);if(WQM.CLS[w])return WQM.CLS[w];
  const n=((tags&&tags.name)||'').toLowerCase();if(/^sông/.test(n))return WQM.CLS.river;if(/^(kênh|kinh)/.test(n))return WQM.CLS.canal;if(/^rạch/.test(n))return WQM.CLS.stream;
  if(tags&&(tags.water==='river'))return WQM.CLS.river;if(tags&&tags.water==='canal')return WQM.CLS.canal;return WQM.CLS.stream}

// diện tích vòng (ha) – nguồn càng rộng tải lượng càng lớn
function wqAreaHa(rings){let s=0;for(const r of rings||[]){if(!r||r.length<3)continue;const la0=r[0][0]*Math.PI/180,kx=111320*Math.cos(la0),ky=110540;let a=0;
  for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][1]*kx)*(r[i][0]*ky)-(r[i][1]*kx)*(r[j][0]*ky);s+=Math.abs(a)/2}return s/1e4}

// tải lượng tương đối theo loại nguồn: Ld = nhóm phân huỷ được, Lp = nhóm bền (đơn vị chỉ số, cùng thang cho mọi nguồn)
function wqLoad(s,now){now=now||Date.now();
  if(s.kind==='industrial'){const ha=Math.max(2,Math.min(800,s.ha||20));const trt=0.5; // KCN thường có trạm xử lý nhưng không rõ hiệu quả
    return{Ld:0.5*ha*trt,Lp:0.3*ha*trt}}
  // khu dân cư: nước thải sinh hoạt phần lớn chưa xử lý (đô thị VN xử lý được một phần nhỏ) – hữu cơ, vi sinh; ít chất bền
  if(s.kind==='residential'){const ha=Math.max(1,Math.min(1500,s.ha||10));return{Ld:WQM.RES_D*ha,Lp:WQM.RES_P*ha}}
  if(s.kind==='landfill')return{Ld:15,Lp:15};
  if(s.kind==='outfall')return{Ld:10,Lp:4};
  if(s.kind==='wwtp')return{Ld:4,Lp:1};
  if(s.kind==='news'){const k=(s.ev&&s.ev.kind||[]).join(' ');const S=/xả thải|nước đen/.test(k)?30:/cá chết/.test(k)?20:10;
    const age=Math.max(0,(now-Date.parse(s.ev&&s.ev.date||0))/86400e3);   // tin là 1 đợt xả: giảm theo số ngày đã qua
    return{Ld:S*Math.exp(-age/45),Lp:S*0.4*Math.exp(-age/365)}}
  return{Ld:5,Lp:2}}

// suy giảm từ nguồn tới chỗ câu cho 1 nhóm chất (k): side 'up' = nguồn ở thượng nguồn, 'down' = hạ nguồn
function wqAtten(k,x,t,side,tidal,c){
  if(!tidal){if(side!=='up')return 0;return Math.exp(-k*t)}
  const U=c.Ur,E=c.E,m=Math.sqrt(1+4*k*E/(U*U));
  if(side==='up')return Math.exp(U/(2*E)*(1-m)*x)/m;          // xuôi theo dòng trôi ròng
  return Math.exp(-U/(2*E)*(1+m)*x)/m}                        // triều đẩy ngược lên

// Đánh giá tại chỗ câu: fa = kết quả flowAnalysis (nguồn đã có along, t, side), cls = loại đường nước tại chỗ câu
function wqAssess(fa,tidal,P,tags){
  const c=wqCls(tags);let Q=c.Q,qsrc='ước lượng theo loại '+c.n;
  if(fa.flow&&fa.flow.Q>0){Q=fa.flow.Q;qsrc=fa.flow.src}
  if(fa.flow&&fa.flow.dirDoubt)tidal=true;   // hướng chảy không chắc → xét nguồn ở cả 2 phía (như vùng triều)
  const now=Date.now();let Id=0,Ip=0;const parts=[];
  const all=[...(fa.here||[]).map(s=>({...s,side:'up',along:0,t:0,here:true})),...fa.found];
  for(const s of all){const L=wqLoad(s,now);const x=s.along||0,t=s.t!=null?s.t:x/c.u;
    const nf=1+2*Math.exp(-x/c.Lm);                                  // vùng gần: chưa trộn đều bề ngang
    const ad=wqAtten(WQM.K_DEG,x,t,s.side,tidal,c),ap=wqAtten(WQM.K_PER,x,t,s.side,tidal,c);
    const d=L.Ld/Q*ad*nf,p=L.Lp/Q*ap*nf;if(d+p<=1e-6)continue;Id+=d;Ip+=p;
    parts.push({s,d,p,hours:t/3600})}
  const tot=Id+Ip||1;parts.forEach(x=>x.share=(x.d+x.p)/tot);parts.sort((a,b)=>(b.d+b.p)-(a.d+a.p));
  const T=WQM.T;const lvl=Id>=T.degHigh||Ip>=T.perHigh?2:Id>=T.degMid||Ip>=T.perMid?1:0;
  return{Id,Ip,lvl,Q,qsrc,cls:c.n,parts,label:['Thấp','Trung bình','Cao'][lvl],color:['#4FE3C1','#FFC36B','#E5534B'][lvl]}}

// mô tả 1 nguồn cho người đọc: khoảng cách, thời gian nước chảy, phần đóng góp
function wqPartText(x){const s=x.s;const km=s.along<1000?Math.round(s.along/10)*10+' m':(s.along/1000).toFixed(1).replace('.',',')+' km';
  const dir=s.here?'ngay trên đoạn này':s.side==='up'?`cách ${km} ngược dòng`:`cách ${km} xuôi dòng (triều đẩy lên)`;
  const h=x.hours;const tt=s.side==='up'&&!s.here&&h>0?` · nước chảy ~${h<1?Math.max(1,Math.round(h*60))+' phút':h<48?Math.round(h)+' giờ':Math.round(h/24)+' ngày'}`:'';
  return{dir,tt,pct:Math.round(x.share*100)}}


//@@MODULE flow
// ================= BẤM GIỮ VÀO KÊNH RẠCH: NHẬN DIỆN & ẢNH HƯỞNG THEO DÒNG CHẢY =================
// • Bấm giữ (hoặc chuột phải) trên bản đồ → đọc ô bản đồ vector OpenStreetMap (OpenFreeMap) xem ≤ 30 m có sông/kênh/rạch/mương/suối,
//   hoặc điểm nằm trong mặt nước (sông, hồ). Không phải vùng nước → KHÔNG hiện gì.
// • OSM vẽ đường sông/kênh theo HƯỚNG NƯỚC CHẢY. Từ điểm bấm lần theo mạng lưới: ngược dòng ~5 km (nước chảy tới
//   chỗ bạn) và xuôi dòng ~3 km; tìm nguồn ô nhiễm trong 300 m dọc đường: khu công nghiệp, bãi rác, nhà máy xử lý
//   nước thải, điểm xả, tin cá chết/ô nhiễm. Vùng chịu triều (ĐBSCL, TP.HCM, ven biển): nước đổi chiều theo con nước
//   → xét cả hai phía.
const FLOW={layer:null,busy:false,UP:15000,DOWN:8000,NEAR:300,NEAR_R:5500};  // lần 15 km ngược dòng: ô chi tiết z14 trong 5,5 km, ô z12 (sông, kênh) tới 15 km
// khoảng cách điểm–đoạn (m) trên mặt phẳng địa phương
function segDist(p,a,b){const k=Math.cos(p[0]*Math.PI/180)*111320,m=110540;const ax=(a[1]-p[1])*k,ay=(a[0]-p[0])*m,bx=(b[1]-p[1])*k,by=(b[0]-p[0])*m;
  const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=Math.max(0,Math.min(1,t));const x=ax+t*dx,y=ay+t*dy;return{d:Math.hypot(x,y),t}}
const mDist=(a,b)=>dist(a[0],a[1],b[0],b[1])*1000;
// vùng chịu triều: ĐBSCL + TP.HCM, rạch triều, hoặc ≤ 40 km quanh trạm triều KTTV
function tidalAt(lat,lon,tags){if(tags&&tags.waterway==='tidal_channel')return true;if(typeof wqTidalExcluded==='function'&&wqTidalExcluded(lat,lon,tags))return false;/* M3: trên đập hồ chứa – không triều */if(lat>8.4&&lat<11.3&&lon>104.3&&lon<107.2)return true;
  return typeof KTTV_TIDE!=='undefined'&&KTTV_TIDE.some(s=>dist(lat,lon,s[1],s[2])<=40)}

// 1) nhận diện vùng nước tại điểm bấm – từ ô bản đồ vector (không cần Overpass)
function nearLine(lines,p,max){let best=null;for(const l of lines){const g=l.g;for(let i=0;i<g.length-1;i++){const s=segDist(p,g[i],g[i+1]);if(s.d<=max&&(!best||s.d<best.d))best={el:{tags:l.tags},g,i,t:s.t,d:s.d}}}return best}
async function detectWater(lat,lon,onWater){const p=[lat,lon],d=.0007;
  const T=await vtWater(lat-d,lon-d,lat+d,lon+d);
  const line=nearLine(T.lines,p,30);if(line)return{kind:'line',...line};
  const area=T.polys.find(x=>inRings(p,x.rings));
  if(area&&area.tags.water!=='river'&&area.tags.water!=='canal')return{kind:'area',el:{tags:area.tags},g:null}; // hồ, ao: không có hướng chảy
  // Bấm trong mặt sông/kênh (hoặc sát mép nước): bắt vào ĐƯỜNG TIM sông/kênh gần nhất để lần dòng chảy.
  // Mặt sông rộng / cửa sông có khi cách đường tim cả km (vd. sông Cần Giuộc) – tìm rộng dần tới 2 km;
  // ngoài mặt nước chỉ bắt trong 300 m. Nhờ vậy các điểm trên cùng một dòng nước cho cùng kết luận.
  const wide=area||onWater;   // onWater: người dùng chạm đúng hình sông/hồ trên bản đồ (zoom thấp hình mặt nước rộng hơn)
  const maxD=wide?2000:300;
  const DM=wide?.02:.004,TW=await vtWater(lat-DM,lon-DM,lat+DM,lon+DM);   // tải 1 lần (cũng là ô vùng gần mà phần lần dòng chảy cần)
  for(const D of wide?[.0045,.012,.02]:[.004]){const T2={lines:TW.lines.filter(l=>l.g.some(q=>Math.abs(q[0]-lat)<=D&&Math.abs(q[1]-lon)<=D))};const r=Math.min(maxD,D*111000);
    const best=nearLine(T2.lines.filter(l=>['river','canal'].includes(l.tags.waterway)),p,r)||nearLine(T2.lines,p,Math.min(r,wide?r:300));
    if(best){if(!best.el.tags.name&&area&&area.tags.name)best.el.tags={...best.el.tags,name:area.tags.name};
      const A=best.g[best.i],B=best.g[best.i+1];const snap=[A[0]+(B[0]-A[0])*best.t,A[1]+(B[1]-A[1])*best.t];
      return{kind:'line',viaArea:area?{tags:area.tags}:undefined,snap,snapD:best.d,...best}}}
  return area?{kind:'area',el:{tags:area.tags},g:null}:null}

// 2) mạng lưới dòng chảy quanh điểm + nguồn ô nhiễm
// Ô vector cắt đường sông ở mép ô (có vùng đệm) → nối đầu mút "lơ lửng" vào đoạn của ô bên cạnh mà nó nằm lên.
const nk=q=>q[0].toFixed(6)+','+q[1].toFixed(6);
// lưới chỉ mục không gian (ô ~220 m) cho đoạn thẳng – dò "điểm gần đoạn nào" nhanh khi mạng lưới lớn
function segGrid(){const G=new Map(),S=0.002;const key=(a,b)=>a+','+b;
  return{add(A,B,v){const a0=Math.floor(Math.min(A[0],B[0])/S),a1=Math.floor(Math.max(A[0],B[0])/S),b0=Math.floor(Math.min(A[1],B[1])/S),b1=Math.floor(Math.max(A[1],B[1])/S);
      for(let i=a0;i<=a1;i++)for(let j=b0;j<=b1;j++){const k=key(i,j);(G.get(k)||G.set(k,[]).get(k)).push(v)}},
    near(P,m){const r=Math.ceil(m/200),i0=Math.floor(P[0]/S),j0=Math.floor(P[1]/S);const out=new Set();
      for(let i=i0-r;i<=i0+r;i++)for(let j=j0-r;j<=j0+r;j++)for(const v of G.get(key(i,j))||[])out.add(v);return out}}}
// hàng đợi ưu tiên (heap) cho Dijkstra
function minHeap(){const h=[];return{get size(){return h.length},push(x){h.push(x);let i=h.length-1;while(i>0){const p=(i-1)>>1;if(h[p][1]<=h[i][1])break;[h[p],h[i]]=[h[i],h[p]];i=p}},
  pop(){const top=h[0],last=h.pop();if(h.length){h[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<h.length&&h[l][1]<h[m][1])m=l;if(r<h.length&&h[r][1]<h[m][1])m=r;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return top}}}
async function flowAnalysis(det,lat,lon){
  const box=R=>[lat-R/110540,lon-R/(111320*Math.cos(lat*Math.PI/180)),lat+R/110540,lon+R/(111320*Math.cos(lat*Math.PI/180))];
  const Rn=FLOW.NEAR_R,Rf=FLOW.UP+500,bn=box(Rn),bf=box(Rf);
  // nguồn thải tính sẵn (CSDL) – có thì không cần Overpass (nhanh, đủ cả vùng 15 km)
  const PS=await wqTimeout(wqSources(bf[0],bf[1],bf[2],bf[3]).catch(()=>null),4000);
  const [T,TF,X]=await Promise.all([vtWater(bn[0],bn[1],bn[2],bn[3],{land:true}),
    vtWater(bf[0],bf[1],bf[2],bf[3],{land:true,z:12}).catch(()=>({lines:[],polys:[],land:[]})),   // vùng xa: sông, kênh, khu công nghiệp (ô z12)
    // bổ sung (không bắt buộc): bãi rác, nhà máy xử lý nước thải, điểm xả – chỉ có trên Overpass
    // không bắt người dùng chờ: Overpass hay chậm/quá tải – quá 2,5 s thì bỏ qua (giai đoạn 3 thay bằng dữ liệu tính sẵn)
    PS?null:Promise.race([overpass(`[out:json][timeout:12];(nwr(around:${Rn},${lat},${lon})["man_made"~"^(wastewater_plant|outfall)$"];nwr(around:${Rn},${lat},${lon})["landuse"="landfill"];nwr(around:${Rn},${lat},${lon})["amenity"="waste_disposal"];);out tags center qt 200;`,7000,true).catch(()=>null),
      new Promise(r=>setTimeout(()=>r(null),2500))])]);
  const N=new Map(),out=new Map(),inn=new Map(),srcs=[];const add=(m,k,v)=>{(m.get(k)||m.set(k,[]).get(k)).push(v)};
  const lines=T.lines.map(l=>({...l,z:14}));if(!lines.some(l=>l.g===det.g))lines.push({tags:det.el.tags,g:det.g,z:14});
  // vùng xa: chỉ lấy đường z12 có phần nằm ngoài vùng gần (trong vùng gần đã có bản chi tiết)
  for(const l of TF.lines){if(l.g.some(q=>q[0]<bn[0]||q[0]>bn[2]||q[1]<bn[1]||q[1]>bn[3]))lines.push({...l,z:12})}
  const GL=segGrid();
  for(const l of lines){const ks=l.g.map(nk);l.g.forEach((q,i)=>N.set(ks[i],q));l.ks=ks;
    for(let i=0;i<ks.length-1;i++){if(ks[i]===ks[i+1])continue;const ed={a:ks[i],b:ks[i+1],w:l};add(out,ks[i],ed);add(inn,ks[i+1],ed);GL.add(l.g[i],l.g[i+1],{l,i})}}
  // nối đầu mút lơ lửng: mép ô và rạch/mương OSM vẽ hở cách kênh vài chục m (cùng mức zoom ≤ 40 m – trước 6 m làm mạng nước đứt,
  // 2 đoạn rạch sát nhau ra 2 màu khác nhau) và nối vùng gần ↔ vùng xa (khác mức zoom, hình đã giản lược: ≤ 60 m)
  for(const l of lines){for(const [end,k] of [[1,l.ks[l.ks.length-1]],[0,l.ks[0]]]){
    // cuối đường mà không có cạnh đi ra (hoặc đầu đường không có cạnh đi vào) = nước bị "kẹt": kể cả khi 2 rạch vẽ chảy dồn vào nhau
    if(end?(out.get(k)||[]).length:(inn.get(k)||[]).length)continue;const P=N.get(k);let best=null;
    for(const {l:m,i} of GL.near(P,60)){if(m===l||m.ks[i]===k||m.ks[i+1]===k)continue;const tol=m.z===l.z?40:60;const r=segDist(P,m.g[i],m.g[i+1]);if(r.d<=tol&&(!best||r.d<best.d))best={d:r.d,a:m.ks[i],b:m.ks[i+1],w:m}}
    if(best){if(end){const ed={a:k,b:best.b,w:best.w};add(out,k,ed);add(inn,best.b,ed)}else{const ed={a:best.a,b:k,w:best.w};add(out,best.a,ed);add(inn,k,ed)}}}}
  // nguồn: khu công nghiệp (vùng gần z14 + vùng xa z12, bỏ trùng), bãi rác / điểm xả / XLNT (Overpass), tin ô nhiễm
  const seenInd=[];
  const pwr=n=>typeof wqIsPowerPlant==='function'&&wqIsPowerPlant(n);   // M3: nhà máy thuỷ điện không phải nguồn thải
  if(PS)for(const x of PS){if(x.kind==='industrial'&&pwr(x.n))continue;srcs.push(x)}
  else for(const z of [...T.land,...(TF.land||[])])if(z.cls==='industrial'&&!pwr(z.name)){const c=ringCenter(z.rings);if(seenInd.some(o=>mDist(o,c)<400))continue;seenInd.push(c);
    srcs.push({kind:'industrial',ha:wqAreaHa(z.rings),c,pts:ringPts(z.rings),ic:'🏭',n:(z.name?z.name+' – ':'')+'Khu/cụm công nghiệp',w:3})}
  // khu dân cư dọc dòng (nước thải sinh hoạt) – từ ô bản đồ (vùng gần chi tiết + vùng xa), bỏ trùng
  const seenRes=[];for(const z of [...T.land,...(TF.land||[])])if(z.cls==='residential'){const c=ringCenter(z.rings);if(seenRes.some(o=>mDist(o,c)<300))continue;seenRes.push(c);
    srcs.push({kind:'residential',ha:wqAreaHa(z.rings),c,pts:ringPts(z.rings,24),ic:'🏘️',n:(z.name?z.name+' – ':'')+'Khu dân cư (nước thải sinh hoạt)',w:1})}
  for(const e of (X&&X.elements)||[]){const t=e.tags||{};const c=e.center?[e.center.lat,e.center.lon]:e.lat!=null?[e.lat,e.lon]:null;if(!c)continue;
    const k=t.landuse==='landfill'||t.amenity==='waste_disposal'?['landfill','🗑️','Bãi rác / xử lý rác',3]:t.man_made==='outfall'?['outfall','🚰','Điểm xả nước thải',3]:['wwtp','💧','Nhà máy xử lý nước thải (điểm xả đã xử lý)',1];
    srcs.push({kind:k[0],c,ic:k[1],n:(t.name?t.name+' – ':'')+k[2],w:k[3]})}
  for(const e of (WQ.pol&&WQ.pol.events)||[])if(e.place&&(dist(lat,lon,e.place.lat,e.place.lon)<=Rf/1000||(e.geom&&e.geom.some(q=>dist(lat,lon,q[0],q[1])<=Rf/1000))))srcs.push({kind:'news',ev:e,c:[e.place.lat,e.place.lon],pts:e.geom||undefined,ic:'⚠️',n:`${(e.kind||[]).join(', ')||'ô nhiễm'} (${fmtD(Date.parse(e.date))}) – ${e.title.slice(0,70)}`,w:3,url:e.url});
  // điểm bấm nằm trên đoạn (a→b) của đường đã chọn
  const W={tags:det.el.tags},ia=nk(det.g[det.i]),ib=nk(det.g[det.i+1]);const P=[lat,lon];
  const startUp=mDist(P,det.g[det.i]),startDown=mDist(P,det.g[det.i+1]);const sp=l=>wqCls(l&&l.tags).u;
  // duyệt theo cạnh (Dijkstra, heap): ngược dòng dùng inn, xuôi dòng dùng out; mỗi cạnh nhớ cạnh trước (prev) để dựng lại đường nước,
  // và thời gian nước chảy (t0,t1 giây) theo vận tốc từng loại sông/kênh
  function walk(first,limit,map,next){const start=first.Bk,seen=new Map([[start,first.d1]]),via=new Map([[start,first]]),edges=[first];const Q=minHeap();Q.push([start,first.d1]);
    while(Q.size){const [n,d]=Q.pop();if(d>seen.get(n))continue;const pe=via.get(n);for(const ed of map.get(n)||[]){const m=next(ed);const A=N.get(n),B=N.get(m);if(!A||!B)continue;const len=mDist(A,B),nd=d+len;if(nd>limit)continue;
      if(!seen.has(m)||seen.get(m)>nd){const e={A,B,d0:d,d1:nd,t0:pe.t1,t1:pe.t1+len/sp(ed.w),w:ed.w,prev:pe};edges.push(e);via.set(m,e);seen.set(m,nd);Q.push([m,nd])}}}return edges}
  // Vùng triều: triều lên đẩy nước ở hạ nguồn ngược về chỗ bấm. Nước ở mỗi điểm hạ nguồn gồm cả nước từ THƯỢNG NGUỒN của điểm đó
  // (vd. kênh nhánh đổ ra sông: đoạn sông phía trên ngã ba chảy qua ngã ba rồi theo triều vào kênh). Lần xuôi rồi được rẽ ngược
  // (chỉ đổi chiều 1 lần: xuôi → ngược), tổng ≤ FLOW.DOWN. Trước đây chỉ lần xuôi → kênh nhánh không thấy nguồn trên sông chính,
  // cùng mạng nước với đoạn sông "không nên ăn" mà lại tô "ít rủi ro".
  function walkTide(first,limit){const K=(n,ph)=>n+'|'+ph,s0=K(first.Bk,0),seen=new Map([[s0,first.d1]]),via=new Map([[s0,first]]),edges=[first];const Q=minHeap();Q.push([s0,first.d1]);
    while(Q.size){const [sk,d]=Q.pop();if(d>seen.get(sk))continue;const i=sk.lastIndexOf('|'),n=sk.slice(0,i),ph=+sk.slice(i+1),pe=via.get(sk);
      const nx=[...(ph?[]:(out.get(n)||[]).map(ed=>[ed,ed.b,0])),...(inn.get(n)||[]).filter(ed=>ed!==pe.ed).map(ed=>[ed,ed.a,1])];
      for(const [ed,m,p2] of nx){const A=N.get(n),B=N.get(m);if(!A||!B)continue;const len=mDist(A,B),nd=d+len;if(nd>limit)continue;const mk=K(m,p2);
        if(!seen.has(mk)||seen.get(mk)>nd){const e={A,B,d0:d,d1:nd,t0:pe.t1,t1:pe.t1+len/sp(ed.w),w:ed.w,prev:pe,ed};edges.push(e);via.set(mk,e);seen.set(mk,nd);Q.push([mk,nd])}}}return edges}
  const tide=tidalAt(lat,lon,det.el.tags||{});
  const up=walk({A:P,B:det.g[det.i],Bk:ia,d0:0,d1:startUp,t0:0,t1:startUp/sp(W),w:W,prev:null},FLOW.UP,inn,ed=>ed.a),
        down=tide?walkTide({A:P,B:det.g[det.i+1],Bk:ib,d0:0,d1:startDown,t0:0,t1:startDown/sp(W),w:W,prev:null},FLOW.DOWN)
                 :walk({A:P,B:det.g[det.i+1],Bk:ib,d0:0,d1:startDown,t0:0,t1:startDown/sp(W),w:W,prev:null},FLOW.DOWN,out,ed=>ed.b);
  const gridOf=edges=>{const G=segGrid();for(const e of edges)G.add(e.A,e.B,e);return G};const GU=gridOf(up),GD=gridOf(down);
  // nguồn ô nhiễm gần đường lần theo (≤ 300 m)
  const near=(G,s)=>{let b=null;for(const c of s.pts||[s.c])for(const e of G.near(c,FLOW.NEAR)){const r=segDist(c,e.A,e.B);if(r.d<=FLOW.NEAR){const along=e.d0+(e.d1-e.d0)*r.t,tt=e.t0+(e.t1-e.t0)*r.t;
      if(!b||along<b.along||(along===b.along&&r.d<b.off))b={along,t:tt,off:r.d,e,t_:r.t,src:c}}}return b};
  // đường nước: điểm nguồn → điểm chiếu lên dòng → … → chỗ bấm (theo chuỗi cạnh prev)
  const route=b=>{const q=[b.e.A[0]+(b.e.B[0]-b.e.A[0])*b.t_,b.e.A[1]+(b.e.B[1]-b.e.A[1])*b.t_];const pts=[b.src,q];for(let e=b.e;e;e=e.prev)pts.push(e.A);return pts};
  const found=[],here=[];for(const s of srcs){
    // tin ô nhiễm có hình kênh đi qua chỗ bấm (≤ 300 m) = tin về CHÍNH đoạn kênh này, không phải nguồn ở xa
    if(s.pts&&s.kind==='news'&&s.pts.some(q=>mDist(q,P)<=FLOW.NEAR)){here.push(s);continue}
    const u=near(GU,s),d=near(GD,s);const b=u||d;if(!b)continue;found.push({...s,side:u?'up':'down',along:b.along,t:b.t,off:b.off,c:b.src,path:route(b)})}
  found.sort((a,b)=>a.along-b.along);
  const names=new Set(up.map(e=>e.w.tags&&e.w.tags.name).filter(Boolean));
  return{up,down,found,here,P,tags:W.tags,tribs:[...names].filter(n=>n!==(W.tags||{}).name),upKm:Math.max(...up.map(e=>e.d1))/1000,downKm:Math.max(...down.map(e=>e.d1))/1000}}

// 3) đánh giá ảnh hưởng
// mô hình cân bằng khối lượng (wqmodel.js): pha loãng theo lưu lượng, phân huỷ theo thời gian nước chảy, lan ngược do triều
function flowVerdict(fa,tidal){const a=fa.wq&&fa.wq.tidal===tidal?fa.wq:(fa.wq=Object.assign(wqAssess(fa,tidal,fa.P||[0,0],fa.tags),{tidal}));
  // ĐÁNH GIÁ V2: kết luận hiển thị (bấm giữ, Kính câu, /v2) – "Cao" chỉ do khu dân cư, không tin về chính kênh → "Trung bình" (cần xác minh). fa.wq giữ nguyên mức mô hình.
  if(a.lvl===2&&!(fa.here&&fa.here.length)&&(a.parts||[]).length>0&&a.parts.every(x=>x.s&&x.s.kind==='residential'))return['Trung bình','#FFC36B',1];
  return[a.label,a.color,a.lvl]}
const kmTxt=m=>m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1).replace('.',',')+' km';


// ---- vẽ: đường nước từ từng nguồn ô nhiễm tới chỗ bấm, vạch chạy theo hướng nước, mũi tên dọc đường ----
FLOW.svg=null;
function pathLen(pts){let d=0;for(let i=1;i<pts.length;i++)d+=mDist(pts[i-1],pts[i]);return d}
function arrowsAlong(pts,every,color,layer){let acc=every/2;for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],L0=mDist(a,b);let t=acc;
    while(t<L0){const f=t/L0,p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];const A=map.latLngToLayerPoint(a),B=map.latLngToLayerPoint(b);const deg=Math.atan2(B.y-A.y,B.x-A.x)*180/Math.PI;
      L.marker(p,{interactive:false,icon:L.divIcon({className:'',html:`<div class="flowarr" style="transform:rotate(${deg}deg);color:${color}">➤</div>`,iconSize:[16,16],iconAnchor:[8,8]})}).addTo(layer);t+=every}
    acc=t-L0}}
function drawFlow(fa,lat,lon,tidal){const lay=FLOW.layer;const svg=FLOW.svg||(FLOW.svg=L.svg({padding:.5}));
  // nền: vùng thượng/hạ nguồn đã lần (mờ)
  for(const e of fa.up)L.polyline([e.A,e.B],{color:'#FF8A65',weight:3,opacity:.45}).addTo(lay);
  for(const e of fa.down)L.polyline([e.A,e.B],{color:'#4FE3C1',weight:3,opacity:.45,dashArray:'5 7'}).addTo(lay);
  // đường nước từ nguồn: nguồn gần nhất và nặng nhất trước, tối đa 5
  const top=fa.found.map((s,i)=>({s,i})).sort((a,b)=>(b.s.w-a.s.w)||(a.s.along-b.s.along)).slice(0,5);FLOW.paths=[];
  for(const {s,i} of top){const col=s.side==='down'?'#FFC36B':s.w>=3?'#E5534B':'#FFC36B';const g=L.layerGroup().addTo(lay);
    L.polyline(s.path,{renderer:svg,color:'#0A1020',weight:11,opacity:.75,lineCap:'round',lineJoin:'round'}).addTo(g);
    L.polyline(s.path,{renderer:svg,color:col,weight:6,opacity:.95,lineCap:'round',lineJoin:'round',dashArray:s.side==='down'?'10 8':null}).addTo(g);
    L.polyline(s.path,{renderer:svg,color:'#fff',weight:2.5,opacity:.95,className:'flowanim'+(s.side==='down'?' slow':''),interactive:false}).addTo(g);
    arrowsAlong(s.path,Math.max(250,pathLen(s.path)/6),col,g);
    L.marker(s.c,{icon:L.divIcon({className:'',html:`<div class="srclabel" style="border-color:${col}">${s.ic} ${({'🏭':'KCN','🗑️':'Bãi rác','🚰':'Điểm xả','💧':'XL nước thải','⚠️':'Tin ô nhiễm'})[s.ic]||''} · ${kmTxt(s.along)}${s.side==='down'?' ↺':''}</div>`,iconSize:null,iconAnchor:[0,14]})})
      .on('click',()=>flowFocus(i)).addTo(g);FLOW.paths[i]=g}
  // nguồn còn lại (ngoài 5 đường vẽ): chỉ ghim
  for(const [i,s] of fa.found.entries())if(!FLOW.paths[i])L.marker(s.c,{icon:L.divIcon({className:'',html:`<div class="srcpin">${s.ic}</div>`,iconSize:[24,24],iconAnchor:[12,12]})}).on('click',()=>flowFocus(i)).addTo(lay);
  // chỗ bạn chọn
  L.marker([lat,lon],{interactive:false,icon:L.divIcon({className:'',html:'<div class="youpin"><span></span></div>',iconSize:[22,22],iconAnchor:[11,11]})}).addTo(lay);
  FLOW.fa=fa;FLOW.at0=[lat,lon]}
function flowFocus(i){const fa=FLOW.fa;if(!fa||!fa.found[i])return;const s=fa.found[i];
  for(const [k,g] of Object.entries(FLOW.paths||{}))g.eachLayer(l=>{const el=l.getElement&&l.getElement();if(el)el.style.opacity=+k===i?'':'0.25'});
  if(S.tab==='map')map.fitBounds(L.latLngBounds([FLOW.at0,...s.path]).pad(.25),{maxZoom:17});
  clearTimeout(FLOW.unfocus);FLOW.unfocus=setTimeout(()=>{for(const g of Object.values(FLOW.paths||{}))g.eachLayer(l=>{const el=l.getElement&&l.getElement();if(el)el.style.opacity=''})},6000)}
document.addEventListener('click',e=>{const r=e.target.closest('.flowsrc');if(!r)return;if(e.target.closest('a'))return;$('detSheet').classList.add('hidden');flowFocus(+r.dataset.fsi)});

// ---- dùng chung: phân tích dòng chảy cho 1 điểm (bấm thường, bấm giữ, tab Dự báo) – nhớ theo toạ độ ----
FLOW.cache=new Map();
function flowFor(lat,lon,onWater){const k=lat.toFixed(4)+','+lon.toFixed(4)+(onWater?'w':'');if(FLOW.cache.has(k))return FLOW.cache.get(k);
  const pr=(async()=>{const det=await detectWater(lat,lon,onWater);if(!det||det.kind!=='line')return{det,fa:null};await loadWQ();
    const at=det.snap||[lat,lon];   // lần dòng chảy từ điểm đã bắt vào đường tim sông/kênh
    const [fa,fq]=await Promise.all([flowAnalysis(det,at[0],at[1]),
      wqFlow(at[0],at[1],det.el.tags,{A:det.g[det.i],B:det.g[det.i+1]}).catch(()=>null)]);   // lưu lượng thật (GloFAS / HydroRIVERS) song song
    fa.flow=fq;
    if(fq)try{await wqFlowAlong(fq,fa,det.el.tags||{})}catch(e){}
    // 1 khu công nghiệp / bãi rác vắt qua mép 2 ô bản đồ bị đếm 2 lần → gộp nguồn trùng (cùng loại, cùng tên, cách nhau < 150 m dọc dòng)
    {const seen=[];fa.found=fa.found.filter(s=>{if(seen.some(o=>o.ic===s.ic&&o.n===s.n&&o.side===s.side&&Math.abs(o.along-s.along)<150))return false;seen.push(s);return true})}
    return{det,fa,at,tidal:tidalAt(at[0],at[1],det.el.tags||{})}})();
  pr.catch(()=>FLOW.cache.delete(k));if(FLOW.cache.size>40)FLOW.cache.delete(FLOW.cache.keys().next().value);FLOW.cache.set(k,pr);return pr}
// Sông: ghép con sông OSM với đúng đoạn HydroRIVERS chạy dọc nó (wqConflate – mẫu dọc CHÍNH con sông này: cùng tên, cả thượng lẫn hạ nguồn,
// trong 1,5 km, cách nhau ≥ 150 m). Thay cách cũ "Q lớn nhất dọc sông trong 3 km" (bắt Q sông lớn ở ngã ba cho sông nhánh).
async function wqFlowAlong(fq,fa,tags){if(wqCls(tags)!==WQM.CLS.river)return;const nm=tags.name||'';
  const same=e=>{const t=e.w&&e.w.tags||{};return nm?t.name===nm:t.waterway==='river'&&!t.name};const S=[{p:fa.P,dir:null}];
  for(const e of [...fa.up,...fa.down])if(e.d1<=1500&&same(e)&&!S.some(q=>mDist(e.B,q.p)<150))S.push({p:e.B,dir:[e.B[0]-e.A[0],e.B[1]-e.A[1]]});
  const hr=fq.hr||await wqHrNear(fa.P[0],fa.P[1],1500).catch(()=>[]);if(!hr||!hr.length)return;
  let m=wqConflate(hr.map(x=>({q:x.q,up:x.up,d0:x.d,near:(la,lo)=>wqPolyNear(x.f,la,lo)})),S.slice(0,24));
  let borrowed=false;
  // không ghép được tại chỗ: MƯỢN đoạn HydroRIVERS đã ghép được ở điểm CÙNG SÔNG gần nhất (≤ 5 km dọc đường đã lần) – như job tính sẵn
  if(!m&&S.length>=WQ_CONF.minS){const hrW=await wqHrNear(fa.P[0],fa.P[1],5000).catch(()=>[]);const pts=[];
    for(const e of [...fa.up,...fa.down])if(e.d1<=5000&&same(e))pts.push({p:e.B,dir:[e.B[0]-e.A[0],e.B[1]-e.A[1]],d:e.d1});
    pts.sort((a,b)=>a.d-b.d);let last=-1e9,tries=0;
    for(const q of pts){if(q.d-last<400)continue;last=q.d;if(++tries>12)break;const S2=[{p:q.p,dir:q.dir}];
      for(const o of pts){if(S2.length>=24)break;if(mDist(o.p,q.p)>1500||S2.some(x=>mDist(x.p,o.p)<150))continue;S2.push({p:o.p,dir:o.dir})}
      const C2=(hrW||[]).map(x=>({q:x.q,up:x.up,d0:wqPolyNear(x.f,q.p[0],q.p[1]).d,near:(la,lo)=>wqPolyNear(x.f,la,lo)})).filter(c=>c.d0<=1500);
      const m2=wqConflate(C2,S2);if(m2){m=m2;borrowed=true;break}}}
  if(!m){if(S.length>=WQ_CONF.minS&&/^(HydroRIVERS|GloFAS)/.test(fq.src)){const c=wqCls(tags);fq.Q=Math.max(c.Q,WQM.QMIN.river);fq.src='ước lượng theo loại '+c.n+' (không đoạn HydroRIVERS nào chạy dọc sông này)';fq.hrQ=null}return}
  fq.hrQ=m.q;fq.match={overlap:+m.overlap.toFixed(2),align:+m.align.toFixed(2),up:m.up};const g=fq.glofas;
  if(g!=null&&g>0&&g>=m.q*0.5&&g<=m.q*2){fq.Q=g;fq.src='GloFAS hôm nay (mô hình thuỷ văn toàn cầu, lưới 5 km)'}
  else{fq.Q=Math.max(m.q,WQM.QMIN.river);fq.src='HydroRIVERS – đoạn chạy dọc sông này (trung bình nhiều năm)'+(borrowed?' (mượn đoạn cùng sông gần nhất)':'')+(m.q<WQM.QMIN.river?' (nâng lên mức tối thiểu cho loại sông)':'')}}
// Danh sách hiển thị: 1 khu có tên (vd. "KCN Tân Bình") bị OSM vẽ thành nhiều mảnh → chạm dòng ở nhiều chỗ, hiện 2 lần
// ("cách 270 m · … · cách 990 m"). Chỉ giữ chỗ gần nhất cùng phía (danh sách đã xếp theo khoảng cách). Mô hình vẫn tính đủ từng mảnh.
function flowSrcUniq(list){const seen=new Set();return list.filter(s=>{if(s.kind==='news'||!/ – /.test(s.n||''))return true;
  const k=s.ic+'|'+s.n+'|'+s.side;if(seen.has(k))return false;seen.add(k);return true})}
const srcShort=s=>({'🏘️':'khu dân cư','🏭':'khu/cụm công nghiệp','🗑️':'bãi rác','🚰':'điểm xả thải','💧':'nhà máy xử lý nước thải','⚠️':'điểm có tin ô nhiễm'})[s.ic]||'nguồn ô nhiễm';
// nguy cơ ô nhiễm theo dòng chảy (thay cho bán kính 700 m)
function flowRisk(F){const fa=F.fa;flowVerdict(fa,F.tidal);const a=fa.wq;
  // gộp nguồn trùng lý do (vd. 2 phần của cùng KCN cách 140 m → 1 dòng, cộng %) – trước đây "KCN Tân Bình" hiện 2 lần
  const vm=new Map();for(const x of a.parts.filter(x=>!x.s.here)){const t=wqPartText(x);const k=`${srcShort(x.s)} ${t.dir}${t.tt}`;vm.set(k,(vm.get(k)||0)+(+t.pct||0))}
  const via=[...vm].slice(0,4).map(([k,p])=>`${k} (${p}%)`);
  // Cao mà CHỈ do khu dân cư (nước thải sinh hoạt): giữ mức (vi sinh là nguy cơ thật) nhưng nói rõ đây là ước tính, chưa có tin / số đo
  // ĐÁNH GIÁ V2 (26/11/2026): "Cao" CHỈ do khu dân cư, không tin về chính kênh → "Trung bình – cần xác minh" (như /v2 và app Hồ Sơ).
  // Dữ liệu tính sẵn: pzDecode đã hạ mức (a.v2down); lần dòng chảy trực tiếp: hạ ở đây.
  const resOnly=(a.lvl===2||a.v2down)&&!fa.here.length&&a.parts.length>0&&a.parts.every(x=>x.s.kind==='residential');
  const lv=resOnly?1:a.lvl;
  const why=[...(fa.here.length?[`${fa.here.length} tin ô nhiễm về chính kênh này`]:[]),...via,...(resOnly?['chủ yếu do nước thải sinh hoạt khu dân cư – ước tính theo mật độ dân cư, chưa có tin báo / số đo – cần xác minh']:[])];
  return{sc:lv===2?3:lv===1?1:0,why,via,resOnly,v2:resOnly?'can_xac_minh':null,here:fa.here.length,lvl:resOnly?['Trung bình','#FFC36B']:[a.label,a.color],flow:true,pre:!!fa.pre,preAt:fa.preAt,tidal:F.tidal,upKm:fa.upKm,downKm:fa.downKm,n:a.parts.length,
    model:{Id:a.Id,Ip:a.Ip,Q:a.Q,qsrc:a.qsrc,cls:a.cls,parts:a.parts.slice(0,6).map(x=>({name:x.s.n,ic:x.s.ic,kind:x.s.kind,...wqPartText(x),d:x.d,p:x.p}))}}}
// tin ô nhiễm liên quan theo dòng chảy: về chính kênh · nằm dọc dòng · trùng tên (chưa rõ đoạn)
function flowNews(F,lat,lon,name){const fa=F.fa,out=new Map(),mu=t=>` <span style="color:var(--mute)">· ${t}</span>`;
  for(const s of fa.here)if(s.ev)out.set(s.ev.id,{...s.ev,_where:mu('chính kênh này')});
  for(const s of fa.found)if(s.ev&&!out.has(s.ev.id)&&(s.side==='up'||F.tidal))out.set(s.ev.id,{...s.ev,_where:mu(`cách ${kmTxt(s.along)} ${s.side==='up'?'ngược dòng':'xuôi dòng'}`)});
  // tin có toạ độ ngay quanh chỗ bấm (≤ 1 km, CSDL/bản lưu) mà lượt tính dòng chảy chưa có – vd. tin mới định vị sau lượt job vùng ô nhiễm
  const k=polQ(name);
  // (cùng tên kênh: tới 3 km – tin định vị theo 1 đoạn của con kênh dài)
  for(const e of polFor(lat,lon,name))if(!out.has(e.id)&&e.place&&e._d!=null&&(e._d<=1||(e._d<=3&&polName(e,k))))out.set(e.id,{...e,_where:mu(e._d<.5?'ngay đoạn này':'cách ~'+kmTxt(e._d*1000))});
  if(k)for(const e of polFor(lat,lon,name))if(!out.has(e.id)&&!e.place&&polName(e,k))out.set(e.id,{...e,_where:mu('cùng tên, chưa rõ đoạn'),_vague:true});
  return[...out.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6)}

async function onLongPress(latlng){
  if(FLOW.busy||Date.now()-(FLOW.at||0)<1200)return;FLOW.at=Date.now();FLOW.busy=true;const lat=latlng.lat,lon=latlng.lng;
  try{let det=null;thinkPill('Đang nhận diện con kênh, rạch tại đây…');try{det=await detectWater(lat,lon)}catch(e){thinkPill('');toast('Không tải được bản đồ sông, kênh – kiểm tra mạng rồi thử lại ('+e.message+')');return}
    thinkPill('');if(!det)return; // không phải kênh rạch / sông hồ → không hiện gì
    if(navigator.vibrate)navigator.vibrate(15);
    const t=(det.el.tags)||{};const hab=habFromTags(det.viaArea?det.viaArea.tags:t);const name=t.name||(det.viaArea&&det.viaArea.tags&&det.viaArea.tags.name)||'';
    const kind=wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.landuse==='aquaculture'?'Ao nuôi':t.water==='lake'?'Hồ':'Mặt nước');
    if(!FLOW.layer)FLOW.layer=L.layerGroup().addTo(map);FLOW.layer.clearLayers();
    if(det.g)L.polyline(det.g,{color:'#fff',weight:7,opacity:.55}).addTo(FLOW.layer);
    await openWaterAt(lat,lon,hab,name,kind);
    if(det.kind!=='line'){return} // ao/hồ: không có hướng chảy
    const tidal=tidalAt(lat,lon,t);const box=document.createElement('div');box.className='flowbox';const FS=['Tải bản đồ sông, kênh trong ~5 km','Nối các đoạn kênh thành mạng lưới dòng chảy','Lần ngược dòng 5 km, xuôi dòng 3 km','Dò khu công nghiệp, bãi rác, điểm xả dọc dòng','Đối chiếu tin báo chí ô nhiễm','Vẽ đường nước tới chỗ bạn'];box.innerHTML='<b>🌊 Ảnh hưởng theo dòng chảy</b>'+thinkHTML(FS);
    const anchor=document.querySelector('#detBody .eatbox')||document.querySelector('#detBody .wqbox')||document.querySelector('#detBody .hint');if(anchor)anchor.after(box);else $('detBody').prepend(box);const stopF=thinkRun(box,FS,1000);
    await loadWQ();let fa;try{fa=(await flowFor(lat,lon)).fa||await flowAnalysis(det,lat,lon);stopF()}catch(e){stopF();box.innerHTML='<b>🌊 Ảnh hưởng theo dòng chảy</b><div class="hint">Không lần được dòng chảy (mất mạng) – bấm giữ lại để thử.</div>';return}
    drawFlow(fa,lat,lon,tidal);
    const [lb,cc]=flowVerdict(fa,tidal);const notRes=s=>s.kind!=='residential';const up=flowSrcUniq(fa.found.filter(s=>s.side==='up'&&notRes(s))),dn=flowSrcUniq(fa.found.filter(s=>s.side==='down'&&notRes(s)));const res=fa.found.filter(s=>!notRes(s)&&(s.side==='up'||tidal));
    const li=s=>`<div class="flowsrc" data-fsi="${fa.found.indexOf(s)}" style="margin-top:3px">${s.ic} ${esc(s.n)} · cách <b>${kmTxt(s.along)}</b> ${s.side==='up'?'ngược dòng':'xuôi dòng'}${s.off>50?` (lệch ${Math.round(s.off)} m khỏi dòng)`:''}${s.url?` · <a href="${esc(s.url)}" target="_blank" rel="noopener">tin</a>`:''}</div>`;
    box.innerHTML=`<div class="row" style="justify-content:space-between;align-items:baseline"><b>🌊 Ảnh hưởng theo dòng chảy</b><b style="color:${cc}">${lb}</b></div>
    <div style="font-size:12.5px;margin-top:4px">${esc(name||kind)}: đã lần <b style="color:#FF8A65">${fa.upKm.toFixed(1).replace('.',',')} km ngược dòng</b> (nước chảy tới chỗ bạn) và <b style="color:var(--teal)">${fa.downKm.toFixed(1).replace('.',',')} km xuôi dòng</b>${fa.tribs.length?` · nhận nước từ: ${fa.tribs.slice(0,4).map(esc).join(', ')}`:''}.</div>
    ${tidal?`<div class="tip" style="font-size:12.5px;margin-top:6px">Vùng chịu ảnh hưởng thủy triều: nước chảy theo hướng trên bản đồ khi triều rút và <b>chảy ngược khi triều lên</b> – nguồn ô nhiễm ở cả hai phía đều có thể tới chỗ bạn.</div>`:''}
    ${fa.here.length?`<div style="font-size:12.5px;margin-top:6px"><b>Tin ô nhiễm về chính kênh này:</b>${fa.here.map(s=>`<div style="margin-top:3px">⚠️ ${esc(s.n)}${s.url?` · <a href="${esc(s.url)}" target="_blank" rel="noopener">tin</a>`:''}</div>`).join('')}</div>`:''}
    <div style="font-size:12.5px;margin-top:6px">${up.length?`<b>Thượng nguồn (ảnh hưởng trực tiếp):</b>${up.map(li).join('')}`:'Không thấy khu công nghiệp, bãi rác, điểm xả hay tin ô nhiễm trong 300 m dọc đoạn ngược dòng.'}</div>
    ${res.length?`<div style="font-size:12.5px;margin-top:6px">🏘️ Khu dân cư dọc dòng: <b>${res.length}</b> khu (~${Math.round(res.reduce((a,s)=>a+(s.ha||0),0))} ha) – nước thải sinh hoạt</div>`:''}
    ${(fa.wq&&fa.wq.qsrc)?`<div style="font-size:11.5px;color:var(--mute);margin-top:6px">Lưu lượng tại đây ~${fa.wq.Q<10?fa.wq.Q.toFixed(1).replace('.',','):Math.round(fa.wq.Q)} m³/s (${esc(fa.wq.qsrc)}) – chất bẩn được pha loãng theo lưu lượng này.</div>`:''}
    ${dn.length?`<div style="font-size:12.5px;margin-top:6px"><b>Hạ nguồn${tidal?' (ảnh hưởng khi triều lên)':' (ít ảnh hưởng)'}:</b>${dn.map(li).join('')}</div>`:''}
    <div style="font-size:11.5px;color:var(--mute);margin-top:6px">Trên bản đồ: <span style="color:#E5534B">━ đường nước từ nguồn ô nhiễm tới chỗ bạn</span> (vạch trắng chạy = hướng nước chảy; chạm vào nguồn ở danh sách trên để xem riêng) · <span style="color:#FF8A65">─ vùng thượng nguồn</span> · <span style="color:var(--teal)">┄ hạ nguồn</span>. Hướng chảy theo cách vẽ của OpenStreetMap; nguồn ô nhiễm từ OSM và báo chí – ước tính, không phải số đo.</div>`;
    try{const pts=fa.found.length?[[lat,lon],...fa.found.slice(0,5).flatMap(f=>f.path)]:[...fa.up.flatMap(e=>[e.A,e.B]),...fa.down.flatMap(e=>[e.A,e.B])];const b=L.latLngBounds(pts);if(b.isValid()&&S.tab==='map')map.fitBounds(b.pad(.15),{maxZoom:16})}catch(e){}
  }finally{FLOW.busy=false;thinkPill("")}}

// bấm giữ: contextmenu (chuột phải / Leaflet trên điện thoại) + bộ đếm chạm 600 ms cho iOS
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||map._flowBound)return;map._flowBound=true;
  map.on('contextmenu',e=>{if(e.originalEvent&&e.originalEvent.preventDefault)e.originalEvent.preventDefault();onLongPress(e.latlng)});
  const el=map.getContainer();let tm=null,sx=0,sy=0;
  el.addEventListener('touchstart',ev=>{if(ev.touches.length!==1)return;sx=ev.touches[0].clientX;sy=ev.touches[0].clientY;clearTimeout(tm);
    tm=setTimeout(()=>{const r=el.getBoundingClientRect();onLongPress(map.containerPointToLatLng([sx-r.left,sy-r.top]))},600)},{passive:true});
  const cancel=ev=>{if(ev.type==='touchmove'){const t=ev.touches[0];if(Math.hypot(t.clientX-sx,t.clientY-sy)<10)return}clearTimeout(tm)};
  ['touchmove','touchend','touchcancel'].forEach(n=>el.addEventListener(n,cancel,{passive:true}));
  const hint=document.createElement('div');hint.className='hint';hint.style.marginTop='6px';hint.textContent='Mẹo: bấm giữ vào một con kênh, rạch, sông để xem đó là gì, có cá gì và ảnh hưởng ô nhiễm theo dòng chảy.';$('mapBox').after(hint)}})();


//@@MODULE pzones
// ================= VÙNG NƯỚC Ô NHIỄM TÍNH SẴN (đọc từ CSDL) =================
// Job "Vùng nước ô nhiễm" (tools/pollution_zones_build.js, GitHub Actions) chạy CÙNG mô hình wqmodel.js cho cả Việt Nam
// và ghi app_data pz_<i>_<j> (ô 0,25°: i=floor(lat·4), j=floor(lon·4) – chỉ các đoạn mức Trung bình/Cao) + pz_meta.
// App chỉ đọc ô quanh chỗ chạm (thường 1 ô, vài chục KB, lưu trên máy) thay vì tải bản đồ 15 km quanh đó rồi lần dòng chảy
// trên điện thoại → "Chất lượng nước", "Có nên ăn" ra gần như ngay. Ô trong bbox mà không có trong pz_meta.tiles = không có
// đoạn ô nhiễm. Chưa có dữ liệu tính sẵn / lỗi mạng → dùng cách cũ (flowFor). Bấm giữ vẫn lần dòng chảy trên máy để vẽ đường nước.
const PZ={meta:null,metaAt:0,metaP:null,tiles:new Map(),layer:null,rd:null,MAXD:35};
const PZ_K={i:['🏭','Khu/cụm công nghiệp','industrial',3],l:['🗑️','Bãi rác / xử lý rác','landfill',3],w:['💧','Nhà máy xử lý nước thải (điểm xả đã xử lý)','wwtp',1],
  o:['🚰','Điểm xả nước thải','outfall',3],r:['🏘️','Khu dân cư (nước thải sinh hoạt)','residential',1],n:['⚠️','Tin ô nhiễm','news',3]};
const pzQsrc=(qs,cls)=>['ước lượng theo loại '+cls,'HydroRIVERS – lưu lượng trung bình nhiều năm','HydroRIVERS – đoạn gần nhất (trung bình nhiều năm)'][qs&3]+(qs&16?' (mượn đoạn cùng sông gần nhất)':'')+(qs&8?' (nâng lên mức tối thiểu cho loại '+cls+')':'')+' · tính sẵn';
async function pzGet(key,ms=6000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);
  try{const r=await fetch(COMM.url+'/rest/v1/app_data?key=eq.'+key+'&select=data',{headers:{apikey:COMM.key},signal:c.signal});if(!r.ok)throw new Error('CSDL '+r.status);
    const j=await r.json();return j[0]?j[0].data:null}finally{clearTimeout(t)}}
// danh sách ô: hỏi lại sau 30 phút; mất mạng → bản lưu trên máy
function pzMeta(){if(PZ.meta&&Date.now()-PZ.metaAt<30*60e3)return Promise.resolve(PZ.meta);if(PZ.metaP)return PZ.metaP;
  PZ.metaP=(async()=>{try{const m=await pzGet('pz_meta',4000);if(m&&m.v===1){PZ.meta=m;PZ.metaAt=Date.now();try{store.set('pz_meta',m)}catch(e){}}}
    catch(e){if(!PZ.meta){const c=store.get('pz_meta');if(c&&c.v===1){PZ.meta=c;PZ.metaAt=Date.now()-25*60e3}}}
    PZ.metaP=null;return PZ.meta})();return PZ.metaP}
const pzCovers=(m,lat,lon)=>!!(m&&m.bbox&&lat>=m.bbox[0]&&lat<m.bbox[2]&&lon>=m.bbox[1]&&lon<m.bbox[3]);
const pzKey=(la,lo)=>`pz_${Math.floor(la*4)}_${Math.floor(lo*4)}`;
function pzDecode(d){const Z=(d&&d.z||[]).map(z=>{const a=z[8],pts=[];let la=0,lo=0,s=90,w=180,n=-90,e=-180;
    for(let i=0;i<a.length;i+=2){la+=a[i];lo+=a[i+1];const p=[la/1e5,lo/1e5];pts.push(p);if(p[0]<s)s=p[0];if(p[0]>n)n=p[0];if(p[1]<w)w=p[1];if(p[1]>e)e=p[1]}
    // ĐÁNH GIÁ V2 (26/11/2026, dùng chung với app Hồ Sơ – server/intel/brief.js v2Level): "Cao" mà mọi nguồn góp đều là khu dân cư
    // (không tin báo, không KCN/bãi rác/điểm xả) → "Trung bình – cần xác minh" (chống đỏ hoá: 64,6% đoạn Cao toàn quốc chỉ do dân cư)
    const ks=(z[9]||[]).map(c=>(d&&d.src&&d.src[c[0]]||[])[0]);const resOnly=z[0]===2&&ks.length>0&&ks.every(k=>k==='r');
    return{lvl:resOnly?1:z[0],lvl0:z[0],resOnly,Id:z[1],Ip:z[2],Q:z[3],qs:z[4],tidal:!!z[5],name:z[6]||'',ww:z[7],pts,bb:[s,w,n,e],cont:z[9]||[]}});
  return{src:(d&&d.src)||[],Z,updated:d&&d.updated}}
// 1 ô: bộ nhớ → bản lưu trên máy (cùng phiên bản pz_meta.updated) → CSDL. null = ô không có đoạn ô nhiễm
async function pzTile(m,key){if(!m.tiles||!m.tiles[key])return null;const ver=m.updated;const c=PZ.tiles.get(key);if(c&&c.ver===ver)return c.p;
  const p=(async()=>{const s=store.get('pzt_'+key);if(s&&s.ver===ver&&s.d)return pzDecode(s.d);
    const d=await pzGet(key);if(d){try{if(JSON.stringify(d).length<600e3)store.set('pzt_'+key,{ver,d})}catch(e){}}return pzDecode(d)})();
  p.catch(()=>PZ.tiles.delete(key));PZ.tiles.set(key,{ver,p});if(PZ.tiles.size>40)PZ.tiles.delete(PZ.tiles.keys().next().value);return p}
// đoạn tính sẵn gần điểm (≤ maxM m). null = không có (mức Thấp); lỗi mạng → ném lỗi
async function pzNear(lat,lon,maxM,name){const m=await pzMeta();if(!pzCovers(m,lat,lon))throw new Error('ngoài vùng tính sẵn');
  const dl=maxM/110540,dn=maxM/(111320*Math.cos(lat*Math.PI/180)),ks=new Set();for(const a of [-dl,dl])for(const b of [-dn,dn])ks.add(pzKey(lat+a,lon+b));
  const ts=await Promise.all([...ks].map(k=>pzTile(m,k)));let best=null;const nm=fz(name||'');
  for(const t of ts)if(t)for(const z of t.Z){if(lat<z.bb[0]-dl||lat>z.bb[2]+dl||lon<z.bb[1]-dn||lon>z.bb[3]+dn)continue;
    // kênh khác tên chạy sát bên: không lấy nhầm – trừ khi sát tới ≤ 8 m: chỗ nối 2 tên của CÙNG 1 con kênh (Kênh Nhiêu Lộc → Kênh Thị Nghè)
    const lim=nm&&z.name&&fz(z.name)!==nm?Math.min(8,maxM):maxM;
    for(let i=0;i<z.pts.length-1;i++){const d=segDist([lat,lon],z.pts[i],z.pts[i+1]).d;if(d<=lim&&(!best||d<best.d))best={d,z,t}}}
  return best}
// dựng kết quả giống flowAnalysis + wqAssess để flowRisk / flowNews / eatAssess dùng nguyên như cũ
function pzFa(hit,at,tags){const m=PZ.meta||{},pr=m.params||{},z=hit&&hit.z,c=wqCls(tags);const tidal=z?z.tidal:tidalAt(at[0],at[1],tags);
  const evs=(WQ.pol&&WQ.pol.events)||[],parts=[],found=[],here=[];
  for(const [li,along,side,pct,h] of z?z.cont:[]){const d=z.Id*pct/100,p=z.Ip*pct/100;   // phần đóng góp: máy chủ chỉ lưu % (≥ 3%, tối đa 3 nguồn)
    const S=hit.t.src[li];if(!S)continue;const K=PZ_K[S[0]]||PZ_K.o,x=S[4]||{};
    const ev=S[0]==='n'?(evs.find(e=>e.id===x.id)||{id:x.id,kind:x.kinds||[],date:x.date,title:S[1]||'',url:x.url,source:'',place:{lat:S[2],lon:S[3]}}):null;
    const s={kind:K[2],ic:K[0],w:K[3],c:[S[2],S[3]],along,t:h*3600,off:0,side:side===1?'down':'up',here:side===2,ha:x.ha,pre:true,
      n:ev?`${(ev.kind||[]).join(', ')||'ô nhiễm'} (${fmtD(Date.parse(ev.date))}) – ${(ev.title||'').slice(0,70)}`:(S[1]?S[1]+' – ':'')+K[1],ev:ev||undefined,url:ev?ev.url:undefined};
    (s.here?here:found).push(s);parts.push({s,d,p,hours:h,share:pct/100})}
  const lvl=z?z.lvl:0;
  const wq={tidal,Id:z?z.Id:0,Ip:z?z.Ip:0,lvl,Q:z?z.Q:c.Q,qsrc:z?pzQsrc(z.qs,c.n):'ước lượng theo loại '+c.n+' · tính sẵn',cls:c.n,parts,
    label:['Thấp','Trung bình','Cao'][lvl],color:['#4FE3C1','#FFC36B','#E5534B'][lvl],v2down:!!(z&&z.resOnly)};
  return{pre:true,preAt:m.updated,up:[],down:[],found,here,P:at,tags,tribs:[],upKm:(pr.up||15000)/1000,downKm:tidal?(pr.down||8000)/1000:0,wq}}
// thay cho flowFor ở chỗ chỉ cần KẾT LUẬN (chất lượng nước, có nên ăn, chế độ an toàn ăn cá) – không cần vẽ đường nước
const PZQ=new Map();
function flowQuick(lat,lon,onWater){const k=lat.toFixed(4)+','+lon.toFixed(4)+(onWater?'w':'');if(PZQ.has(k))return PZQ.get(k);
  const pr=(async()=>{try{const m=await wqTimeout(pzMeta(),4000);
      if(pzCovers(m,lat,lon)){const det=await detectWater(lat,lon,onWater);if(!det||det.kind!=='line')return{det,fa:null};
        const at=det.snap||[lat,lon],tags=det.el.tags||{};const hit=await pzNear(at[0],at[1],PZ.MAXD,tags.name);
        const fa=pzFa(hit,at,tags);return{det,fa,at,tidal:fa.wq.tidal,pre:true}}}catch(e){}
    return flowFor(lat,lon,onWater)})();
  pr.catch(()=>PZQ.delete(k));if(PZQ.size>60)PZQ.delete(PZQ.keys().next().value);PZQ.set(k,pr);return pr}

// ---- lớp bản đồ: đoạn sông kênh ô nhiễm (tính sẵn) – hiện cùng nút "⚠️ Ô nhiễm & mặn", từ zoom 12 ----
const PZ_COL=['#4FE3C1','#FFC36B','#E5534B'];
// đoạn trong khung [s,w,n,e] – dùng chung cho lớp bản đồ web và app iOS (ios-engine)
async function pzSegments(s,w,n,e,maxTiles=16){const m=await pzMeta();if(!m||!m.tiles)return[];const ks=[];
  for(let a=Math.floor(s*4);a<=Math.floor(n*4);a++)for(let b=Math.floor(w*4);b<=Math.floor(e*4);b++){const k=`pz_${a}_${b}`;if(m.tiles[k])ks.push(k)}
  if(ks.length>maxTiles)return[];const ts=await Promise.all(ks.map(k=>pzTile(m,k).catch(()=>null)));const out=[];
  for(const t of ts)if(t)for(const z of t.Z)if(!(z.bb[2]<s||z.bb[0]>n||z.bb[3]<w||z.bb[1]>e))out.push(z);return out}
let pzT=null,pzSeq=0;
async function pzDraw(){if(typeof L==='undefined'||typeof map==='undefined'||!map||!PZ.layer)return;const seq=++pzSeq;
  if(!WQ.on||S.tab!=='map'||map.getZoom()<12){PZ.layer.clearLayers();return}
  const b=map.getBounds();let segs=[];try{segs=await pzSegments(b.getSouth(),b.getWest(),b.getNorth(),b.getEast())}catch(e){}
  if(seq!==pzSeq)return;PZ.layer.clearLayers();const rd=PZ.rd||(PZ.rd=L.canvas({padding:.3,tolerance:6}));
  for(const z of segs){const t={waterway:z.ww,name:z.name};
    L.polyline(z.pts,{renderer:rd,color:PZ_COL[z.lvl],weight:z.lvl===2?5:4,opacity:.85,lineCap:'round'})
      .on('click',ev=>{const p=ev.latlng;openWaterAt(p.lat,p.lng,habFromTags(t),z.name,wwKind(t)||'Kênh rạch')}).addTo(PZ.layer)}}
(function(){if(typeof renderMap!=='function')return;const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||typeof L==='undefined')return;
  if(!PZ.layer){PZ.layer=L.layerGroup().addTo(map);map.on('moveend',()=>{clearTimeout(pzT);pzT=setTimeout(pzDraw,350)})}pzDraw()}})();
if(typeof wqDraw==='function')(function(){const f=wqDraw;wqDraw=function(){f();pzDraw()}})();


//@@MODULE waterfish
// ================= CÁ THEO VÙNG NƯỚC: bản ghi thật ghép vào đúng sông/kênh/rạch/hồ (job water_match, CSDL app_data.water_species) =================
// • Bảng vùng nước: mục "Ghi nhận ngay tại đây" + đối chiếu với danh sách app dự đoán (theo sinh cảnh, khảo sát, lưu vực, ô lân cận).
const WF={data:null};
async function loadWF(){if(WF.data)return WF.data;try{const r=await fetch('data/water_species.json',{cache:'no-cache'});if(r.ok){WF.data=await r.json();store.set('wf',WF.data)}}catch(e){}
  if(!WF.data)WF.data=store.get('wf');return WF.data}
const wfFold=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().trim();
// vùng nước trong dữ liệu ứng với chỗ bấm: cùng tên ≤ 30 km, hoặc khung bao (nới ~300 m) chứa điểm, hoặc tâm ≤ 300 m
function wfAt(lat,lon,name){const D=WF.data;if(!D)return[];const n=wfFold(name).split(/\s+[–—-]\s+/)[0];
  return D.waters.filter(w=>(n&&w.name&&wfFold(w.name)===n&&dist(lat,lon,w.lat,w.lon)<=30)||
    (!w.name||!n?(lat>=w.bbox[0]-.003&&lat<=w.bbox[2]+.003&&lon>=w.bbox[1]-.003&&lon<=w.bbox[3]+.003&&dist(lat,lon,w.lat,w.lon)<=3):false)||dist(lat,lon,w.lat,w.lon)<=.3)}
function wfMerge(ws){const sp={},src={i:0,g:0};let n=0;for(const w of ws){n+=w.n;src.i+=w.src.i||0;src.g+=w.src.g||0;
    for(const [k,[c,d]] of Object.entries(w.sp)){const e=sp[k]||(sp[k]=[0,'']);e[0]+=c;if(d>e[1])e[1]=d}}return{sp,src,n}}
// giữ kết quả dự đoán gần nhất để đối chiếu
(function(){const f=waterSpecies;waterSpecies=async function(...a){const r=await f(...a);window._wsLast=r;return r}})();
(function(){const f=openWaterAt;openWaterAt=async function(lat,lon,hab,name,kind){await f(lat,lon,hab,name,kind);await loadWF();
  const ws=wfAt(lat,lon,name);const body=$('detBody');if(!ws.length||!body)return;const m=wfMerge(ws);
  const pred=new Set(((window._wsLast&&window._wsLast.list)||[]).filter(([,e])=>(e.t||[]).length).map(([k])=>k));
  const rows=Object.entries(m.sp).filter(([k])=>FISH[k]).sort((a,b)=>b[1][0]-a[1][0]);
  const ok=rows.filter(([k])=>pred.has(k)).length,nw=rows.length-ok;
  const box=document.createElement('div');box.className='wqbox';box.id='wfBox';
  box.innerHTML=`<div class="row" style="justify-content:space-between"><b>🎣 Ghi nhận cá ngay tại đây</b><small style="color:var(--mute)">${m.n} bản ghi</small></div>
    <div style="font-size:12.5px;margin-top:4px">${rows.length} loài có bản ghi thật nằm trên/ sát ${esc(name||kind||'vùng nước này')}: <b style="color:var(--teal)">${ok} khớp danh sách dự đoán</b>${nw?` · <b style="color:#FF8A65">${nw} loài mới</b> (chỉ biết nhờ bản ghi này)`:''}.</div>
    <div style="margin-top:6px">${rows.slice(0,15).map(([k,[c,d]])=>`<div style="font-size:13px;margin-top:3px">${pred.has(k)?'✔':'＋'} <b>${esc(FISH[k].n)}</b> · ${c} bản ghi${d?` · gần nhất ${esc(d.slice(0,7).split('-').reverse().join('/'))}`:''}</div>`).join('')}${rows.length>15?`<div class="hint">… và ${rows.length-15} loài khác</div>`:''}</div>
    <div style="font-size:11.5px;color:var(--mute);margin-top:6px">Nguồn: iNaturalist ${m.src.i} · GBIF ${m.src.g} bản ghi (sai số toạ độ ≤ 1 km), ghép vào sông/kênh trong 150 m hoặc hồ/ao chứa điểm theo OpenStreetMap. ✔ = app cũng dự đoán từ nguồn khác · ＋ = chỉ có nhờ bản ghi tại chỗ.</div>`;
  const anchor=body.querySelector('.freshsum');if(anchor)anchor.before(box);else body.appendChild(box)}})();


//@@MODULE lensdata
// ================= ỐNG KÍNH: DỮ LIỆU DÙNG CHUNG (web, máy chủ, test) =================
// Dữ liệu riêng của tính năng camera (không nằm trong app_data.ref để khỏi phải cập nhật CSDL khi đổi):
//  • LENS_SAFE  – cá độc / gai độc / loài bảo tồn: quy tắc cảnh báo CỐ ĐỊNH, không để AI quyết
//  • LENS_FEATS – vật thể nhìn thấy trên ảnh mặt nước (máy chủ dò bằng Florence-2) → kiểu sinh cảnh, loài hợp, cách câu
//  • LENS_SHAPE – dáng thân để ước cân nặng từ chiều dài (W = a·L^b, hệ số trung bình kiểu FishBase, sai số ±30%)
//  • LENS_REF   – vật so cỡ khi đo cá
//  • LENS_RIG   – tốc độ nước → khối lượng chì / phao
// @engine (không dùng DOM)

// level: 'deadly' (không ăn – có thể chết người) · 'venom' (gai/ngòi độc – cầm cẩn thận, ăn được nếu làm đúng) · 'protected' (loài quý hiếm – thả lại)
// key: khoá FISH (nếu có); sci: tiền tố tên khoa học (giống/họ) để khớp kết quả AI trả về
const LENS_SAFE=[
  {key:'noc',level:'deadly',n:'Cá nóc',sci:['Tetraodontidae','Tetraodon','Takifugu','Lagocephalus','Arothron','Canthigaster','Pao','Dichotomyctere','Chelonodontops','Auriglobus','Chelonodon','Diodontidae','Diodon'],
    msg:'Có thể là cá nóc. Độc tố tetrodotoxin không mất khi nấu chín và có thể gây tử vong.',
    todo:['Thả lại hoặc bỏ đi, không cho người khác.','Cầm bằng khăn, tránh gai và đừng làm vỡ nội tạng.','Nếu đã ăn và thấy tê môi, tê lưỡi, khó thở: gọi 115 ngay.']},
  {key:'maoech',level:'venom',n:'Cá mao ếch',sci:['Allenbatrachus','Batrachomoeus','Halophryne','Batrachoididae'],msg:'Gai vây lưng và nắp mang có độc, đâm vào rất đau và sưng.',todo:['Dùng kìm gỡ lưỡi, không cầm tay không.','Bị đâm: ngâm vết thương nước nóng (~45 °C) 30–90 phút rồi đi khám.']},
  {key:'ngat',level:'venom',n:'Cá ngát',sci:['Plotosus','Plotosidae'],msg:'Ngạnh vây lưng và vây ngực có độc, gây đau buốt kéo dài.',todo:['Dùng khăn giữ đầu cá, cắt bỏ ngạnh trước khi làm cá.','Bị đâm: ngâm nước nóng ~45 °C, đi khám nếu sưng lan.']},
  {key:'dia',level:'venom',n:'Cá dìa',sci:['Siganus','Siganidae'],msg:'Các gai vây có độc nhẹ, đâm vào đau nhức vài giờ.',todo:['Cầm bằng khăn, cắt gai trước khi làm cá.']},
  {key:'nau',level:'venom',n:'Cá nâu',sci:['Scatophagus','Scatophagidae'],msg:'Gai vây lưng và vây hậu môn có độc nhẹ.',todo:['Cầm bằng khăn, cắt gai trước khi làm cá.']},
  {key:'duoi',level:'venom',n:'Cá đuối',sci:['Dasyatidae','Hemitrygon','Pateobatis','Himantura','Neotrygon','Dasyatis','Maculabatis','Telatrygon','Myliobatidae'],msg:'Ngòi ở đuôi có độc, có thể gây vết thương sâu.',todo:['Tránh xa đuôi, cắt ngòi bằng kìm dài.','Bị đâm: ngâm nước nóng, đến cơ sở y tế ngay.']},
  {key:'uc',level:'venom',n:'Cá úc',sci:['Ariidae','Arius','Netuma','Osteogeneiosus','Plicofollis'],msg:'Ngạnh vây lưng và vây ngực sắc, có độc nhẹ.',todo:['Giữ cá bằng khăn, tránh ngạnh.']},
  {key:null,level:'deadly',n:'Cá mặt quỷ',sci:['Synanceia','Synanceiidae','Inimicus'],msg:'Một trong những loài cá có gai độc mạnh nhất, có thể nguy hiểm tính mạng.',todo:['Không chạm tay. Bị đâm: ngâm nước nóng, gọi 115.']},
  {key:null,level:'venom',n:'Cá mao tiên (sư tử)',sci:['Pterois','Dendrochirus'],msg:'Các gai vây dài có độc.',todo:['Không cầm tay không, cắt gai bằng kéo.']},
  // nhận diện mở rộng (mọi loài cá) báo được theo HỌ → cảnh báo theo họ, không cần đoán đúng loài
  {key:null,level:'venom',n:'Cá mù làn (cá bọ cạp)',sci:['Scorpaenidae','Tetrarogidae','Apistidae','Scorpaena','Scorpaenopsis','Sebastapistes'],msg:'Gai vây lưng, vây bụng và vây hậu môn có độc, đâm vào rất đau, sưng.',todo:['Không cầm tay không, dùng kìm và khăn.','Bị đâm: ngâm vết thương nước nóng (~45 °C) 30–90 phút, đến cơ sở y tế nếu đau nhiều.']},
  {key:null,level:'venom',n:'Cá sao',sci:['Uranoscopidae','Trachinidae'],msg:'Gai sau nắp mang và vây lưng có độc.',todo:['Cầm bằng khăn, tránh vùng nắp mang.']},
  {key:null,level:'venom',n:'Cá đuối có ngòi',sci:['Potamotrygonidae','Urotrygonidae','Urolophidae','Gymnuridae','Aetobatidae','Rhinopteridae'],msg:'Ngòi ở đuôi có độc, có thể gây vết thương sâu.',todo:['Tránh xa đuôi, cắt ngòi bằng kéo dài.','Bị đâm: ngâm nước nóng, đến cơ sở y tế.']},
  {key:null,level:'venom',n:'Cá thỏ biển (chimaera)',sci:['Chimaeridae','Callorhinchidae','Rhinochimaeridae'],msg:'Gai vây lưng có độc.',todo:['Cầm bằng khăn, tránh gai vây lưng.']},
  {key:'hosiam',level:'protected',n:'Cá hô',sci:['Catlocarpio'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam (cá tự nhiên). Nên thả lại nếu câu ở sông tự nhiên.',todo:['Chụp ảnh rồi thả nhẹ nhàng.']},
  {key:null,level:'protected',n:'Cá tra dầu',sci:['Pangasianodon gigas'],msg:'Loài cực kỳ nguy cấp, thuộc danh mục cấm khai thác.',todo:['Thả lại ngay.']},
  {key:null,level:'protected',n:'Cá trà sóc',sci:['Probarbus'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam.',todo:['Thả lại ngay.']},
  {key:null,level:'protected',n:'Cá mơn (cá rồng)',sci:['Scleropages'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam.',todo:['Thả lại ngay.']},
  {key:null,level:'protected',n:'Cá anh vũ',sci:['Semilabeo'],msg:'Loài quý hiếm trong Sách Đỏ Việt Nam.',todo:['Thả lại ngay.']},
];
// Tên tiếng Việt theo HỌ cá – nhận diện mở rộng (mọi loài cá, tầng 2) chắc nhất ở bậc họ. Họ không có ở đây → tên tiếng Anh + tên khoa học.
const LENS_FAM_VI={
  Pomacanthidae:'cá bướm gai (cá thiên thần biển)',Chaetodontidae:'cá bướm',Acanthuridae:'cá đuôi gai',Zanclidae:'cá thù lù',Pomacentridae:'cá thia (cá hề)',
  Labridae:'cá bàng chài, cá mó',Serranidae:'cá mú',Epinephelidae:'cá mú',Lutjanidae:'cá hồng',Carangidae:'cá khế, cá bè, cá nục',
  Scombridae:'cá thu, cá ngừ',Mugilidae:'cá đối',Sciaenidae:'cá đù',Haemulidae:'cá kẽm',Lethrinidae:'cá hè',Sparidae:'cá tráp',Nemipteridae:'cá lượng',
  Siganidae:'cá dìa',Gerreidae:'cá móm',Leiognathidae:'cá liệt',Terapontidae:'cá căng',Latidae:'cá chẽm',Ambassidae:'cá sơn',Sphyraenidae:'cá nhồng',
  Belonidae:'cá nhái',Hemiramphidae:'cá lìm kìm',Zenarchopteridae:'cá lìm kìm',Exocoetidae:'cá chuồn',Clupeidae:'cá trích',Engraulidae:'cá cơm',
  Chanidae:'cá măng sữa',Elopidae:'cá cháo',Megalopidae:'cá cháo lớn',Muraenidae:'cá lịch biển (cá chình moray)',Anguillidae:'cá chình',Ophichthidae:'cá nhệch',
  Synodontidae:'cá mối',Platycephalidae:'cá chai',Scorpaenidae:'cá mù làn (cá bọ cạp)',Synanceiidae:'cá mặt quỷ',Tetraodontidae:'cá nóc',Diodontidae:'cá nóc nhím',
  Ostraciidae:'cá nóc hòm',Balistidae:'cá bò gai',Monacanthidae:'cá bò da',Holocentridae:'cá sơn đá',Apogonidae:'cá sơn biển',Ephippidae:'cá chim dơi',
  Scatophagidae:'cá nâu',Stromateidae:'cá chim',Trichiuridae:'cá hố',Polynemidae:'cá chét',Mullidae:'cá phèn',Priacanthidae:'cá trác',Echeneidae:'cá ép',
  Coryphaenidae:'cá nục heo',Istiophoridae:'cá cờ',Xiphiidae:'cá kiếm',Rachycentridae:'cá bớp',Molidae:'cá mặt trăng',Antennariidae:'cá ếch',
  Batrachoididae:'cá mao ếch',Uranoscopidae:'cá sao',Fistulariidae:'cá lao',Syngnathidae:'cá ngựa, cá chìa vôi',
  Gobiidae:'cá bống',Oxudercidae:'cá bống, cá thòi lòi',Eleotridae:'cá bống',Butidae:'cá bống (cá bống tượng)',
  Cichlidae:'cá rô phi, cá hoàng đế',Anabantidae:'cá rô đồng',Osphronemidae:'cá sặc, cá tai tượng, cá xiêm',Channidae:'cá lóc',Pristolepididae:'cá rô biển',
  Toxotidae:'cá mang rổ',Cyprinidae:'cá chép',Xenocyprididae:'cá trắm, cá mè',Danionidae:'cá lòng tong',Cobitidae:'cá chạch',Nemacheilidae:'cá chạch suối',
  Siluridae:'cá nheo, cá leo',Clariidae:'cá trê',Pangasiidae:'cá tra, cá basa',Bagridae:'cá lăng',Sisoridae:'cá chiên',Ariidae:'cá úc',Plotosidae:'cá ngát',
  Loricariidae:'cá lau kiếng',Callichthyidae:'cá chuột',Characidae:'cá tetra',Serrasalmidae:'cá chim trắng nước ngọt, cá piranha',Poeciliidae:'cá bảy màu, cá kiếm',
  Adrianichthyidae:'cá sóc',Notopteridae:'cá thát lát',Osteoglossidae:'cá rồng',Arapaimidae:'cá hải tượng',Mastacembelidae:'cá chạch sông',Synbranchidae:'cá lươn',
  Centrarchidae:'cá thái dương, cá vược Mỹ',Salmonidae:'cá hồi',Lepisosteidae:'cá láng',Polypteridae:'cá nhiều vây (cá khủng long)',Ictaluridae:'cá nheo Mỹ',
  Dasyatidae:'cá đuối bồng',Myliobatidae:'cá đuối ó',Aetobatidae:'cá đuối ó',Potamotrygonidae:'cá đuối nước ngọt',Torpedinidae:'cá đuối điện',Narcinidae:'cá đuối điện',
  Pristidae:'cá đao',Carcharhinidae:'cá mập',Sphyrnidae:'cá mập đầu búa',Hemiscylliidae:'cá nhám tre',Scyliorhinidae:'cá nhám mèo',Triakidae:'cá nhám',Squalidae:'cá nhám gai',
  Soleidae:'cá bơn (cá lưỡi bò)',Cynoglossidae:'cá lưỡi trâu',Paralichthyidae:'cá bơn',Bothidae:'cá bơn',Pleuronectidae:'cá bơn',Callionymidae:'cá đàn lia',Congridae:'cá chình biển',Dorosomatidae:'cá mòi',Triglidae:'cá chào mào',Rajidae:'cá đuối',Blenniidae:'cá mào gà',Acheilognathidae:'cá thè be',Pimelodidae:'cá da trơn Nam Mỹ (cá hồng vĩ)',Nandidae:'cá rô biển'};
const LENS_SAFE_NOTE='Danh sách loài quý hiếm theo Sách Đỏ Việt Nam và Nghị định 26/2019/NĐ-CP – kết quả tham khảo, hãy kiểm tra quy định hiện hành.';

// Vật thể máy chủ dò trên ảnh (q = từ khoá tiếng Anh gửi Florence-2). w: độ hợp làm chỗ thả mồi (0–1).
// sp: loài hay ở sinh cảnh này (khoá FISH) – app chỉ giữ loài có trong danh sách tại chỗ (engine) khi có.
// risk: vật thể nguy cơ (không làm chỗ thả mồi, chỉ cảnh báo); float: vật NỔI trên mặt nước (che mất mặt nước nên không xét "chạm nước")
const LENS_FEATS={
  luc_binh:{n:'Mép lục bình',float:1,q:'water hyacinth',syn:['hyacinth'],w:1,lay:0,sp:['loc','bong','rodong','sacran','tre','rophi','luon','chach'],why:'thảm lục bình tạo bóng râm, cá săn mồi rình dưới mép',tip:'Thả sát mép bèo, mồi nhái giả hoặc nhái sống, giật nhẹ.'},
  beo:{n:'Mép bèo, cỏ nước',float:1,q:'floating aquatic plants',syn:['floating leaves','leaves floating','floating plant','aquatic plant','water plant','duckweed','lily','lotus','algae mat','weeds'],w:.9,lay:0,sp:['loc','rodong','sacran','rophi','diec','tre','luon'],why:'cây cỏ trên mặt nước che nắng và có nhiều mồi nhỏ',tip:'Câu phao sát mép cỏ, mồi trùn hoặc cám tanh.'},
  co_bo:{n:'Cỏ, sậy sát bờ',q:'reeds',syn:['reed','tall grass','grass','rushes','cattail'],w:.8,lay:1,sp:['loc','rodong','sacran','diec','rophi','keo','bongtuong'],why:'bờ cỏ sậy là nơi cá nhỏ trú, kéo theo cá săn mồi',tip:'Thả dọc bờ cỏ, đổi chỗ sau 15 phút nếu không có cá.'},
  cay_nga:{n:'Cây ngã xuống nước',q:'fallen tree in water',syn:['fallen tree','log','fallen branch','branch in the water','dead tree','trunk'],w:1,lay:2,sp:['tre','bongtuong','lang','loc','chem','hong_lo','chot','caho'],why:'cành cây ngập nước là nơi cá trú ẩn và rình mồi',tip:'Câu đáy sát gốc, dùng thẻo cứng, chấp nhận mất lưỡi.'},
  goc_cay:{n:'Gốc cây, cọc ngập',q:'tree stump',syn:['stump','wooden post','pole','stake'],w:.9,lay:2,sp:['tre','bongtuong','lang','chot','hong_lo','mu','caho'],why:'gốc cọc ngập nước giữ cá ở lại',tip:'Câu đáy hoặc câu tay sát gốc.'},
  re_ban:{n:'Rễ bần, rễ đước',q:'mangrove roots',syn:['mangrove','roots','aerial root'],w:1,lay:1,sp:['chem','hong_lo','keo','mu','cang','ngat','thoiloi','mangro'],why:'rễ cây ngập mặn là nơi cá lợ ẩn nấp và kiếm ăn khi nước lên',tip:'Câu khi nước lớn đầu con, thả mồi tôm sống sát rễ.'},
  cay_ven:{n:'Cây rủ bóng mặt nước',q:'tree branches over water',syn:['overhanging','trees along','tree branches','bushes'],w:.7,lay:0,sp:['mangro','loc','he','mevinh','rophi'],why:'tán cây che nắng, côn trùng rơi xuống làm mồi',tip:'Câu phao tầng mặt dưới tán cây.'},
  tru_cau:{n:'Trụ cầu',q:'bridge pillar',syn:['bridge','pillar','pier column'],w:.9,lay:2,sp:['chem','tra','lang','chot','mu','hong_lo','du','tre'],why:'nước xoáy quanh trụ cầu gom mồi, cá lớn hay đứng sau trụ',tip:'Thả phía khuất dòng sau trụ, câu đáy chì nặng hơn bình thường.'},
  ben:{n:'Bến, cầu tàu',q:'pier',syn:['pier','dock','jetty','wharf','platform'],w:.7,lay:1,sp:['rophi','tra','chem','doi','du','cang','dia'],why:'bóng râm dưới bến và thức ăn thừa thu hút cá',tip:'Câu tay hoặc câu phao sát chân bến.'},
  ke_da:{n:'Kè đá',q:'rock embankment',syn:['embankment','retaining wall','concrete wall','stone wall','seawall'],w:.8,lay:2,sp:['mu','chem','hong_lo','dia','cang','tre','bongtuong'],why:'khe đá là nơi cá ăn rong rêu và cá săn mồi trú',tip:'Câu đáy sát chân kè, mồi tôm hoặc sò.'},
  da:{n:'Đá lớn ven nước',q:'rocks',syn:['rock','stone','boulder'],w:.6,lay:2,sp:['mu','dia','tre','bongtuong','romo'],why:'đá tạo khe trú cho cá',tip:'Câu sát chân đá.'},
  be_ca:{n:'Bè cá, lồng nuôi',float:1,q:'fish cage',syn:['cage','floating house','raft','fish farm'],w:.8,lay:1,sp:['rophi','dieuhong','tra','chem','me','he'],why:'thức ăn rơi từ bè nuôi gom cá tự nhiên',tip:'Câu cách bè vài mét (không câu trong khu nuôi của người khác).'},
  thuyen:{n:'Ghe, thuyền neo',float:1,q:'boat',syn:['boat','canoe','ship','sampan'],w:.4,lay:1,sp:['rophi','tra','he','doi'],why:'bóng ghe neo tạo chỗ râm',tip:'Câu phao cạnh mạn ghe neo (xin phép chủ ghe).'},
  // rác nổi: DẤU HIỆU Ô NHIỄM, không phải chỗ câu (trước 24/11/2026 xếp "Hợp – gom mồi" → khuyên câu ngay trong kênh đen đầy rác)
  rac_noi:{n:'Rác nổi gom thành mảng',float:1,q:'floating debris',syn:['trash','garbage','debris','plastic','litter','foam'],risk:1,w:0,sp:[],why:'rác gom lại là dấu hiệu nước tù, ô nhiễm',tip:'Tránh câu sát mảng rác; cá câu ở khúc nhiều rác nên thả, không giữ ăn.'},
  // nguy cơ (không thả mồi)
  cong:{n:'Cống, ống xả',q:'drain pipe outlet',syn:['pipe','drain','sewer','outlet','culvert','sluice'],risk:1,w:0,sp:['rophi','tre','tra'],why:'cống có thể xả nước thải',tip:'Cá quanh cống có thể nhiễm bẩn – không nên giữ cá ăn, sau mưa lớn nên câu xa cống.'},
  vang_dau:{n:'Váng dầu, bọt bẩn',float:1,q:'oil slick',syn:['oil slick','oil sheen','oily','scum','slick'],risk:1,w:0,sp:[],why:'dấu hiệu ô nhiễm mặt nước',tip:'Nước có dấu hiệu ô nhiễm, nên đổi chỗ.'},
};
// nhãn gửi máy chủ: q = cụm từ dò vật thể; syn = từ khoá trong câu mô tả ảnh – máy chủ chỉ dò vật thể khi câu mô tả có nhắc tới
// (Florence-2 dò theo cụm từ hay "thấy" cả vật không có – kiểm tra chéo bằng câu mô tả để tránh bịa)
// ---- GIÁM KHẢO Qwen3-VL (/judge, server/vision/service.py JUDGE_*): khoá dấu hiệu ô nhiễm → tên, trọng số, độ "hôi" ----
// w: điểm cộng vào mức ô nhiễm (≥ 6 rất nặng, ≥ 4 nặng, ≥ 2 vừa, ≥ 1 nhẹ – lensPollution); smell: dấu hiệu phân huỷ yếm khí (mùi hôi)
const LENS_JUDGE_SIGNS={
  black_water:{n:'Nước sát bờ đen sẫm, không thấy đáy',w:2,smell:2},
  sludge:{n:'Váng bùn xám/đen nổi thành mảng',w:2,smell:2},
  trash_dense:{n:'Rác (nhựa, xốp, túi) rải khắp mặt nước',w:2,smell:0},
  trash_some:{n:'Có rác nổi rải rác',w:1,smell:0},
  foam:{n:'Bọt bẩn trên mặt nước',w:1,smell:1},
  oil:{n:'Váng dầu óng ánh',w:2,smell:1},
  dead_fish:{n:'Có cá chết nổi',w:3,smell:2},
  algae_bloom:{n:'Tảo nở hoa (nước xanh đặc như sơn)',w:1,smell:1},
  outfall:{n:'Cống / ống xả đổ thẳng vào',w:1,smell:1},
  bank_trash:{n:'Rác đổ dọc bờ',w:1,smell:0},
  clip:{n:'Ảnh rất giống kênh ô nhiễm (so ảnh mẫu)',w:1,smell:0},
  site:{n:'Dữ liệu nơi này: có tin xả thải / ô nhiễm',w:2,smell:0}};
// chỗ câu mô hình được phép khoanh (phải là khoá LENS_FEATS)
const LENS_JUDGE_SPOTS=['luc_binh','beo','co_bo','cay_nga','goc_cay','re_ban','cay_ven','tru_cau','ben','ke_da','da','be_ca','thuyen','cong'];
// màu nước sát bờ do mô hình nhìn (bỏ qua phản chiếu) → thẻ màu nước
const LENS_JUDGE_COLOR={
  black:{k:'den',n:'Nước đen sẫm',warn:2,d:'Nước sát bờ đen, không thấy đáy – dấu hiệu nước thải / thiếu ôxy, thường bốc mùi hôi.'},
  dark_grey:{k:'den',n:'Nước xám đen',warn:2,d:'Nước sát bờ xám đen, đục – thường là nước thải sinh hoạt pha loãng.'},
  grey:{k:'xam',n:'Nước xám đục',warn:1,d:'Nước đục xám – bùn lơ lửng sau mưa hoặc nước thải pha loãng.'},
  brown:{k:'phusa',n:'Nước đục phù sa',d:'Nước phù sa – cá ăn theo mùi nhiều hơn nhìn, nên dùng mồi tanh, mồi có mùi.'},
  green:{k:'xanh',n:'Nước xanh',d:'Nước xanh – nếu xanh đặc như sơn là tảo nở hoa, sáng sớm cá dễ thiếu ôxy.'},
  clear:{k:'trong',n:'Nước trong',d:'Nước trong – nên câu chỗ có bóng râm, dây nhỏ.'}};
// 5 mức ô nhiễm nhìn thấy (gộp ảnh + mô hình + dữ liệu nơi câu + người dùng báo) → lời khuyên CỤ THỂ
const LENS_POL_LV=[
  {n:'Không thấy dấu hiệu ô nhiễm',ic:'🟢',d:'Trên ảnh không thấy nước đen, váng bùn hay rác.',todo:['Ảnh không ngửi được mùi – nếu nước hôi, bấm "Nước đen, hôi" bên dưới.']},
  {n:'Ô nhiễm nhẹ',ic:'🟡',d:'Có ít dấu hiệu bẩn – có thể có nguồn thải gần đây.',todo:['Câu bình thường; nếu giữ cá ăn nên làm sạch kỹ, bỏ nội tạng.']},
  {n:'Ô nhiễm vừa',ic:'🟠',d:'Nước bẩn thấy rõ bằng mắt.',todo:['Hạn chế ăn cá câu ở đây: bỏ đầu, da, nội tạng; không ăn thường xuyên.','Rửa tay bằng xà phòng sau khi câu.']},
  {n:'Ô nhiễm nặng',ic:'🔴',d:'Nước ô nhiễm nặng – cá sống lâu trong nước này dễ tích vi khuẩn, kim loại nặng.',todo:['Không nên ăn cá câu ở đây – câu giải trí rồi thả.','Hạn chế chạm nước; rửa tay xà phòng ngay sau khi câu.']},
  {n:'Ô nhiễm rất nặng',ic:'🔴',d:'Như cống hở: nước đen, váng bùn và rác – mức tệ nhất app phân loại.',todo:['KHÔNG ăn cá ở đây, kể cả nấu thật kỹ.','Đeo găng khi gỡ cá, không để nước dính vết xước; rửa tay xà phòng ngay.','Cá ở đây thường lờ đờ, ăn kém, hay nổi đầu lúc sáng sớm vì thiếu ôxy – nên tìm chỗ khác.']}];
const LENS_QUERIES=Object.entries(LENS_FEATS).map(([k,f])=>({k,q:f.q,syn:f.syn||[]}));

// a (g/cm^b), b – trung bình theo dáng thân; loài không có thì dùng 'thuong'
const LENS_SHAPE_AB={dai:[0.004,3.0],thuong:[0.012,3.0],cao:[0.025,3.0],luon:[0.0012,3.1],det:[0.013,3.0]};
const LENS_SHAPE={loc:'thuong',bong:'thuong',rophi:'cao',dieuhong:'cao',chep:'cao',diec:'cao',rodong:'cao',sacran:'cao',taituong:'cao',chimtrang:'cao',he:'cao',mevinh:'cao',nau:'cao',dia:'cao',chimdoi:'cao',chim:'cao',be:'cao',khe:'cao',trap:'cao',
  luon:'luon',chinh:'luon',lich:'luon',lac:'luon',chach:'luon',ho:'dai',nhoi:'dai',nhong:'dai',keo:'dai',thatlat:'det',thonbon:'det',duoi:'det',chai:'det',tre:'thuong',tra:'thuong',lang:'thuong',chem:'thuong',noc:'cao'};
// vật so cỡ: chiều dài thật (cm) giữa 2 chấm người dùng đặt
const LENS_REF={none:{n:'Không có',cm:0},lon:{n:'Lon 330 ml (chiều cao)',cm:12.2},the:{n:'Thẻ ATM (cạnh dài)',cm:8.56},batlua:{n:'Bật lửa (chiều dài)',cm:8.0},tay:{n:'Bàn tay người lớn (cổ tay → đầu ngón giữa)',cm:18.5},dien:{n:'Điện thoại cỡ 6,1" (cạnh dài)',cm:14.7}};

// tốc độ nước mặt (m/s) → mức + khối lượng chì câu đáy/lăng xê (g) + phao (g)
const LENS_RIG=[
  {max:.1,n:'Nước lặng',bottom:[5,10],float:[1,2],note:'Hợp câu phao, câu đài.'},
  {max:.3,n:'Chảy chậm',bottom:[10,20],float:[2,3],note:'Câu phao vẫn được, chỉnh phao chìm sâu hơn.'},
  {max:.6,n:'Chảy vừa',bottom:[20,40],float:[3,5],note:'Câu đáy chì dẹt bám tốt hơn chì tròn; câu phao thả trôi theo dòng.'},
  {max:1,n:'Chảy mạnh',bottom:[40,80],float:[5,8],note:'Nên câu đáy sát bờ, chỗ khuất dòng sau mỏm, trụ.'},
  {max:99,n:'Nước xiết',bottom:[80,150],float:null,note:'Khó câu. Chờ nước đứng con hoặc tìm chỗ nước quẩn.'},
];
// loài thích nước chảy / nước đứng (1: chảy, -1: lặng)
const LENS_CURRENT={tra:1,dua:1,lang:1,chot:1,chem:1,doi:1,linh:1,he:1,mevinh:1,chinh:1,hong_lo:1,du:1,cang:1,muonghoa:1,nguaxam:1,chay:1,ngao:1,
  rophi:-1,dieuhong:-1,loc:-1,bong:-1,rodong:-1,sacran:-1,diec:-1,chep:-1,tre:-1,taituong:-1,luon:-1,bongtuong:-1,chimtrang:-1};

// độ phổ biến (nhân vào xác suất trước khi chuẩn hoá) – theo kiểm định ảnh thật (tests/l7.test.js): loài câu phổ biến ngoài tự nhiên
// bị nhầm sang loài hiếm dáng giống (cá lóc → cá rồng, rô phi → cá hoàng đế). Không áp cho loài độc.
// Nhóm loài hay nhầm (giống nhau trên ảnh; l7: lăng→úc, hồng↔hồng lỗ, diêu hồng→rô phi, chình→lươn, sạo→căng, chép↔trắm…).
// Phân vân trong nhóm → app báo "nhóm – nhiều khả năng loài X" thay vì gọi đích danh một loài khác hẳn. safe: lời dặn chung cho cả nhóm.
const LENS_GROUPS={
  datron:{n:'Cá da trơn có râu',k:['tre','ngat','uc','lang','tra','chien','nganh','leo','chot'],
    safe:{level:'venom',n:'Cá da trơn có ngạnh',msg:'Cá trê, cá lăng, cá ngát, cá úc… đều có ngạnh vây lưng và vây ngực sắc; cá ngát, cá úc có nọc. Bị đâm rất đau, dễ nhiễm trùng.',
      todo:['Giữ cá bằng khăn, nắm sau ngạnh vây ngực.','Bị đâm: rửa sạch, ngâm nước nóng ~45 °C, sưng đỏ lan thì đi khám.']}},
  hochep:{n:'Cá họ chép',k:['chep','tram','tramden','troi','me','mevinh','he','ven']},
  lochuoi:{n:'Cá lóc',k:['loc','bong']},
  rophi:{n:'Cá rô phi / diêu hồng',k:['rophi','dieuhong']},
  hong:{n:'Cá hồng',k:['hong','hong_lo']},
  thandai:{n:'Lươn, chình',k:['luon','chinh']},
  sao:{n:'Cá sạo, cá căng',k:['sao','cang']}};
const LENS_GROUP_OF={};for(const [g,v] of Object.entries(LENS_GROUPS))for(const k of v.k)LENS_GROUP_OF[k]=g;
const LENS_PRIOR={loc:1.4,rophi:1.4,tre:1.4,rodong:1.3,chep:1.3,me:1.2,tram:1.2,sacran:1.2,tra:1.3,lang:1.2,bongtuong:1.2,diec:1.2,mevinh:1.2,he:1.1,thatlat:1.1,
  hoangde:.5,hongvi:.4,tam:.4,hoivan:.5,chimtrang:.8,hosiam:.4,'Scleropages':.3,'Probarbus':.3,'Semilabeo':.3,'Pangasianodon gigas':.3};


//@@MODULE lens
// ================= ỐNG KÍNH: QUY TẮC (dùng chung web, máy chủ, test – không dùng DOM) =================
// Máy chủ AI chỉ trả "thấy gì" (vật thể + khung, xác suất loài). Mọi quyết định – chỗ thả mồi, loài hợp, cảnh báo độc,
// có ăn được không, chì bao nhiêu – nằm ở đây, cố định và kiểm thử được.
// Toạ độ trên ảnh: tỉ lệ 0–1 (x theo chiều ngang, y theo chiều dọc).

const lensClamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,+v||0));
// ---- an toàn: tên khoa học / khoá FISH → mục LENS_SAFE ----
function lensSafeOf(keyOrSci){if(!keyOrSci)return null;const s=String(keyOrSci);
  for(const e of LENS_SAFE){if(e.key&&e.key===s)return e;if(e.sci.some(p=>s===p||s.startsWith(p+' ')))return e}
  return null}
// ---- tên AI trả về → khoá FISH (khớp tên khoa học, giống, họ) ----
function lensKeyOf(name){if(!name)return null;if(typeof FISH!=='undefined'&&FISH[name])return name;
  const k=typeof speciesFor==='function'?speciesFor(name):null;if(k)return k;
  if(typeof SCI!=='undefined'){const g=String(name).split(' ')[0];for(const kk in SCI){const s=SCI[kk];if(s[0]===name||s[0].split(/[ /]/)[0]===g)return kk}}
  return null}
const lensFishName=k=>k&&typeof FISH!=='undefined'&&FISH[k]?FISH[k].n:null;

// ---- kết quả nhận diện cá ----
// cands: [{name (tên khoa học hoặc khoá FISH), p (0–1)}] từ máy chủ; local: {khoáFISH: điểm bằng chứng tại chỗ (0–100+)}
// trả: {top:[{key,name,sci,p,local}], uncertain, warn (mục LENS_SAFE nguy hiểm nhất ≥ 10%), edible, protected}
// ---- tầng 2: nhận diện mở rộng (mọi loài cá, máy AI trả raw.open) – dùng khi ảnh có vẻ KHÔNG thuộc ~125 loài của app ----
// open: {sp:[[tên khoa học, tên tiếng Anh, họ, p]], fam:[[họ, tên tiếng Anh, p]], gen:[[chi, p]], inP}
// Dùng tầng 2 khi: hồ cá cảnh / dưới nước, hoặc bộ phân biệt của máy AI (server/vision/taxa/router.json, o.out) cho rằng ảnh KHÔNG thuộc
// ~125 loài của app. Đo 24/11/2026 (đánh giá chéo): chuyển nhầm 3,7% ảnh trong danh sách (top-1 78,8% → ≥ 76,6%), bắt 75% ảnh ngoài danh sách.
// Máy AI chưa có bộ phân biệt (o.out null) → chỉ chuyển khi tầng 2 gần như chắc loài không thuộc danh sách (inP < 2%).
const LENS_OPEN_INP=.02;
function lensOpenUse(opt){const o=opt&&opt.open;if(!o||!Array.isArray(o.sp)||!o.sp.length)return false;
  return opt.scene==='aquarium'||o.out===true||(o.out==null&&+o.inP<LENS_OPEN_INP)}
const lensFamName=(f,en)=>typeof LENS_FAM_VI!=='undefined'&&LENS_FAM_VI[f]?'Họ '+LENS_FAM_VI[f]:'Họ '+f+(en?' ('+en+')':'');
function lensOpenResult(o,opt){
  const sp=o.sp.filter(x=>Array.isArray(x)&&x.length>=4),fam=(o.fam||[]).filter(x=>Array.isArray(x)&&x.length>=3),gen=(o.gen||[]).filter(x=>Array.isArray(x)&&x.length>=2);
  const safeOf=(sci,f)=>lensSafeOf(sci)||lensSafeOf(sci.split(' ')[0])||lensSafeOf(f);
  const top=sp.slice(0,3).map(([sci,en,f,p])=>{const key=lensKeyOf(sci),sf=safeOf(sci,f);
    return{key,name:(key&&lensFishName(key))||en||sci,sci,p:Math.round(p*100)/100,local:0,level:sf?sf.level:null,fam:f}});
  // cảnh báo: cộng xác suất theo mục LENS_SAFE trên cả loài (5) và họ (3) – lấy lớn hơn
  const m=new Map();for(const [sci,,f,p] of sp){const e=safeOf(sci,f);if(e)m.set(e,(m.get(e)||0)+p)}
  for(const [f,,p] of fam){const e=lensSafeOf(f);if(e)m.set(e,Math.max(m.get(e)||0,p))}
  const WTH={deadly:.10,venom:.25,protected:.5},rank={deadly:3,venom:2,protected:1};
  const w=[...m].filter(([e,p])=>p>=WTH[e.level]).sort((a,b)=>rank[b[0].level]-rank[a[0].level]||b[1]-a[1])[0];
  // bậc chắc nhất: loài ≥ 70% → loài; chi ≥ 70% → chi; họ ≥ 50% → họ; còn lại: chưa rõ
  // đo 24/11/2026, 378 ảnh loài ngoài danh sách: báo loài 23% ảnh (đúng 92%), chi 22% (89%), họ 35% (80%), chưa rõ 19%
  const s0=sp[0],g0=gen[0],f0=fam[0];let lv;
  const fv=f=>typeof LENS_FAM_VI!=='undefined'&&LENS_FAM_VI[f]?' (họ '+LENS_FAM_VI[f]+')':'';
  if(s0&&s0[3]>=.7)lv={rank:'species',n:top[0].name+(top[0].name!==s0[0]?' – '+s0[0]:'')+(top[0].key?'':fv(s0[2])),p:s0[3]};
  else if(g0&&g0[1]>=.7)lv={rank:'genus',n:'Chi '+g0[0]+(s0&&s0[0].startsWith(g0[0]+' ')?' · '+lensFamName(s0[2],'').replace(/^Họ /,'họ '):''),p:g0[1]};
  else if(f0&&f0[2]>=.5)lv={rank:'family',n:lensFamName(f0[0],f0[1])+(LENS_FAM_VI[f0[0]]?' – '+f0[0]:''),p:f0[2]};
  else lv={rank:null,n:'Chưa rõ họ',p:f0?f0[2]:0};
  const aqua=opt&&opt.scene==='aquarium';
  const d=(aqua?'Ảnh giống hồ cá cảnh / dưới nước. ':'')+'Cá này có vẻ không thuộc ~125 loài cá câu app nhận rõ – đây là nhận diện mở rộng trên mọi loài cá (iNaturalist), chắc nhất ở bậc họ; tên loài bên dưới chỉ để tham khảo.';
  return{top,uncertain:true,ood:{k:aqua?'aquarium':'open',n:lv.rank?lv.n+' · '+Math.round(lv.p*100)+'%':lv.n,d},open:{rank:lv.rank,p:Math.round(lv.p*100)/100},group:null,
    warn:w?{level:w[0].level,name:w[0].n,p:Math.round(w[1]*100)/100,msg:w[0].msg,todo:w[0].todo}:null,edible:false,protected:false}}

function lensFishResult(cands,local,opt){local=local||{};opt=opt||{};
  if(lensOpenUse(opt))return lensOpenResult(opt.open,opt);const pr=opt.prior||LENS_PRIOR;const g=new Map();
  for(const c of cands||[]){const p=+c.p;if(!(p>0))continue;const key=lensKeyOf(c.name);const id=key||String(c.name);
    const o=g.get(id)||{key,sci:key&&typeof SCI!=='undefined'&&SCI[key]?SCI[key][0]:c.name,p:0,safe:lensSafeOf(key)||lensSafeOf(c.name)};o.p+=p;g.set(id,o)}
  let arr=[...g.values()];const sr=arr.reduce((a,o)=>a+o.p,0)||1;for(const o of arr)o.raw=o.p/sr;   // xác suất gốc của mô hình (cho cảnh báo an toàn)
  // ưu tiên loài có ghi nhận tại chỗ (không loại loài khác: cá có thể không có trong dữ liệu)
  // + độ phổ biến ở Việt Nam (LENS_PRIOR): loài câu phổ biến ↑, loài hiếm / chỉ có ở hồ dịch vụ ↓ – KHÔNG áp cho loài độc (an toàn)
  // + loại nước nơi câu (opt.water: ngot/lo/man): loài không sống ở loại nước này ↓ (vd. cá trê ở ruộng/ao bị đoán là cá ngát, cá úc –
  //   2 loài nước lợ/mặn). Áp cả loài có gai độc: cảnh báo vẫn giữ vì tính theo xác suất GỐC (o.raw). Chỉ miễn loài độc chết người.
  //   opt.inland (nơi câu trong đất liền, không giáp biển): loài chỉ sống nước lợ/mặn gần như không thể có → × 0,05.
  //   opt.scene='aquarium' (máy AI thấy hồ cá cảnh / thuỷ sinh / dưới nước): không phải chỗ câu → bỏ trọng số loại nước & ghi nhận tại chỗ,
  //   kết quả luôn "chưa chắc" + ood (cá cảnh không nằm trong ~125 loài cá câu mô hình biết; vd. hồ nước mặn bị đoán "cá chép").
  const aqua=opt.scene==='aquarium';
  const wt=opt.water,fw=k=>typeof FISH!=='undefined'&&k&&FISH[k]&&Array.isArray(FISH[k].w)?FISH[k].w:null;
  const habF=k=>{const w=fw(k);if(!w)return 1;if(opt.inland&&!w.includes('ngot'))return LENS_HAB_FAR;return !wt||w.includes(wt)?1:LENS_HAB_OFF};
  for(const o of arr){const s=aqua?0:o.key&&local[o.key]||0;o.local=s;const dead=o.safe&&o.safe.level==='deadly';
    const w0=aqua||dead||o.safe&&o.safe.level==='venom'?1:(pr[o.key]||pr[o.sci]||1);o.hab=dead||aqua?1:habF(o.key);
    o.w=o.p*w0*o.hab*(1+Math.min(1,s/100)*.6)}
  const sw=arr.reduce((a,o)=>a+o.w,0)||1;for(const o of arr)o.p=o.w/sw;
  arr.sort((a,b)=>b.p-a.p);
  const rank={deadly:3,venom:2,protected:1};
  // cảnh báo: loài độc có ≥ 10% khả năng, kể cả khi không đứng đầu
  // cảnh báo theo xác suất GỐC hoặc sau trọng số, cái nào lớn hơn – trọng số độ phổ biến không được làm mất cảnh báo cá độc
  const WTH={deadly:.10,venom:.25,protected:.5};   // độc chết người: từ 10%; gai độc nhẹ: từ 25%; quý hiếm: chỉ khi gần chắc
  let warn=arr.filter(o=>o.safe&&Math.max(o.p,o.raw)>=WTH[o.safe.level]).sort((a,b)=>rank[b.safe.level]-rank[a.safe.level]||b.p-a.p)[0]||null;
  const top=arr.slice(0,3).map(o=>({key:o.key,name:lensFishName(o.key)||(o.safe&&o.safe.n)||o.sci,sci:o.sci,p:Math.round(o.p*100)/100,local:o.local,level:o.safe?o.safe.level:null}));
  const t0=top[0];
  // nhóm hay nhầm: loài đầu + loài thứ 2 cùng nhóm, chênh < 20% → báo theo nhóm (xác suất cả nhóm) "nhiều khả năng loài đầu"
  const g0=t0&&LENS_GROUP_OF[t0.key],G=g0&&LENS_GROUPS[g0];let group=null;
  if(G&&top[1]&&LENS_GROUP_OF[top[1].key]===g0&&t0.p-top[1].p<.2){const gp=arr.filter(o=>LENS_GROUP_OF[o.key]===g0).reduce((a,o)=>a+o.p,0);
    group={key:g0,n:G.n,p:Math.round(gp*100)/100,likely:t0.name}}
  // cảnh báo gai độc của loài CÙNG NHÓM nhưng không sống ở nơi này (vd. cá ngát ở ao nước ngọt trong đất liền) → lời dặn chung của nhóm,
  // không gọi đích danh loài không có ở đây. Độc chết người (cá nóc…) không bao giờ đổi.
  if(warn&&warn.safe.level==='venom'&&warn.hab<1&&LENS_GROUP_OF[warn.key]&&LENS_GROUP_OF[warn.key]===g0&&G.safe)warn={safe:G.safe,p:warn.p,raw:warn.raw};
  // chắc chắn: loài đầu ≥ 50%, hoặc chắc về nhóm (≥ 70%) và loài đầu ≥ 35%
  const uncertain=aqua||!t0||(t0.p<.5&&!(group&&group.p>=.7&&t0.p>=.35));
  const deadly=warn&&warn.safe.level==='deadly';const prot=t0&&!uncertain&&t0.level==='protected';
  // "ăn được" chỉ khi chắc chắn (≥ 60%) và không có khả năng độc chết người ≥ 10%
  const edible=!aqua&&!!t0&&t0.p>=.6&&!deadly&&!prot&&t0.level!=='deadly';
  const ood=aqua?{k:'aquarium',n:'Giống hồ cá cảnh / ảnh dưới nước',d:'App chỉ nhận diện ~125 loài cá câu ở Việt Nam. Cá cảnh (cá thiên thần, cá đuôi gai, cá hề…) không có trong danh sách nên các tên dưới đây chỉ là loài trông gần giống nhất, nhiều khả năng sai.'}:null;
  return{top,uncertain,ood,group,warn:warn?{level:warn.safe.level,name:warn.safe.n,p:Math.round(Math.max(warn.p,warn.raw)*100)/100,msg:warn.safe.msg,todo:warn.safe.todo}:null,edible,protected:prot}}

// ---- đo cá: 2 chấm đầu/đuôi + 2 chấm vật so cỡ (toạ độ 0–1 trên ảnh rộng w, cao h pixel) ----
const LENS_HAB_OFF=0.35;   // loài không sống ở loại nước nơi câu: xác suất × 0,35
const LENS_HAB_FAR=0.05;   // nơi câu trong đất liền (không giáp biển), loài chỉ sống nước lợ/mặn: × 0,05
function lensLen(a,b,w,h){return Math.hypot((b[0]-a[0])*w,(b[1]-a[1])*h)}
// đường cong trơn (Catmull–Rom) qua các chấm đầu → giữa → đuôi; trả điểm mẫu (0–1) – dùng chung để VẼ và ĐO (cá nằm cong)
function lensCurve(pts,n=12){if(!pts||pts.length<3)return pts||[];const out=[pts[0]];
  for(let i=0;i<pts.length-1;i++){const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];
    for(let k=1;k<=n;k++){const t=k/n,t2=t*t,t3=t2*t;
      out.push([0,1].map(j=>0.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}}
  return out}
function lensBody(m){return[m.head,...(Array.isArray(m.mid)?m.mid.filter(p=>Array.isArray(p)&&p.length===2):[]),m.tail]}
function lensPathLen(pts,w,h){let L=0;for(let i=1;i<pts.length;i++)L+=lensLen(pts[i-1],pts[i],w,h);return L}
// chấm giữa dàn đều trên đoạn đầu–đuôi (ban đầu, hoặc khi người dùng chỉ kéo đầu/đuôi)
function lensMids(a,b,n=3){return Array.from({length:n},(_,i)=>{const t=(i+1)/(n+1);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]})}
function lensMeasure(m,w,h,key){const R=LENS_REF[m&&m.ref]||LENS_REF.none;if(!m||!m.head||!m.tail||!R.cm||!m.refA||!m.refB)return null;
  const fp=lensPathLen(lensCurve(lensBody(m)),w,h),rp=lensLen(m.refA,m.refB,w,h);if(rp<8||fp<8)return null;
  const cm=fp/rp*R.cm;const [a,b]=LENS_SHAPE_AB[LENS_SHAPE[key]||'thuong'];const g=a*Math.pow(cm,b);
  // sai số: ~8% (đặt chấm, vật so cỡ không cùng mặt phẳng) – tối thiểu 1 cm
  return{cm:Math.round(cm*10)/10,err:Math.max(1,Math.round(cm*.08)),g:Math.round(g),small:cm<15}}
// khung con cá (0–1) → 2 chấm đầu/đuôi ban đầu theo trục dài của khung
function lensEnds(box){if(!box)return null;const [x0,y0,x1,y1]=box;const w=x1-x0,h=y1-y0;
  const e=w>=h?{head:[x0,(y0+y1)/2],tail:[x1,(y0+y1)/2]}:{head:[(x0+x1)/2,y0],tail:[(x0+x1)/2,y1]};e.mid=lensMids(e.head,e.tail);return e}
const lensFmtKg=g=>g>=1000?(Math.round(g/100)/10).toLocaleString('vi-VN')+' kg':Math.round(g/10)*10+' g';

// ---- màu nước: RGB trung vị vùng mặt nước → nhận xét ----
function lensWaterColor(rgb,reflect){if(!rgb||rgb.length<3)return null;
  // mặt nước phản chiếu trời / cây (chụp ngang) → màu trên ảnh không phải màu nước thật
  if(reflect!=null&&reflect>=.35)return{k:'phanchieu',n:'Màu nước khó đoán (phản chiếu)',d:'Mặt nước phản chiếu trời và cây nên ảnh không cho biết màu thật. Chụp chếch xuống sát bờ để thấy màu nước, hoặc chọn tình trạng nước thực tế bên dưới.'};const [r,g,b]=rgb.map(x=>x/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b),v=mx,s=mx?(mx-mn)/mx:0;
  let hue=0;if(mx!==mn){if(mx===r)hue=60*(((g-b)/(mx-mn))%6);else if(mx===g)hue=60*((b-r)/(mx-mn)+2);else hue=60*((r-g)/(mx-mn)+4)}if(hue<0)hue+=360;
  if(v<.18)return{k:'den',n:'Nước sẫm đen',warn:1,d:'Nước rất sẫm – có thể do bóng râm, đáy bùn sâu hoặc ô nhiễm. Xem thêm mùi và bọt.'};
  if(s<.15)return{k:'xam',n:'Nước xám đục',d:'Nước đục xám – thường do bùn lơ lửng sau mưa hoặc nước thải pha loãng.'};
  if(hue>=15&&hue<55)return{k:'phusa',n:'Nước đục phù sa',d:'Nước phù sa – cá ăn theo mùi nhiều hơn nhìn, nên dùng mồi tanh, mồi có mùi.'};
  if(hue>=55&&hue<170)return s>.35&&v<.6?{k:'tao',n:'Nước xanh rêu',warn:1,d:'Nước xanh rêu đậm – có thể tảo nở hoa, sáng sớm cá dễ thiếu ôxy, ăn kém.'}:{k:'xanh',n:'Nước xanh trong',d:'Nước khá trong – cá dè chừng, nên dùng dây nhỏ, câu xa bờ hoặc chỗ có bóng râm.'};
  return{k:'trong',n:'Nước trong',d:'Nước trong – nên câu chỗ có bóng râm, dây nhỏ.'}}

// ---- chỗ thả mồi từ vật thể nhìn thấy ----
// dets: [{k (khoá LENS_FEATS), box:[x0,y0,x1,y1], p, water (0–1: tỉ lệ khung chạm mặt nước, nếu máy chủ tính được)}]
// local: {khoáFISH: điểm tại chỗ}; water: 'ngot'|'lo'|'man'; trả tối đa 3 vùng + vật thể nguy cơ
function lensIoU(a,b){const ix=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])),iy=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));const I=ix*iy;const U=(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-I;return U>0?I/U:0}
function lensSpecies(featKey,local,water,n){const F=LENS_FEATS[featKey];if(!F)return[];const hasLocal=Object.keys(local||{}).length>0;
  const okW=k=>typeof FISH==='undefined'||!FISH[k]||!water||FISH[k].w.includes(water);
  let L=F.sp.filter(k=>okW(k)).map((k,i)=>({k,s:(local&&local[k]?40+Math.min(60,local[k]):0)+(F.sp.length-i)}));
  if(hasLocal){const inL=L.filter(x=>local[x.k]);if(inL.length)L=inL}
  return L.sort((a,b)=>b.s-a.s).slice(0,n||3).map(x=>({key:x.k,name:lensFishName(x.k)||x.k,local:!!(local&&local[x.k])}))}
function lensZones(dets,local,water,opt){opt=opt||{};const ok=[],risks=[];
  for(const d of dets||[]){const F=LENS_FEATS[d.k];if(!F||!d.box||d.box.length!==4)continue;
    const box=d.box.map(v=>lensClamp(v));if(box[2]-box[0]<.01||box[3]-box[1]<.01)continue;const p=lensClamp(d.p==null?.5:d.p);
    const touch=F.float||d.water==null?1:lensClamp(d.water);
    // nguy cơ: chỉ khi sát mặt nước (cống trên đường phố, "váng" trên con cá… không tính)
    if(F.risk){if(p>=.25&&(F.float?d.water==null||d.water>0||opt.captionWater:touch>=.02))risks.push({k:d.k,n:F.n,box,p,tip:F.tip});continue}
    if(touch<.05)continue;   // không chạm mặt nước → không phải chỗ thả mồi
    ok.push({k:d.k,box,p,score:F.w*p*(.4+.6*touch)})}
  ok.sort((a,b)=>b.score-a.score);const zones=[];
  for(const z of ok){if(zones.length>=3)break;if(zones.some(o=>lensIoU(o.box,z.box)>.3||o.k===z.k))continue;   // cùng loại chỉ 1 thẻ (trước: 2 thẻ "Rác, bọt…" y hệt)
   if(z.score<.12)continue;zones.push(z)}
  return{zones:zones.map((z,i)=>{const F=LENS_FEATS[z.k];const sp=lensSpecies(z.k,local,water,3);
      return{i:i+1,k:z.k,n:F.n,box:z.box,p:Math.round(z.p*100)/100,fit:z.score>=.6?'Rất hợp':z.score>=.35?'Hợp':'Thử được',why:F.why,tip:F.tip,layer:LAYER_N[F.lay]||'',species:sp,
        at:[(z.box[0]+z.box[2])/2,Math.min(.98,z.box[3]-(z.box[3]-z.box[1])*.15)]}}),
    risks:risks.sort((a,b)=>b.p-a.p).slice(0,3)}}
const LAYER_N=['tầng mặt','tầng giữa','tầng đáy'];
// ảnh không có mặt nước: vùng nước tách được < 8% VÀ câu mô tả ảnh không nhắc tới nước (tách vùng nước hay hụt khi nước trong / bị bèo phủ)
const lensNoWater=raw=>!!raw&&raw.waterFrac!=null&&raw.waterFrac<.08&&!raw.captionWater;
// RÁC NỔI: % rác trên mặt nước nhìn thấy trong ảnh (máy chủ: mô hình tách rác + trash.py; rác trên bờ không tính).
// Ngưỡng mức theo kiểm định trên ảnh có nhãn (docs/ONG_KINH.md): dưới LENS_TRASH_LV[0]% coi như không thấy, từ LENS_TRASH_LV[1]% là nhiều.
const LENS_TRASH_LV=[0.1,5];   // 0,1%: thấy ít nhất 1 mảng rác (chai, túi lẻ); chọn trên tập val (docs/ONG_KINH.md)
function lensTrash(pct,boxes){if(pct==null||!(pct>=0))return null;const p=Math.round(pct*10)/10,b=Array.isArray(boxes)?boxes.slice(0,12):[];
  const pt=p<10?p.toFixed(1).replace('.',','):Math.round(p)+'';
  const note='Tính trên phần mặt nước thấy trong ảnh; rác ở xa trông nhỏ hơn thật, rác trên bờ không tính.';
  if(p<LENS_TRASH_LV[0])return{k:'khong',n:'Không thấy rác nổi',d:'Mô hình không thấy rác trên mặt nước. '+note,warn:0,pct:p,boxes:[]};
  if(p<LENS_TRASH_LV[1])return{k:'it',n:`Có ít rác nổi (~${pt}% mặt nước)`,d:'Vài mảng rác trên mặt nước – khúc này có thể có nguồn thải. '+note,warn:1,pct:p,boxes:b};
  return{k:'nhieu',n:`Nhiều rác nổi (~${pt}% mặt nước)`,d:'Rác phủ từng mảng trên mặt nước: dấu hiệu nước tù, ô nhiễm – cá câu được ở đây nên cân nhắc trước khi ăn. '+note,warn:2,pct:p,boxes:b}}

// ---- MỨC Ô NHIỄM NHÌN THẤY (0–4): gộp mọi nguồn thành 1 kết luận, cả màn hình cùng 1 mức ----
// Nguồn: giám khảo Qwen3-VL (judge: dấu hiệu + mức + màu nước sát bờ), mô hình tách rác (trash), màu điểm ảnh (water),
// điểm ô nhiễm CLIP (polClip – dự phòng khi Qwen bận), dữ liệu nơi câu (siteRisk), người dùng báo (user: khoá LENS_USER_WATER).
// Điểm = tổng trọng số dấu hiệu (mỗi dấu hiệu tính 1 lần, nhiều nguồn cùng thấy thì ghi đủ nguồn) → ≥6 rất nặng, ≥4 nặng, ≥2 vừa, ≥1 nhẹ;
// mức cuối = max(mức theo điểm, mức mô hình chấm). Mô hình chấm ≥ 3 mà không nêu dấu hiệu nào → hạ còn 2 (tránh báo động không lý do).
// đo 24/11/2026: 2 ảnh kênh đen người dùng 0,992 / 0,997; 322 ảnh sông/kênh ATLANTIS: ≥ 0,9 chỉ 4 ảnh (2 ảnh cao nhất thật sự bẩn: xác ghe, rổ rác), ≥ 0,985 không ảnh nào
const LENS_POL_CLIP=[.9,.985];   // polClip ≥ 0,9: +1 điểm; ≥ 0,985: +2 (zero-shot, chỉ là dấu hiệu phụ)
function lensPollution(o){o=o||{};const J=o.judge&&typeof o.judge==='object'?o.judge:null;const S=new Map();
  const add=(k,src,w)=>{const D=LENS_JUDGE_SIGNS[k];if(!D)return;const e=S.get(k)||{k,n:D.n,w:0,smell:D.smell||0,src:[]};e.w=Math.max(e.w,w==null?D.w:w);if(!e.src.includes(src))e.src.push(src);S.set(k,e)};
  if(J)for(const k of J.signs||[])add(k,'AI');
  if(J&&(J.color==='black'||J.color==='dark_grey'))add('black_water','AI',J.color==='black'?2:1);
  const T=o.trash;if(T&&T.k==='nhieu')add('trash_dense','đo rác');else if(T&&T.k==='it'&&!S.has('trash_dense'))add('trash_some','đo rác');
  if(o.water&&o.water.k==='den'&&!S.has('black_water'))add('black_water','màu ảnh',1);   // chỉ màu điểm ảnh: có thể là bóng râm → 1 điểm
  if(o.water&&o.water.k==='tao')add('algae_bloom','màu ảnh');
  const pc=+o.polClip;if(pc>=LENS_POL_CLIP[0])add('clip','so ảnh mẫu',pc>=LENS_POL_CLIP[1]?2:1);
  if(o.siteRisk&&o.siteRisk.lv>=2)add('site','dữ liệu nơi này');
  if(o.user==='den')add('black_water','bạn báo',2);   // đen + hôi (người ở hiện trường báo) → tối thiểu mức nặng (dưới)
  if(o.user==='tao')add('algae_bloom','bạn báo');
  const signs=[...S.values()].sort((a,b)=>b.w-a.w);const score=signs.reduce((t,e)=>t+e.w,0);
  let lv=score>=6?4:score>=4?3:score>=2?2:score>=1?1:0;
  if(J&&J.level!=null){let jl=J.level;if(jl>=3&&!(J.signs||[]).length&&!(J.color==='black'||J.color==='dark_grey'))jl=2;lv=Math.max(lv,jl)}
  if(o.user==='den')lv=Math.max(lv,3);
  if(o.user==='ok'&&lv>=4&&!S.has('dead_fish'))lv=3;   // người ở hiện trường báo không mùi
  const sm=signs.reduce((t,e)=>t+e.smell,0);
  const smell=o.user==='den'?'Bạn báo nước hôi – khớp với dấu hiệu trên ảnh.':o.user==='ok'?'Bạn báo nước không mùi lạ.':
    sm>=4?'Gần như chắc chắn bốc mùi hôi thối (nước đen + bùn phân huỷ yếm khí).':sm>=2?'Nhiều khả năng có mùi hôi.':sm>=1?'Có thể có mùi.':null;
  const eatPic=lv>=3?2:lv>=2?1:0,eat=Math.max(eatPic,o.siteRisk&&o.siteRisk.lv||0);const L=LENS_POL_LV[lv];
  const src=[J?'AI xem ảnh':null,o.trash?'đo rác':null,o.siteRisk?'dữ liệu nơi câu':null,o.user?'bạn báo':null].filter(Boolean);
  return{lv,n:L.n,ic:L.ic,d:L.d,todo:L.todo,signs:signs.map(e=>({k:e.k,n:e.n,src:e.src.join(', ')})),score,smell,
    eat:{lv:eat,n:LENS_EAT_N[eat]},note:J&&J.note?J.note:null,pending:!J&&!!o.pending,src:src.join(' + ')}}
// kết quả soi chỗ câu đầy đủ (dùng chung máy chủ / iOS / web): raw từ /spot (+ raw.judge từ /judge khi xong)
function lensSpotResult(raw,local,water,opt){raw=raw||{};opt=opt||{};const J=raw.judge&&typeof raw.judge==='object'?raw.judge:null;
  const dets=(raw.dets||[]).slice();if(J)for(const z of J.spots||[])if(LENS_FEATS[z.k]&&Array.isArray(z.box))dets.push({k:z.k,box:z.box,p:.7,water:z.water==null?null:z.water});
  const r=lensZones(dets,local,water,{captionWater:raw.captionWater});
  let wc=lensWaterColor(raw.waterRgb,raw.reflect);const jc=J&&LENS_JUDGE_COLOR[J.color];
  // mô hình nhìn được nước sát bờ: tin mô hình khi ảnh phản chiếu / khi mô hình thấy nước bẩn hơn điểm ảnh
  if(jc&&(!wc||wc.k==='phanchieu'||(jc.warn||0)>(wc.warn||0)))wc={...jc,ai:1};
  r.water=wc;r.trash=lensTrash(raw.trashPct,raw.trashBoxes);r.waterFrac=raw.waterFrac==null?null:raw.waterFrac;
  r.noWater=lensNoWater(raw)&&!(J&&((J.spots||[]).length||(J.signs||[]).length||(J.color&&J.color!=='unsure')));
  r.siteRisk=opt.siteRisk||null;const base={judge:J,trash:r.trash,water:wc,polClip:raw.polClip,siteRisk:r.siteRisk,pending:!!opt.pending};
  r.pol=lensPollution(base);r.polBy={};for(const k of Object.keys(LENS_USER_WATER))r.polBy[k]=lensPollution({...base,user:k});
  if(r.pol.lv>=3)for(const z of r.zones){z.fit='Chỉ câu giải trí';z.tip+=' Nước ô nhiễm nặng – câu rồi thả, không giữ cá ăn.'}
  r.judged=!!J;r.pending=!J&&!!opt.pending;return r}

// ---- tốc độ nước → đồ nghề ----
function lensRig(v){v=Math.max(0,+v||0);const r=LENS_RIG.find(x=>v<x.max)||LENS_RIG[LENS_RIG.length-1];
  // tốc độ sát đáy ~ 80% mặt nước: đã tính sẵn vào bảng chì
  return{level:r.n,bottom:r.bottom,float:r.float,note:r.note}}
function lensCurrentFish(v,local,water){const flowing=v>=.25;const ks=Object.keys(local&&Object.keys(local).length?local:LENS_CURRENT);
  const okW=k=>typeof FISH==='undefined'||!FISH[k]||!water||FISH[k].w.includes(water);
  const like=ks.filter(k=>LENS_CURRENT[k]===(flowing?1:-1)&&okW(k)).slice(0,4),avoid=ks.filter(k=>LENS_CURRENT[k]===(flowing?-1:1)&&okW(k)).slice(0,2);
  return{like:like.map(k=>lensFishName(k)||k),avoid:avoid.map(k=>lensFishName(k)||k),flowing}}

// ---- dữ liệu tại chỗ cho Ống kính: điểm bằng chứng loài (engine "ở đây có cá gì") ----
function lensLocal(){const o={};try{if(typeof evidence==='function'&&S.loc)for(const [k,e] of evidence())o[k]=Math.round(e.s)}catch(e){}return o}
// khung giờ tốt hôm nay cho 1 loài (dùng mô hình giờ ăn của app) – null khi chưa có dữ liệu thời tiết
function lensBest(k){try{if(!S.loc||typeof evalFish!=='function')return null;const d0=dayStart(Date.now());const vals=[];
    for(let h=0;h<24;h++)vals.push(evalFish(k,d0+h*H+30*MIN).p);const w=bestWindows(vals,d0,Date.now())[0];
    return w?{from:d0+w.b*H,to:d0+w.e*H,p:w.avg}:null}catch(e){return null}}

// ---- người dùng tự báo tình trạng nước thật (ảnh không cho biết mùi; phản chiếu làm sai màu) ----
const LENS_USER_WATER={
  den:{n:'Nước đen, hôi',warn:2,d:'Nước đen, có mùi hôi là dấu hiệu ô nhiễm hữu cơ / nước thải: cá thường ăn kém, thiếu ôxy lúc sáng sớm. KHÔNG nên giữ cá ăn – câu giải trí rồi thả.'},
  phusa:{n:'Đục phù sa',warn:0,d:'Nước phù sa – cá ăn theo mùi nhiều hơn nhìn, nên dùng mồi tanh, mồi có mùi.'},
  tao:{n:'Xanh rêu (tảo)',warn:1,d:'Nước xanh rêu đậm – có thể tảo nở hoa, sáng sớm cá dễ thiếu ôxy, ăn kém; hạn chế giữ cá ăn.'},
  ok:{n:'Bình thường, không mùi',warn:0,d:'Nước không mùi lạ – vẫn nên xem thêm dữ liệu ô nhiễm nơi này.'}};
// ---- dữ liệu ô nhiễm nơi câu (tin báo, nguồn thải dọc dòng chảy, vùng ô nhiễm) – cùng cách tính lớp "An toàn ăn cá" ----
const LENS_EAT_N=['Ít rủi ro','Hạn chế ăn','Không nên ăn'];
// M4: ảnh chụp CHÍNH mặt nước → bắt vào dòng nước như khi chạm bản đồ (onWater) – cùng kết luận với bấm giữ / waterRisk (trước lệch Cao ↔ Trung bình)
async function lensWaterRisk(lat,lon,name){try{const hab=(typeof currentHab==='function'&&currentHab().hab)||'kenh';
    const run=(async()=>{await loadWQ();let F=null;await Promise.all([polFetch(lat,lon,name).catch(()=>null),flowQuick(lat,lon,true).then(x=>{F=x}).catch(()=>{})]);
      const FM=!!(F&&F.fa);const pol=FM?flowNews(F,lat,lon,name):polFor(lat,lon,name);let risk=null;try{risk=FM?flowRisk(F):await wqRisk(lat,lon)}catch(e){}
      const eat=eatAssess(hab,'',name||'',pol,risk);const tx=x=>String(x==null?'':x).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
      return{lv:eat.lv,n:LENS_EAT_N[eat.lv],risk:risk&&risk.lvl?risk.lvl[0]:null,why:(eat.R||[]).slice(0,3).map(tx).filter(Boolean),news:(pol||[]).length}})();
    return await Promise.race([run,new Promise(r=>setTimeout(()=>r(null),10000))])}catch(e){return null}}

// ---- CHỤP THÔNG MINH (soi chỗ câu): khử phản chiếu bằng góc chụp + ghép nhiều khung ----
// Vật lý: mặt nước phản chiếu ~2% ánh sáng khi nhìn gần thẳng xuống (góc tới ≤ 40° so với phương thẳng đứng),
// ~6% ở 60°, > 20% khi chụp gần ngang → máy nghiêng xuống ≥ 50° so với phương ngang thì thấy được màu nước, vật dưới nước.
// Không phần mềm nào khôi phục được phần bị phản chiếu che hết trong 1 ảnh chụp ngang (cần kính lọc phân cực như kính câu cá).
// nới 23/11/2026 (50° / 2,5° / 0,8 s quá chặt – tay cầm rung không bao giờ tự chụp); iOS LensSmartModel dùng cùng ngưỡng
const LENS_SHOT={minPitch:45,maxPitch:88,steadyDeg:4,steadyMs:600,frames:5,gapMs:110};
// góc nghiêng hiện tại + lịch sử (ms, độ) → {ok, msg}
function lensShotGuide(pitch,hist,now){if(pitch==null)return{ok:false,msg:'Chưa đọc được góc nghiêng máy'};
  if(pitch<LENS_SHOT.minPitch)return{ok:false,msg:`Nghiêng máy xuống thêm ${Math.ceil(LENS_SHOT.minPitch-pitch)}° (chụp ngang bị phản chiếu trời)`};
  if(pitch>LENS_SHOT.maxPitch)return{ok:false,msg:'Ngẩng máy lên một chút – cần thấy cả mép bờ'};
  const rec=(hist||[]).filter(h=>now-h[0]<=LENS_SHOT.steadyMs);
  if(rec.length<3||now-rec[0][0]<LENS_SHOT.steadyMs*.8)return{ok:false,msg:'Giữ yên máy…'};
  const ps=rec.map(h=>h[1]);if(Math.max(...ps)-Math.min(...ps)>LENS_SHOT.steadyDeg)return{ok:false,msg:'Giữ yên máy…'};
  return{ok:true,msg:'Đủ góc – đang chụp'}}
// ghép N khung RGBA cùng cỡ: mỗi điểm ảnh lấy khung tối thứ 2 (theo độ sáng) – bỏ ánh loá lấp lánh trên mặt nước
// (điểm loá chỉ sáng ở vài khung) mà không làm tối cả ảnh như lấy khung tối nhất; khung lệch nhẹ do tay rung vẫn ổn
function lensFuse(frames){const n=frames.length;if(!n)return null;if(n===1)return frames[0].data.slice();
  const len=frames[0].data.length,out=new Uint8ClampedArray(len),k=Math.min(1,n-1),L=new Array(n),idx=new Array(n);
  for(let i=0;i<len;i+=4){for(let f=0;f<n;f++){const d=frames[f].data;L[f]=d[i]*299+d[i+1]*587+d[i+2]*114;idx[f]=f}
    idx.sort((a,b)=>L[a]-L[b]);const d=frames[idx[k]].data;out[i]=d[i];out[i+1]=d[i+1];out[i+2]=d[i+2];out[i+3]=255}
  return out}


//@@MODULE lensflow
// ================= ỐNG KÍNH: ĐO DÒNG CHẢY (chạy trên máy, không AI) =================
// Quay ~5 giây mặt nước, chạm vào vật đang trôi (bọt, lá, rác) → bám theo vật qua từng khung hình (so khớp khối ảnh),
// chiếu từng vị trí xuống MẶT NƯỚC PHẲNG theo góc nghiêng điện thoại + độ cao cầm máy + góc nhìn camera → tốc độ (m/s).
// Phần tính toán ở đây không dùng DOM (test được trong Node); giao diện ở cuối tệp (chỉ chạy trên web).

// ---- bám vật: khung = {w,h,g: Uint8Array ảnh xám}; p0 = [x,y] (pixel của khung) ----
function lfSad(A,B,w,ax,ay,bx,by,r){let s=0;for(let dy=-r;dy<=r;dy++){const ia=(ay+dy)*w,ib=(by+dy)*w;for(let dx=-r;dx<=r;dx++)s+=Math.abs(A[ia+ax+dx]-B[ib+bx+dx])}return s}
function lensTrack(frames,p0,opt){opt=opt||{};const r=opt.patch||7,R=opt.search||14;if(!frames.length)return{pts:[],q:0};
  const {w,h}=frames[0];let [x,y]=p0.map(Math.round);const pts=[[x,y]];let bad=0,qs=[];
  const inb=(a,b)=>a-r-1>=0&&b-r-1>=0&&a+r+1<w&&b+r+1<h;
  let ref=frames[0].g,rx=x,ry=y;    // khối mẫu: cập nhật mỗi khung (vật đổi dáng dần)
  for(let i=1;i<frames.length;i++){const F=frames[i].g;let best=1e18,bx=x,by=y;
    for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const nx=x+dx,ny=y+dy;if(!inb(nx,ny))continue;const s=lfSad(ref,F,w,rx,ry,nx,ny,r);if(s<best){best=s;bx=nx;by=ny}}
    const q=best/((2*r+1)**2);qs.push(q);if(q>opt.maxErr||best===1e18)bad++;
    x=bx;y=by;pts.push([x,y]);ref=F;rx=x;ry=y;if(!inb(x,y))break}
  qs.sort((a,b)=>a-b);return{pts,err:qs.length?qs[qs.length>>1]:0,bad}}
// ---- chiếu điểm ảnh xuống mặt nước: camera nghiêng xuống pitch (độ, so với phương ngang), cao hM (m), góc nhìn cạnh dài fovL (độ) ----
function lensGround(u,v,w,h,pitch,hM,fovL){const f=(Math.max(w,h)/2)/Math.tan((fovL||65)*Math.PI/360);
  const rx=(u-w/2)/f,ry=(v-h/2)/f,rz=1,t0=pitch*Math.PI/180;
  const Yd=ry*Math.cos(t0)+rz*Math.sin(t0),Z=rz*Math.cos(t0)-ry*Math.sin(t0);if(Yd<=1e-3)return null;   // tia không chạm mặt nước (trên đường chân trời)
  const t=hM/Yd;return[rx*t,Z*t]}
// tốc độ (m/s) từ chuỗi điểm (pixel) lấy mẫu đều fps
function lensSpeed(pts,fps,w,h,pitch,hM,fovL){const G=pts.map(p=>lensGround(p[0],p[1],w,h,pitch,hM,fovL)).filter(Boolean);if(G.length<4)return null;
  const step=[];for(let i=1;i<G.length;i++)step.push(Math.hypot(G[i][0]-G[i-1][0],G[i][1]-G[i-1][1])*fps);
  const s=[...step].sort((a,b)=>a-b);const a=Math.floor(s.length*.15),b=Math.ceil(s.length*.85);const mid=s.slice(a,Math.max(a+1,b));
  const v=mid.reduce((x,y)=>x+y,0)/mid.length;
  // độ đều: hệ số biến thiên giữa các bước (vật bị lạc / máy rung → lớn)
  const mean=step.reduce((x,y)=>x+y,0)/step.length,sd=Math.sqrt(step.reduce((x,y)=>x+(y-mean)**2,0)/step.length);
  const dist=Math.hypot(G[G.length-1][0]-G[0][0],G[G.length-1][1]-G[0][1]);
  return{v:Math.round(v*100)/100,lo:Math.round(v*.7*100)/100,hi:Math.round(v*1.3*100)/100,cv:mean?sd/mean:9,dist:Math.round(dist*10)/10,n:G.length}}
// đo tay: thả lá/que, đếm giây trôi qua một đoạn bờ (m)
function lensManualSpeed(m,s){m=+m;s=+s;if(!(m>0)||!(s>0))return null;const v=m/s;return{v:Math.round(v*100)/100,lo:Math.round(v*.85*100)/100,hi:Math.round(v*1.15*100)/100,manual:1}}
// góc nghiêng camera xuống dưới so với phương ngang từ DeviceOrientation (điện thoại dọc): beta 90° = dựng đứng nhìn thẳng
function lensPitch(beta){if(beta==null||isNaN(beta))return null;return Math.max(0,Math.min(89,90-beta))}

// ================= GIAO DIỆN (web) =================
const LF={stream:null,raf:0,frames:[],rec:false,p0:null,res:null,pitch:null,h:1.4,err:null,manual:false,t0:0,ori:null};
const LF_H=[[0.8,'Ngồi sát nước'],[1.4,'Đứng trên bờ'],[3,'Trên cầu thấp'],[6,'Trên cầu cao']];
function lensFlowStop(){if(LF.raf)cancelAnimationFrame(LF.raf);LF.raf=0;LF.rec=false;if(LF.stream){LF.stream.getTracks().forEach(t=>t.stop());LF.stream=null}
  if(LF.ori){removeEventListener('deviceorientation',LF.ori);LF.ori=null}}
function lensFlowHTML(){const R=LF.res;let out='';
  if(R){const rig=lensRig(R.v),cf=lensCurrentFish(R.v,lensLocal(),effWater());let tide='';
    try{const c=cond(Date.now());if(c.tide){const sl=series(S.mar,'sea_level_height_msl');const ex=tideExtremes(sl,Date.now(),Date.now()+DAY)[0];
      tide=`<div class="card"><h3>🌊 Con nước</h3><div>Nước đang ${c.tide.up?'lên':'xuống'}${ex?`, dự kiến đứng lúc <b style="color:var(--sun)">${hm(ex.t)}</b>`:''}.</div><div class="hint">Lúc nước đứng chuyển con, cá thường ăn mạnh.</div></div>`}}catch(e){}
    out=`<div class="card" style="text-align:center"><h3 style="justify-content:center">Tốc độ mặt nước</h3><div class="lbig">${fmtM(R.v).replace(/,0$/,'')} m/s</div>
        <span class="pill">${esc(rig.level)} · khoảng ${fmtM(R.lo)}–${fmtM(R.hi)}</span>${R.manual?'<div class="hint">Đo tay theo vật trôi</div>':`<div class="hint">Đo trên ${R.dist} m mặt nước · máy nghiêng ${Math.round(LF.pitch)}° · cao ${fmtM(LF.h)} m</div>`}</div>
      <div class="card"><h3>🎣 Đồ nghề</h3><div>Câu đáy / lăng xê: chì <b>${rig.bottom[0]}–${rig.bottom[1]} g</b>${rig.float?` · câu phao: phao <b>${rig.float[0]}–${rig.float[1]} g</b>`:''}.</div><div class="hint">${esc(rig.note)} Tốc độ sát đáy thường chậm hơn mặt nước 15–20% (đã tính vào bảng chì).</div></div>
      ${tide}<div class="card"><h3>🐟 Loài hợp dòng này</h3><div>${cf.like.length?esc(cf.like.join(', '))+(cf.flowing?' (thích nước chảy)':' (thích nước lặng)'):'—'}</div>${cf.avoid.length?`<div class="hint">Ít hợp: ${esc(cf.avoid.join(', '))}</div>`:''}</div>
      <button class="btn ghost" id="lfAgain">Đo lại</button>`;return out}
  const hs=`<div class="chips" style="margin-top:8px">${LF_H.map(([v,n])=>`<button class="chip sm ${LF.h===v?'on':''}" data-lfh="${v}">${n} (${fmtM(v)} m)</button>`).join('')}</div>`;
  if(LF.manual)return`<div class="card"><h3>✋ Đo tay</h3><div class="hint">Thả một chiếc lá hoặc que xuống nước, đếm số giây nó trôi hết một đoạn bờ đã biết dài (ví dụ 5 bước chân ≈ 3,5 m).</div>
      <div class="lpick" style="margin-top:8px"><input id="lfM" class="inp" type="number" inputmode="decimal" placeholder="Quãng đường (m)" value="5"><input id="lfS" class="inp" type="number" inputmode="decimal" placeholder="Số giây"></div>
      <button class="btn" id="lfManGo">Tính tốc độ</button>${LF.err?`<div class="err">${esc(LF.err)}</div>`:''}<button class="btn ghost sm" id="lfCam">📷 Đo bằng camera</button></div>`;
  return`<div class="card"><div class="hint" style="margin-top:0">Giữ máy ngang ngực, chĩa xuống mặt nước (nghiêng 25–60°). <b>Chạm vào bọt, lá hoặc rác đang trôi</b>, rồi bấm Đo 5 giây.</div>${hs}</div>
    <div class="lvid" id="lfBox"><video id="lfVid" playsinline muted autoplay></video><canvas class="ov" id="lfOv"></canvas>
      <div class="lhud"><span id="lfTilt">Máy nghiêng —</span><span id="lfRec">${LF.p0?'Đã chọn vật trôi':'Chạm vào vật trôi'}</span></div></div>
    <button class="btn" id="lfGo" ${LF.p0?'':'disabled'}>⏺ Đo 5 giây</button>${LF.err?`<div class="err">${esc(LF.err)}</div>`:''}
    <button class="btn ghost sm" id="lfMan">✋ Không dùng camera – đo tay</button>`}
async function renderLensFlow(el){if(typeof lensARStop==='function')lensARStop();el.innerHTML=lensFlowHTML();if(LF.res||LF.manual){lensFlowStop();return}
  const v=$('lfVid');if(!v)return;
  if(!LF.ori){LF.ori=e=>{const p=lensPitch(e.beta);if(p!=null)LF.pitch=p;const t=$('lfTilt');if(t)t.textContent=p==null?'Không đọc được góc nghiêng':`Máy nghiêng ${Math.round(p)}° ${p>=25&&p<=60?'✓':'(nên 25–60°)'}`};addEventListener('deviceorientation',LF.ori)}
  try{if(!LF.stream)LF.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280}},audio:false});v.srcObject=LF.stream;await v.play().catch(()=>{})}
  catch(e){LF.manual=true;LF.err='Không mở được camera ('+(e.name||'lỗi')+') – dùng cách đo tay.';renderLens();return}
  const box=$('lfBox');box.onpointerdown=e=>{const b=v.getBoundingClientRect();LF.p0=[(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];$('lfGo').disabled=false;$('lfRec').textContent='Đã chọn vật trôi';lfDraw()};
  lfDraw()}
function lfDraw(pts,w,h){const c=$('lfOv'),v=$('lfVid');if(!c||!v)return;const b=v.getBoundingClientRect();c.width=b.width*devicePixelRatio;c.height=b.height*devicePixelRatio;const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);
  g.lineWidth=3*devicePixelRatio;g.strokeStyle='#4FE3C1';
  if(pts&&pts.length>1){g.setLineDash([6,6]);g.beginPath();pts.forEach((p,i)=>{const x=p[0]/w*c.width,y=p[1]/h*c.height;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();g.setLineDash([])}
  const p=pts&&pts.length?[pts[pts.length-1][0]/w,pts[pts.length-1][1]/h]:LF.p0;if(p){g.beginPath();g.arc(p[0]*c.width,p[1]*c.height,16*devicePixelRatio,0,7);g.stroke()}}
function lfGrab(v,W){const k=W/v.videoWidth,H=Math.round(v.videoHeight*k);const c=lfGrab.c||(lfGrab.c=document.createElement('canvas'));c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(v,0,0,W,H);
  const d=g.getImageData(0,0,W,H).data,o=new Uint8Array(W*H);for(let i=0,j=0;i<o.length;i++,j+=4)o[i]=(d[j]*77+d[j+1]*150+d[j+2]*29)>>8;return{w:W,h:H,g:o}}
async function lfRecord(){const v=$('lfVid');if(!v||!LF.p0||LF.rec)return;if(LF.pitch==null){LF.err='Chưa đọc được góc nghiêng của máy – thử đo tay.';LF.manual=true;renderLens();return}
  LF.rec=true;LF.err=null;const W=320,fps=12,N=5*fps;const frames=[];$('lfGo').disabled=true;const pitch0=LF.pitch;let pmin=pitch0,pmax=pitch0;
  for(let i=0;i<N;i++){frames.push(lfGrab(v,W));pmin=Math.min(pmin,LF.pitch);pmax=Math.max(pmax,LF.pitch);const r=$('lfRec');if(r)r.textContent=`● Đang đo ${((i+1)/fps).toFixed(1)} / 5 s`;await new Promise(r=>setTimeout(r,1000/fps))}
  LF.rec=false;const f0=frames[0];const tr=lensTrack(frames,[LF.p0[0]*f0.w,LF.p0[1]*f0.h],{maxErr:40});lfDraw(tr.pts,f0.w,f0.h);
  const sp=lensSpeed(tr.pts,fps,f0.w,f0.h,(pmin+pmax)/2,LF.h,65);
  if(!sp||pmax-pmin>12||tr.bad>N*.3||sp.cv>.9){LF.err=pmax-pmin>12?'Máy bị nghiêng/rung khi đo – giữ máy yên rồi đo lại.':'Không bám được vật trôi – chọn vật rõ hơn (bọt trắng, lá) rồi đo lại.';LF.p0=null;renderLens();return}
  LF.pitch=(pmin+pmax)/2;LF.res=sp;renderLens()}
document.addEventListener('click',e=>{const q=s=>e.target.closest(s);let x;
  if(x=q('[data-lfh]')){LF.h=+x.dataset.lfh;renderLens();return}
  if(q('#lfGo')){lfRecord();return}
  if(q('#lfAgain')){LF.res=null;LF.p0=null;LF.err=null;renderLens();return}
  if(q('#lfMan')){lensFlowStop();LF.manual=true;LF.err=null;renderLens();return}
  if(q('#lfCam')){LF.manual=false;LF.err=null;renderLens();return}
  if(q('#lfManGo')){const r=lensManualSpeed($('lfM').value,$('lfS').value);if(!r){LF.err='Nhập quãng đường (m) và số giây lớn hơn 0.';renderLens();return}LF.res=r;LF.err=null;renderLens();return}});


//@@MODULE lensar
// ================= ỐNG KÍNH: KÍNH CÂU (camera + la bàn, chạy trên máy) =================
// Hướng camera ra sông → nhãn hiện đúng hướng thật: nước chảy về đâu, gió, mặt trời, con nước, nguồn thải, ngã ba sông, điểm câu.
// Dữ liệu (lensARContext) lấy 1 lần từ các phần engine sẵn có: bản đồ vector OSM (hướng vẽ đường sông = hướng nước chảy),
// thời tiết Open-Meteo, SunCalc, mô hình triều, nguồn thải tính sẵn (ps_*), điểm câu. Không dùng ARKit / 3D – chỉ vẽ phẳng theo hướng.
// Không có bản đồ độ sâu kênh rạch → không vẽ "hố sâu"; chỉ đánh dấu ngã ba, cửa cống – nơi thường sâu và có cá.

const lensDeg=r=>r*180/Math.PI,lensRad=d=>d*Math.PI/180;
function lensBearing(a,b,c,d){const y=Math.sin(lensRad(d-b))*Math.cos(lensRad(c)),x=Math.cos(lensRad(a))*Math.sin(lensRad(c))-Math.sin(lensRad(a))*Math.cos(lensRad(c))*Math.cos(lensRad(d-b));return(lensDeg(Math.atan2(y,x))+360)%360}
const lensRel=(brg,head)=>((brg-head+540)%360)-180;          // -180..180: âm = bên trái hướng nhìn
// vị trí ngang trên màn hình rộng w (góc nhìn ngang hfov độ); ngoài khung → {edge:'l'|'r'}
function lensScreenX(brg,head,hfov,w){const r=lensRel(brg,head);if(Math.abs(r)>hfov/2)return{edge:r<0?'l':'r',rel:r};return{x:w/2+r/hfov*w,rel:r}}
function lensDir8(d){return['Bắc','Đông Bắc','Đông','Đông Nam','Nam','Tây Nam','Tây','Tây Bắc'][Math.round(((d%360)+360)%360/45)%8]}
// la bàn: iOS Safari webkitCompassHeading (đã là hướng bắc); Android deviceorientationabsolute alpha (ngược chiều kim đồng hồ)
function lensHeading(e,screenAngle){if(!e)return null;let h=null;if(e.webkitCompassHeading!=null&&!isNaN(e.webkitCompassHeading))h=e.webkitCompassHeading;
  else if(e.absolute&&e.alpha!=null)h=360-e.alpha;else return null;return((h+(screenAngle||0))%360+360)%360}
// lọc nhiễu la bàn (trung bình theo vòng tròn, có trọng số)
function lensSmoothHeading(prev,h,k){if(prev==null)return h;const d=lensRel(h,prev);return(prev+d*(k||.25)+360)%360}

// ---- ngữ cảnh tại chỗ đứng ----
async function lensARContext(lat,lon,R){R=R||500;const now=Date.now();const out={at:now,lat,lon,arrows:[],points:[],notes:[]};
  // 1) hướng nước chảy: đường sông/kênh gần nhất (OSM vẽ theo hướng chảy), vùng có triều: nước lên thì chảy ngược
  try{let det=await detectWater(lat,lon,false);
    // đứng trên bờ sông rộng (sông Đồng Nai, sông Hậu rộng ~1 km): đường tim sông có khi cách vài trăm mét → tìm rộng hơn;
    // nhận sông lớn trong 1,2 km, kênh rạch nhỏ trong 400 m
    if(!det||det.kind!=='line'){const w=await detectWater(lat,lon,true);const lim=w&&w.el&&w.el.tags&&w.el.tags.waterway==='river'?1200:400;if(w&&w.kind==='line'&&(w.snapD||w.d||0)<=lim)det=w}
    if(det&&det.kind==='line'){const A=det.g[det.i],B=det.g[det.i+1];let brg=lensBearing(A[0],A[1],B[0],B[1]);const tags=det.el.tags||{};const tidal=tidalAt(lat,lon,tags);
      let rev=false;try{const c=cond(now);if(tidal&&c.tide&&c.tide.up)rev=true}catch(e){}
      if(rev)brg=(brg+180)%360;
      out.water={name:tags.name||null,kind:tags.waterway||null,dist:Math.round(det.d||0),tidal};
      out.arrows.push({k:'flow',brg:Math.round(brg),n:`Nước chảy ${rev?'ngược (nước lên)':''} → ${lensDir8(brg)}`.replace('  ',' '),c:'#4FE3C1'})}
    else if(det&&det.kind==='area')out.water={name:(det.el.tags||{}).name||null,kind:'area'};
  }catch(e){out.notes.push('Không đọc được bản đồ sông, kênh')}
  // 2) gió (hướng gió THỔI TỚI = hướng gió + 180)
  try{if(S.wx){const C=S.wx.current||{};const g=k=>C[k]!=null?C[k]:at(series(S.wx,k),now);const wd=g('wind_direction_10m'),ws=g('wind_speed_10m');
    if(wd!=null&&ws!=null)out.arrows.push({k:'wind',brg:Math.round((wd+180)%360),n:`Gió ${lensDir8(wd)} ${Math.round(ws)} km/h`,c:'#7CC8FF',from:Math.round(wd),kmh:Math.round(ws)})}}catch(e){}
  // 3) mặt trời
  try{const p=SunCalc.getPosition(new Date(now),lat,lon);const brg=(lensDeg(p.azimuth)+180)%360,alt=lensDeg(p.altitude);const a=astro(dayStart(now));
    out.sun={brg:Math.round(brg),alt:Math.round(alt),set:a.sunset,rise:a.sunrise,
      n:alt>0?`Mặt trời ${lensDir8(brg)}, lặn ${hm(a.sunset)}`:`Mặt trời đã lặn · mọc ${hm(a.sunrise+(now>a.sunrise?DAY:0))}`,
      shade:alt>0?`Bờ phía ${lensDir8((brg+180)%360)} có bóng râm (nắng chiếu từ ${lensDir8(brg)})`:null}}catch(e){}
  // 4) con nước
  try{const c=cond(now);if(c.tide){const sl=series(S.mar,'sea_level_height_msl');const ex=tideExtremes(sl,now,now+DAY)[0];out.tide={up:c.tide.up,next:ex?ex.t:null,n:`Nước ${c.tide.up?'lên':'xuống'}${ex?' · đứng '+hm(ex.t):''}`}}}catch(e){}
  // trong đất liền (kênh rạch TP.HCM, ĐBSCL): Open-Meteo Marine chỉ có lưới biển → không có triều; lấy lần nước đứng kế tiếp ở trạm KTTV
  // gần nhất như tab Dự báo (cùng điều kiện tideShow(): nước lợ/mặn, hoặc nước ngọt vùng triều; trạm ≤ KTTV_FAR km)
  try{if(!out.tide&&tideShow()&&typeof kttvNear==='function'){const n=kttvNear(lat,lon);
    if(n&&n.d<=KTTV_FAR){const nx=kttvEvents(n.s).find(e=>e.t>now);if(nx)out.tide={up:!!nx.hi,next:nx.t,n:`Nước ${nx.hi?'lên':'xuống'} · đứng ${hm(nx.t)} (trạm ${n.s.name}${n.d>KTTV_NEAR?', cách '+Math.round(n.d)+' km':''})`}}}}catch(e){}
  // 5) nguồn thải tính sẵn trong bán kính R
  const d=R/111000,dl=d/Math.cos(lensRad(lat));
  try{const ps=await wqSources(lat-d,lon-dl,lat+d,lon+dl);for(const s of ps||[]){const m=dist(lat,lon,s.c[0],s.c[1])*1000;if(m>R)continue;
      out.points.push({k:'risk',brg:Math.round(lensBearing(lat,lon,s.c[0],s.c[1])),m:Math.round(m),n:s.n.split(' – ').pop(),ic:s.ic,c:'#FF8A65'})}}catch(e){}
  // 6) ngã ba sông/kênh: đỉnh dùng chung bởi ≥ 3 nhánh đường nước
  try{const T=await vtWater(lat-d,lon-dl,lat+d,lon+dl);const cnt=new Map();const key=p=>p[0].toFixed(5)+','+p[1].toFixed(5);
    for(const l of T.lines){const g=l.g;g.forEach((p,i)=>{const k=key(p);const v=cnt.get(k)||{p,n:0};v.n+=(i===0||i===g.length-1)?1:2;cnt.set(k,v)})}
    const J=[...cnt.values()].filter(v=>v.n>=3).map(v=>({p:v.p,m:dist(lat,lon,v.p[0],v.p[1])*1000})).filter(v=>v.m<=R&&v.m>15).sort((a,b)=>a.m-b.m);
    const kept=[];for(const j of J){if(kept.some(k=>dist(k.p[0],k.p[1],j.p[0],j.p[1])*1000<60))continue;kept.push(j);if(kept.length>=3)break}
    for(const j of kept)out.points.push({k:'junction',brg:Math.round(lensBearing(lat,lon,j.p[0],j.p[1])),m:Math.round(j.m),n:'Ngã ba sông, rạch',ic:'🎣',c:'#4FE3C1'})}catch(e){}
  // 7) điểm câu tham khảo trong 2 km
  try{SPOTS.forEach(s=>{const m=dist(lat,lon,s[2],s[3])*1000;if(m<=2000&&m>30)out.points.push({k:'spot',brg:Math.round(lensBearing(lat,lon,s[2],s[3])),m:Math.round(m),n:s[0],ic:'📍',c:'#FFC36B'})})}catch(e){}
  out.points.sort((a,b)=>a.m-b.m);out.points=out.points.slice(0,12);return out}

// ================= GIAO DIỆN (web) =================
const LA={stream:null,ctx:null,head:null,raf:0,ori:null,on:{flow:1,wind:1,sun:1,risk:1,junction:1,spot:1},err:null,loading:false,perm:null,at:0};
const LA_LAYERS=[['flow','Hướng nước chảy'],['wind','Gió'],['sun','Mặt trời & bóng râm'],['risk','Nguồn ô nhiễm'],['junction','Ngã ba sông'],['spot','Điểm câu']];
function lensARStop(){if(LA.raf)cancelAnimationFrame(LA.raf);LA.raf=0;if(LA.stream){LA.stream.getTracks().forEach(t=>t.stop());LA.stream=null}
  if(LA.ori){removeEventListener('deviceorientationabsolute',LA.ori);removeEventListener('deviceorientation',LA.ori);LA.ori=null}}
function lensARItems(){const C=LA.ctx;if(!C)return[];const it=[];
  for(const a of C.arrows)if(LA.on[a.k])it.push({brg:a.brg,n:a.n,c:a.c,arrow:1,k:a.k});
  if(C.sun&&LA.on.sun&&C.sun.alt>-2)it.push({brg:C.sun.brg,n:'☀️ '+C.sun.n,c:'#FFC36B',k:'sun'});
  for(const p of C.points)if(LA.on[p.k])it.push({brg:p.brg,n:`${p.ic} ${p.n} · ${p.m} m`,c:p.c,m:p.m,k:p.k});return it}
// la bàn phẳng (khi không có camera / la bàn): bắc ở trên, mỗi mục là một chấm theo hướng
function lensRadar(){const C=LA.ctx;if(!C)return'';const R=120,cx=150,cy=150;const it=lensARItems();
  const dots=it.map(x=>{const a=lensRad(x.brg),r=x.arrow||x.k==='sun'?R:Math.max(30,Math.min(R,(x.m||R)/500*R));const X=cx+Math.sin(a)*r,Y=cy-Math.cos(a)*r;
    return x.arrow?`<line x1="${cx}" y1="${cy}" x2="${X}" y2="${Y}" stroke="${x.c}" stroke-width="4" marker-end="url(#lah)"/>`:`<circle cx="${X}" cy="${Y}" r="7" fill="${x.c}"/>`}).join('');
  return`<svg viewBox="0 0 300 300" style="width:100%;max-width:320px;display:block;margin:10px auto" role="img" aria-label="La bàn các hướng quanh chỗ đứng">
    <defs><marker id="lah" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker></defs>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#22304E" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${R/2}" fill="none" stroke="#22304E" stroke-dasharray="4 4"/>
    <text x="${cx}" y="22" text-anchor="middle" fill="#8C97B2" font-size="14" font-weight="800">B</text><text x="${cx}" y="292" text-anchor="middle" fill="#8C97B2" font-size="14">N</text>
    <text x="10" y="${cy+5}" fill="#8C97B2" font-size="14">T</text><text x="282" y="${cy+5}" fill="#8C97B2" font-size="14">Đ</text>${dots}<circle cx="${cx}" cy="${cy}" r="5" fill="#EEF2FA"/></svg>`}
function lensARHTML(){const C=LA.ctx;const lay=`<div class="chips" style="margin-top:10px">${LA_LAYERS.map(([k,n])=>`<button class="chip sm ${LA.on[k]?'on':''}" data-lal="${k}">${n}</button>`).join('')}</div>`;
  const list=C?`<div class="card"><h3>Quanh chỗ đứng${C.water&&C.water.name?' · '+esc(C.water.name):''}</h3>
     ${C.tide?`<div>🌊 ${esc(C.tide.n)}</div>`:''}${C.sun&&C.sun.shade?`<div class="hint">${esc(C.sun.shade)}</div>`:''}
     ${lensARItems().map(x=>`<div class="lrow" style="margin-top:6px"><span><b style="color:${x.c}">●</b> ${esc(x.n)}</span><span class="hint" style="margin:0">${x.k==='wind'?'thổi về ':x.k==='flow'?'chảy về ':''}${lensDir8(x.brg)}</span></div>`).join('')||'<div class="hint">Không có gì đáng chú ý trong 500 m.</div>'}
     ${C.notes.map(n=>`<div class="hint">${esc(n)}</div>`).join('')}<div class="hint">Không có bản đồ độ sâu kênh rạch nên app chỉ đánh dấu ngã ba, cửa cống – nơi thường sâu và có cá.</div></div>`:'';
  const cam=`<div class="lvid" id="laBox"><video id="laVid" playsinline muted autoplay></video><div class="lhud"><span id="laHead">🧭 —</span><span>${C&&C.tide?'🌊 '+esc(C.tide.n):''}</span></div><div id="laTags"></div></div>`;
  return`${LA.loading?thinkHTML(['Đang đọc sông, kênh quanh đây…','Đang lấy gió, mặt trời, con nước…','Đang tìm nguồn thải, ngã ba sông…'],'Đang chuẩn bị Kính câu'):''}
    ${LA.err?`<div class="err">${esc(LA.err)}</div>`:''}${LA.perm==='need'?'<button class="btn" id="laPerm">🧭 Bật la bàn</button>':''}
    ${LA.stream||LA.perm!=='nocam'?cam:''}${LA.perm==='nocam'||LA.head==null?lensRadar():''}${lay}${list}`}
function lensARDraw(){const box=$('laBox'),T=$('laTags');if(!box||!T){LA.raf=0;return}const w=box.clientWidth,h=box.clientHeight||w*1.3;
  const hd=$('laHead');if(hd)hd.textContent=LA.head==null?'🧭 Chưa có la bàn':`🧭 ${lensDir8(LA.head)} ${Math.round(LA.head)}°`;
  if(LA.head!=null){const items=lensARItems();const ed={l:0,r:0};
    T.innerHTML=items.map(x=>{const p=lensScreenX(x.brg,LA.head,50,w);
      if(p.edge)return`<div class="ltag" style="${p.edge==='l'?'left:8px;transform:none':'right:8px;left:auto;transform:none'};top:${48+(ed[p.edge]++)*30}px;color:${x.c}">${p.edge==='l'?'← ':''}${esc(x.n)}${p.edge==='r'?' →':''}</div>`;
      const y=x.arrow?h*.62:x.k==='sun'?h*.18:Math.max(h*.25,Math.min(h*.85,h*.85-((x.m||250)/500)*h*.5));
      return`<div class="ltag" style="left:${p.x}px;top:${y}px;color:${x.c}">${x.arrow?(lensRel(x.brg,LA.head)<0?'⬅ ':'➡ '):''}${esc(x.n)}</div>`}).join('')}
  LA.raf=requestAnimationFrame(lensARDraw)}
async function lensARLoad(){if(!S.loc){LA.err='Chưa có vị trí – chọn vị trí ở tab Dự báo trước.';return}
  // bản đã tính lúc thời tiết chưa về (thiếu mục gió) thì tính lại khi đã có S.wx
  if(LA.ctx&&Date.now()-LA.at<10*MIN&&LA.ctx.lat===S.loc.lat&&LA.ctx.lon===S.loc.lon&&(!S.wx||LA.ctx.arrows.some(a=>a.k==='wind')))return;LA.loading=true;renderLens();
  try{LA.ctx=await lensARContext(S.loc.lat,S.loc.lon);LA.at=Date.now()}catch(e){LA.err='Không lấy được dữ liệu quanh chỗ đứng'}finally{LA.loading=false}}
// thời tiết vừa về khi đang mở Kính câu (không camera) → vẽ lại để có mục gió
function lensARWxReady(){if(S.tab==='lens'&&LZ.mode==='ar'&&LA.ctx&&(!LA.stream||LA.head==null))renderLens()}
function lensARCompass(){if(LA.ori)return;LA.ori=e=>{const h=lensHeading(e,(screen.orientation&&screen.orientation.angle)||0);if(h!=null)LA.head=lensSmoothHeading(LA.head,h,.25)};
  addEventListener('deviceorientationabsolute',LA.ori);addEventListener('deviceorientation',LA.ori)}
async function renderLensAR(el){if(typeof lensFlowStop==='function')lensFlowStop();el.innerHTML=lensARHTML();
  if(!LA.ctx&&!LA.loading){await lensARLoad();el.innerHTML=lensARHTML()}
  if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'&&LA.perm==null){LA.perm='need';el.innerHTML=lensARHTML()}
  else if(LA.perm!=='need')lensARCompass();
  const v=$('laVid');if(v&&LA.perm!=='nocam'){try{if(!LA.stream)LA.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});v.srcObject=LA.stream;await v.play().catch(()=>{})}
    catch(e){LA.perm='nocam';el.innerHTML=lensARHTML()}}
  if(!LA.raf)LA.raf=requestAnimationFrame(lensARDraw)}
document.addEventListener('click',async e=>{const q=s=>e.target.closest(s);let x;
  if(x=q('[data-lal]')){LA.on[x.dataset.lal]=LA.on[x.dataset.lal]?0:1;const el=$('lensBody');if(el){el.querySelectorAll('[data-lal]').forEach(b=>b.classList.toggle('on',!!LA.on[b.dataset.lal]));if(!LA.stream||LA.head==null)renderLens()}return}
  if(q('#laPerm')){try{const r=await DeviceOrientationEvent.requestPermission();LA.perm=r==='granted'?'ok':'denied';if(r==='granted')lensARCompass();else LA.err='Chưa cho phép la bàn – vào Cài đặt để bật.'}catch(er){LA.perm='denied'}renderLens()}});


//@@MODULE catchdata
// ================= ĐIỂM CÂU & PHA BẮT TỪ CSDL (app_data.congdong) =================
// Gộp vào bản đồ hiện có: điểm câu mới vào SPOTS (trùng ≤ 300 m với điểm sẵn có thì gộp loài vào điểm đó), pha bắt hiện thành lớp riêng.
// Tải nhanh: dùng ngay bản lưu trên máy khi mở app; chỉ tải lại khối dữ liệu khi CSDL có bản mới (hỏi updated_at, vài chục byte).
// Sinh dữ liệu: python3 tools/gen_congdong.py <du_lieu_cau_ca.db> → node tools/db_sync.js push congdong
// @engine-start (tới @engine-end: gộp dữ liệu cộng đồng vào SPOTS – app iOS native dùng chung)
let CD=null,mapHab=null;
const CD_LS='cd_v2',CD_LS_AT='cd_v2_at';
const CD_HABT={'Sông':'song','Hồ nước tự nhiên':'hochua','Đập thuỷ lợi':'hochua','Hồ câu dịch vụ':'hocau','Suối':'suoi','Kênh rạch':'kenh','Đầm':'cuasong','Đầm ngập mặn':'rnm','Bãi biển':'baicat','Ghềnh đá':'ghenh','Kè biển':'ghenh','Biển đảo':'dao','Rạn khơi':'dao','Đảo khơi':'dao'};
// lọc theo nơi câu: kênh rạch gồm cả sông (dữ liệu hiếm khi ghi "kênh rạch")…
const CD_HAB_OK={kenh:['kenh','song'],song:['song','kenh'],ao:['ao','kenh'],hochua:['hochua'],hocau:['hocau'],suoi:['suoi','song'],rnm:['rnm','cuasong'],cuasong:['cuasong','rnm'],baicat:['baicat','ghenh'],ghenh:['ghenh','baicat'],dao:['dao'],xakhoi:['dao']};
const CD_W=['ngot','lo','man'];
const CD_LAYER={on:(()=>{try{return localStorage.getItem('connuoc_cdLayer')==='true'}catch(e){return false}})()};
const cdDT=t=>new Date(t).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
const cdD=t=>new Date(t).toLocaleDateString('vi-VN');
// tên hiển thị: tên loài như trong dữ liệu (viết hoa chữ đầu), trùng tên app thì dùng tên app
const cdSpName=i=>{const k=CD.sp[i][3],raw=(CD.sp[i][0]||'').trim();const nm=raw?raw[0].toUpperCase()+raw.slice(1).toLowerCase():'Cá';
  if(k&&FISH[k]&&FISH[k].n.toLowerCase().startsWith(nm.toLowerCase()))return FISH[k].n;return nm};

// ---- gộp ----
let cdBase=null;   // SPOTS gốc (để gộp lại khi có bản mới)
function cdMerge(D){
  if(cdBase){SPOTS.length=0;cdBase.forEach(s=>SPOTS.push([...s.slice(0,5),[...s[5]],...s.slice(6)]))}
  else cdBase=SPOTS.map(s=>[...s.slice(0,5),[...s[5]],...s.slice(6)]);
  const base=SPOTS.length,a=D.c;D.cs=[];let t=0;
  D.w.forEach(w=>{w[2]/=1e5;w[3]/=1e5;w.water=CD_W[w[4]];w.hab=CD_HABT[D.types[w[1]]]||'';w.sp=new Map();w.n=0;w.last=0;w.mc={}});
  for(let i=0;i<a.length;i+=6){t=i?t-a[i+2]:a[i+2];const c={lat:a[i]/1e4,lon:a[i+1]/1e4,time:(D.epoch+t*60)*1000,sp:a[i+3],cc:a[i+4],w:a[i+5]};
    const w=D.w[c.w];const f=D.sp[c.sp][2];c.water=w?w.water:f&1?'ngot':f&4?'man':'lo';c.hab=w?w.hab:'';c.vn=c.lat>=7&&c.lat<=24&&c.lon>=101&&c.lon<=118;
    if(w){w.n++;w.sp.set(c.sp,(w.sp.get(c.sp)||0)+1);if(!w.last)w.last=c.time;if(c.cc>=0)w.mc[c.cc]=(w.mc[c.cc]||0)+1}
    D.cs.push(c)}                                                   // mới nhất trước
  delete D.c;
  D.latest=D.cs.length?D.cs[0].time:0;D.wc=D.w.map(()=>[]);D.cs.forEach((c,i)=>{if(c.w>=0)D.wc[c.w].push(i)});
  D.spotOf=new Array(D.w.length);D.wOf={};
  D.w.forEach((w,i)=>{const keys=[...w.sp.entries()].sort((x,y)=>y[1]-x[1]).map(([s])=>D.sp[s][3]).filter((k,x,a)=>k&&FISH[k]&&a.indexOf(k)===x);
    let j=-1;for(let q=0;q<base;q++){const s=SPOTS[q];if(Math.abs(s[2]-w[2])<.004&&Math.abs(s[3]-w[3])<.004&&dist(s[2],s[3],w[2],w[3])<=.3){j=q;break}}
    if(j>=0){const s=SPOTS[j];keys.forEach(k=>{if(!s[5].includes(k))s[5].push(k)})}
    else{j=SPOTS.length;SPOTS.push([w[0],D.types[w[1]]||'Điểm câu',w[2],w[3],w.water,keys,
      w.n?`${w.n} lần câu được ghi, gần nhất ${cdD(w.last)}.`:'Chưa có lần câu nào được ghi.','',0,i])}
    D.spotOf[i]=j;(D.wOf[j]||(D.wOf[j]=[])).push(i)});
  CD=D;
}
// @engine-end
function cdActive(){return !!CD&&typeof mapFilter!=='undefined'&&mapFilter!=='occ'}
function cdRefreshUI(){if(S.tab==='map')renderMap();if(S.tab==='dash'&&S.loc){renderFishHere();renderSpotInfo()}}
// 1) bản lưu trên máy → có ngay khi mở app, trước lần vẽ đầu tiên
try{const t=localStorage.getItem(CD_LS);if(t)cdMerge(JSON.parse(t))}catch(e){CD=null}
// 2) hỏi CSDL có bản mới không; có thì mới tải khối dữ liệu
async function cdSync(){
  let at=null;
  try{if(typeof COMM!=='undefined'&&COMM.url&&COMM.key){const r=await fetch(COMM.url.replace(/\/$/,'')+'/rest/v1/app_data?key=eq.congdong&select=updated_at',{headers:{apikey:COMM.key},cache:'no-store'});
    if(r.ok){const j=await r.json();at=j[0]?j[0].updated_at:''}}}catch(e){}
  let mine=null;try{mine=localStorage.getItem(CD_LS_AT)}catch(e){}
  if(CD&&at!=null&&at===mine)return;                      // đã mới nhất
  if(CD&&at==null)return;                                 // mất mạng: giữ bản trên máy
  try{const r=await fetch('data/congdong.json',{cache:'no-cache'});if(!r.ok)return;const txt=await r.text();const D=JSON.parse(txt);if(D.v!==2)return;
    cdMerge(D);try{localStorage.setItem(CD_LS,txt);localStorage.setItem(CD_LS_AT,at||'')}catch(e){}
    cdRefreshUI()}catch(e){}
}
document.addEventListener('DOMContentLoaded',()=>{cdSync()});

// ---- bản đồ: điểm câu nhiều thì vẽ canvas cho nhanh ----
(function(){const f=renderMap;renderMap=function(){f();
  let hb=$('mapHabs');if(!hb&&$('mapFilter')){hb=document.createElement('div');hb.id='mapHabs';$('mapFilter').after(hb)}
  if(hb)hb.innerHTML='';
  // lớp "🐠 Pha bắt & điểm câu": chấm pha bắt + điểm câu nhập từ dữ liệu – mặc định tắt để thấy rõ sông, kênh (bộ lọc 🎣 Pha bắt hoặc chọn loại nơi câu thì luôn hiện)
  if(typeof map!=='undefined'&&map&&$('mapLayer')&&!$('mapCD')){const btn=$('mapLayer').cloneNode(false);btn.id='mapCD';btn.textContent='🐠 Pha bắt & điểm câu';$('mapLayer').after(btn);
    const st=()=>{btn.classList.toggle('on',CD_LAYER.on);btn.style.opacity=CD_LAYER.on?1:.55};st();
    btn.onclick=()=>{CD_LAYER.on=!CD_LAYER.on;store.set('cdLayer',CD_LAYER.on);st();renderMap()}}
  if(!CD||typeof map==='undefined'||!map||mapFilter==='occ')return;
  const b=document.querySelector('#mapFilter [data-mf="catch"]');if(b)b.textContent='🎣 Pha bắt';
  spotLayer.clearLayers();catchLayer.clearLayers();cdDraw(hb);
  document.querySelectorAll('#spotList [data-spot] .ph').forEach(ph=>{const s=SPOTS[+ph.closest('[data-spot]').dataset.spot];if(s&&s[9]==null&&typeof satThumb==='function')ph.innerHTML=satThumb(s[2],s[3],72,72,14)});
  const sl=$('spotList');if(sl&&sl.querySelector('.sat')&&!sl.querySelector('.satcredit')&&typeof SAT_CREDIT!=='undefined')sl.insertAdjacentHTML('beforeend',`<div class="hint satcredit">${SAT_CREDIT} – ảnh chụp từ trên cao của khu vực điểm câu.</div>`)}})();
function cdCanvas(){return typeof WTR!=='undefined'?(WTR.rd||(WTR.rd=L.canvas({padding:.3,tolerance:8}))):(cdCanvas.r||(cdCanvas.r=L.canvas({padding:.3,tolerance:8})))}
// đưa chấm pha bắt / điểm câu lên trên đường nước sau mỗi lần vẽ lại sông, kênh
function cdFront(){if(typeof spotLayer==='undefined'||!spotLayer)return;for(const g of [spotLayer,catchLayer])g.eachLayer(l=>{if(l.bringToFront&&l.options.renderer)l.bringToFront()})}
// thẻ nổi ngay trên chấm
function cdPop(e,html){L.DomEvent.stopPropagation(e);L.popup({maxWidth:270,minWidth:230,className:'cdpop',autoPanPaddingTopLeft:[10,175],autoPanPaddingBottomRight:[10,50]}).setLatLng(e.latlng).setContent(html).openOn(map)}
function cdPopCatch(i){const c=CD.cs[i],w=CD.w[c.w],k=CD.sp[c.sp][3];
  return`<div class="cdp">${k&&FISH[k]?fishArt(k,236):''}<b class="cdpt">${esc(cdSpName(c.sp))}</b><div class="cdpm"><i>${esc(CD.sp[c.sp][1]||'')}</i></div>
  <div class="cdpr">🕒 ${cdDT(c.time)}</div><div class="cdpr">🎣 ${c.cc>=0?esc(CD.cc[c.cc]):'Không ghi cách câu'}</div>
  <div class="cdpr">${WATERS[c.water].ic} ${w?esc(w[0]):WATERS[c.water].name}${c.hab?' · '+HABS[c.hab].n:''}</div>
  ${k&&FISH[k]?`<div class="cdpr" style="color:var(--mute)">🪝 Mồi hay dùng: ${esc(FISH[k].bait)}</div>`:''}
  <div class="row" style="margin-top:8px;gap:6px"><button class="btn sm" style="margin:0;flex:1" data-cdc="${i}">Chi tiết</button>${k&&FISH[k]?`<button class="btn ghost sm" style="margin:0;flex:1" data-fishinfo="${k}">Về loài này</button>`:''}</div></div>`}
function cdPopSpot(i){const s=SPOTS[i],ws=CD.wOf[i]||[];const ids=ws.flatMap(x=>CD.wc[x]).sort((a,b)=>CD.cs[b].time-CD.cs[a].time);
  const sp=new Map(),mc=new Map();ids.forEach(j=>{const c=CD.cs[j];const nm=cdSpName(c.sp);sp.set(nm,(sp.get(nm)||0)+1);if(c.cc>=0)mc.set(c.cc,(mc.get(c.cc)||0)+1)});
  const topS=[...sp].sort((a,b)=>b[1]-a[1]).slice(0,5),topM=[...mc].sort((a,b)=>b[1]-a[1]).slice(0,3);const k0=ids.length?CD.sp[CD.cs[ids[0]].sp][3]:s[5][0];
  return`<div class="cdp">${k0&&FISH[k0]?fishArt(k0,236):''}<b class="cdpt">${esc(s[0])}</b><div class="cdpm">${WATERS[s[4]].ic} ${esc(s[1])} · ${ids.length?`${ids.length} pha bắt, gần nhất ${cdD(CD.cs[ids[0]].time)}`:'chưa có pha bắt'}</div>
  ${topS.length?`<div class="cdpr">🐟 ${topS.map(([x,n])=>`${esc(x)} <small>(${n})</small>`).join(', ')}</div>`:''}
  ${topM.length?`<div class="cdpr">🎣 ${topM.map(([x,n])=>`${esc(CD.cc[x])} <small>(${n})</small>`).join(', ')}</div>`:''}
  ${ids.slice(0,3).map(j=>{const c=CD.cs[j];return`<div class="cdpr cdpl" data-cdc="${j}">• ${esc(cdSpName(c.sp))} · ${cdDT(c.time)}${c.cc>=0?' · '+esc(CD.cc[c.cc]):''}</div>`}).join('')}
  <div class="row" style="margin-top:8px"><button class="btn sm" style="margin:0;flex:1" data-spot="${i}">Xem điểm câu</button></div></div>`}
function cdSpotHab(i){const ws=CD.wOf[i];return ws?ws.map(w=>CD.w[w].hab).filter(Boolean):[]}
function cdSpotN(i){return(CD.wOf[i]||[]).reduce((n,w)=>n+CD.w[w].n,0)}
function cdDraw(hb){
  const mf=mapFilter,isW=!!WATERS[mf];
  if(hb)hb.innerHTML=isW?`<div class="subtabs" style="margin-top:6px">${Object.entries(HABS).filter(([,v])=>v.w===mf).map(([h,v])=>`<button data-mh="${h}" class="${mapHab===h?'on':''}">${v.ic} ${v.n}</button>`).join('')}</div>`:'';
  const hk=mapHab?CD_HAB_OK[mapHab]||[mapHab]:null;
  const list=mf==='catch'?[]:SPOTS.map((s,i)=>[s,i]).filter(([s,i])=>(mf==='all'||(mf==='mine'?S.fish.some(x=>s[5].includes(x)):s[4]===mf))&&(!hk||cdSpotHab(i).some(h=>hk.includes(h))));
  const showC=mf==='all'||mf==='catch'||isW;
  const cc=showC?CD.cs.map((c,i)=>[c,i]).filter(([c])=>(!isW||c.water===mf)&&(!hk||hk.includes(c.hab))):[];
  // chung 1 canvas với sông/kênh (WTR.rd) để chấm nằm trên đường nước và bấm được (canvas trên cùng nhận hết cú chạm)
  const rend=cdCanvas();
  if(CD_LAYER.on||mf==='catch')cc.forEach(([c,i])=>L.circleMarker([c.lat,c.lon],{renderer:rend,radius:3.5,weight:0,fillColor:'#FF8A65',fillOpacity:.85}).on('click',e=>cdPop(e,cdPopCatch(i))).addTo(catchLayer));
  const showW=CD_LAYER.on||!!mapHab;
  list.forEach(([s,i])=>{if(s[9]==null){const ic=L.divIcon({className:'',html:`<div class="pin" style="background:${WATERS[s[4]].col}"><i>${s[8]?'🛡':''}</i></div>`,iconSize:[26,26],iconAnchor:[13,26]});L.marker([s[2],s[3]],{icon:ic}).on('click',()=>openSpot(i)).addTo(spotLayer);return}
    if(!showW)return;const n=cdSpotN(i);L.circleMarker([s[2],s[3]],{renderer:rend,radius:n>=50?7:n>=10?5.5:4.5,color:'#0A1020',weight:1,fillColor:WATERS[s[4]].col,fillOpacity:n?.95:.5}).on('click',e=>cdPop(e,cdPopSpot(i))).addTo(spotLayer)});
  if(S.loc){if(meMarker)meMarker.remove();meMarker=L.marker([S.loc.lat,S.loc.lon],{icon:L.divIcon({className:'',html:'<div class="mepin"></div>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(map)}
  const ref=S.loc||{lat:14.5,lon:107.5};
  const head=`<div class="hint" style="margin:8px 0">${mf==='catch'?'':list.length.toLocaleString('vi-VN')+' điểm câu · '}${cc.length.toLocaleString('vi-VN')} pha bắt${mapHab?' · '+HABS[mapHab].n+(hk.length>1?' (gồm cả: '+hk.filter(h=>h!==mapHab).map(h=>HABS[h].n.toLowerCase()).join(', ')+')':''):''} · pha bắt mới nhất <b>${cdDT(CD.latest)}</b>.</div>`;
  let body;
  if(mf==='catch')body=cdCatchRows(cc.slice(0,60).map(([,i])=>i));
  else body=list.map(([s,i])=>[s,i,dist(ref.lat,ref.lon,s[2],s[3])]).sort((a,b)=>a[2]-b[2]).slice(0,60).map(([s,i,d])=>{const n=cdSpotN(i),last=Math.max(0,...(CD.wOf[i]||[]).map(w=>CD.w[w].last));
    return`<div class="item" data-spot="${i}"><div class="ph">${s[9]==null||s[5][0]?fishArt(s[5][0],70):`<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:26px">${WATERS[s[4]].ic}</div>`}</div><div style="min-width:0"><b>${esc(s[0])}</b><small>${WATERS[s[4]].ic} ${esc(s[1])}${S.loc?` · cách ${d<10?d.toFixed(1):Math.round(d)} km`:''}${n?` · ${n} lần câu, gần nhất ${cdD(last)}`:''}</small><div class="meta">${s[5].slice(0,4).map(x=>`<span>${FISH[x].n}</span>`).join('')}${s[8]?'<span style="color:#ffb4aa">Khu bảo tồn</span>':''}</div></div></div>`}).join('');
  $('spotList').innerHTML=head+body;
}

// ---- chi tiết ----
const cdArt=k=>k&&FISH[k]?fishArt(k,70):'<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:26px">🐟</div>';
function cdCatchRows(ids){return ids.length?`<div class="list">${ids.map(i=>{const c=CD.cs[i],w=CD.w[c.w];return`<div class="item" data-cdc="${i}"><div class="ph">${cdArt(CD.sp[c.sp][3])}</div><div style="min-width:0"><b>${esc(cdSpName(c.sp))}</b><small>${cdDT(c.time)}${w?' · '+esc(w[0]):''}</small><div class="meta">${c.cc>=0?`<span>🎣 ${esc(CD.cc[c.cc])}</span>`:''}<span>${WATERS[c.water].ic} ${WATERS[c.water].name}</span></div></div></div>`}).join('')}</div>`:'<div class="hint">Không có pha bắt nào.</div>'}
function openCDC(i){const c=CD.cs[i],w=CD.w[c.w],k=CD.sp[c.sp][3];
  $('detTitle').textContent=cdSpName(c.sp);
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px"><i>${esc(CD.sp[c.sp][1])}</i></div>
  <div class="kv" style="margin-top:10px"><div><small>Thời điểm</small><b style="font-size:15px">${cdDT(c.time)}</b></div><div><small>Cách câu</small><b style="font-size:15px">${c.cc>=0?esc(CD.cc[c.cc]):'Không ghi'}</b></div></div>
  <div class="tip">${WATERS[c.water].ic} ${WATERS[c.water].name}${c.hab?' · '+HABS[c.hab].n:''} · ${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}</div>
  ${c.vn?'':'<div class="tip warn">Toạ độ nằm ngoài Việt Nam – có thể ghi sai vị trí.</div>'}
  ${w?`<button class="btn ghost" data-spot="${CD.spotOf[c.w]}">📍 Điểm câu: ${esc(w[0])}</button>`:''}
  ${k&&FISH[k]?`<button class="btn ghost" data-fishinfo="${k}">ℹ Thông tin loài</button>`:''}
  <button class="btn" data-cdcf="${i}">📈 Xem dự báo tại đây</button>`;
  $('detSheet').classList.remove('hidden');
}
function cdSpotExtra(i){const ws=CD.wOf[i];if(!ws)return'';const per=new Map();let n=0,last=0;const mc={};
  ws.forEach(x=>{const w=CD.w[x];n+=w.n;last=Math.max(last,w.last);w.sp.forEach((v,s)=>per.set(s,(per.get(s)||0)+v));for(const m in w.mc)mc[m]=(mc[m]||0)+w.mc[m]});
  if(!n)return'';const ids=ws.flatMap(x=>CD.wc[x]).sort((a,b)=>CD.cs[b].time-CD.cs[a].time).slice(0,8);const top=Object.entries(mc).sort((a,b)=>b[1]-a[1])[0];
  return`<div id="cdSpot"><div class="kv" style="margin-top:10px"><div><small>Lần câu ghi nhận</small><b>${n}</b></div><div><small>Số loài</small><b>${per.size}</b></div><div><small>Gần nhất</small><b>${cdD(last)}</b></div></div>
  ${top?`<div class="tip">🎣 Cách câu hay dùng: <b>${esc(CD.cc[top[0]])}</b></div>`:''}
  <h4 style="margin-top:14px">Loài đã câu được</h4><div class="chips" style="margin-top:6px">${[...per.entries()].sort((a,b)=>b[1]-a[1]).map(([s,v])=>{const k=CD.sp[s][3];return`<button class="chip sm"${k&&FISH[k]?` data-fishinfo="${k}"`:''}>${esc(cdSpName(s))} <b style="margin-left:4px">×${v}</b></button>`}).join('')}</div>
  <h4 style="margin-top:14px">Pha bắt mới nhất tại đây</h4>${cdCatchRows(ids)}</div>`}
(function(){const f=openSpot;openSpot=function(i){const s=SPOTS[i];
  if(!CD||!s||s[9]==null){f(i);if(CD&&CD.wOf[i]&&!$('cdSpot')){const x=cdSpotExtra(i);if(x){const fc=$('detBody').querySelector('[data-fc]');if(fc)fc.insertAdjacentHTML('beforebegin',x);else $('detBody').insertAdjacentHTML('beforeend',x)}}return}
  $('detTitle').textContent=s[0];
  $('detBody').innerHTML=`<div class="hint" style="margin-top:4px">${WATERS[s[4]].ic} ${WATERS[s[4]].name} · ${esc(s[1])} · ${s[2].toFixed(4)}, ${s[3].toFixed(4)}</div>
  ${cdSpotExtra(i)||'<div class="hint">Chưa có lần câu nào được ghi.</div>'}
  <div class="hint">Số liệu do người câu tự ghi, chỉ để tham khảo.</div>
  <button class="btn" data-fc="${i}">📈 Xem dự báo tại đây</button>
  <div class="row" style="margin-top:10px"><a class="btn ghost" style="margin:0;text-align:center;text-decoration:none" href="https://www.google.com/maps/dir/?api=1&destination=${s[2]},${s[3]}" target="_blank" rel="noopener">🧭 Chỉ đường</a>${s[5].length?``:''}</div>`;
  $('detSheet').classList.remove('hidden')}})();
// lọc nước đổi → bỏ lọc nơi câu (chạy trước bộ xử lý chung của app)
document.addEventListener('click',e=>{if(e.target.closest('[data-mf]'))mapHab=null},true);
document.addEventListener('click',async e=>{if(!CD)return;let x;const q=s=>e.target.closest(s);
  if(x=q('[data-cdc]')){openCDC(+x.dataset.cdc);return}
  if(x=q('[data-mh]')){mapHab=mapHab===x.dataset.mh?null:x.dataset.mh;renderMap();return}
  if(x=q('[data-cdcf]')){const c=CD.cs[+x.dataset.cdcf];$('detSheet').classList.add('hidden');if(!S.water)S.water=c.water;await setLoc({lat:c.lat,lon:c.lon,name:cdSpName(c.sp)+' · '+cdD(c.time),src:'Pha bắt'})}});

// ---- bằng chứng loài từ pha bắt (có ngày giờ) cho "Ở đây có cá gì?", vùng nước, điểm câu ----
// Chọn pha bắt: trong R km quanh điểm + (nếu có tên sông/kênh/hồ) pha bắt ở điểm câu cùng tên trong CD_SAME_KM km
// (điểm câu ghi "Sông Đáy - Cầu Gián Khẩu" → thuộc "Sông Đáy"). Trả về chỉ số pha bắt, mới nhất trước.
const CD_SAME_KM=30;
const cdFold=s=>(s||'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const cdBaseName=s=>cdFold((s||'').split(/\s+[–—-]\s+|[,(]/)[0]);
function cdPick(lat,lon,R,name){if(!CD||!CD.cs)return[];const nm=cdBaseName(name);const useN=nm.length>=6&&/^(sông|kênh|kinh|rạch|hồ|suối|đầm|phá|mương)\s/.test(nm);
  const RR=useN?Math.max(R,CD_SAME_KM):R,d=RR/111,dl=d/Math.max(.2,Math.cos(lat*Math.PI/180));
  if(useN&&!CD.wn)CD.wn=CD.w.map(w=>cdBaseName(w[0]));
  const out=[];for(let i=0;i<CD.cs.length;i++){const c=CD.cs[i];if(!c.vn||Math.abs(c.lat-lat)>d||Math.abs(c.lon-lon)>dl)continue;const km=dist(lat,lon,c.lat,c.lon);
    if(km<=R||(useN&&c.w>=0&&CD.wn[c.w]===nm&&km<=RR))out.push(i)}
  return out}
// Đếm pha bắt theo loài: tổng, số pha ≤ 6 tháng, lần gần nhất.
function cdNear(lat,lon,R,name){const o={};
  for(const i of cdPick(lat,lon,R,name)){const c=CD.cs[i];const k=CD.sp[c.sp][3];if(!k||!FISH[k])continue;
    const e=o[k]||(o[k]={n:0,nf:0,last:0});e.n++;if(isFresh(c.time))e.nf++;if(c.time>e.last)e.last=c.time}
  return o}
// Pha bắt ≤ 6 tháng: điểm cao, tính là dữ liệu mới → loài lên đầu danh sách. Pha bắt cũ hơn: điểm thấp, ghi năm.
function cdEvidence(add,lat,lon,R,pond,name){const m=pond?.5:1;const nm=(name||'').split(/\s+[–—-]\s+/)[0];
  const where=cdPick(lat,lon,R,name).some(i=>dist(lat,lon,CD.cs[i].lat,CD.cs[i].lon)>R)?`trong ${R} km & dọc ${nm} (≤ ${CD_SAME_KM} km)`:`trong ${R} km`;
  for(const [k,e] of Object.entries(cdNear(lat,lon,R,name))){
    if(e.nf)add(k,m*(e.nf>=5?85:e.nf>=3?70:e.nf===2?55:40),`🐠 ${e.nf} pha bắt ${where} (6 tháng, gần nhất ${fmtD(e.last)})`,0,e.last);
    else add(k,m*(e.n>=3?30:20),`🐠 ${e.n} pha bắt ${where} (gần nhất ${fmtD(e.last)})`,0,0,new Date(e.last).getFullYear())}}
// Bảng vùng nước: danh sách pha bắt quanh đây / dọc cùng sông, kênh
(function(){const f=openWaterAt;openWaterAt=async function(lat,lon,hab,name,kind){await f(lat,lon,hab,name,kind);const body=$('detBody');if(!body||!CD)return;
  const R=hab==='song'||hab==='kenh'||hab==='rnm'?4:hab==='hochua'?5:2;const ids=cdPick(lat,lon,R,name);if(!ids.length||$('cdWater'))return;
  const nf=ids.filter(i=>isFresh(CD.cs[i].time)).length,far=ids.filter(i=>dist(lat,lon,CD.cs[i].lat,CD.cs[i].lon)>R).length,nm=(name||'').split(/\s+[–—-]\s+/)[0];
  const box=document.createElement('div');box.id='cdWater';box.style.marginTop='12px';
  box.innerHTML=`<h4>🐠 Pha bắt ${far?`quanh đây & dọc ${esc(nm)}`:'quanh đây'} (${ids.length})</h4><div class="hint" style="margin-top:2px">${ids.length-far} pha trong ${R} km${far?` · ${far} pha ở điểm câu cùng tên trong ${CD_SAME_KM} km`:''} · ${nf} pha trong 6 tháng qua</div>${cdCatchRows(ids.slice(0,10))}`;
  const anchor=body.querySelector('.freshsum + .list')||body.querySelector('.freshsum');if(anchor)anchor.after(box);else body.appendChild(box)}})();
// Loài "tổng hợp, không ghi ngày" của một điểm câu: bỏ phần loài gộp từ pha bắt (đã tính riêng, có ngày)
function cdOwnSp(s){if(s[9]!=null)return[];if(!cdBase)return s[5];const i=SPOTS.indexOf(s);return i>=0&&cdBase[i]?cdBase[i][5]:s[5]}

// ---- popup: bấm nút trong thẻ thì đóng thẻ ----
document.addEventListener('click',e=>{if(e.target.closest('.cdpop [data-cdc],.cdpop [data-spot],.cdpop [data-fishinfo]')&&typeof map!=='undefined'&&map)map.closePopup()});

// ---- ⓘ Chú thích bản đồ: ký hiệu theo các lớp đang bật ----
function legendHTML(){const on=(x,t)=>x?'':' <span class="lgoff">(lớp đang tắt)</span>';
  const cdOn=CD_LAYER.on||mapFilter==='catch'||!!mapHab,wtr=typeof WTR==='undefined'||WTR.on,occ=typeof OCC!=='undefined'&&OCC.on,wq=typeof WQ==='undefined'||WQ.on;
  const flow=typeof FLOW!=='undefined'&&FLOW.layer&&FLOW.layer.getLayers().length>0;
  const row=(sym,txt)=>`<div class="lgr"><span class="lgs">${sym}</span><span>${txt}</span></div>`;
  return`<div class="lgh">Chú thích</div>
  ${row('<i class="lgline" style="background:#5fb3ff"></i>','Sông, kênh, rạch, hồ, ao – chạm để xem có cá gì, bấm giữ để xem dòng chảy'+on(wtr))}
  ${row('<i class="lgdot" style="background:#FF8A65;width:8px;height:8px"></i>','Pha bắt – chạm để xem loài, giờ câu, cách câu'+on(cdOn))}
  ${row(`<i class="lgdot" style="background:${WATERS.ngot.col}"></i><i class="lgdot" style="background:${WATERS.lo.col}"></i><i class="lgdot" style="background:${WATERS.man.col}"></i>`,'Điểm câu (ngọt · lợ · mặn), chấm to = nhiều lần câu, mờ = chưa có lần câu – chạm để xem loài, cách câu'+on(cdOn))}
  ${row(`<i class="lgpin" style="background:${WATERS.ngot.col}"></i>`,'Điểm câu nổi bật của app (màu theo loại nước, 🛡 = khu bảo tồn)')}
  ${row('<i class="lgdot" style="background:#4FE3C1;box-shadow:0 0 0 3px #4FE3C144"></i>','Vị trí của bạn')}
  ${row('⚠️','Tin ô nhiễm, cá chết có toạ độ'+on(wq))}
  ${row('<i class="salpin" style="display:inline-grid;min-width:22px;height:14px;font-size:9px;background:#FFC36B">2,5</i>','Trạm đo mặn (g/l)'+on(wq))}
  ${row('<i class="occpin" style="display:inline-grid;width:16px;height:16px;font-size:9px">3</i>','Ghi nhận cá iNaturalist/GBIF (số loài), xanh = có ghi nhận ≤ 6 tháng'+on(occ))}
  ${row('<i class="lgline" style="background:#FF8A65;opacity:.6"></i>','Thượng nguồn đã lần (~5 km ngược dòng)'+(flow?'':' <span class="lgoff">(bấm giữ vào sông để hiện)</span>'))}
  ${row('<i class="lgline lgdash" style="color:#4FE3C1"></i>','Hạ nguồn (~3 km xuôi dòng)')}
  ${row('<i class="lgline" style="background:#E5534B;height:5px"></i>','Đường nước từ nguồn ô nhiễm nặng tới chỗ bạn (vàng = nhẹ hơn), mũi tên = hướng chảy')}
  ${row('<i class="youpin" style="display:inline-block;width:12px;height:12px;box-shadow:0 0 0 2px #0A1020"></i>','Chỗ bạn vừa bấm giữ')}`}
(function(){const f=renderMap;renderMap=function(){f();if(typeof map==='undefined'||!map||!$('mapLayers')||$('mapLegend'))return;
  const b=document.createElement('button');b.id='mapLegend';b.textContent='ⓘ Chú thích';$('mapLayers').after(b);
  const p=document.createElement('div');p.id='legendPanel';p.className='lgpanel hidden';$('mapBox').appendChild(p);L.DomEvent.disableClickPropagation(p);L.DomEvent.disableScrollPropagation(p);
  b.onclick=e=>{e.stopPropagation();const o=p.classList.toggle('hidden');if(!o)p.innerHTML=legendHTML()+'<button class="btn ghost sm" style="margin-top:8px" data-lgclose>Đóng</button>'};
  p.addEventListener('click',e=>{if(e.target.closest('[data-lgclose]'))p.classList.add('hidden')})}})();


//@@MODULE ios-engine
// ================= API CHO APP iOS NATIVE (JavaScriptCore) =================
// build.py ghép file này SAU headless.js + toàn bộ mô-đun web → ios-native/ConNuoc/Resources/engine.js.
// Mọi logic (dự báo, KTTV, "ở đây có cá gì", vùng nước, ô nhiễm, dòng chảy, cộng đồng…) là mã web chạy nguyên;
// file này chỉ gom kết quả thành JSON cho Swift vẽ bằng SwiftUI. Hàm async trả Promise<chuỗi JSON>.
var CN=(function(){
  const J=x=>JSON.stringify(x===undefined?null:x);
  const txt=h=>String(h==null?'':h).replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/[ \t]+/g,' ').trim();
  const nowT=()=>Date.now();
  const notify=k=>{try{__nativeNotify(k)}catch(e){}};
  function resetCaches(){for(const c of [condCache,dayCache,serCache,rateCache,astroCache,...(typeof coefCache!=='undefined'?[coefCache]:[])])for(const k in c)delete c[k]}

  // Vẽ giao diện web → chỉ báo cho Swift "dữ liệu đã đổi"
  renderFishHere=()=>notify('here');
  renderDash=()=>notify('dash');
  renderTide=()=>notify('dash');
  renderMap=()=>notify('map');

  var _g=renderGuide;globalThis._renderGuideWeb=()=>_g();renderSetup=()=>{};renderGuide=()=>{};toast=t=>notify('toast:'+t);loading=()=>{};

  // lõi "có nên ăn" dùng chung cho bảng vùng nước & chế độ bản đồ: tra tin (CSDL) và lần dòng chảy song song → nguy cơ → kết luận; ghi cache theo ô ~100 m
  const EAT_TTL=3*DAY,eatKey=(lat,lon,hab)=>'eat2_'+lat.toFixed(3)+'_'+lon.toFixed(3)+'_'+hab;
  async function eatCore(lat,lon,hab,name,kind,onWater=true){await loadWQ();
    let F=null;await Promise.all([polFetch(lat,lon,name).catch(()=>null),flowQuick(lat,lon,onWater).then(x=>{F=x}).catch(()=>{})]);const FM=!!(F&&F.fa);const pol=FM?flowNews(F,lat,lon,name):polFor(lat,lon,name);
    let risk=null;try{risk=FM?flowRisk(F):await wqRisk(lat,lon)}catch(e){}
    const eat=eatAssess(hab,kind,name,pol,risk);if(risk&&onWater)try{store.set(eatKey(lat,lon,hab),{lv:eat.lv,risk:risk?risk.lvl[0]:null,at:Date.now()})}catch(e){}
    return{F,FM,pol,risk,eat}}
  // câu biển: chờ tải hướng bờ (OSM) tối đa 10 s để dự báo trả về đã tính gió vào/ra bờ (máy chủ: cache Overpass dùng chung)
  const coastWait=()=>typeof coastFetch!=='function'?Promise.resolve():Promise.race([coastFetch().catch(()=>{}),new Promise(r=>setTimeout(r,10000))]);
  function status(){return{online:!!S.online,cachedAt:S.cachedAt||0,lastUpd:S.lastUpd||0,coastal:S.coastal===undefined?null:!!S.coastal,fetchOk:!!S.fetchOk}}
  function biteInfo(k){const t=BITE_TYPES[BITE[k]];if(!t)return null;
    return{name:t.n,icon:t.ic,desc:t.d,note:BITE_NOTE[k]||null,signals:biteSignals(k).filter(([m])=>METHODS[m]).map(([m,s])=>({method:METHODS[m].n,text:s}))}}
  function weatherAt(t){if(!S.online||!S.wx)return null;const g=k=>at(series(S.wx,k),t);const code=nearestV(series(S.wx,'weather_code'),t);const w=wmo(code);
    return{temp:g('temperature_2m'),feels:g('apparent_temperature'),hum:g('relative_humidity_2m'),rain:g('precipitation')||0,rainProb:g('precipitation_probability'),
      wind:g('wind_speed_10m')||0,gust:g('wind_gusts_10m')||0,windDir:g('wind_direction_10m'),cloud:g('cloud_cover'),pressure:g('pressure_msl'),code,desc:w[0],icon:w[1],
      waterTemp:waterTemp(t),wave:S.mar?at(series(S.mar,'wave_height'),t):null}}
  const evRow=([k,e])=>{const [cl,cc]=CONF(e);return{key:k,name:FISH[k].n,conf:cl,color:cc,tags:[...new Set(e.t)].slice(0,4),fresh:!!e.fresh,last:e.last||0,oldY:e.oldY||0,sources:e.n||1}};
  function kttvInfo(d0){const D=KTTV.data;if(!D||!S.loc||!tideShow())return null;const n=kttvNear(S.loc.lat,S.loc.lon);if(!n||n.d>KTTV_FAR)return null;
    const ev=kttvEvents(n.s);const issued=D.issued?Date.parse(D.issued):null;const day=a=>ev.filter(e=>e.t>=a&&e.t<a+DAY).map(e=>({t:e.t,high:e.hi,h:e.h/100,edge:e.edge}));
    const c=S.tideCal;
    return{station:n.s.name,km:n.d,far:n.d>KTTV_NEAR,issued,stale:!!(issued&&nowT()-issued>2*DAY),url:D.url||'',today:day(d0),
      next:[1,2,3].map(i=>({t:d0+i*DAY,events:day(d0+i*DAY)})).filter(x=>x.events.length),
      calib:c?{ok:!!c.ok,min:c.med||0,n:c.n,sd:c.sd==null?null:c.sd,station:c.st}:null}}
  function depthInfo(t){const r=getDepthRec();if(!r)return null;const D=depthAt(t);const R=D?layerRanges(D):null;
    return{d:r.d,at:r.at,now:D,tideAdjusted:hasTide()&&r.h0!=null,ranges:R}}

  // ---- chạy 1 hàm vẽ của web và lấy HTML nó ghi vào các phần tử theo id (để nội dung giống hệt web) ----
  function capture(fn){const out={};const rec=()=>{const o={innerHTML:'',textContent:'',value:''};return new Proxy(o,{get(t,k){if(k in t)return t[k];if(k==='insertAdjacentHTML')return(p,h)=>{t.innerHTML+=h};return INERT},set(t,k,v){t[k]=v;return true}})};
    const doc=new Proxy({getElementById:id=>out[id]||(out[id]=rec())},{get(t,k){return k in t?t[k]:INERT}});
    const old=document;document=doc;try{fn()}catch(e){__nativeLog('capture: '+e)}finally{document=old}
    const r={};for(const k in out)r[k]=out[k].innerHTML||out[k].textContent;return r}
  // thẻ "card guide" của web → [{title, items:[{k,v}]}]
  function cards(html){return String(html).split(/<div class="card guide"[^>]*>/).slice(1).map(c=>{const t=(c.match(/<h4[^>]*>([\s\S]*?)<\/h4>/)||[])[1]||'';
    const items=[...c.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(m=>{const km=m[1].match(/^\s*<span class="k">([\s\S]*?):?<\/span>\s*([\s\S]*)$/);return km?{k:txt(km[1]).replace(/:$/,''),v:txt(km[2])}:{k:null,v:txt(m[1])}});
    return{title:txt(t.replace(/<span class="info"[\s\S]*?<\/span>/,'')),items}})}
  const tipList=html=>[...String(html).matchAll(/<div class="tip[^"]*"[^>]*>([\s\S]*?)<\/div>/g)].map(m=>txt(m[1]));
  const compassVi=d=>d==null?'':['Bắc','Đông Bắc','Đông','Đông Nam','Nam','Tây Nam','Tây','Tây Bắc'][Math.round(d/45)%8];

  // ---- dòng chảy: rút gọn đường đi cho bản đồ ----
  const simp=(pts,max=400)=>{if(!pts||pts.length<=max)return pts||[];const st=pts.length/max;return Array.from({length:max},(_,i)=>pts[Math.floor(i*st)]).concat([pts[pts.length-1]])};

  return{
    // ================= dữ liệu tĩnh =================
    catalog(){return J({
      waters:Object.entries(WATERS).map(([k,w])=>({key:k,name:w.name,desc:w.desc,icon:w.ic,color:w.col})),
      methods:Object.entries(METHODS).map(([k,m])=>({key:k,name:m.n,waters:m.w,gear:m.gear,how:m.how})),
      fish:Object.entries(FISH).map(([k,f])=>({key:k,name:f.n,waters:f.w,methods:f.m,bait:f.bait,tempMin:f.temp[0],tempMax:f.temp[1],time:f.t,where:f.where,season:f.season,size:f.size,tide:f.tide||null})),
      habs:Object.entries(HABS).map(([k,h])=>({key:k,name:h.n,icon:h.ic,water:h.w,desc:h.d||null}))})},
    // điểm câu cộng đồng (app_data.congdong, v2) → gộp vào SPOTS như web (catchdata.js)
    spots(){const n=i=>CD&&CD.wOf[i]?CD.wOf[i].reduce((a,w)=>a+CD.w[w].n,0):0;const last=i=>CD&&CD.wOf[i]?Math.max(0,...CD.wOf[i].map(w=>CD.w[w].last)):0;
      return J(SPOTS.map((s,i)=>({id:i,name:s[0],kind:s[1],lat:s[2],lon:s[3],water:s[4],fish:s[5].filter(k=>FISH[k]),note:s[6]||'',season:s[7]||'',protected:!!s[8],community:s[9]!=null,catches:n(i),last:last(i)})))},
    spotCatches(i){if(!CD||!CD.wOf[i])return'[]';const ids=CD.wOf[i].flatMap(x=>CD.wc[x]).sort((a,b)=>CD.cs[b].time-CD.cs[a].time).slice(0,20);
      return J(ids.map(j=>{const c=CD.cs[j];return{name:cdSpName(c.sp),sci:CD.sp[c.sp][1]||'',fish:CD.sp[c.sp][3]||null,t:c.time,method:c.cc>=0?CD.cc[c.cc]:null}}))},
    fishDetail(k){const F=FISH[k],B=BEHAV[k];if(!F)return'null';
      const t={dd:'Bình minh & hoàng hôn',night:'Ban đêm',day:'Ban ngày',all:'Cả ngày đêm'}[F.t];const sc=SCI[k];
      return J({key:k,name:F.n,sci:sc?sc[0]:null,waters:F.w.map(w=>WATERS[w].name),size:F.size,time:t,tempMin:F.temp[0],tempMax:F.temp[1],bait:F.bait,where:F.where,season:F.season,tide:F.tide||null,
        feed:B&&B.feed,diet:B&&B.diet,predator:!!(B&&B.prey),
        layers:B?B.d.map((d,i)=>({icon:LAYIC[i],name:LAYER[i],range:d,usual:i===B.L})):[],
        methods:F.m.filter(m=>METHODS[m]).map(m=>({key:m,name:METHODS[m].n,how:METHODS[m].how,gear:METHODS[m].gear})),
        bite:biteInfo(k),links:txt(typeof sciLinks==='function'?sciLinks(k):''),
        spots:SPOTS.map((s,i)=>[s,i]).filter(([s])=>s[5].includes(k)&&s[9]==null).slice(0,40).map(([s,i])=>({id:i,name:s[0]}))})},
    // ảnh loài (iNaturalist / Wikimedia Commons, có ghi công tác giả)
    async photo(k){try{const v=await loadPhoto(k);return J(v?{url:v.thumb,artist:txt(v.artist),license:v.license,source:v.src,page:v.page||null}:null)}catch(e){return'null'}},

    // ================= trạng thái & dữ liệu thời tiết =================
    // st: {water, fish:[], methods:[], manual:{…}}
    setState(st){st=typeof st==='string'?JSON.parse(st):st;
      S.ui=+st.ui||0;   // ui ≥ 2: app có thẻ Câu lure bờ biển riêng (shoreCard) – không chèn vào các ô cũ
      if(st.water)S.water=st.water;if(st.fish)S.fish=st.fish.filter(k=>FISH[k]);if(st.methods)S.methods=st.methods;if(st.manual)Object.assign(S.manual,st.manual);
      saveSel();for(const k in dayCache)delete dayCache[k];return'ok'},
    // đổi vị trí: tải thời tiết/biển (+ KTTV, dời đường triều), rồi chạy ngầm mọi nguồn "ở đây có cá gì"
    async setPlace(loc){loc=typeof loc==='string'?JSON.parse(loc):loc;
      S.loc=loc;store.set('loc',loc);S.wx=null;S.mar=null;S.cachedAt=0;S.coastal=undefined;S.online=false;S.day=0;S.hour=null;
      await fetchData();await coastWait();S.gbif=null;try{fetchGBIF()}catch(e){}return J(status())},
    async refresh(){if(!S.loc)return J(status());await fetchData();await coastWait();return J(status())},
    // nạp ngầm các bộ dữ liệu dùng chung (KTTV, nguồn bổ sung, ảnh chụp ≤ 6 tháng)
    async boot(){const loc=store.get('loc');if(loc)S.loc=loc;
      await Promise.allSettled([loadKTTV(),loadXSrc(),loadFreshSnap(),loadCalib()]);return'ok'},
    // mở app: dựng dự báo NGAY từ dữ liệu đã lưu trên máy (thời tiết ≤ 7 ngày cùng chỗ, KTTV), rồi mới tải mạng
    warm(loc){loc=typeof loc==='string'?JSON.parse(loc):loc;if(!loc)return J(status());S.loc=loc;store.set('loc',loc);S.wx=null;S.mar=null;S.cachedAt=0;S.coastal=undefined;S.online=false;S.lastUpd=0;S.day=0;S.hour=null;
      const c=store.get('wxcache');if(c&&c.wx&&Date.now()-c.at<7*DAY&&Math.abs(c.lat-loc.lat)<.027&&Math.abs(c.lon-loc.lon)<.03){S.wx=c.wx;S.mar=c.mar;S.coastal=c.coastal;S.cachedAt=c.at;S.online=true;S.lastUpd=c.at}
      if(!KTTV.data){const k=store.get('kttv');if(k&&Array.isArray(k.stations)){KTTV.data=k;KTTV.at=0}}
      resetCaches();return J(status())},
    // tải sẵn các bộ dữ liệu lớn lúc rảnh để bấm vùng nước / bật lớp là có ngay
    async prefetch(){await Promise.allSettled([loadOcc(),loadWF(),loadWQ(),wqAppData('ps_meta'),loadXSrc(),loadFreshSnap()]);return'ok'},
    hereLoad(){if(!S.loc)return'no';S.gbif=null;try{fetchGBIF()}catch(e){}return'ok'},

    // ================= dự báo 1 ngày =================
    forecast(day,hour){if(!S.loc)return'null';day=+day||0;
      if(typeof coastFetch==='function'&&S.water!=='ngot'){const b=S.coast;coastFetch();if(S.coast!==b)resetCaches()}const now=nowT(),d00=dayStart(now),d0=d00+day*DAY;S.day=day;
      const days=[];for(let i=0;i<7;i++){const dd=d00+i*DAY;const v=dayEval(dd).map(x=>x.p).sort((a,b)=>b-a);const avg=Math.round(v.slice(0,4).reduce((a,b)=>a+b,0)/4);
        let icon=moonIc(astro(dd).ill.phase),sub=lunarDay(new Date(dd))+' âm';const D=S.online&&S.wx&&S.wx.daily;
        if(D){const j=D.time.findIndex(x=>Math.abs(x*1000-dd)<14*H);if(j>=0){icon=wmo(D.weather_code[j])[1];sub=`${Math.round(D.temperature_2m_min[j])}–${Math.round(D.temperature_2m_max[j])}°`}}
        days.push({index:i,t:dd,label:i?WD[new Date(dd).getDay()]:'Nay',date:fmtDate(dd),p:avg,color:label(avg)[1],icon,sub})}
      const hrs=dayEval(d0),vals=hrs.map(x=>x.p);const isToday=day===0;let heroT=now;
      if(!isToday){const bi=vals.indexOf(Math.max(...vals));heroT=d0+bi*H+30*MIN}
      const he=isToday?hourEval(now):hrs[new Date(heroT).getHours()];const [lb,col]=label(he.p);
      const wins=bestWindows(vals,d0,isToday?now:d0);
      const selT=hour!=null&&hour>=0?d0+hour*H+30*MIN:(isToday?now:heroT);
      const species=evalList().map(k=>{const li=speciesLayerAt(k,selT),e=li.e;const [l,c]=label(e.p);
        return{key:k,name:FISH[k].n,p:e.p,label:l,color:c,layer:{icon:LAYIC[e.layer.i],name:e.layer.name,range:txt(li.range),why:e.layer.why},
          setting:li.set?txt(li.set.txt):null,
          reasons:e.R.slice().sort((a,b)=>Math.abs(b[0])-Math.abs(a[0])).slice(0,6).map(r=>({v:r[0],text:r[1]})),bait:FISH[k].bait,
          bite:(()=>{const t=BITE_TYPES[BITE[k]];return t?t.ic+' '+t.n:null})(),
          best:(()=>{const v=[];for(let h=0;h<24;h++)v.push(evalFish(k,d0+h*H+30*MIN).p);const w=bestWindows(v,d0,isToday?now:d0)[0];return w?{b:w.b,e:w.e,avg:w.avg}:null})()}}).sort((a,b)=>b.p-a.p);
      const a=astro(d0);
      let tide=null;if(tideShow()&&hasTideData()){const sl=series(S.mar,'sea_level_height_msl');tide={extremes:tideExtremes(sl,d0,d0+DAY).map(x=>({t:x.t,h:Math.round(x.h*100)/100,high:x.hi})),
        hourly:Array.from({length:25},(_,h)=>{const v=at(sl,d0+h*H);return v==null?null:Math.round(v*100)/100}),shiftMin:Math.round((S.tideShift||0)/MIN)}}
      // ---- các thẻ của tab Dự báo, cùng nội dung với web ----
      const alerts=tipList(capture(()=>renderAlerts(now)).alerts||'');
      let wxCard=null;if(S.online&&S.wx){const C=S.wx.current||{};const g=k=>C[k]!=null?C[k]:at(series(S.wx,k),now);const pr=g('pressure_msl'),pr3=at(series(S.wx,'pressure_msl'),now-3*H);const dp=pr!=null&&pr3!=null?pr-pr3:0;
        const PP=series(S.wx,'precipitation_probability');let pmax=0;if(PP)for(let i=0;i<PP.t.length;i++)if(PP.t[i]>=now&&PP.t[i]<=now+6*H)pmax=Math.max(pmax,PP.v[i]||0);const [wtx,wic]=wmo(g('weather_code'));
        let daily=null;if(day>0&&S.wx.daily){const D=S.wx.daily;const j=D.time.findIndex(x=>Math.abs(x*1000-d0)<14*H);if(j>=0)daily=`${WDL[new Date(d0).getDay()]} ${fmtDate(d0)}: ${wmo(D.weather_code[j]).join(' ')} · ${Math.round(D.temperature_2m_min[j])}–${Math.round(D.temperature_2m_max[j])}°C · mưa ${D.precipitation_sum[j].toFixed(1)} mm · gió tối đa ${Math.round(D.wind_speed_10m_max[j])} km/h`}
        wxCard={icon:wic,desc:wtx,temp:g('temperature_2m'),feels:g('apparent_temperature'),at:C.time?C.time*1000:null,wind:g('wind_speed_10m'),dir:compassVi(g('wind_direction_10m')),gust:g('wind_gusts_10m'),
          pressure:pr,trend:dp<=-0.7?'↘ giảm':dp>=1?'↗ tăng':'→ ổn định',dp:Math.round(dp*10)/10,rain6:pmax,cloud:g('cloud_cover'),hum:g('relative_humidity_2m'),daily}}
      const waterCard=(()=>{const wt=waterTemp(now);const isSea=S.online&&S.water!=='ngot'&&S.mar&&at(series(S.mar,'sea_surface_temperature'),now)!=null;
        const wv=S.mar?at(series(S.mar,'wave_height'),now):null,wp=S.mar?at(series(S.mar,'wave_period'),now):null;
        return{wt,src:S.online?(isSea?'mặt biển':'ước tính'):'bạn chọn',wave:wv,period:wp,
          prefs:wt!=null?S.fish.map(k=>{const [lo,hi]=FISH[k].temp;return`${FISH[k].n}: ưa ${lo}–${hi}° ${wt<lo?'❄️ hơi lạnh':wt>hi?'🔥 hơi nóng':'✅ hợp'}`}):[],
          note:S.online&&!isSea?'Nước ngọt: ước tính từ nhiệt độ không khí trung bình 48 giờ qua.':null}})();
      const tideCard=(()=>{const ld=lunarDay(new Date(d0+12*H)),cn=conNuoc(ld);const o={ld,cn:cn.n,cnDesc:cn.d,fresh:S.water==='ngot'&&!freshTidal(),freshTidal:freshTidal(),has:!!(tideShow()&&hasTideData()),online:!!S.online,current:null,next:[],station:null};
        if(o.fresh||!o.has)return o;const sl=series(S.mar,'sea_level_height_msl');const from=day===0?now:d0;
        o.next=tideExtremes(sl,from,from+30*H).slice(0,4).map(e=>({t:e.t,high:e.hi,h:Math.round(e.h*100)/100,otherDay:dayStart(e.t)!==dayStart(from)}));
        const cur=at(sl,now),nx=at(sl,now+30*MIN);if(day===0&&cur!=null)o.current={up:nx>cur,h:Math.round(cur*100)/100};
        const st=KTTV_TIDE.map(x=>[x,dist(S.loc.lat,S.loc.lon,x[1],x[2])]).sort((x,y)=>x[1]-y[1])[0];o.station={name:st[0][0],km:Math.round(st[1]),url:kttvBulletinUrl()};return o})();
      const moonWins=a.wins.filter(w=>w.c>=d0&&w.c<d0+DAY).sort((x,y)=>x.c-y.c).map(w=>{const half=(w.type==='major'?60:45)*MIN;return{major:w.type==='major',b:w.c-half,e:w.c+half}});
      const sun={sunrise:a.sunrise,sunset:a.sunset,dawn:a.dawn?+a.dawn:null,dusk:a.dusk?+a.dusk:null,goldenEnd:a.goldenEnd?+a.goldenEnd:null,golden:a.golden?+a.golden:null};
      const spotInfo=(()=>{const sp=nearestSpot(S.loc.lat,S.loc.lon);if(!sp||sp.d>3)return null;const s=SPOTS.indexOf(sp.s);return{id:s,name:sp.s[0],kind:sp.s[1],note:sp.s[6]||'',season:sp.s[7]||'',fish:sp.s[5].filter(k=>FISH[k]).map(k=>FISH[k].n)}})();
      // lời khuyên từng loài (renderFishAdvice) – giữ đúng thứ tự & nội dung web
      const advice=S.fish.map((k,idx)=>{const F=FISH[k],B=BEHAV[k];const vals=hrs.map(x=>x.per[idx][1].p);const best=bestWindows(vals,d0,isToday?now:d0)[0];
        const be=best?evalFish(k,d0+best.b*H+30*MIN):null;const nowE=isToday?evalFish(k,now):be;const [lb2,col2]=label(nowE?nowE.p:0);
        const fit=F.m.filter(m=>S.methods.includes(m)),alt=F.m.filter(m=>!S.methods.includes(m));const li=speciesLayerAt(k,selT);const t=BITE_TYPES[BITE[k]];
        return{key:k,name:F.n,p:nowE?nowE.p:0,color:col2,label:lb2,best:best?{b:best.b,e:best.e,avg:best.avg}:null,
          layer:`${LAYIC[li.layer.i]} ${li.layer.name}: ${txt(li.range)} – ${li.layer.why}`,setting:li.set?txt(li.set.txt):null,feed:B&&B.feed||'',
          bite:t?{name:`${t.ic} ${t.n}`,desc:t.d,signals:biteSignals(k,true).slice(0,2).map(([m,x])=>({method:METHODS[m].n,text:x})),note:BITE_NOTE[k]||null}:null,
          bait:F.bait,fit:fit.map(m=>METHODS[m].n),alt:alt.map(m=>METHODS[m].n),where:F.where,tide:F.tide&&S.water!=='ngot'?F.tide:null}});
      // chi tiết giờ đang chọn (showHour)
      const selH=new Date(selT).getHours();const hx=dayEval(d0)[selH];const hc=cond(hx.t);
      const hourDetail={h:selH,p:hx.p,label:label(hx.p)[0],color:label(hx.p)[1],cond:condLine(hc),common:!S.fish.length,n:hx.per.length,
        per:S.fish.length?hx.per.map(([k,e])=>{const [l2,c2]=label(e.p);const li=speciesLayerAt(k,hx.t);const t=BITE_TYPES[BITE[k]],sg=biteSignals(k,true)[0];
          return{key:k,name:FISH[k].n,p:e.p,label:l2,color:c2,layer:`${LAYIC[li.layer.i]} ${li.layer.name}: ${txt(li.range)} – ${li.layer.why}`,setting:li.set?txt(li.set.txt):null,
            bite:t?`${t.ic} ${t.n}${sg?` · ${METHODS[sg[0]].n}: ${sg[1]}`:''}`:null,
            pos:e.R.filter(r=>r[0]>0).sort((x,y)=>y[0]-x[0]).slice(0,4).map(r=>({v:r[0],text:r[1]})),neg:e.R.filter(r=>r[0]<0).sort((x,y)=>x[0]-y[0]).slice(0,3).map(r=>({v:r[0],text:r[1]}))}}):[]};
      const commonNames=commonFish(S.water).map(k=>FISH[k].n);
      // câu lure bờ biển (shore.js): an toàn theo giờ, sóng tại bờ, gió so với bờ, độ trong, hệ số triều, gợi ý mồi
      const shoreCard=(()=>{const D=typeof shoreData==='function'?shoreData(d0,selT,hrs):null;if(!D)return null;return{...D,lines:shoreLines(D).map(([k,v,i])=>({k,v,info:i}))}})();
      // app iOS đã phát hành (chưa có thẻ shoreCard): chèn nội dung câu lure bờ biển vào các ô app cũ đã hiển thị sẵn
      if(shoreCard&&!(S.ui>=2)){const D=shoreCard;
        waterCard.prefs=[...waterCard.prefs,`🎣 CÂU LURE BỜ BIỂN · ${D.habName}`,`${D.safety.lv===2?'⛔':D.safety.lv===1?'⚠️':'✅'} ${D.safety.label}${D.safety.why.length?' – '+D.safety.why.join(', '):''}`,
          ...D.lines.map(l=>`• ${l.k}: ${l.v}${l.info?' ('+l.info+')':''}`),
          D.wins.length?`⏰ Khung câu lure đẹp (bỏ giờ nguy hiểm): ${D.wins.map(w=>`${pad(w.b)}–${pad(w.e%24)}h · ${w.avg}%`).join(', ')}`:'⏰ Không có khung giờ đủ an toàn và tốt trong ngày.'];
        const LM=Object.fromEntries(D.lures.map(x=>[x.key,x]));const hh=pad(new Date(selT).getHours())+'h';
        for(const a of advice){const x=LM[a.key];if(!x)continue;
          a.bait=`🎣 Lure lúc ${hh}: ${x.type} (${x.why}) · ${x.weight} · màu ${x.color.charAt(0).toLowerCase()+x.color.slice(1)} · kéo: ${x.retrieve.charAt(0).toLowerCase()+x.retrieve.slice(1)} · ${x.leader}.\nMồi khác: ${a.bait}`;
          a.where=`${x.where}\n${a.where}`;
          if(D.stage||D.coef)a.tide=[D.stage&&D.stage.txt,D.coef&&`hệ số triều ${D.coef.v} (${D.coef.label.toLowerCase()})`,a.tide].filter(Boolean).join(' · ')}}
      return J({day,t:d0,isToday,heroTime:heroT,selTime:selT,alerts,wxCard,waterCard,tideCard,shoreCard,moonWins,sun,spotInfo,advice,hourDetail,commonNames,manual:{...S.manual},hero:{p:he.p,label:lb,color:col},days,
        hours:hrs.map((x,h)=>({h,p:x.p,color:label(x.p)[1],past:d0+(h+1)*H<now})),best:wins.map(w=>({b:w.b,e:w.e,avg:w.avg})),species,
        common:!S.fish.length,
        astro:{sunrise:a.sunrise,sunset:a.sunset,moonrise:a.moonrise?+a.moonrise:null,moonset:a.moonset?+a.moonset:null,moonPhase:a.ill.phase,moonIllum:a.ill.fraction,
          moonName:moonName(a.ill.phase),moonIcon:moonIc(a.ill.phase),lunarDay:lunarDay(new Date(d0+12*H)),conNuoc:conNuoc(lunarDay(new Date(d0+12*H))),
          solunar:solWindows(d0+12*H).filter(w=>w.c>=d0&&w.c<d0+DAY).map(w=>({t:w.c,major:w.type==='major'}))},
        weather:weatherAt(selT),trust:forecastTrust(now),status:status(),online:!!S.online,coastal:!!S.coastal,tide,kttv:kttvInfo(d0),depth:depthInfo(selT)})},
    bestTimes(n){const out=[];const now=nowT();for(let d=0;d<(+n||3);d++){const d0=dayStart(now)+d*DAY;const vals=dayEval(d0).map(x=>x.p);
      const w=bestWindows(vals,d0,now).reduce((m,x)=>!m||x.avg>m.avg?x:m,null);if(w)out.push({t:d0+w.b*H,b:w.b,e:w.e,avg:w.avg})}return J(out)},
    // độ sâu đáy dò được tại điểm này (null = xoá)
    setDepth(d){const all=store.get('depth')||{};if(d==null||d==='null'){delete all[depthKey()]}else{all[depthKey()]={d:+d,at:nowT(),h0:tideAt(nowT())}}store.set('depth',all);return'ok'},

    // ================= "Ở đây có cá gì?" =================
    here(){if(!S.loc)return'null';const {hab:H,src}=currentHab();
      const loading=[S.osm,S.inat,S.inatFresh,S.gbif].some(x=>x&&x.status==='loading');
      const list=evidence();const osmW=S.osm&&S.osm.hab&&HABS[S.osm.hab].w;
      const stock=(()=>{const ev=stockNear(S.loc.lat,S.loc.lon,365);const sp=nearestSpot(S.loc.lat,S.loc.lon);const same=sp&&sp.d<5?stockSameWater(sp.s[0]):[];
        return[...ev,...same.filter(x=>!ev.includes(x))].slice(0,4).map(e=>({date:Date.parse(e.date),place:e.place?e.place.name:e.place_text,province:e.province||'',
          count:e.count?`${e.count.v.toLocaleString('vi-VN')} ${e.count.u}`:null,species:e.species.filter(k=>FISH[k]).map(k=>FISH[k].n),url:e.url||null,source:e.source||null,exact:!!e.place}))})();
      const srcs=[];
      if(S.inatFresh&&S.inatFresh.status==='ok')srcs.push(`📷 iNaturalist 6 tháng gần nhất: ${S.inatFresh.total} lượt quan sát cá trong ${S.inatFresh.rad} km`);
      if(S.inat&&S.inat.status==='ok')srcs.push(`📷 iNaturalist: ảnh người dân chụp & cộng đồng định danh trong ${S.inat.rad} km`);
      surveysHere().filter(s=>!H||(s.habs||[]).includes(H)).forEach(s=>srcs.push('🔬 '+s.src));
      if(S.gbif&&S.gbif.status==='ok')srcs.push(`🌐 GBIF${S.gbif.obis?' + OBIS':''}: mẫu bảo tàng & khảo sát quốc tế`);
      {const bs=basinsAt(S.loc.lat,S.loc.lon);if(bs.length)srcs.push(`📚 Lưu vực ${bs.map(b=>b.n).join(', ')} (Tedesco 2017, CC0) – dữ liệu cũ`)}
      return J({loading,name:S.loc.name,hab:H,habSrc:src,habWhy:S.osm&&S.osm.why||null,
        habs:Object.entries(HABS).filter(([,v])=>v.w===effWater()).map(([k,v])=>({key:k,name:v.n,icon:v.ic})),
        habDesc:H&&HABS[H].d||null,inland:S.coastal===false&&S.water!=='ngot',
        suggestWater:osmW&&osmW!==S.water&&src!=='user'&&S.coastal!==false?osmW:null,
        list:list.slice(0,30).map(evRow),fresh:list.filter(([,e])=>e.fresh).length,snap:txt(snapNote()),
        myFish:myPlaceFish(),stock,
        others:S.inat&&S.inat.status==='ok'?S.inat.others.map(o=>({name:o.n,vn:o.v,count:o.c,img:o.img||null})):[],
        sources:srcs})},
    setHab(h){const m=store.get('habpick')||{};const k=habKey();if(!h||h==='null'||m[k]===h)delete m[k];else m[k]=h;store.set('habpick',m);return'ok'},
    setMyFish(keys){keys=typeof keys==='string'?JSON.parse(keys):keys;setMyPlaceFish(keys.filter(k=>FISH[k]));return'ok'},

    // ================= bản đồ: vùng nước (OpenFreeMap vector tiles) =================
    async waterIn(s,w,n,e,z){z=Math.min(14,Math.max(9,Math.round(+z)));
      // clip: cắt đúng mép ô (không còn viền thẳng ngang/dọc ở ranh giới ô); waterTopo: đoạn trong/ngoài mặt nước + chỗ nối (dải màu pha loãng)
      const T=await vtWater(+s,+w,+n,+e,{big:z<13,z,fit:true,clip:true});
      const kindOf=t=>wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.water==='lake'?'Hồ':t.water==='river'?'Sông':'Mặt nước');
      const polys=T.polys.slice(0,1500).map(p=>({rings:p.rings,name:p.tags.name||'',kind:kindOf(p.tags),hab:habFromTags(p.tags)}));
      const lines=waterTopo(T.lines.slice(0,3000).map(l=>({g:l.g,ww:l.tags.waterway||'',name:l.tags.name||'',kind:kindOf(l.tags),hab:habFromTags(l.tags)})),polys);
      return J({bad:T.bad||0,z:T.z,lines,polys})},
    // chạm 1 vùng nước: loài cá + ghi nhận thật + chất lượng nước + có nên ăn
    async waterInfo(lat,lon,hab,name,kind){lat=+lat;lon=+lon;hab=HABS[hab]?hab:'song';
      const [ws]=await Promise.all([waterSpecies(lat,lon,hab,name),loadWF(),loadWQ()]);
      const wf=(()=>{const a=wfAt(lat,lon,name);if(!a.length)return null;const m=wfMerge(a);
        const pred=new Set(ws.list.filter(([,e])=>(e.t||[]).length).map(([k])=>k));
        return{n:m.n,inat:m.src.i,gbif:m.src.g,rows:Object.entries(m.sp).filter(([k])=>FISH[k]).sort((x,y)=>y[1][0]-x[1][0]).map(([k,[c,d]])=>({key:k,name:FISH[k].n,count:c,last:d,predicted:pred.has(k)}))}})();
      let dbr=null;try{dbr=await polFetch(lat,lon,name)}catch(e){}
      let F=null;try{F=await flowQuick(lat,lon)}catch(e){}const FM=!!(F&&F.fa);
      const pol=(FM?flowNews(F,lat,lon,name):polFor(lat,lon,name)).map(e=>({date:Date.parse(e.date),kinds:e.kind||[],title:e.title,url:e.url||null,source:e.source||null,where:txt(e._where||polWhere(e))}));
      const sal=hab!=='hocau'?salNear(lat,lon):null;
      let risk=null;try{risk=FM?flowRisk(F):await wqRisk(lat,lon)}catch(e){}
      const eat=eatAssess(hab,kind,name,(FM?flowNews(F,lat,lon,name):polFor(lat,lon,name)),risk);
      const EL=[['Rủi ro thấp hơn','#4FE3C1','Không thấy dấu hiệu ô nhiễm từ các nguồn hiện có – vẫn không phải chứng nhận an toàn.'],['Hạn chế ăn','#FFC36B','Có yếu tố rủi ro hoặc chưa đủ dữ liệu: ăn ít, ưu tiên cá nhỏ, làm sạch kỹ.'],['Không nên ăn','#E5534B','Có dấu hiệu ô nhiễm rõ – nên câu giải trí rồi thả, không đem về ăn.']][eat.lv];
      return J({lat,lon,hab,habName:HABS[hab].n,habIcon:HABS[hab].ic,water:WATERS[ws.W].name,name:name||'',kind:kind||'',R:ws.R,
        occ:{records:ws.occ.i+ws.occ.g,other:ws.occ.o},list:ws.list.slice(0,25).map(evRow),fresh:ws.list.filter(([,e])=>e.fresh).length,wf,
        quality:{news:pol,db:!!dbr,flow:FM,
          salinity:sal?{station:sal.s.station,river:sal.s.river,km:sal.d,gl:sal.s.smax_gl,label:salLevel(sal.s.smax_gl)[0],color:salLevel(sal.s.smax_gl)[1],issued:Date.parse(WQ.sal.issued)}:null,
          risk:risk?{label:risk.lvl[0],color:risk.lvl[1],why:risk.why,partial:!!risk.partial,flow:!!risk.flow,pre:!!risk.pre}:null},
        eat:{level:eat.lv,label:EL[0],color:EL[1],text:EL[2],reasons:eat.R}})},
    // ---- bảng vùng nước chia nhỏ: phần nào xong trước hiện trước ----
    async waterFish(lat,lon,hab,name){lat=+lat;lon=+lon;hab=HABS[hab]?hab:'song';const [ws]=await Promise.all([waterSpecies(lat,lon,hab,name),loadWF()]);
      const wf=(()=>{const a=wfAt(lat,lon,name);if(!a.length)return null;const m=wfMerge(a);const pred=new Set(ws.list.filter(([,e])=>(e.t||[]).length).map(([k])=>k));
        return{n:m.n,inat:m.src.i,gbif:m.src.g,rows:Object.entries(m.sp).filter(([k])=>FISH[k]).sort((x,y)=>y[1][0]-x[1][0]).map(([k,[c,d]])=>({key:k,name:FISH[k].n,count:c,last:d,predicted:pred.has(k)}))}})();
      return J({R:ws.R,water:WATERS[ws.W].name,occ:{records:ws.occ.i+ws.occ.g,other:ws.occ.o},list:ws.list.slice(0,25).map(evRow),fresh:ws.list.filter(([,e])=>e.fresh).length,wf})},
    // tin ô nhiễm (CSDL, tra theo tên & vị trí) + độ mặn: nhanh, chưa cần lần dòng chảy
    async waterNews(lat,lon,hab,name){lat=+lat;lon=+lon;await loadWQ();let dbr=null;try{dbr=await polFetch(lat,lon,name)}catch(e){}
      const news=polFor(lat,lon,name).map(e=>({date:Date.parse(e.date),kinds:e.kind||[],title:e.title,url:e.url||null,source:e.source||null,where:txt(e._where||polWhere(e))}));
      const sal=hab!=='hocau'?salNear(lat,lon):null;
      return J({news,db:!!dbr,salinity:sal?{station:sal.s.station,river:sal.s.river,km:sal.d,gl:sal.s.smax_gl,label:salLevel(sal.s.smax_gl)[0],color:salLevel(sal.s.smax_gl)[1],issued:Date.parse(WQ.sal.issued)}:null})},
    // phần chậm: lần dòng chảy (sông/kênh) hoặc dò khu công nghiệp, bãi rác quanh ~700 m → nguy cơ + "có nên ăn"
    // onWater=false: bấm giữ KHÔNG trúng hình vùng nước → chỉ bắt vào kênh trong 300 m (giống flowAt, dùng chung kết quả lần dòng chảy)
    async waterRisk(lat,lon,hab,name,kind,onWater){lat=+lat;lon=+lon;hab=HABS[hab]?hab:'song';
      const {FM,pol,risk,eat}=await eatCore(lat,lon,hab,name,kind,onWater!==false&&onWater!=='false');
      const EL=[['Rủi ro thấp hơn','#4FE3C1','Không thấy dấu hiệu ô nhiễm từ các nguồn hiện có – vẫn không phải chứng nhận an toàn.'],['Hạn chế ăn','#FFC36B','Có yếu tố rủi ro hoặc chưa đủ dữ liệu: ăn ít, ưu tiên cá nhỏ, làm sạch kỹ.'],['Không nên ăn','#E5534B','Có dấu hiệu ô nhiễm rõ – nên câu giải trí rồi thả, không đem về ăn.']][eat.lv];
      return J({flow:FM,news:FM?pol.map(e=>({date:Date.parse(e.date),kinds:e.kind||[],title:e.title,url:e.url||null,source:e.source||null,where:txt(e._where||polWhere(e))})):null,
        risk:risk?{label:risk.lvl[0],color:risk.lvl[1],why:risk.why,partial:!!risk.partial,flow:!!risk.flow,pre:!!risk.pre,resOnly:!!risk.resOnly,model:risk.model||null}:null,
        eat:{level:eat.lv,label:EL[0],color:EL[1],text:EL[2],reasons:eat.R}})},
    // chế độ "An toàn ăn cá" trên bản đồ: kết luận "có nên ăn" tại 1 điểm mẫu (đoạn sông/kênh ~1,2 km, hồ, ao) – cùng mô hình với bảng vùng nước, lưu 3 ngày
    // đoạn sông kênh ô nhiễm tính sẵn trong khung nhìn (job máy chủ) – để Swift vẽ lớp bản đồ; [] khi khung quá rộng (> 16 ô 0,25°)
    async pollutedZones(s,w,n,e){let z=[];try{z=await pzSegments(+s,+w,+n,+e)}catch(er){}
      return J({updated:PZ.meta?PZ.meta.updated:null,segments:z.map(x=>({level:x.lvl,label:['Thấp','Trung bình','Cao'][x.lvl],color:PZ_COL[x.lvl],name:x.name,waterway:x.ww,tidal:x.tidal,pts:x.pts}))})},
    async eatAt(lat,lon,hab,name,kind){lat=+lat;lon=+lon;hab=HABS[hab]?hab:'song';const c=store.get(eatKey(lat,lon,hab));
      if(c&&c.at&&Date.now()-c.at<EAT_TTL)return J(c);const {eat,risk}=await eatCore(lat,lon,hab,name,kind);return J({lv:eat.lv,risk:risk?risk.lvl[0]:null,at:Date.now()})},
    // bấm giữ: nhận diện kênh/sông tại điểm + lần dòng chảy (thượng/hạ nguồn, nguồn ô nhiễm dọc dòng)
    async flowAt(lat,lon,onWater){lat=+lat;lon=+lon;onWater=onWater!==false&&onWater!=='false';let F=null;
      try{F=await flowFor(lat,lon,onWater)}catch(e){return J({error:'Không tải được bản đồ sông, kênh – kiểm tra mạng ('+e.message+')'})}
      const det=F&&F.det;if(!det)return J({none:true});
      const t=det.el.tags||{};const hab=habFromTags(det.viaArea?det.viaArea.tags:t);const name=t.name||(det.viaArea&&det.viaArea.tags&&det.viaArea.tags.name)||'';
      const kind=wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.landuse==='aquaculture'?'Ao nuôi':t.water==='lake'?'Hồ':'Mặt nước');
      // snap/snapD: điểm trên đường tim kênh mà phép tính dùng (chỗ bấm ở mép nước / cạnh kênh) – vẽ lên bản đồ để người dùng thấy
      const base={hab,name,kind,line:det.kind==='line',g:det.g?simp(det.g):null,snap:det.snap||null,snapD:det.snapD||0};
      if(det.kind!=='line'||!F.fa)return J(base);
      const tidal=F.tidal,fa=F.fa;const [lb,cc]=flowVerdict(fa,tidal);
      // nguồn góp ≥ 1% vào chỉ số tại chỗ bấm (cả khu dân cư) → ghim trên bản đồ + vẽ đường nước tới chỗ bấm
      const parts=(fa.wq&&fa.wq.parts||[]).map(x=>({x,t:wqPartText(x)})).filter(o=>o.t.pct>=1);const big=new Set(parts.map(o=>o.x.s));
      return J({...base,tidal,verdict:{label:lb,color:cc},upKm:fa.upKm,downKm:fa.downKm,tribs:fa.tribs.slice(0,6),
        here:fa.here.map(s=>({name:s.n,url:s.url||null})),
        sources:flowSrcUniq(fa.found.filter(s=>s.kind!=='residential'||big.has(s))).slice(0,14).map(s=>({icon:s.ic,name:s.n,along:s.along,side:s.side,off:s.off,url:s.url||null,path:simp(s.path,200)})),
        marks:parts.slice(0,12).filter(o=>o.x.s.c).map(o=>({icon:o.x.s.ic,name:o.x.s.n,lat:o.x.s.c[0],lon:o.x.s.c[1],pct:o.t.pct,dir:o.t.dir})),
        res:(()=>{const r=fa.found.filter(s=>s.kind==='residential'&&(s.side==='up'||tidal));return{n:r.length,ha:Math.round(r.reduce((a,s)=>a+(s.ha||0),0))}})(),
        model:fa.wq?{Q:fa.wq.Q,qsrc:fa.wq.qsrc,Id:fa.wq.Id,Ip:fa.wq.Ip,parts:fa.wq.parts.slice(0,6).map(x=>({name:x.s.n,ic:x.s.ic,...wqPartText(x)}))}:null,
        up:fa.up.slice(0,600).map(e=>[e.A,e.B]),down:fa.down.slice(0,600).map(e=>[e.A,e.B])})},

    // ================= bản đồ: ghi nhận cá (iNaturalist/GBIF theo ô ~2 km) =================
    async occIn(s,w,n,e,z,tag){tag=tag||'map';await loadOcc();const D=OCC.data;if(!D)return'[]';z=+z;const g=z<8?.4:z<10?.12:z<12?.05:0;const groups=new Map();
      for(const c of D.cells){if(!Object.keys(c[2]).length||c[0]<s||c[0]>n||c[1]<w||c[1]>e)continue;const k=g?Math.floor(c[0]/g)+','+Math.floor(c[1]/g):c[0]+','+c[1];const x=groups.get(k)||[];x.push(c);groups.set(k,x)}
      const G=[...groups.values()];(CN._occ||(CN._occ={}))[tag]=G;
      return J(G.slice(0,800).map((cs,i)=>{const la=cs.reduce((a,c)=>a+c[0],0)/cs.length,lo=cs.reduce((a,c)=>a+c[1],0)/cs.length;const m=mergeCells(cs);
        return{id:i,lat:la,lon:lo,n:Object.keys(m.sp).length,fresh:Object.values(m.sp).some(([,d])=>isFresh(dParse(d)))}}))},
    occInfo(i,tag){const cs=((CN._occ||{})[tag||'map']||[])[+i];if(!cs)return'null';const m=mergeCells(cs);
      return J({cells:cs.length,inat:m.i,gbif:m.g,other:m.o,updated:OCC.data.updated?Date.parse(OCC.data.updated):null,
        rows:Object.entries(m.sp).sort((a,b)=>b[1][1].localeCompare(a[1][1])||b[1][0]-a[1][0]).map(([k,[n,d]])=>{const t=dParse(d);return{key:k,name:FISH[k].n,count:n,last:t||0,year:d&&d.length===4,fresh:isFresh(t)}})})},

    // ================= bản đồ: ô nhiễm & độ mặn =================
    async wq(){await loadWQ();
      return J({pol:((WQ.pol&&WQ.pol.events)||[]).filter(e=>e.place).slice(0,400).map(e=>({lat:e.place.lat,lon:e.place.lon,name:e.place.name,type:e.place.type||'',title:e.title,date:Date.parse(e.date),kinds:e.kind||[],url:e.url||null})),
        sal:((WQ.sal&&WQ.sal.stations)||[]).filter(s=>s.loc).map(s=>{const [lb,cc]=salLevel(s.smax_gl);return{lat:s.loc.lat,lon:s.loc.lon,station:s.station,river:s.river,gl:s.smax_gl,label:lb,color:cc}})})},

    // tải lại điểm câu & dữ liệu pha bắt (app_data.congdong) nếu CSDL có bản mới (catchdata.js)
    async cdSync(){await cdSync();return'ok'},
    // điều kiện khi mất mạng (trời, gió, áp suất, nhiệt độ nước) – giống thẻ "Điều kiện" trên web
    setManual(m){m=typeof m==='string'?JSON.parse(m):m;Object.assign(S.manual,m);store.set('manual',S.manual);resetCaches();return'ok'},
    // điểm câu hiện trên bản đồ / danh sách – cùng quy tắc với web (catchdata.js cdDraw):
    // điểm câu biên soạn luôn hiện; điểm nhập từ dữ liệu pha bắt chỉ hiện khi bật lớp "🐠 Pha bắt & điểm câu" hoặc chọn loại nơi câu
    mapSpots(mf,hab,cdOn,lat,lon){const hk=hab&&hab!=='null'?CD_HAB_OK[hab]||[hab]:null;cdOn=cdOn===true||cdOn==='true';
      const ok=(s,i)=>(mf==='all'||(mf==='mine'?S.fish.some(x=>s[5].includes(x)):s[4]===mf))&&(!hk||(CD&&cdSpotHab(i).some(h=>hk.includes(h))));
      const list=mf==='catch'||mf==='occ'?[]:SPOTS.map((s,i)=>[s,i]).filter(([s,i])=>ok(s,i));
      const showW=cdOn||!!hk;const ids=list.filter(([s])=>s[9]==null||showW).map(([,i])=>i);
      const ref=lat!=null?{lat:+lat,lon:+lon}:(S.loc||{lat:14.5,lon:107.5});
      const near=list.map(([s,i])=>[i,dist(ref.lat,ref.lon,s[2],s[3])]).sort((a,b)=>a[1]-b[1]).slice(0,60).map(([i,d])=>({id:i,km:d}));
      return J({ids,near,total:list.length,latest:CD&&CD.latest||0})},
    // vùng nước có tên quanh 1 điểm (danh sách "Vùng nước gần đây"): sông, kênh, rạch, hồ, ao – gần nhất trước
    async watersNear(lat,lon,km){lat=+lat;lon=+lon;const d=(+km||2)/111,dl=d/Math.cos(lat*Math.PI/180);
      const T=await vtWater(lat-d,lon-dl,lat+d,lon+dl,{z:13});const kindOf=t=>wwKind(t)||(t.water==='reservoir'?'Hồ chứa':t.water==='pond'?'Ao':t.water==='lake'?'Hồ':t.water==='river'?'Sông':'Mặt nước');
      const m=new Map();const add=(tags,pts)=>{let b=null;for(const q of pts){const x=dist(lat,lon,q[0],q[1]);if(!b||x<b.d)b={d:x,p:q}}if(!b)return;
        const name=tags.name||'';const key=name?name+'|'+kindOf(tags):'#'+b.p[0].toFixed(3)+','+b.p[1].toFixed(3);const o=m.get(key);
        if(!o||b.d<o.km)m.set(key,{name,kind:kindOf(tags),hab:habFromTags(tags),km:b.d,lat:b.p[0],lon:b.p[1]})};
      for(const l of T.lines)add(l.tags,l.g);for(const p of T.polys)add(p.tags,p.rings.flat());
      return J([...m.values()].filter(x=>x.name||x.km<.5).sort((a,b)=>(!a.name)-(!b.name)||a.km-b.km).slice(0,40))},
    // ---- Cẩm nang: lấy nguyên nội dung các tab của web ----
    guide(tab){if(tab==='law')return J(RULES.map(([t,d])=>({title:t,items:[{k:null,v:d}]})));
      const prev=guideTab;guideTab=tab;const h=capture(()=>_renderGuideWeb()).guideBody||'';guideTab=prev;return J(cards(h))},
    fishCard(k){const F=FISH[k];if(!F)return'null';return J({lines:behavLines(k).map(([a,b])=>({k:a,v:b})),spots:SPOTS.filter(s=>s[5].includes(k)).slice(0,5).map(s=>s[0])})},
    methodFish(m){return J(Object.entries(FISH).filter(([,f])=>f.m.includes(m)).map(([k,f])=>f.n))},
    async photoCredits(){const ks=Object.keys(FISH).sort((x,y)=>FISH[x].n.localeCompare(FISH[y].n,'vi'));const out=[];
      for(const k of ks){let v=null;try{v=await loadPhoto(k)}catch(e){}out.push({key:k,name:FISH[k].n,artist:v?txt(v.artist):null,license:v?v.license:null,source:v?v.src:null,page:v?v.page||null:null})}return J(out)},
    // ---- Ống kính (camera): máy chủ AI trả "thấy gì" → quy tắc lens.js quyết định (an toàn, chỗ thả mồi, chì) ----
    lensFish(raw){raw=typeof raw==='string'?JSON.parse(raw):raw;const r=lensFishResult(raw&&raw.cands,lensLocal(),{water:S.loc?effWater():null,inland:!!S.loc&&S.coastal===false,scene:raw&&raw.scene,open:raw&&raw.open,simMax:raw&&raw.simMax});
      const t=r.top[0];if(t&&t.key){const b=lensBest(t.key);if(b)r.best=b}
      if(raw&&!raw.measure&&raw.fishBox){const e=lensEnds(raw.fishBox),rb=raw.refBox,ref=raw.ref||raw.refKind||'none';
        const re=rb?lensEnds(rb):null;r.marks={head:e.head,mid:e.mid,tail:e.tail,refA:re&&re.head,refB:re&&re.tail,ref};raw.measure=r.marks}
      if(raw&&raw.measure&&t){const m=lensMeasure(raw.measure,raw.w||1000,raw.h||1000,t.key);if(m)r.size=m}
      r.note=LENS_SAFE_NOTE;return J(r)},
    async lensSpot(raw){raw=typeof raw==='string'?JSON.parse(raw):raw;raw=raw||{};const site=S.loc?await lensWaterRisk(S.loc.lat,S.loc.lon,S.loc.name):null;
      const r=lensSpotResult(raw,lensLocal(),effWater(),{siteRisk:site,pending:!!raw.pending});
      for(const z of r.zones){const k=z.species[0]&&z.species[0].key;const b=k&&lensBest(k);if(b)z.best=b}
      if(S.loc){const sp=nearestSpot(S.loc.lat,S.loc.lon);r.place=S.loc.name||null;if(sp&&sp.d<3)r.spot=sp.s[0]}
      return J(r)},
    // danh sách tên khoa học gửi máy chủ AI để nhận diện cá (loài của app + nhóm độc/quý hiếm)
    lensCands(){const out=new Set();for(const k in FISH){const s=SCI[k];if(s)s[2].forEach(n=>out.add(n))}
      LENS_SAFE.forEach(e=>e.sci.forEach(n=>{if(!/idae$/.test(n)||!e.key)out.add(n)}));return J([...out])},
    lensQueries(){return J(LENS_QUERIES)},
    async lensContext(lat,lon){lat=+lat;lon=+lon;if(!isFinite(lat)||!isFinite(lon))return'null';return J(await lensARContext(lat,lon,500))},
    lensUserWater(){return J(LENS_USER_WATER)},
    lensRig(v,water){const r=lensRig(+v);r.fish=lensCurrentFish(+v,lensLocal(),water||effWater());return J(r)},
    lensMeasure(m,w,h,key){m=typeof m==='string'?JSON.parse(m):m;return J(lensMeasure(m,+w,+h,key))},
    label(p){const [l,c]=label(+p);return J({label:l,color:c})}
  };
})();
// gọi hàm async từ Swift: kết quả (chuỗi JSON) trả qua callback
function __cnCall(id,name,args){let r;try{r=CN[name](...args)}catch(e){__nativeDone(id,null,String(e&&e.message||e));return}
  Promise.resolve(r).then(v=>__nativeDone(id,v==null?null:String(v),null),e=>__nativeDone(id,null,String(e&&e.message||e)))}

