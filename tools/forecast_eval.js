#!/usr/bin/env node
// ĐO CHẤT LƯỢNG DỰ BÁO "CÁ ĂN" (baseline) – không sửa mô hình, chỉ đo.
//
// Dữ liệu: pha bắt nhập trong CSDL (app_data.congdong: giờ, toạ độ, loài, loại nước). Đây là dữ liệu CHỈ CÓ MẶT
// (chỉ ghi lần câu được, không ghi lần câu trượt) → KHÔNG tính được Brier / log loss của "xác suất cá ăn" theo nghĩa đen.
// Thay vào đó đo hai câu hỏi trả lời được một cách trung thực:
//
//  A. GIỜ TRONG NGÀY – mô hình có biết GIỜ NÀO cá ăn hơn mức "người ta hay đi câu giờ đó" không?
//     Mốc so sánh P0(h) = phân bố giờ của mọi pha bắt (học trên 80% pha bắt cũ) – tức thói quen đi câu.
//     Mô hình: P(h) ∝ P0(h) · s_h^β (s_h = điểm evalFish theo giờ của đúng loài, đúng ngày, đúng toạ độ).
//     Chỉ số: lợi log-likelihood trung bình mỗi pha bắt (nats) trên 20% pha bắt mới nhất. > 0 = mô hình thêm thông tin.
//  B. NGÀY ÂM LỊCH / TRĂNG – mô hình có biết NGÀY NÀO trong chu kỳ trăng tốt hơn không?
//     Thói quen đi câu (cuối tuần, nghỉ lễ dương lịch) gần như độc lập với pha trăng qua nhiều năm → mốc = đều 1/30.
//     Mô hình: P(ngày) ∝ (điểm trung bình ngày)^β trên cửa sổ 30 ngày quanh ngày câu.
//
// Giới hạn (ghi rõ trong báo cáo): chạy KHÔNG có thời tiết lịch sử (S.online=false, thời tiết cố định) → chỉ đo phần
// thay đổi theo thời gian của mô hình: solunar, ánh sáng/chạng vạng, trăng, con nước âm lịch, hiệu chỉnh giờ (calib).
// Mưa, gió, áp suất, nhiệt độ nước, sóng, triều theo giờ CHƯA được đo (cần dữ liệu thời tiết lưu trữ).
//
// Chạy: node tools/forecast_eval.js [--lunar 1500] [--max 0] [--out data/forecast_eval.json]
//   cần CN_SUPABASE_URL / CN_SUPABASE_KEY (đọc congdong + ref). CALIB_CD_FILE=<tệp json> để dùng bản congdong đã tải.
process.env.TZ='Asia/Ho_Chi_Minh';
const fs=require('fs'),path=require('path');
const {learn}=require('./calib_build');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:d};
const LUNAR_N=+arg('lunar',1500),MAX=+arg('max',0),OUT=arg('out',path.join(__dirname,'..','data','forecast_eval.json'));
const H=3600e3,TZ=7*H,CD_W=['ngot','lo','man'];

// ---- dữ liệu: giải mã giống src/catchdata.js (cdMerge) – mỗi pha bắt 6 số [lat·1e4, lon·1e4, Δphút, loài, cách câu, điểm] ----
function decode(D){const out=[];let t=0;const a=D.c;
  for(let i=0;i<a.length;i+=6){t=i?t-a[i+2]:a[i+2];const lat=a[i]/1e4,lon=a[i+1]/1e4;const s=D.sp[a[i+3]];const key=s&&s[3];
    if(!key||!(lat>=7&&lat<=24&&lon>=101&&lon<=118))continue;const w=D.w[a[i+5]];const f=s[2];
    const water=w?CD_W[w[4]]:f&1?'ngot':f&4?'man':'lo';const ms=(D.epoch+t*60)*1000;const d=new Date(ms+TZ);
    out.push({key,ms,lat,lon,water,h:d.getUTCHours(),m:d.getUTCMonth()})}
  return out.sort((x,y)=>x.ms-y.ms)}
async function congdong(cfg){if(process.env.CALIB_CD_FILE)return JSON.parse(fs.readFileSync(process.env.CALIB_CD_FILE,'utf8'));
  const r=await fetch(`${cfg.db}/rest/v1/app_data?key=eq.congdong&select=data`,{headers:{apikey:cfg.key}});const j=await r.json();
  if(!j[0])throw new Error('CSDL chưa có congdong');return j[0].data}

// ---- engine: nạp nguyên server/engine.js (như test), tắt mạng thời tiết → điều kiện "tay" cố định ----
function engine(){const {load}=require('../tests/harness');const E=load({block:['open-meteo','inaturalist','gbif','overpass','nominatim']});
  E.js(`globalThis.__CAL0=typeof CALIB!=='undefined'?CALIB:null;
    globalThis.__hourly=function(k,lat,lon,water,d0){
      if(!S.loc||S.loc.lat!==lat||S.loc.lon!==lon||S.water!==water){S.loc={lat,lon};S.water=water;for(const c of [condCache,dayCache])for(const x in c)delete c[x]}
      S.online=false;S.wx=null;S.mar=null;const v=[];for(let h=0;h<24;h++)v.push(evalFish(k,d0+h*H+30*MIN).p);return v};
    globalThis.__setCalib=function(c){CALIB=c};`);
  return E}
const day0=ms=>{const d=new Date(ms);d.setHours(0,0,0,0);return d.getTime()};
const mean=a=>a.reduce((x,y)=>x+y,0)/(a.length||1);
const round=(x,n=4)=>+x.toFixed(n);

// lợi LL trung bình của P ∝ P0·s^β so với P0, cho một tập (h, s[24])
function hourGain(items,P0,beta){let g=0;for(const it of items){const w=P0.map((p,h)=>p*Math.pow(it.s[h],beta));const Z=w.reduce((a,b)=>a+b,0);g+=Math.log(w[it.h]/Z)-Math.log(P0[it.h])}return g/(items.length||1)}
const BETAS=[0,0.25,0.5,0.75,1,1.5,2,3];
function fitBeta(items,P0){let best=0,bg=-Infinity;for(const b of BETAS){const g=hourGain(items,P0,b);if(g>bg){bg=g;best=b}}return best}
// chỉ số dễ đọc: % pha bắt rơi vào nhóm 25% giờ được mô hình xếp cao nhất trong ngày (ngẫu nhiên = 25%)
function topQuarter(items){let n=0;for(const it of items){const r=it.s.filter(x=>x>it.s[it.h]).length;if(r<6)n++}return items.length?n/items.length:0}
function hist(rows){const v=new Array(24).fill(1);for(const r of rows)v[r.h]++;const sm=v.map((x,i)=>0.25*v[(i+23)%24]+0.5*x+0.25*v[(i+1)%24]);const s=sm.reduce((a,b)=>a+b,0);return sm.map(x=>x/s)}

async function main(){const cfg=require('../server/config').load();
  let rows=decode(await congdong(cfg));if(MAX)rows=rows.slice(-MAX);
  const cut=Math.floor(rows.length*0.8),train=rows.slice(0,cut),test=rows.slice(cut);
  const P0=hist(train);const E=engine();
  const KNOWN=new Set(JSON.parse(E.js('JSON.stringify(Object.keys(FISH))')));
  const usable=r=>KNOWN.has(r.key)&&E.js(`!!BEHAV[${JSON.stringify(r.key)}]`);
  const t0=Date.now();
  // A. giờ trong ngày – mô hình gốc (không calib) trên mọi pha bắt; mô hình + calib học trên 80% cũ, chấm 20% mới
  const score=(set,cal)=>{E.ctx.__setCalib(cal);return set.filter(usable).map(r=>({...r,s:E.ctx.__hourly(r.key,r.lat,r.lon,r.water,day0(r.ms))}))};
  const trB=score(train,null),teB=score(test,null);
  const calTrain=(()=>{const L=learn(train);return{v:1,use:{hour:true,month:false},sp:L.sp}})();
  const teC=score(test,calTrain);
  const trC=score(train,calTrain);   // chỉ để chọn β cho bản có calib (cùng phía train)
  E.ctx.__setCalib(E.ctx.__CAL0);
  const bB=fitBeta(trB,P0),bC=fitBeta(trC,P0);
  const block=(items,beta)=>({n:items.length,gain_beta1:round(hourGain(items,P0,1)),beta_fit_on_train:beta,gain_beta_fit:round(hourGain(items,P0,beta)),top25_hit:round(topQuarter(items),3)});
  const byKey=(items,f)=>{const g={};for(const it of items)(g[f(it)]=g[f(it)]||[]).push(it);return g};
  const breakdown=(items,f,min)=>Object.fromEntries(Object.entries(byKey(items,f)).filter(([,v])=>v.length>=min).sort((a,b)=>b[1].length-a[1].length).map(([k,v])=>[k,{n:v.length,gain_beta1:round(hourGain(v,P0,1)),top25_hit:round(topQuarter(v),3)}]));
  const effortTop25=(()=>{const ord=P0.map((p,h)=>[p,h]).sort((a,b)=>b[0]-a[0]).slice(0,6).map(x=>x[1]);return round(test.filter(r=>ord.includes(r.h)).length/(test.length||1),3)})();
  const A={baseline:'P0 = phân bố giờ mọi pha bắt (80% cũ), tức thói quen đi câu',
    model:block(teB,bB),model_plus_calib:block(teC,bC),
    effort_prior_top25_hit:effortTop25,
    by_water:breakdown(teB,x=>x.water,100),by_species:breakdown(teB,x=>x.key,150)};
  // B. ngày trong chu kỳ trăng – mẫu cố định (mỗi k-th pha bắt) để giới hạn thời gian chạy
  const pool=rows.filter(usable);const step=Math.max(1,Math.floor(pool.length/LUNAR_N));const samp=pool.filter((_,i)=>i%step===0).slice(0,LUNAR_N);
  const lun=[];for(const r of samp){const d=day0(r.ms);const ms=[];for(let o=-14;o<=15;o++)ms.push(mean(E.ctx.__hourly(r.key,r.lat,r.lon,r.water,d+o*24*H)));lun.push({m:ms,i:14})}
  const lunGain=b=>mean(lun.map(x=>{const w=x.m.map(v=>Math.pow(v,b));const Z=w.reduce((a,c)=>a+c,0);return Math.log(w[x.i]/Z)-Math.log(1/30)}));
  const lunTop=mean(lun.map(x=>x.m.filter(v=>v>x.m[x.i]).length<8?1:0));
  const B={baseline:'đều 1/30 (đi câu gần như độc lập với pha trăng)',n:lun.length,gain_beta1:round(lunGain(1)),gain_beta3:round(lunGain(3)),top8of30_hit:round(lunTop,3),random_top8of30:round(8/30,3)};
  const res={v:1,generated:new Date().toISOString(),runtime_s:Math.round((Date.now()-t0)/1000),
    data:{catches:rows.length,usable:pool.length,train:train.length,test:test.length,from:new Date(rows[0].ms).toISOString().slice(0,10),to:new Date(rows[rows.length-1].ms).toISOString().slice(0,10),source:'app_data.congdong'},
    limits:['Dữ liệu chỉ có mặt (không có lần câu trượt): không tính Brier/log loss của xác suất tuyệt đối',
      'Không có thời tiết lịch sử: mưa, gió, áp suất, nhiệt độ nước, sóng, triều theo giờ chưa được đo',
      'Thời điểm ghi pha bắt có thể là giờ đăng, không phải giờ câu được; toạ độ là điểm câu'],
    hour_of_day:A,lunar_cycle:B};
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(res,null,1));return res}
module.exports={decode,hourGain,topQuarter,hist,fitBeta};
if(require.main===module)main().then(r=>{const A=r.hour_of_day,B=r.lunar_cycle;
  console.log(`forecast_eval: ${r.data.usable}/${r.data.catches} pha bắt dùng được · ${r.runtime_s}s`);
  console.log(`A. Giờ trong ngày (chấm ${A.model.n} pha bắt mới nhất, so với thói quen đi câu):`);
  console.log(`   mô hình gốc   : ${A.model.gain_beta1} nats/pha (β=1) · β tốt nhất trên train=${A.model.beta_fit_on_train} → ${A.model.gain_beta_fit} · top-25% giờ trúng ${(A.model.top25_hit*100).toFixed(1)}%`);
  console.log(`   + hiệu chỉnh  : ${A.model_plus_calib.gain_beta1} nats/pha (β=1) · β=${A.model_plus_calib.beta_fit_on_train} → ${A.model_plus_calib.gain_beta_fit} · top-25% ${(A.model_plus_calib.top25_hit*100).toFixed(1)}%`);
  console.log(`   (chỉ thói quen đi câu: top-25% giờ trúng ${(A.effort_prior_top25_hit*100).toFixed(1)}%)`);
  console.log(`B. Chu kỳ trăng (${B.n} pha bắt): ${B.gain_beta1} nats/pha (β=1), ${B.gain_beta3} (β=3) · ngày nằm trong 8/30 ngày tốt nhất: ${(B.top8of30_hit*100).toFixed(1)}% (ngẫu nhiên ${(B.random_top8of30*100).toFixed(1)}%)`);
  process.exit(0)}).catch(e=>{console.error(e);process.exit(1)});
