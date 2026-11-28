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
