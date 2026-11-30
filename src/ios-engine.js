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
