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
