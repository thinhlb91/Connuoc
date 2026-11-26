// Chạy engine (server/engine.js – máy chủ; hoặc client mỏng của app iOS) trong Node, giả lập đúng các hàm Swift cung cấp
// (fetch qua mạng thật, hẹn giờ, lưu trữ) – để test logic dùng chung web/iOS mà không cần iPhone.
process.env.TZ='Asia/Ho_Chi_Minh';   // như máy chủ: engine tính theo giờ Việt Nam
const vm=require('vm'),fs=require('fs'),path=require('path'),MF=require('./meteo-fixture');
// địa chỉ CSDL / máy chủ: không có trong repo – lấy từ biến môi trường / config.local.json (server/config.js)
const CFG=require('../server/config').load();
if(!CFG.db||!CFG.key)console.error('⚠️  Chưa cấu hình CN_SUPABASE_URL / CN_SUPABASE_KEY (config.local.json hoặc biến môi trường) – test cần CSDL sẽ lỗi');
// trang web (bản build chỉ có chỗ giữ chỗ) nhận cấu hình trước khi chạy script
const webCfg=pg=>pg.addInitScript(c=>{window.CONNUOC_CFG=c},CFG);
// Dữ liệu tham khảo (loài, điểm câu…) không còn đóng gói trong engine: lấy từ CSDL app_data.ref như app thật (1 lần / lượt test)
let REF_CACHE=null;
function refFromDB(){if(REF_CACHE)return REF_CACHE;
  const out=require('child_process').execFileSync(process.execPath,['-e',`fetch(process.env.CN_SUPABASE_URL+'/rest/v1/app_data?key=eq.ref&select=data',{headers:{apikey:process.env.CN_SUPABASE_KEY}}).then(r=>r.text()).then(t=>process.stdout.write(t))`],
    {env:{...process.env,NODE_USE_ENV_PROXY:'1',CN_SUPABASE_URL:CFG.db,CN_SUPABASE_KEY:CFG.key},maxBuffer:64e6});
  const j=JSON.parse(out.toString());if(!j[0])throw new Error('CSDL chưa có app_data.ref');return REF_CACHE=j[0].data}
function load(opts={}){
  const store=new Map(Object.entries(opts.seed||{}));const notes=[];
  const ctx=vm.createContext({Intl,__CN_CFG:CFG,__REF:opts.ref||refFromDB(),
    __nativeLog:s=>opts.log&&console.log('[js]',s),__nativeNotify:k=>notes.push(k),
    __nativeStoreGet:k=>store.has(k)?store.get(k):null,__nativeStoreSet:(k,v)=>{if(v==null)store.delete(k);else store.set(k,v)},
    __nativeTimer:(id,ms)=>setTimeout(()=>ctx.__fireTimer(id),ms),
    __nativeFetch:(id,url,method,hdr,body,binary)=>{
      if(opts.block&&opts.block.some(h=>url.includes(h))){setTimeout(()=>ctx.__fetchDone(id,'blocked by test',0,null,null,null));return}
      if(MF.isMeteo(url)&&!binary){fetch(url,{method,headers:JSON.parse(hdr||'{}')}).then(async r=>{const t=await r.text();if(MF.isLimit(r.status,t))throw 0;ctx.__fetchDone(id,null,r.status,t,null,'{}')})
        .catch(()=>ctx.__fetchDone(id,null,200,MF.fixture(url),null,'{"content-type":"application/json"}'));return}   // Open-Meteo hết hạn mức → dữ liệu mẫu
      fetch(url,{method,headers:JSON.parse(hdr||'{}'),body:body??undefined}).then(async r=>{const hh={};r.headers.forEach((v,k)=>hh[k]=v);
        if(binary){const b=Buffer.from(await r.arrayBuffer());ctx.__fetchDone(id,null,r.status,null,b.toString('base64'),JSON.stringify(hh))}
        else ctx.__fetchDone(id,null,r.status,await r.text(),null,JSON.stringify(hh))}).catch(e=>ctx.__fetchDone(id,String(e.message||e),0,null,null,null))}});
  // mặc định: engine đầy đủ của máy chủ (logic tính toán); opts.engine='client' → client mỏng đóng gói trong app iOS
  const src=fs.readFileSync(opts.engine==='client'?path.join(__dirname,'..','ios-native','ConNuoc','Resources','engine.js'):path.join(__dirname,'..','server','engine.js'),'utf8');
  const ch=src.split(/\n\/\/@@MODULE (\S+)\n/);for(let i=1;i<ch.length;i+=2)vm.runInContext(ch[i+1],ctx,{filename:ch[i]+'.js'});
  let cid=0;const pend=new Map();ctx.__nativeDone=(id,v,err)=>{const p=pend.get(id);pend.delete(id);err?p.rej(new Error(err)):p.res(v)};
  const call=(name,...a)=>new Promise((res,rej)=>{const id=++cid;pend.set(id,{res,rej});ctx.__cnCall(id,name,a)});
  const js=code=>vm.runInContext(code,ctx);
  return{ctx,call,js,notes,store}}
let pass=0,fail=0;
function check(name,ok,info){if(ok){pass++;console.log('  ✓',name,info?'– '+info:'')}else{fail++;console.log('  ✗',name,info?'– '+info:'')}}
function summary(){console.log(`\n${pass} đạt, ${fail} lỗi`);return fail}
module.exports={load,check,summary,MF,CFG,webCfg};
