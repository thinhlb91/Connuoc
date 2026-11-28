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
