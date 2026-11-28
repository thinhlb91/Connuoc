// TỰ SINH bởi src/build.py – đừng sửa tay. Client mỏng cho app iOS: tính toán ở máy chủ Con Nước.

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


//@@MODULE client
// ================= CLIENT MỎNG CHO APP iOS (engine.js trên máy) =================
// Mọi tính toán (dự báo, "ở đây có cá gì", vùng nước, chất lượng nước, dòng chảy, bản đồ…) chạy trên máy chủ Con Nước
// (server/api.js – cùng mã engine). File này giữ NGUYÊN tên các hàm CN.* mà Swift gọi, chuyển lời gọi lên máy chủ kèm trạng thái
// người dùng (vị trí, loại nước, loài, cách câu, lựa chọn theo điểm câu), lưu kết quả gần nhất để xem khi mất sóng.
// Địa chỉ máy chủ đọc từ CSDL (app_data.cfg.api) – đổi máy chủ không cần phát hành app mới.
var CN=(function(){
  const DB=CN_CFG.db,PUB=CN_CFG.key,API0=CN_CFG.api;
  const J=x=>JSON.stringify(x===undefined?null:x);
  const sget=k=>{try{const v=__nativeStoreGet('cn_'+k);return v==null?null:JSON.parse(v)}catch(e){return null}};
  const sset=(k,v)=>{try{__nativeStoreSet('cn_'+k,v==null?null:JSON.stringify(v))}catch(e){}};
  const notify=k=>{try{__nativeNotify(k)}catch(e){}};
  const st=sget('state')||{loc:null,water:'ngot',fish:[],methods:[],store:{}};st.store=st.store||{};
  st.ui=2;   // giao diện có thẻ Câu lure bờ biển (shoreCard) – máy chủ không chèn nội dung đó vào các ô cũ nữa
  const save=()=>sset('state',st);
  // cn_api_override: địa chỉ máy chủ cố định (test / máy chủ thử) – không đọc từ CSDL
  const OVR=sget('api_override');let API=OVR||sget('api')||API0,online=null,lastOk=sget('lastok')||0;
  async function loadCfg(){if(OVR)return;try{const r=await fetch(DB+'/rest/v1/app_data?key=eq.cfg&select=data',{headers:{apikey:PUB}});const j=await r.json();
    if(j[0]&&j[0].data&&j[0].data.api){API=j[0].data.api.replace(/\/$/,'');sset('api',API)}}catch(e){}}
  // ---- bộ đệm kết quả (xem khi mất sóng): khoá = hàm + tham số + vị trí/lựa chọn; giữ 400 mục gần nhất ----
  const ck=(fn,args)=>fn+'|'+J(args)+'|'+J([st.loc&&[(+st.loc.lat).toFixed(3),(+st.loc.lon).toFixed(3)],st.water,st.fish,st.methods,st.store]);
  let idx=sget('cidx')||[];
  function cput(k,v){const h='c'+hash(k);sset(h,{v,at:Date.now()});idx=idx.filter(x=>x!==h);idx.push(h);while(idx.length>400)sset(idx.shift(),null);sset('cidx',idx)}
  const cget=k=>sget('c'+hash(k));
  function hash(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return(h>>>0).toString(36)}
  async function remote(fn,args){const r=await fetch(API+'/v1/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fn,args,state:st})});
    if(!r.ok){let m='máy chủ '+r.status;try{m=(await r.json()).error||m}catch(e){}throw new Error(m)}
    const j=await r.json();if(j.store){for(const k in j.store)if(j.store[k]==null)delete st.store[k];else st.store[k]=j.store[k];save()}
    online=true;lastOk=Date.now();sset('lastok',lastOk);return j.v}
  // gọi máy chủ; lỗi mạng → bản lưu gần nhất (nếu có)
  async function call(fn,args,useCache=true){const k=ck(fn,args);
    try{const v=await remote(fn,args);if(useCache&&v!=null)cput(k,v);return v}
    catch(e){online=false;const c=useCache&&cget(k);if(c)return c.v;throw e}}
  const status=()=>J({online:!!online,cachedAt:lastOk,lastUpd:lastOk,coastal:null,fetchOk:!!online,server:true});
  const after=(...ks)=>ks.forEach(notify);
  // "ở đây có cá gì": máy chủ tải dần iNaturalist/GBIF – hỏi lại vài lần rồi báo Swift vẽ lại
  let herePoll=0;
  function pollHere(v){try{const o=JSON.parse(v);if(!o||!o.loading)return;const my=++herePoll;let n=0;
    const tick=()=>{if(my!==herePoll||++n>6)return;call('here',[]).then(v2=>{after('here');try{if(JSON.parse(v2).loading)setTimeout(tick,2500)}catch(e){}}).catch(()=>{})};setTimeout(tick,2500)}catch(e){}}

  const api={
    // ---- trạng thái (lưu trên máy, gửi kèm mỗi lần gọi) ----
    setState(s){s=typeof s==='string'?JSON.parse(s):s;if(s.water)st.water=s.water;if(s.fish)st.fish=s.fish;if(s.methods)st.methods=s.methods;
      if(s.manual)st.store.manual={...(st.store.manual||{}),...s.manual};save();return'ok'},
    async setPlace(loc){loc=typeof loc==='string'?JSON.parse(loc):loc;st.loc=loc;save();
      try{const v=await call('setPlace',[loc],false);after('dash','here','map');return v}catch(e){after('dash');return status()}},
    warm(loc){loc=typeof loc==='string'?JSON.parse(loc):loc;if(loc){st.loc=loc;save()}return status()},
    async refresh(){try{const v=await call('refresh',[],false);after('dash','here');return v}catch(e){return status()}},
    async boot(){await loadCfg();return'ok'},
    async prefetch(){return'ok'},hereLoad(){return'ok'},async cdSync(){return'ok'},
    setManual(m){m=typeof m==='string'?JSON.parse(m):m;st.store.manual={...(st.store.manual||{}),...m};save();after('dash');return'ok'},
    async setDepth(d){const v=await call('setDepth',[d],false).catch(()=>null);after('dash','here');return v||'ok'},
    async setHab(h){const v=await call('setHab',[h],false).catch(()=>null);after('here');return v||'ok'},
    async setMyFish(keys){const v=await call('setMyFish',[keys],false).catch(()=>null);after('here');return v||'ok'},
    async here(){const v=await call('here',[]).catch(()=>null);if(v)pollHere(v);return v||'null'},
    // ---- Ống kính: ảnh (base64 JPEG ≤ 1024 px) → máy chủ AI; trả nguyên JSON máy chủ, lỗi mạng → {"error":"offline","offline":true} ----
    async lensVision(mode,b64,ref,ctx){let dev=sget('lens_dev');if(!dev){dev=Math.random().toString(36).slice(2)+Date.now().toString(36);sset('lens_dev',dev)}
      try{const r=await fetch(API+'/v1/vision',{method:'POST',headers:{'Content-Type':'application/json','x-cn-dev':dev},body:JSON.stringify({mode,img:b64,ref:ref||'none',state:st,ctx:ctx?(typeof ctx==='string'?JSON.parse(ctx):ctx):undefined})});
        const t=await r.text();if(r.ok)return t;let e='Máy chủ lỗi '+r.status;try{e=JSON.parse(t).error||e}catch(x){}return J({error:e,status:r.status})}
      catch(e){return J({error:'offline',offline:true})}},
    async lensJob(id){try{const r=await fetch(API+'/v1/vision/'+encodeURIComponent(id));return await r.text()}catch(e){return J({error:'offline',offline:true})}},
    status(){return status()},
    // địa chỉ máy chủ đang dùng (đọc từ CSDL app_data.cfg.api) – Swift mở trang công cụ /v2/ui
    apiBase(){return API},
  };
  // mọi hàm khác (dự báo, chi tiết loài, điểm câu, vùng nước, ô nhiễm, dòng chảy, cẩm nang…): gọi máy chủ, lỗi mạng → bản lưu
  return new Proxy(api,{get(t,name){if(name in t)return t[name];if(typeof name!=='string')return undefined;
    return (...args)=>call(name,args).then(v=>v==null?'null':v,()=>'null')}});
})();
// Swift gọi qua __cnCall(id, tên, tham số) → __nativeDone(id, kết quả, lỗi)
function __cnCall(id,name,args){let r;try{r=CN[name](...args)}catch(e){__nativeDone(id,null,String(e&&e.message||e));return}
  Promise.resolve(r).then(v=>__nativeDone(id,v==null?null:String(v),null),e=>__nativeDone(id,null,String(e&&e.message||e)))}

