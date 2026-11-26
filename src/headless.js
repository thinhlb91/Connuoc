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
