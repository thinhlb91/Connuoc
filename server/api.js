#!/usr/bin/env node
// ================= MÁY CHỦ TÍNH TOÁN CON NƯỚC (chạy trên Oracle, sau Caddy HTTPS) =================
// Chạy NGUYÊN engine dự báo dùng chung (server/engine.js – build.py sinh từ src/: headless + mô-đun + ios-engine) trong vài
// ngữ cảnh vm (pool). App gửi {fn, args, state}: máy chủ đặt trạng thái (vị trí, loại nước, loài, cách câu, điều kiện tay,
// lựa chọn theo điểm câu) vào 1 ngữ cảnh rảnh, gọi CN[fn](...args), trả chuỗi JSON đúng như engine trên máy trả trước đây.
//  • Dữ liệu tham khảo: app_data.ref (CSDL) nạp lúc khởi động, tự nạp lại khi CSDL có bản mới.
//  • Gọi ra ngoài (Open-Meteo, KTTV, iNaturalist, GBIF, OBIS, Overpass, ô bản đồ, Supabase) đi qua bộ đệm DÙNG CHUNG theo URL
//    → nhiều người cùng khu vực chỉ tốn 1 lần tải; kết quả gọi hàm (không đổi trạng thái) đệm thêm vài phút.
//  • Không lưu gì gắn với người dùng (không tài khoản, không ghi nhật ký yêu cầu kèm toạ độ).
// Biến môi trường: PORT (8787), HOST (127.0.0.1), POOL (2), ENGINE (server/engine.js).
// Thử: curl -s localhost:8787/health · curl -s -XPOST localhost:8787/v1/call -d '{"fn":"catalog","args":[],"state":{}}'
// engine tính ngày, giờ cá ăn theo giờ ĐỊA PHƯƠNG của tiến trình → luôn chạy theo giờ Việt Nam, bất kể múi giờ của máy
process.env.TZ=process.env.CN_TZ||'Asia/Ho_Chi_Minh';
const http=require('http'),vm=require('vm'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const PORT=+(process.env.PORT||8787),HOST=process.env.HOST||'127.0.0.1',POOL=Math.max(1,+(process.env.POOL||2));
const ENGINE=process.env.ENGINE||path.join(__dirname,'engine.js');
const CFG=require('./config').need(['db','key']),DB=CFG.db,PUB=CFG.key;   // địa chỉ CSDL: /etc/connuoc.env (xem server/config.js)
// trạng thái người dùng gửi kèm (lưu trong store của engine theo khoá connuoc_<k>)
const STORE_KEYS=['habpick','myplace','depth','manual'];
// hàm được gọi từ xa; hàm đổi trạng thái thì không đệm kết quả
const SETTERS=new Set(['setState','setPlace','refresh','warm','setDepth','setHab','setMyFish','setManual','boot','prefetch','hereLoad','cdSync']);
const log=(...a)=>console.log(new Date().toISOString().slice(0,19),...a);

// ---------- bộ đệm gọi ra ngoài (dùng chung mọi ngữ cảnh, mọi người dùng) ----------
const FC=new Map();let fcBytes=0;const FC_MAX=+(process.env.FC_MAX_MB||400)*1048576;
function ttl(u){return /open-meteo\.com/.test(u)?20*60e3:/supabase\.co/.test(u)?5*60e3:/inaturalist|gbif|obis/.test(u)?6*3600e3:
  /overpass|openfreemap|tiles\.|arcgisonline|tile\.openstreetmap/.test(u)?24*3600e3:/kttv|nchmf/.test(u)?30*60e3:10*60e3}
function fcPut(k,v){const sz=(v.text||v.b64||'').length+200;if(sz>20e6)return;const o=FC.get(k);if(o){fcBytes-=o.sz;FC.delete(k)}
  v.sz=sz;FC.set(k,v);fcBytes+=sz;while(fcBytes>FC_MAX&&FC.size){const [k0,o0]=FC.entries().next().value;FC.delete(k0);fcBytes-=o0.sz}}
const inflight=new Map();
// Open-Meteo miễn phí có hạn mức theo IP mỗi ngày, mà mọi người dùng giờ chung IP máy chủ → làm tròn toạ độ về lưới 0,02° (~2 km,
// nhỏ hơn ô lưới mô hình thời tiết/biển) để người ở gần nhau dùng chung 1 lần tải
function normUrl(u){if(!/^https:\/\/(api|marine-api|flood-api)\.open-meteo\.com\//.test(u))return u;
  return u.replace(/([?&](?:latitude|longitude)=)(-?\d+(?:\.\d+)?)/g,(m,k,v)=>k+(Math.round(+v/0.02)*0.02).toFixed(2))}
const upstreamErr=v=>v.status>=400||(v.text&&v.text.length<400&&/"error"\s*:\s*true/.test(v.text));
const METNO=require('./intel/metno');
// M0: CN_WX=metno → dự báo thời tiết lấy từ MET Norway (cho phép thương mại) thay Open-Meteo miễn phí (chỉ phi thương mại)
async function metnoAsOpenMeteo(url){const c=METNO.forecastCoords(url);const k='t metno '+c.lat.toFixed(2)+','+c.lon.toFixed(2);const o=FC.get(k);
  if(o&&Date.now()-o.at<30*60e3)return o;try{const j=await METNO.fetchMetno(c.lat,c.lon);const v={at:Date.now(),status:200,headers:JSON.stringify({'content-type':'application/json'}),text:JSON.stringify(j)};fcPut(k,v);return v}
  catch(e){if(o)return o;throw e}}
async function cachedFetch(url,method,hdr,body,binary){if(process.env.CN_WX==='metno'&&!binary&&METNO.forecastCoords(url))return metnoAsOpenMeteo(url);url=normUrl(url);const k=(binary?'b ':'t ')+url;const canCache=(method||'GET')==='GET'||/\/rpc\/pollution_for|overpass/.test(url);
  const key=canCache?k+(method==='POST'?' '+body:''):null;
  if(key){const o=FC.get(key);if(o&&Date.now()-o.at<ttl(url)){FC.delete(key);FC.set(key,o);return o}if(inflight.has(key))return inflight.get(key)}
  const p=(async()=>{const r=await fetch(url,{method,headers:hdr,body:body??undefined,signal:AbortSignal.timeout(30000)});const hh={};r.headers.forEach((v,kk)=>hh[kk]=v);
    const v={at:Date.now(),status:r.status,headers:JSON.stringify(hh)};if(binary)v.b64=Buffer.from(await r.arrayBuffer()).toString('base64');else v.text=await r.text();
    if(key&&!upstreamErr(v))fcPut(key,v);
    // nguồn lỗi / hết hạn mức → dùng bản cũ (≤ 24 giờ) nếu có, thay vì trả lỗi cho app
    else if(key&&upstreamErr(v)){const o=FC.get(key);if(o&&Date.now()-o.at<24*3600e3)return o}
    return v})();
  if(key){inflight.set(key,p);p.finally(()=>inflight.delete(key)).catch(()=>{})}return p}

// ---------- dữ liệu tham khảo ----------
let REF=null,refAt='';
async function loadRef(){const r=await fetch(`${DB}/rest/v1/app_data?key=eq.ref&select=data,updated_at`,{headers:{apikey:PUB}});const j=await r.json();
  if(!j[0])throw new Error('CSDL chưa có app_data.ref');return{data:j[0].data,at:j[0].updated_at}}

// ---------- ngữ cảnh engine ----------
function makeCtx(id){const store=new Map();
  const c={id,busy:false,locKey:'',locAt:0,store};
  // TextDecoder gốc của Node (vm không có sẵn → headless.js phải dùng bản JS chậm khi giải chuỗi UTF-8 của ô bản đồ)
  const ctx=c.ctx=vm.createContext({Intl,TextDecoder,__REF:REF,__CN_CFG:CFG,
    __nativeLog:()=>{},__nativeNotify:()=>{},
    __nativeStoreGet:k=>store.has(k)?store.get(k):null,__nativeStoreSet:(k,v)=>{if(v==null)store.delete(k);else store.set(k,v)},
    __nativeTimer:(tid,ms)=>setTimeout(()=>ctx.__fireTimer(tid),ms),
    __nativeFetch:(fid,url,method,hdr,body,binary)=>{let h={};try{h=JSON.parse(hdr||'{}')}catch(e){}
      cachedFetch(url,method||'GET',h,body,binary).then(v=>ctx.__fetchDone(fid,null,v.status,v.text??null,v.b64??null,v.headers),e=>ctx.__fetchDone(fid,String(e.message||e),0,null,null,null))}});
  const src=fs.readFileSync(ENGINE,'utf8');const ch=src.split(/\n\/\/@@MODULE (\S+)\n/);
  for(let i=1;i<ch.length;i+=2)vm.runInContext(ch[i+1],ctx,{filename:ch[i]+'.js'});
  c.js=code=>vm.runInContext(code,ctx);
  c.call=(fn,args)=>new Promise((res,rej)=>{const cid=Math.random().toString(36).slice(2);ctx.__done=ctx.__done||{};
    ctx.__done[cid]=(v,e)=>{delete ctx.__done[cid];e?rej(new Error(e)):res(v)};
    ctx.__nativeDone=(i,v,e)=>{const f=ctx.__done[i];if(f)f(v,e)};
    ctx.__cnCall(cid,fn,args)});
  return c}
let pool=[];const waiters=[];
function acquire(){const c=pool.find(x=>!x.busy);if(c){c.busy=true;return Promise.resolve(c)}return new Promise(r=>waiters.push(r))}
function release(c){const w=waiters.shift();if(w)w(c);else c.busy=false}
async function boot(){const r=await loadRef();REF=r.data;refAt=r.at;
  pool=Array.from({length:POOL},(_,i)=>makeCtx(i));await Promise.all(pool.map(c=>c.call('boot',[]).catch(()=>{})));
  log(`engine sẵn sàng: ${POOL} ngữ cảnh, ref ${refAt}`)}

// đặt trạng thái người dùng vào ngữ cảnh trước khi gọi hàm
async function apply(c,st,fn){st=st||{};
  c.js(STORE_KEYS.map(k=>`store.set(${JSON.stringify(k)},${JSON.stringify(st.store&&st.store[k]!=null?st.store[k]:null)})`).join(';'));   // 1 lần chạy vm thay vì 4
  const sel={water:st.water||'ngot',fish:Array.isArray(st.fish)?st.fish:[],methods:Array.isArray(st.methods)?st.methods:[],manual:st.store&&st.store.manual||{},ui:+st.ui||0};
  await c.call('setState',[JSON.stringify(sel)]);
  if(st.loc&&isFinite(st.loc.lat)&&isFinite(st.loc.lon)){const key=`${(+st.loc.lat).toFixed(4)},${(+st.loc.lon).toFixed(4)}`;
    const stale=Date.now()-c.locAt>20*60e3;
    if(fn==='setPlace'||fn==='refresh'){c.locKey=key;c.locAt=Date.now()}   // chính lệnh gọi sẽ tải dữ liệu vị trí
    else if(key!==c.locKey||stale){await c.call('setPlace',[JSON.stringify(st.loc)]);c.locKey=key;c.locAt=Date.now()}
    else c.js(`S.loc=${JSON.stringify(st.loc)}`)}
  // yêu cầu KHÔNG kèm vị trí: xoá vị trí của lượt trước trong ngữ cảnh dùng chung (trước đây giữ lại → người sau thấy
  // vị trí / tên nơi câu của người trước – lỗi quyền riêng tư, phát hiện 24/11/2026)
  else{c.js('S.loc=null');c.locKey='';c.locAt=0}}
const READ_STORE=`[${STORE_KEYS.map(k=>`store.get(${JSON.stringify(k)})`).join(',')}]`;
const readStore=c=>{const v=c.js(READ_STORE);return Object.fromEntries(STORE_KEYS.map((k,i)=>[k,v[i]]))};

// ---------- đệm kết quả hàm ----------
const RC=new Map();const RC_TTL=5*60e3;
const stateKey=st=>JSON.stringify([st&&st.loc&&[(+st.loc.lat).toFixed(3),(+st.loc.lon).toFixed(3)],st&&st.water,st&&st.fish,st&&st.methods,st&&st.store,st&&+st.ui||0]);   // ui: phiên bản giao diện app (app cũ/mới nhận JSON khác nhau)

async function handle(fn,args,st){
  if(typeof fn!=='string'||!/^[a-zA-Z]{2,30}$/.test(fn))throw Object.assign(new Error('hàm không hợp lệ'),{code:400});
  if(!Array.isArray(args)||JSON.stringify(args).length>8000)throw Object.assign(new Error('tham số không hợp lệ'),{code:400});
  const rk=SETTERS.has(fn)?null:fn+'|'+JSON.stringify(args)+'|'+stateKey(st);
  if(rk){const o=RC.get(rk);if(o&&Date.now()-o.at<RC_TTL)return o}
  const c=await acquire();
  try{if(!c.js(`typeof CN.${fn}==='function'`))throw Object.assign(new Error('không có hàm '+fn),{code:404});
    await apply(c,st,fn);const v=await Promise.race([c.call(fn,args),new Promise((_,rj)=>setTimeout(()=>rj(new Error('quá thời gian')),45000))]);
    const res={v:v==null?null:String(v),store:readStore(c),at:Date.now()};
    if(rk){RC.set(rk,res);if(RC.size>3000)RC.delete(RC.keys().next().value)}return res}
  finally{release(c)}}

// ---------- giới hạn tốc độ theo IP ----------
const RL=new Map();
function limited(ip){const now=Date.now(),w=RL.get(ip)||{t:now,n:0};if(now-w.t>60e3){w.t=now;w.n=0}w.n++;RL.set(ip,w);if(RL.size>20000)RL.clear();return w.n>240}

const send=(req,res,code,obj)=>{const s=JSON.stringify(obj);const gz=/gzip/.test(req.headers['accept-encoding']||'')&&s.length>1024;
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type, x-cn-dev','Cache-Control':'no-store',...(gz?{'Content-Encoding':'gzip'}:{})});
  res.end(gz?zlib.gzipSync(s):s)};
// ---------- /v1/fetch: app web/Android lấy dữ liệu ngoài QUA máy chủ (bộ đệm dùng chung) – chỉ các nguồn dữ liệu công cộng app dùng ----
const PROXY_HOSTS=/^(api|marine-api|flood-api)\.open-meteo\.com$|^api\.inaturalist\.org$|^api\.gbif\.org$|^api\.obis\.org$|^overpass-api\.de$|^overpass\.private\.coffee$|^overpass\.kumi\.systems$/;
function proxy(req,res){let u;try{u=new URL(new URL(req.url,'http://x').searchParams.get('u'))}catch(e){return send(req,res,400,{error:'url lỗi'})}
  if(u.protocol!=='https:'||!PROXY_HOSTS.test(u.hostname))return send(req,res,403,{error:'nguồn không được phép'});
  const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();if(limited(ip))return send(req,res,429,{error:'quá nhiều yêu cầu'});
  let b='';req.on('data',d=>{b+=d;if(b.length>64e3)req.destroy()});
  req.on('end',async()=>{try{const h=req.method==='POST'?{'Content-Type':req.headers['content-type']||'application/x-www-form-urlencoded'}:{};
      const v=await cachedFetch(u.href,req.method==='POST'?'POST':'GET',h,req.method==='POST'?b:undefined,false);let ct='application/json';try{ct=JSON.parse(v.headers)['content-type']||ct}catch(e){}
      const gz=/gzip/.test(req.headers['accept-encoding']||'')&&v.text.length>1024;
      res.writeHead(v.status,{'Content-Type':ct,'Access-Control-Allow-Origin':'*','Cache-Control':'no-store',...(gz?{'Content-Encoding':'gzip'}:{})});res.end(gz?zlib.gzipSync(v.text):v.text)}
    catch(e){send(req,res,502,{error:String(e.message||e)})}})}

// ---------- /v1/vision: Ống kính (ảnh → dịch vụ AI trên máy connuoc-ai → quy tắc lens.js trong engine) ----------
// Ảnh chỉ nằm trong RAM khi xử lý, không ghi đĩa, không ghi log. Giới hạn lượt theo ngày cho mỗi máy (mã ngẫu nhiên x-cn-dev + IP).
//  POST /v1/vision {mode:'fish', img, state, ref}  → {v (JSON kết quả), raw:{fishBox,refBox,w,h,ms}}
//  POST /v1/vision {mode:'spot', img, state}       → {v (kết quả NHANH ~2 s, v.pending), raw, left, job:{id,pos,eta}}
//      MỘT lần bấm: /spot nhanh (CLIPSeg + tách rác + điểm CLIP, không Florence-2) trả ngay, đồng thời xếp hàng "giám khảo" Qwen3-VL (/judge);
//      app hỏi GET /v1/vision/<job.id> tới khi done → v là kết quả CUỐI (đã gộp bảng chấm), judge là bảng chấm thô. Tính 1 lượt.
//      Giám khảo lỗi → dò chỗ câu bằng Florence-2 (/spot đầy đủ) để vẫn có chỗ câu, job.judgeErr báo lỗi.
//  POST /v1/vision {mode:'deep', img, state, ctx}  → {id, pos, eta}   (app cũ: "phân tích sâu" – nay chạy cùng giám khảo, trả dạng cũ)
//  GET  /v1/vision/<id>                             → {status:'queue'|'run'|'done'|'error', pos, eta, v, judge, judgeErr}
const VISION_URL=(process.env.VISION_URL||'').replace(/\/$/,''),VISION_TOKEN=process.env.VISION_TOKEN||'';
const LIM={fish:+(process.env.LENS_FAST_DAY||30),spot:+(process.env.LENS_FAST_DAY||30),deep:+(process.env.LENS_DEEP_DAY||5)};
const VL=new Map();
const vday=()=>new Date().toISOString().slice(0,10);
function visionQuota(id,mode,take){const d=vday();let o=VL.get(id);if(!o||o.d!==d){o={d,fish:0,spot:0,deep:0};VL.set(id,o)}if(VL.size>50000)VL.clear();
  const used=mode==='deep'?o.deep:o.fish+o.spot,lim=LIM[mode];if(used>=lim)return{ok:false,left:0,lim};if(take)o[mode]++;return{ok:true,left:lim-used-(take?1:0),lim}}
async function visionPost(path,body,ms){if(!VISION_URL)throw Object.assign(new Error('Chức năng phân tích ảnh chưa bật'),{code:503});
  let r;try{r=await fetch(VISION_URL+path,{method:'POST',headers:{'Content-Type':'application/json','X-Vision-Token':VISION_TOKEN},body:JSON.stringify(body),signal:AbortSignal.timeout(ms)})}
  catch(e){throw Object.assign(new Error(e.name==='TimeoutError'?'Máy chủ phân tích ảnh quá thời gian':'Máy chủ tạm thời không phân tích được'),{code:503})}
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok)throw Object.assign(new Error((j&&j.error)||'Máy chủ phân tích ảnh lỗi '+r.status),{code:r.status===400?400:503});return j}
let LENS_CANDS=null,LENS_Q=null;
// gần như không có mặt nước (CLIPSeg < 2%) → không cần giám khảo. Ngưỡng thấp hơn lensNoWater (8%) vì CLIPSeg hụt ~5% ảnh
// (nước bị bèo phủ, nước đen) – giám khảo nhìn thấy nước thì lensSpotResult bỏ cờ noWater.
const lensNoWaterRaw=raw=>!!raw&&raw.waterFrac!=null&&raw.waterFrac<.02&&!raw.captionWater;
async function lensLists(){if(!LENS_CANDS){LENS_CANDS=JSON.parse((await handle('lensCands',[],{})).v);LENS_Q=JSON.parse((await handle('lensQueries',[],{})).v)}return{names:LENS_CANDS,queries:LENS_Q}}
const JOBS=new Map(),JQ=[];let jRun=null,jAvg=+(process.env.DEEP_AVG_S||60)*1000;
function jobView(j){const now=Date.now(),runLeft=jRun?Math.max(5e3,jAvg-(now-jRun.t0)):0;let pos=null,eta=null;
  if(j.status==='run'){pos=0;eta=now+runLeft}else if(j.status==='queue'){const i=JQ.indexOf(j);pos=i+1+(jRun?1:0);eta=now+runLeft+(i+1)*jAvg}
  return{id:j.id,status:j.status,pos,eta,v:j.v||null,error:j.error||null,judge:j.judge||null,judgeErr:j.judgeErr||null}}
// bảng chấm theo mã băm ảnh (gửi lại đúng ảnh cũ → không chạy lại mô hình); chỉ giữ bảng chấm, không giữ ảnh
const JC=new Map();const imgKey=img=>require('crypto').createHash('sha256').update(img).digest('base64url');
function jcPut(k,v){JC.set(k,{v,t:Date.now()});if(JC.size>300)JC.delete(JC.keys().next().value)}
function jcGet(k){const e=JC.get(k);return e&&Date.now()-e.t<6*3600e3?e.v:null}
async function judgeDone(j,judge){j.judge=judge;const out=await handle('lensSpot',[JSON.stringify({...j.raw,judge,pending:false})],j.st);j.v=out.v;j.status='done';
  // Ống kính: người dùng BẬT "đóng góp" → lưu kết quả cuối (không ảnh, toạ độ làm tròn ~100 m) vào observations
  if(j.consent&&INTEL_DB&&j.loc)try{const o=require('./intel/watch').toObservation(out.v,{lat:j.loc.lat,lon:j.loc.lon,consent:true});if(o)await INTEL_DB.insert('observations',o)}catch(e){}}
async function jobWork(){if(jRun||!JQ.length)return;const j=jRun=JQ.shift();j.status='run';j.t0=Date.now();
  try{if(j.kind==='judge'){let judge=null;
      try{judge=await visionPost('/judge',{img:j.img},7*60e3);delete judge.ms;jcPut(j.key,judge)}
      catch(e){j.judgeErr=String(e.message||e);   // giám khảo lỗi → vẫn tìm chỗ câu bằng Florence-2 như trước
        try{const L=await lensLists();const r2=await visionPost('/spot',{img:j.img,queries:L.queries},120e3);j.raw={...j.raw,dets:r2.dets||[],captionWater:r2.captionWater}}catch(e2){}}
      await judgeDone(j,judge)}
    else{const r=await visionPost('/deep',{img:j.img,ctx:j.ctx},7*60e3);j.v=JSON.stringify(r);j.status='done'}
    jAvg=jAvg*.7+(Date.now()-j.t0)*.3}
  catch(e){j.status='error';j.error=String(e.message||e)}
  finally{j.img=null;j.st=null;j.done=Date.now();jRun=null;setImmediate(jobWork)}}
setInterval(()=>{const t=Date.now();for(const [k,j] of JOBS)if(j.done&&t-j.done>3600e3)JOBS.delete(k)},10*60e3).unref();
function visionRoute(req,res,ip){
  if(req.method==='GET'){const id=decodeURIComponent(req.url.slice('/v1/vision/'.length));const j=JOBS.get(id);return j?send(req,res,200,jobView(j)):send(req,res,404,{error:'không có (đã hết hạn)'})}
  if(req.method!=='POST')return send(req,res,405,{error:'POST'});
  const dev=String(req.headers['x-cn-dev']||'').slice(0,40).replace(/[^\w-]/g,'');
  let b='',big=false;req.on('data',d=>{if(big)return;b+=d;if(b.length>1.7e6){big=true;b=''}});
  req.on('end',async()=>{if(big)return send(req,res,400,{error:'Ảnh phải là JPEG, tối đa 1,2 MB'});let q;try{q=JSON.parse(b)}catch(e){return send(req,res,400,{error:'JSON lỗi'})}
    const mode=q.mode;if(!['fish','spot','deep'].includes(mode))return send(req,res,400,{error:'mode không hợp lệ'});
    const img=typeof q.img==='string'?q.img.replace(/^data:image\/jpeg;base64,/,''):'';
    if(!img||img.length>1.6e6||!img.startsWith('/9j/'))return send(req,res,400,{error:'Ảnh phải là JPEG, tối đa 1,2 MB'});
    const qk=(dev||'-')+'|'+ip,qq=visionQuota(qk,mode,false);if(!qq.ok)return send(req,res,429,{error:mode==='deep'?`Hết lượt phân tích sâu hôm nay (${qq.lim} lượt)`:`Hết lượt phân tích hôm nay (${qq.lim} lượt)`,left:0});
    const st=q.state&&typeof q.state==='object'?q.state:{};
    try{if(mode==='deep'){if(JQ.length>=40)return send(req,res,503,{error:'Hàng chờ phân tích sâu đang đầy, thử lại sau'});
        const ctx={place:String(q.ctx&&q.ctx.place||'').slice(0,80),zones:(q.ctx&&Array.isArray(q.ctx.zones)?q.ctx.zones:[]).slice(0,3).map(x=>String(x).slice(0,60))};
        const id=require('crypto').randomBytes(9).toString('base64url');const j={id,img,ctx,status:'queue',at:Date.now()};JOBS.set(id,j);JQ.push(j);
        const left=visionQuota(qk,mode,true).left;setImmediate(jobWork);return send(req,res,200,{...jobView(j),left})}
      const L=await lensLists();let raw;
      if(mode==='fish'){raw=await visionPost('/fish',{img,names:L.names},120e3);raw.ref=typeof q.ref==='string'&&/^[a-z]{2,8}$/.test(q.ref)?q.ref:(raw.refKind||'none')}
      else raw=await visionPost('/spot',{img,queries:L.queries,fast:true},120e3);
      const left=visionQuota(qk,mode,true).left;
      // soi chỗ câu: xếp hàng giám khảo (hoặc lấy bảng chấm đã có của đúng ảnh này)
      let job=null,judge=null;
      if(mode==='spot'&&!lensNoWaterRaw(raw)){const key=imgKey(img);judge=jcGet(key);
        if(!judge&&JQ.length<40){const id=require('crypto').randomBytes(9).toString('base64url');
          job={id,kind:'judge',key,img,raw:{...raw,ms:undefined},st,status:'queue',at:Date.now(),consent:q.consent===true||!!(q.ctx&&typeof q.ctx==='object'&&q.ctx.consent===true),loc:st.loc&&isFinite(st.loc.lat)?{lat:+st.loc.lat,lon:+st.loc.lon}:null};JOBS.set(id,job);JQ.push(job);setImmediate(jobWork)}}
      const out=await handle(mode==='fish'?'lensFish':'lensSpot',[JSON.stringify({...raw,ms:undefined,judge:judge||undefined,pending:!!job})],st);
      send(req,res,200,{v:out.v,left,job:job?jobView(job):null,raw:{judge:judge||null,polClip:raw.polClip??null,fishBox:raw.fishBox||null,refBox:raw.refBox||null,refKind:raw.refKind||null,cands:raw.cands||null,scene:raw.scene||null,simMax:raw.simMax??null,open:raw.open||null,dets:raw.dets||null,waterRgb:raw.waterRgb||null,waterFrac:raw.waterFrac??null,captionWater:!!raw.captionWater,reflect:raw.reflect??null,trashPct:raw.trashPct??null,trashBoxes:raw.trashBoxes||null,w:raw.w,h:raw.h,ms:raw.ms}})}
    catch(e){send(req,res,e.code||500,{error:String(e.message||e)})}})}
// ---------- /v2: lớp bằng chứng có khoá (server/intel – M0–M7). /v1 giữ nguyên cho app ----------
const INTEL_DB=require('./intel/db').fromEnv();
const OVP_UA={'User-Agent':process.env.CN_UA||'ConNuoc/1.0','Content-Type':'application/x-www-form-urlencoded'};
const intelRoute=require('./intel/routes').makeRouter({db:INTEL_DB,
  call:async(fn,args,st)=>{const r=await handle(fn,args,st||{});return r&&r.v?JSON.parse(r.v):null},
  nominatim:async url=>{const v=await cachedFetch(url,'GET',{'User-Agent':process.env.CN_UA||'ConNuoc/1.0'},undefined,false);return v.status===200?JSON.parse(v.text):[]},
  overpass:async q=>{const v=await cachedFetch('https://overpass-api.de/api/interpreter','POST',OVP_UA,'data='+encodeURIComponent(q),false);return v.status===200?JSON.parse(v.text):{elements:[]}}});
const srv=http.createServer((req,res)=>{
  if(req.url.startsWith('/v2/')){const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();return intelRoute(req,res,ip)}
  if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, GET','Access-Control-Allow-Headers':'content-type, x-cn-dev','Access-Control-Max-Age':'86400'});return res.end()}
  if(req.url==='/health')return send(req,res,200,{ok:!!pool.length,pool:pool.length,busy:pool.filter(c=>c.busy).length,queue:waiters.length,ref:refAt,cache:{n:FC.size,mb:Math.round(fcBytes/1048576)}});
  if(req.url.startsWith('/v1/fetch?'))return proxy(req,res);
  if(req.url==='/v1/vision'||req.url.startsWith('/v1/vision/')){const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();if(limited(ip))return send(req,res,429,{error:'quá nhiều yêu cầu'});return visionRoute(req,res,ip)}
  if(req.url!=='/v1/call'||req.method!=='POST')return send(req,res,404,{error:'không có'});
  const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
  if(limited(ip))return send(req,res,429,{error:'quá nhiều yêu cầu'});
  let b='';req.on('data',d=>{b+=d;if(b.length>64e3){req.destroy()}});
  req.on('end',async()=>{let q;try{q=JSON.parse(b)}catch(e){return send(req,res,400,{error:'JSON lỗi'})}
    try{send(req,res,200,await handle(q.fn,q.args||[],q.state||{}))}
    catch(e){send(req,res,e.code||500,{error:String(e.message||e)})}})});

// nạp lại khi CSDL có dữ liệu tham khảo mới, hoặc khi engine.js / api.js đổi (git pull) → thoát để systemd khởi động lại
// + mọi tệp server/intel/*.js và src/entity.js (API /v2, app Hồ Sơ) – trước đây chỉ sửa /v2 thì máy chủ kéo mã về nhưng vẫn chạy bản cũ
const mt=f=>{try{return fs.statSync(f).mtimeMs}catch(e){return 0}};
const watched=()=>{let I=[];try{const d=path.join(__dirname,'intel');I=fs.readdirSync(d).filter(f=>f.endsWith('.js')).map(f=>path.join(d,f))}catch(e){}
  return[ENGINE,__filename,path.join(__dirname,'..','src','entity.js'),...I]};
const codeSig=()=>watched().map(f=>f+':'+mt(f)).join('|');const M0=codeSig();
setInterval(async()=>{if(codeSig()!==M0){log('mã đổi – khởi động lại');process.exit(0)}
  try{const r=await fetch(`${DB}/rest/v1/app_data?key=eq.ref&select=updated_at`,{headers:{apikey:PUB}});const j=await r.json();
    if(j[0]&&j[0].updated_at!==refAt){log('dữ liệu tham khảo mới – khởi động lại');process.exit(0)}}catch(e){}},5*60e3).unref();

if(require.main===module)boot().then(()=>srv.listen(PORT,HOST,()=>log(`API Con Nước: http://${HOST}:${PORT}`))).catch(e=>{console.error(e);process.exit(1)});
module.exports={boot,handle,srv,stats:()=>({pool:pool.length,fc:FC.size,jobs:JOBS.size,imgsHeld:[...JOBS.values()].filter(j=>j.img).length,judgeCache:JC.size})};
