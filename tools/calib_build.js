#!/usr/bin/env node
// Hiệu chỉnh mô hình "cá ăn" bằng dữ liệu lớn: 21.953 pha bắt có giờ câu (app_data.congdong) → hệ số theo GIỜ trong ngày và THÁNG
// cho từng loài → app_data.calib. Engine (src/calib.js + evalFish) nhân hệ số này vào điểm cá ăn.
//  • Khử thiên lệch "người câu đi vào giờ/tháng nào": hệ số = P(giờ | loài) / P(giờ | mọi loài) (tương tự cho tháng),
//    tức chỉ giữ phần KHÁC BIỆT riêng của loài so với thói quen đi câu chung.
//  • Làm mượt vòng (giờ ±1, tháng ±1), co về 1 theo cỡ mẫu (n/(n+K)), kẹp [0,7; 1,35]; chỉ loài có ≥ MIN pha bắt.
//  • Kiểm định ngược (backtest): học trên 80% pha bắt cũ, chấm trên 20% mới nhất – log-likelihood giờ/tháng câu được của
//    phân bố riêng loài so với phân bố chung; ghi vào calib.backtest. Dương = hiệu chỉnh có ích.
// Chạy: node tools/calib_build.js   (SUPABASE_SERVICE_ROLE_KEY=… thì ghi CSDL; không thì chỉ ghi data/calib.json)
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),DB=require('../server/config').load().db,PUB=require('../server/config').load().key;
const MIN=+(process.env.CALIB_MIN||40),K=+(process.env.CALIB_K||150),LO=0.7,HI=1.35,TZ=7*3600e3;
async function congdong(){if(process.env.CALIB_CD_FILE)return JSON.parse(fs.readFileSync(process.env.CALIB_CD_FILE,'utf8'));
  const r=await fetch(`${DB}/rest/v1/app_data?key=eq.congdong&select=data`,{headers:{apikey:PUB}});const j=await r.json();if(!j[0])throw new Error('CSDL chưa có congdong');return j[0].data}
// giải mã như catchdata.js cdMerge: mỗi pha bắt 6 số [lat·1e4, lon·1e4, Δphút (giảm dần), loài, cách câu, điểm]
function decode(D){const out=[];let t=0;const a=D.c;
  for(let i=0;i<a.length;i+=6){t=i?t-a[i+2]:a[i+2];const lat=a[i]/1e4,lon=a[i+1]/1e4;const s=D.sp[a[i+3]];const key=s&&s[3];
    if(!key||!(lat>=7&&lat<=24&&lon>=101&&lon<=118))continue;const ms=(D.epoch+t*60)*1000;const d=new Date(ms+TZ);out.push({key,ms,h:d.getUTCHours(),m:d.getUTCMonth()})}
  return out.sort((x,y)=>x.ms-y.ms)}
const smooth=(v)=>v.map((x,i)=>0.25*v[(i-1+v.length)%v.length]+0.5*x+0.25*v[(i+1)%v.length]);
const norm=v=>{const s=v.reduce((a,b)=>a+b,0)||1;return v.map(x=>x/s)};
function learn(rows){const allH=new Array(24).fill(1),allM=new Array(12).fill(1),by={};   // +1: làm trơn Laplace
  for(const r of rows){allH[r.h]++;allM[r.m]++;const b=by[r.key]||(by[r.key]={n:0,h:new Array(24).fill(0.5),m:new Array(12).fill(0.5)});b.n++;b.h[r.h]++;b.m[r.m]++}
  const PH=norm(smooth(allH)),PM=norm(smooth(allM)),sp={};
  for(const [k,b] of Object.entries(by)){if(b.n<MIN)continue;const w=b.n/(b.n+K);
    const f=(v,P)=>norm(smooth(v)).map((x,i)=>{const raw=x/P[i];return+Math.min(HI,Math.max(LO,1+(raw-1)*w)).toFixed(3)});
    sp[k]={n:b.n,h:f(b.h,PH),m:f(b.m,PM)}}
  return{sp,PH,PM}}
// log-likelihood trung bình mỗi pha bắt (nats) của phân bố riêng loài (P_chung × hệ số, chuẩn hoá) so với phân bố chung
function backtest(train,test){const L=learn(train);let dh=0,dm=0,n=0;
  for(const r of test){const c=L.sp[r.key];if(!c)continue;n++;
    const ph=norm(L.PH.map((p,i)=>p*c.h[i])),pm=norm(L.PM.map((p,i)=>p*c.m[i]));dh+=Math.log(ph[r.h]/L.PH[r.h]);dm+=Math.log(pm[r.m]/L.PM[r.m])}
  return{n,hour:+(dh/(n||1)).toFixed(4),month:+(dm/(n||1)).toFixed(4)}}
async function build(){const rows=decode(await congdong());const cut=Math.floor(rows.length*0.8);
  const bt=backtest(rows.slice(0,cut),rows.slice(cut));const L=learn(rows);
  // chỉ bật phần qua được kiểm định ngược (log-likelihood trên dữ liệu chưa học > 0)
  return{v:1,updated:new Date().toISOString(),n:rows.length,species:Object.keys(L.sp).length,params:{MIN,K,LO,HI},use:{hour:bt.hour>0,month:bt.month>0},
    backtest:{...bt,split:'80% cũ học / 20% mới nhất chấm',train:cut,test:rows.length-cut,from:new Date(rows[0].ms).toISOString().slice(0,10),to:new Date(rows[rows.length-1].ms).toISOString().slice(0,10)},sp:L.sp}}
module.exports={build,decode,learn,backtest};
if(require.main===module)(async()=>{const c=await build();fs.mkdirSync(path.join(ROOT,'data'),{recursive:true});fs.writeFileSync(path.join(ROOT,'data','calib.json'),JSON.stringify(c));
  console.log(`calib: ${c.n} pha bắt · ${c.species} loài đủ mẫu · backtest ${c.backtest.n} pha bắt: ${c.backtest.hour} nats/pha (giờ – ${c.use.hour?'BẬT':'tắt'}), ${c.backtest.month} nats/pha (tháng – ${c.use.month?'BẬT':'tắt'})`);
  const KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!KEY)return console.log('Không có SUPABASE_SERVICE_ROLE_KEY: chỉ ghi data/calib.json');
  const H={apikey:KEY,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'};if(!KEY.startsWith('sb_'))H.Authorization='Bearer '+KEY;
  const r=await fetch(DB+'/rest/v1/app_data?on_conflict=key',{method:'POST',headers:H,body:JSON.stringify([{key:'calib',data:c,source:'tools/calib_build.js – hiệu chỉnh từ pha bắt',updated_at:c.updated}])});
  if(!r.ok)throw new Error('ghi CSDL '+r.status);console.log('↑ CSDL app_data.calib')})().catch(e=>{console.error(e);process.exit(1)});
