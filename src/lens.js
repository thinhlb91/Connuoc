// ================= ỐNG KÍNH: QUY TẮC (dùng chung web, máy chủ, test – không dùng DOM) =================
// Máy chủ AI chỉ trả "thấy gì" (vật thể + khung, xác suất loài). Mọi quyết định – chỗ thả mồi, loài hợp, cảnh báo độc,
// có ăn được không, chì bao nhiêu – nằm ở đây, cố định và kiểm thử được.
// Toạ độ trên ảnh: tỉ lệ 0–1 (x theo chiều ngang, y theo chiều dọc).

const lensClamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,+v||0));
// ---- an toàn: tên khoa học / khoá FISH → mục LENS_SAFE ----
function lensSafeOf(keyOrSci){if(!keyOrSci)return null;const s=String(keyOrSci);
  for(const e of LENS_SAFE){if(e.key&&e.key===s)return e;if(e.sci.some(p=>s===p||s.startsWith(p+' ')))return e}
  return null}
// ---- tên AI trả về → khoá FISH (khớp tên khoa học, giống, họ) ----
function lensKeyOf(name){if(!name)return null;if(typeof FISH!=='undefined'&&FISH[name])return name;
  const k=typeof speciesFor==='function'?speciesFor(name):null;if(k)return k;
  if(typeof SCI!=='undefined'){const g=String(name).split(' ')[0];for(const kk in SCI){const s=SCI[kk];if(s[0]===name||s[0].split(/[ /]/)[0]===g)return kk}}
  return null}
const lensFishName=k=>k&&typeof FISH!=='undefined'&&FISH[k]?FISH[k].n:null;

// ---- kết quả nhận diện cá ----
// cands: [{name (tên khoa học hoặc khoá FISH), p (0–1)}] từ máy chủ; local: {khoáFISH: điểm bằng chứng tại chỗ (0–100+)}
// trả: {top:[{key,name,sci,p,local}], uncertain, warn (mục LENS_SAFE nguy hiểm nhất ≥ 10%), edible, protected}
// ---- tầng 2: nhận diện mở rộng (mọi loài cá, máy AI trả raw.open) – dùng khi ảnh có vẻ KHÔNG thuộc ~125 loài của app ----
// open: {sp:[[tên khoa học, tên tiếng Anh, họ, p]], fam:[[họ, tên tiếng Anh, p]], gen:[[chi, p]], inP}
// Dùng tầng 2 khi: hồ cá cảnh / dưới nước, hoặc bộ phân biệt của máy AI (server/vision/taxa/router.json, o.out) cho rằng ảnh KHÔNG thuộc
// ~125 loài của app. Đo 24/11/2026 (đánh giá chéo): chuyển nhầm 3,7% ảnh trong danh sách (top-1 78,8% → ≥ 76,6%), bắt 75% ảnh ngoài danh sách.
// Máy AI chưa có bộ phân biệt (o.out null) → chỉ chuyển khi tầng 2 gần như chắc loài không thuộc danh sách (inP < 2%).
const LENS_OPEN_INP=.02;
function lensOpenUse(opt){const o=opt&&opt.open;if(!o||!Array.isArray(o.sp)||!o.sp.length)return false;
  return opt.scene==='aquarium'||o.out===true||(o.out==null&&+o.inP<LENS_OPEN_INP)}
const lensFamName=(f,en)=>typeof LENS_FAM_VI!=='undefined'&&LENS_FAM_VI[f]?'Họ '+LENS_FAM_VI[f]:'Họ '+f+(en?' ('+en+')':'');
function lensOpenResult(o,opt){
  const sp=o.sp.filter(x=>Array.isArray(x)&&x.length>=4),fam=(o.fam||[]).filter(x=>Array.isArray(x)&&x.length>=3),gen=(o.gen||[]).filter(x=>Array.isArray(x)&&x.length>=2);
  const safeOf=(sci,f)=>lensSafeOf(sci)||lensSafeOf(sci.split(' ')[0])||lensSafeOf(f);
  const top=sp.slice(0,3).map(([sci,en,f,p])=>{const key=lensKeyOf(sci),sf=safeOf(sci,f);
    return{key,name:(key&&lensFishName(key))||en||sci,sci,p:Math.round(p*100)/100,local:0,level:sf?sf.level:null,fam:f}});
  // cảnh báo: cộng xác suất theo mục LENS_SAFE trên cả loài (5) và họ (3) – lấy lớn hơn
  const m=new Map();for(const [sci,,f,p] of sp){const e=safeOf(sci,f);if(e)m.set(e,(m.get(e)||0)+p)}
  for(const [f,,p] of fam){const e=lensSafeOf(f);if(e)m.set(e,Math.max(m.get(e)||0,p))}
  const WTH={deadly:.10,venom:.25,protected:.5},rank={deadly:3,venom:2,protected:1};
  const w=[...m].filter(([e,p])=>p>=WTH[e.level]).sort((a,b)=>rank[b[0].level]-rank[a[0].level]||b[1]-a[1])[0];
  // bậc chắc nhất: loài ≥ 70% → loài; chi ≥ 70% → chi; họ ≥ 50% → họ; còn lại: chưa rõ
  // đo 24/11/2026, 378 ảnh loài ngoài danh sách: báo loài 23% ảnh (đúng 92%), chi 22% (89%), họ 35% (80%), chưa rõ 19%
  const s0=sp[0],g0=gen[0],f0=fam[0];let lv;
  const fv=f=>typeof LENS_FAM_VI!=='undefined'&&LENS_FAM_VI[f]?' (họ '+LENS_FAM_VI[f]+')':'';
  if(s0&&s0[3]>=.7)lv={rank:'species',n:top[0].name+(top[0].name!==s0[0]?' – '+s0[0]:'')+(top[0].key?'':fv(s0[2])),p:s0[3]};
  else if(g0&&g0[1]>=.7)lv={rank:'genus',n:'Chi '+g0[0]+(s0&&s0[0].startsWith(g0[0]+' ')?' · '+lensFamName(s0[2],'').replace(/^Họ /,'họ '):''),p:g0[1]};
  else if(f0&&f0[2]>=.5)lv={rank:'family',n:lensFamName(f0[0],f0[1])+(LENS_FAM_VI[f0[0]]?' – '+f0[0]:''),p:f0[2]};
  else lv={rank:null,n:'Chưa rõ họ',p:f0?f0[2]:0};
  const aqua=opt&&opt.scene==='aquarium';
  const d=(aqua?'Ảnh giống hồ cá cảnh / dưới nước. ':'')+'Cá này có vẻ không thuộc ~125 loài cá câu app nhận rõ – đây là nhận diện mở rộng trên mọi loài cá (iNaturalist), chắc nhất ở bậc họ; tên loài bên dưới chỉ để tham khảo.';
  return{top,uncertain:true,ood:{k:aqua?'aquarium':'open',n:lv.rank?lv.n+' · '+Math.round(lv.p*100)+'%':lv.n,d},open:{rank:lv.rank,p:Math.round(lv.p*100)/100},group:null,
    warn:w?{level:w[0].level,name:w[0].n,p:Math.round(w[1]*100)/100,msg:w[0].msg,todo:w[0].todo}:null,edible:false,protected:false}}

function lensFishResult(cands,local,opt){local=local||{};opt=opt||{};
  if(lensOpenUse(opt))return lensOpenResult(opt.open,opt);const pr=opt.prior||LENS_PRIOR;const g=new Map();
  for(const c of cands||[]){const p=+c.p;if(!(p>0))continue;const key=lensKeyOf(c.name);const id=key||String(c.name);
    const o=g.get(id)||{key,sci:key&&typeof SCI!=='undefined'&&SCI[key]?SCI[key][0]:c.name,p:0,safe:lensSafeOf(key)||lensSafeOf(c.name)};o.p+=p;g.set(id,o)}
  let arr=[...g.values()];const sr=arr.reduce((a,o)=>a+o.p,0)||1;for(const o of arr)o.raw=o.p/sr;   // xác suất gốc của mô hình (cho cảnh báo an toàn)
  // ưu tiên loài có ghi nhận tại chỗ (không loại loài khác: cá có thể không có trong dữ liệu)
  // + độ phổ biến ở Việt Nam (LENS_PRIOR): loài câu phổ biến ↑, loài hiếm / chỉ có ở hồ dịch vụ ↓ – KHÔNG áp cho loài độc (an toàn)
  // + loại nước nơi câu (opt.water: ngot/lo/man): loài không sống ở loại nước này ↓ (vd. cá trê ở ruộng/ao bị đoán là cá ngát, cá úc –
  //   2 loài nước lợ/mặn). Áp cả loài có gai độc: cảnh báo vẫn giữ vì tính theo xác suất GỐC (o.raw). Chỉ miễn loài độc chết người.
  //   opt.inland (nơi câu trong đất liền, không giáp biển): loài chỉ sống nước lợ/mặn gần như không thể có → × 0,05.
  //   opt.scene='aquarium' (máy AI thấy hồ cá cảnh / thuỷ sinh / dưới nước): không phải chỗ câu → bỏ trọng số loại nước & ghi nhận tại chỗ,
  //   kết quả luôn "chưa chắc" + ood (cá cảnh không nằm trong ~125 loài cá câu mô hình biết; vd. hồ nước mặn bị đoán "cá chép").
  const aqua=opt.scene==='aquarium';
  const wt=opt.water,fw=k=>typeof FISH!=='undefined'&&k&&FISH[k]&&Array.isArray(FISH[k].w)?FISH[k].w:null;
  const habF=k=>{const w=fw(k);if(!w)return 1;if(opt.inland&&!w.includes('ngot'))return LENS_HAB_FAR;return !wt||w.includes(wt)?1:LENS_HAB_OFF};
  for(const o of arr){const s=aqua?0:o.key&&local[o.key]||0;o.local=s;const dead=o.safe&&o.safe.level==='deadly';
    const w0=aqua||dead||o.safe&&o.safe.level==='venom'?1:(pr[o.key]||pr[o.sci]||1);o.hab=dead||aqua?1:habF(o.key);
    o.w=o.p*w0*o.hab*(1+Math.min(1,s/100)*.6)}
  const sw=arr.reduce((a,o)=>a+o.w,0)||1;for(const o of arr)o.p=o.w/sw;
  arr.sort((a,b)=>b.p-a.p);
  const rank={deadly:3,venom:2,protected:1};
  // cảnh báo: loài độc có ≥ 10% khả năng, kể cả khi không đứng đầu
  // cảnh báo theo xác suất GỐC hoặc sau trọng số, cái nào lớn hơn – trọng số độ phổ biến không được làm mất cảnh báo cá độc
  const WTH={deadly:.10,venom:.25,protected:.5};   // độc chết người: từ 10%; gai độc nhẹ: từ 25%; quý hiếm: chỉ khi gần chắc
  let warn=arr.filter(o=>o.safe&&Math.max(o.p,o.raw)>=WTH[o.safe.level]).sort((a,b)=>rank[b.safe.level]-rank[a.safe.level]||b.p-a.p)[0]||null;
  const top=arr.slice(0,3).map(o=>({key:o.key,name:lensFishName(o.key)||(o.safe&&o.safe.n)||o.sci,sci:o.sci,p:Math.round(o.p*100)/100,local:o.local,level:o.safe?o.safe.level:null}));
  const t0=top[0];
  // nhóm hay nhầm: loài đầu + loài thứ 2 cùng nhóm, chênh < 20% → báo theo nhóm (xác suất cả nhóm) "nhiều khả năng loài đầu"
  const g0=t0&&LENS_GROUP_OF[t0.key],G=g0&&LENS_GROUPS[g0];let group=null;
  if(G&&top[1]&&LENS_GROUP_OF[top[1].key]===g0&&t0.p-top[1].p<.2){const gp=arr.filter(o=>LENS_GROUP_OF[o.key]===g0).reduce((a,o)=>a+o.p,0);
    group={key:g0,n:G.n,p:Math.round(gp*100)/100,likely:t0.name}}
  // cảnh báo gai độc của loài CÙNG NHÓM nhưng không sống ở nơi này (vd. cá ngát ở ao nước ngọt trong đất liền) → lời dặn chung của nhóm,
  // không gọi đích danh loài không có ở đây. Độc chết người (cá nóc…) không bao giờ đổi.
  if(warn&&warn.safe.level==='venom'&&warn.hab<1&&LENS_GROUP_OF[warn.key]&&LENS_GROUP_OF[warn.key]===g0&&G.safe)warn={safe:G.safe,p:warn.p,raw:warn.raw};
  // chắc chắn: loài đầu ≥ 50%, hoặc chắc về nhóm (≥ 70%) và loài đầu ≥ 35%
  const uncertain=aqua||!t0||(t0.p<.5&&!(group&&group.p>=.7&&t0.p>=.35));
  const deadly=warn&&warn.safe.level==='deadly';const prot=t0&&!uncertain&&t0.level==='protected';
  // "ăn được" chỉ khi chắc chắn (≥ 60%) và không có khả năng độc chết người ≥ 10%
  const edible=!aqua&&!!t0&&t0.p>=.6&&!deadly&&!prot&&t0.level!=='deadly';
  const ood=aqua?{k:'aquarium',n:'Giống hồ cá cảnh / ảnh dưới nước',d:'App chỉ nhận diện ~125 loài cá câu ở Việt Nam. Cá cảnh (cá thiên thần, cá đuôi gai, cá hề…) không có trong danh sách nên các tên dưới đây chỉ là loài trông gần giống nhất, nhiều khả năng sai.'}:null;
  return{top,uncertain,ood,group,warn:warn?{level:warn.safe.level,name:warn.safe.n,p:Math.round(Math.max(warn.p,warn.raw)*100)/100,msg:warn.safe.msg,todo:warn.safe.todo}:null,edible,protected:prot}}

// ---- đo cá: 2 chấm đầu/đuôi + 2 chấm vật so cỡ (toạ độ 0–1 trên ảnh rộng w, cao h pixel) ----
const LENS_HAB_OFF=0.35;   // loài không sống ở loại nước nơi câu: xác suất × 0,35
const LENS_HAB_FAR=0.05;   // nơi câu trong đất liền (không giáp biển), loài chỉ sống nước lợ/mặn: × 0,05
function lensLen(a,b,w,h){return Math.hypot((b[0]-a[0])*w,(b[1]-a[1])*h)}
// đường cong trơn (Catmull–Rom) qua các chấm đầu → giữa → đuôi; trả điểm mẫu (0–1) – dùng chung để VẼ và ĐO (cá nằm cong)
function lensCurve(pts,n=12){if(!pts||pts.length<3)return pts||[];const out=[pts[0]];
  for(let i=0;i<pts.length-1;i++){const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];
    for(let k=1;k<=n;k++){const t=k/n,t2=t*t,t3=t2*t;
      out.push([0,1].map(j=>0.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)))}}
  return out}
function lensBody(m){return[m.head,...(Array.isArray(m.mid)?m.mid.filter(p=>Array.isArray(p)&&p.length===2):[]),m.tail]}
function lensPathLen(pts,w,h){let L=0;for(let i=1;i<pts.length;i++)L+=lensLen(pts[i-1],pts[i],w,h);return L}
// chấm giữa dàn đều trên đoạn đầu–đuôi (ban đầu, hoặc khi người dùng chỉ kéo đầu/đuôi)
function lensMids(a,b,n=3){return Array.from({length:n},(_,i)=>{const t=(i+1)/(n+1);return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]})}
function lensMeasure(m,w,h,key){const R=LENS_REF[m&&m.ref]||LENS_REF.none;if(!m||!m.head||!m.tail||!R.cm||!m.refA||!m.refB)return null;
  const fp=lensPathLen(lensCurve(lensBody(m)),w,h),rp=lensLen(m.refA,m.refB,w,h);if(rp<8||fp<8)return null;
  const cm=fp/rp*R.cm;const [a,b]=LENS_SHAPE_AB[LENS_SHAPE[key]||'thuong'];const g=a*Math.pow(cm,b);
  // sai số: ~8% (đặt chấm, vật so cỡ không cùng mặt phẳng) – tối thiểu 1 cm
  return{cm:Math.round(cm*10)/10,err:Math.max(1,Math.round(cm*.08)),g:Math.round(g),small:cm<15}}
// khung con cá (0–1) → 2 chấm đầu/đuôi ban đầu theo trục dài của khung
function lensEnds(box){if(!box)return null;const [x0,y0,x1,y1]=box;const w=x1-x0,h=y1-y0;
  const e=w>=h?{head:[x0,(y0+y1)/2],tail:[x1,(y0+y1)/2]}:{head:[(x0+x1)/2,y0],tail:[(x0+x1)/2,y1]};e.mid=lensMids(e.head,e.tail);return e}
const lensFmtKg=g=>g>=1000?(Math.round(g/100)/10).toLocaleString('vi-VN')+' kg':Math.round(g/10)*10+' g';

// ---- màu nước: RGB trung vị vùng mặt nước → nhận xét ----
function lensWaterColor(rgb,reflect){if(!rgb||rgb.length<3)return null;
  // mặt nước phản chiếu trời / cây (chụp ngang) → màu trên ảnh không phải màu nước thật
  if(reflect!=null&&reflect>=.35)return{k:'phanchieu',n:'Màu nước khó đoán (phản chiếu)',d:'Mặt nước phản chiếu trời và cây nên ảnh không cho biết màu thật. Chụp chếch xuống sát bờ để thấy màu nước, hoặc chọn tình trạng nước thực tế bên dưới.'};const [r,g,b]=rgb.map(x=>x/255);const mx=Math.max(r,g,b),mn=Math.min(r,g,b),v=mx,s=mx?(mx-mn)/mx:0;
  let hue=0;if(mx!==mn){if(mx===r)hue=60*(((g-b)/(mx-mn))%6);else if(mx===g)hue=60*((b-r)/(mx-mn)+2);else hue=60*((r-g)/(mx-mn)+4)}if(hue<0)hue+=360;
  if(v<.18)return{k:'den',n:'Nước sẫm đen',warn:1,d:'Nước rất sẫm – có thể do bóng râm, đáy bùn sâu hoặc ô nhiễm. Xem thêm mùi và bọt.'};
  if(s<.15)return{k:'xam',n:'Nước xám đục',d:'Nước đục xám – thường do bùn lơ lửng sau mưa hoặc nước thải pha loãng.'};
  if(hue>=15&&hue<55)return{k:'phusa',n:'Nước đục phù sa',d:'Nước phù sa – cá ăn theo mùi nhiều hơn nhìn, nên dùng mồi tanh, mồi có mùi.'};
  if(hue>=55&&hue<170)return s>.35&&v<.6?{k:'tao',n:'Nước xanh rêu',warn:1,d:'Nước xanh rêu đậm – có thể tảo nở hoa, sáng sớm cá dễ thiếu ôxy, ăn kém.'}:{k:'xanh',n:'Nước xanh trong',d:'Nước khá trong – cá dè chừng, nên dùng dây nhỏ, câu xa bờ hoặc chỗ có bóng râm.'};
  return{k:'trong',n:'Nước trong',d:'Nước trong – nên câu chỗ có bóng râm, dây nhỏ.'}}

// ---- chỗ thả mồi từ vật thể nhìn thấy ----
// dets: [{k (khoá LENS_FEATS), box:[x0,y0,x1,y1], p, water (0–1: tỉ lệ khung chạm mặt nước, nếu máy chủ tính được)}]
// local: {khoáFISH: điểm tại chỗ}; water: 'ngot'|'lo'|'man'; trả tối đa 3 vùng + vật thể nguy cơ
function lensIoU(a,b){const ix=Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0])),iy=Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));const I=ix*iy;const U=(a[2]-a[0])*(a[3]-a[1])+(b[2]-b[0])*(b[3]-b[1])-I;return U>0?I/U:0}
function lensSpecies(featKey,local,water,n){const F=LENS_FEATS[featKey];if(!F)return[];const hasLocal=Object.keys(local||{}).length>0;
  const okW=k=>typeof FISH==='undefined'||!FISH[k]||!water||FISH[k].w.includes(water);
  let L=F.sp.filter(k=>okW(k)).map((k,i)=>({k,s:(local&&local[k]?40+Math.min(60,local[k]):0)+(F.sp.length-i)}));
  if(hasLocal){const inL=L.filter(x=>local[x.k]);if(inL.length)L=inL}
  return L.sort((a,b)=>b.s-a.s).slice(0,n||3).map(x=>({key:x.k,name:lensFishName(x.k)||x.k,local:!!(local&&local[x.k])}))}
function lensZones(dets,local,water,opt){opt=opt||{};const ok=[],risks=[];
  for(const d of dets||[]){const F=LENS_FEATS[d.k];if(!F||!d.box||d.box.length!==4)continue;
    const box=d.box.map(v=>lensClamp(v));if(box[2]-box[0]<.01||box[3]-box[1]<.01)continue;const p=lensClamp(d.p==null?.5:d.p);
    const touch=F.float||d.water==null?1:lensClamp(d.water);
    // nguy cơ: chỉ khi sát mặt nước (cống trên đường phố, "váng" trên con cá… không tính)
    if(F.risk){if(p>=.25&&(F.float?d.water==null||d.water>0||opt.captionWater:touch>=.02))risks.push({k:d.k,n:F.n,box,p,tip:F.tip});continue}
    if(touch<.05)continue;   // không chạm mặt nước → không phải chỗ thả mồi
    ok.push({k:d.k,box,p,score:F.w*p*(.4+.6*touch)})}
  ok.sort((a,b)=>b.score-a.score);const zones=[];
  for(const z of ok){if(zones.length>=3)break;if(zones.some(o=>lensIoU(o.box,z.box)>.3||o.k===z.k))continue;   // cùng loại chỉ 1 thẻ (trước: 2 thẻ "Rác, bọt…" y hệt)
   if(z.score<.12)continue;zones.push(z)}
  return{zones:zones.map((z,i)=>{const F=LENS_FEATS[z.k];const sp=lensSpecies(z.k,local,water,3);
      return{i:i+1,k:z.k,n:F.n,box:z.box,p:Math.round(z.p*100)/100,fit:z.score>=.6?'Rất hợp':z.score>=.35?'Hợp':'Thử được',why:F.why,tip:F.tip,layer:LAYER_N[F.lay]||'',species:sp,
        at:[(z.box[0]+z.box[2])/2,Math.min(.98,z.box[3]-(z.box[3]-z.box[1])*.15)]}}),
    risks:risks.sort((a,b)=>b.p-a.p).slice(0,3)}}
const LAYER_N=['tầng mặt','tầng giữa','tầng đáy'];
// ảnh không có mặt nước: vùng nước tách được < 8% VÀ câu mô tả ảnh không nhắc tới nước (tách vùng nước hay hụt khi nước trong / bị bèo phủ)
const lensNoWater=raw=>!!raw&&raw.waterFrac!=null&&raw.waterFrac<.08&&!raw.captionWater;
// RÁC NỔI: % rác trên mặt nước nhìn thấy trong ảnh (máy chủ: mô hình tách rác + trash.py; rác trên bờ không tính).
// Ngưỡng mức theo kiểm định trên ảnh có nhãn (docs/ONG_KINH.md): dưới LENS_TRASH_LV[0]% coi như không thấy, từ LENS_TRASH_LV[1]% là nhiều.
const LENS_TRASH_LV=[0.1,5];   // 0,1%: thấy ít nhất 1 mảng rác (chai, túi lẻ); chọn trên tập val (docs/ONG_KINH.md)
function lensTrash(pct,boxes){if(pct==null||!(pct>=0))return null;const p=Math.round(pct*10)/10,b=Array.isArray(boxes)?boxes.slice(0,12):[];
  const pt=p<10?p.toFixed(1).replace('.',','):Math.round(p)+'';
  const note='Tính trên phần mặt nước thấy trong ảnh; rác ở xa trông nhỏ hơn thật, rác trên bờ không tính.';
  if(p<LENS_TRASH_LV[0])return{k:'khong',n:'Không thấy rác nổi',d:'Mô hình không thấy rác trên mặt nước. '+note,warn:0,pct:p,boxes:[]};
  if(p<LENS_TRASH_LV[1])return{k:'it',n:`Có ít rác nổi (~${pt}% mặt nước)`,d:'Vài mảng rác trên mặt nước – khúc này có thể có nguồn thải. '+note,warn:1,pct:p,boxes:b};
  return{k:'nhieu',n:`Nhiều rác nổi (~${pt}% mặt nước)`,d:'Rác phủ từng mảng trên mặt nước: dấu hiệu nước tù, ô nhiễm – cá câu được ở đây nên cân nhắc trước khi ăn. '+note,warn:2,pct:p,boxes:b}}

// ---- MỨC Ô NHIỄM NHÌN THẤY (0–4): gộp mọi nguồn thành 1 kết luận, cả màn hình cùng 1 mức ----
// Nguồn: giám khảo Qwen3-VL (judge: dấu hiệu + mức + màu nước sát bờ), mô hình tách rác (trash), màu điểm ảnh (water),
// điểm ô nhiễm CLIP (polClip – dự phòng khi Qwen bận), dữ liệu nơi câu (siteRisk), người dùng báo (user: khoá LENS_USER_WATER).
// Điểm = tổng trọng số dấu hiệu (mỗi dấu hiệu tính 1 lần, nhiều nguồn cùng thấy thì ghi đủ nguồn) → ≥6 rất nặng, ≥4 nặng, ≥2 vừa, ≥1 nhẹ;
// mức cuối = max(mức theo điểm, mức mô hình chấm). Mô hình chấm ≥ 3 mà không nêu dấu hiệu nào → hạ còn 2 (tránh báo động không lý do).
// đo 24/11/2026: 2 ảnh kênh đen người dùng 0,992 / 0,997; 322 ảnh sông/kênh ATLANTIS: ≥ 0,9 chỉ 4 ảnh (2 ảnh cao nhất thật sự bẩn: xác ghe, rổ rác), ≥ 0,985 không ảnh nào
const LENS_POL_CLIP=[.9,.985];   // polClip ≥ 0,9: +1 điểm; ≥ 0,985: +2 (zero-shot, chỉ là dấu hiệu phụ)
function lensPollution(o){o=o||{};const J=o.judge&&typeof o.judge==='object'?o.judge:null;const S=new Map();
  const add=(k,src,w)=>{const D=LENS_JUDGE_SIGNS[k];if(!D)return;const e=S.get(k)||{k,n:D.n,w:0,smell:D.smell||0,src:[]};e.w=Math.max(e.w,w==null?D.w:w);if(!e.src.includes(src))e.src.push(src);S.set(k,e)};
  if(J)for(const k of J.signs||[])add(k,'AI');
  if(J&&(J.color==='black'||J.color==='dark_grey'))add('black_water','AI',J.color==='black'?2:1);
  const T=o.trash;if(T&&T.k==='nhieu')add('trash_dense','đo rác');else if(T&&T.k==='it'&&!S.has('trash_dense'))add('trash_some','đo rác');
  if(o.water&&o.water.k==='den'&&!S.has('black_water'))add('black_water','màu ảnh',1);   // chỉ màu điểm ảnh: có thể là bóng râm → 1 điểm
  if(o.water&&o.water.k==='tao')add('algae_bloom','màu ảnh');
  const pc=+o.polClip;if(pc>=LENS_POL_CLIP[0])add('clip','so ảnh mẫu',pc>=LENS_POL_CLIP[1]?2:1);
  if(o.siteRisk&&o.siteRisk.lv>=2)add('site','dữ liệu nơi này');
  if(o.user==='den')add('black_water','bạn báo',2);   // đen + hôi (người ở hiện trường báo) → tối thiểu mức nặng (dưới)
  if(o.user==='tao')add('algae_bloom','bạn báo');
  const signs=[...S.values()].sort((a,b)=>b.w-a.w);const score=signs.reduce((t,e)=>t+e.w,0);
  let lv=score>=6?4:score>=4?3:score>=2?2:score>=1?1:0;
  if(J&&J.level!=null){let jl=J.level;if(jl>=3&&!(J.signs||[]).length&&!(J.color==='black'||J.color==='dark_grey'))jl=2;lv=Math.max(lv,jl)}
  if(o.user==='den')lv=Math.max(lv,3);
  if(o.user==='ok'&&lv>=4&&!S.has('dead_fish'))lv=3;   // người ở hiện trường báo không mùi
  const sm=signs.reduce((t,e)=>t+e.smell,0);
  const smell=o.user==='den'?'Bạn báo nước hôi – khớp với dấu hiệu trên ảnh.':o.user==='ok'?'Bạn báo nước không mùi lạ.':
    sm>=4?'Gần như chắc chắn bốc mùi hôi thối (nước đen + bùn phân huỷ yếm khí).':sm>=2?'Nhiều khả năng có mùi hôi.':sm>=1?'Có thể có mùi.':null;
  const eatPic=lv>=3?2:lv>=2?1:0,eat=Math.max(eatPic,o.siteRisk&&o.siteRisk.lv||0);const L=LENS_POL_LV[lv];
  const src=[J?'AI xem ảnh':null,o.trash?'đo rác':null,o.siteRisk?'dữ liệu nơi câu':null,o.user?'bạn báo':null].filter(Boolean);
  return{lv,n:L.n,ic:L.ic,d:L.d,todo:L.todo,signs:signs.map(e=>({k:e.k,n:e.n,src:e.src.join(', ')})),score,smell,
    eat:{lv:eat,n:LENS_EAT_N[eat]},note:J&&J.note?J.note:null,pending:!J&&!!o.pending,src:src.join(' + ')}}
// kết quả soi chỗ câu đầy đủ (dùng chung máy chủ / iOS / web): raw từ /spot (+ raw.judge từ /judge khi xong)
function lensSpotResult(raw,local,water,opt){raw=raw||{};opt=opt||{};const J=raw.judge&&typeof raw.judge==='object'?raw.judge:null;
  const dets=(raw.dets||[]).slice();if(J)for(const z of J.spots||[])if(LENS_FEATS[z.k]&&Array.isArray(z.box))dets.push({k:z.k,box:z.box,p:.7,water:z.water==null?null:z.water});
  const r=lensZones(dets,local,water,{captionWater:raw.captionWater});
  let wc=lensWaterColor(raw.waterRgb,raw.reflect);const jc=J&&LENS_JUDGE_COLOR[J.color];
  // mô hình nhìn được nước sát bờ: tin mô hình khi ảnh phản chiếu / khi mô hình thấy nước bẩn hơn điểm ảnh
  if(jc&&(!wc||wc.k==='phanchieu'||(jc.warn||0)>(wc.warn||0)))wc={...jc,ai:1};
  r.water=wc;r.trash=lensTrash(raw.trashPct,raw.trashBoxes);r.waterFrac=raw.waterFrac==null?null:raw.waterFrac;
  r.noWater=lensNoWater(raw)&&!(J&&((J.spots||[]).length||(J.signs||[]).length||(J.color&&J.color!=='unsure')));
  r.siteRisk=opt.siteRisk||null;const base={judge:J,trash:r.trash,water:wc,polClip:raw.polClip,siteRisk:r.siteRisk,pending:!!opt.pending};
  r.pol=lensPollution(base);r.polBy={};for(const k of Object.keys(LENS_USER_WATER))r.polBy[k]=lensPollution({...base,user:k});
  if(r.pol.lv>=3)for(const z of r.zones){z.fit='Chỉ câu giải trí';z.tip+=' Nước ô nhiễm nặng – câu rồi thả, không giữ cá ăn.'}
  r.judged=!!J;r.pending=!J&&!!opt.pending;return r}

// ---- tốc độ nước → đồ nghề ----
function lensRig(v){v=Math.max(0,+v||0);const r=LENS_RIG.find(x=>v<x.max)||LENS_RIG[LENS_RIG.length-1];
  // tốc độ sát đáy ~ 80% mặt nước: đã tính sẵn vào bảng chì
  return{level:r.n,bottom:r.bottom,float:r.float,note:r.note}}
function lensCurrentFish(v,local,water){const flowing=v>=.25;const ks=Object.keys(local&&Object.keys(local).length?local:LENS_CURRENT);
  const okW=k=>typeof FISH==='undefined'||!FISH[k]||!water||FISH[k].w.includes(water);
  const like=ks.filter(k=>LENS_CURRENT[k]===(flowing?1:-1)&&okW(k)).slice(0,4),avoid=ks.filter(k=>LENS_CURRENT[k]===(flowing?-1:1)&&okW(k)).slice(0,2);
  return{like:like.map(k=>lensFishName(k)||k),avoid:avoid.map(k=>lensFishName(k)||k),flowing}}

// ---- dữ liệu tại chỗ cho Ống kính: điểm bằng chứng loài (engine "ở đây có cá gì") ----
function lensLocal(){const o={};try{if(typeof evidence==='function'&&S.loc)for(const [k,e] of evidence())o[k]=Math.round(e.s)}catch(e){}return o}
// khung giờ tốt hôm nay cho 1 loài (dùng mô hình giờ ăn của app) – null khi chưa có dữ liệu thời tiết
function lensBest(k){try{if(!S.loc||typeof evalFish!=='function')return null;const d0=dayStart(Date.now());const vals=[];
    for(let h=0;h<24;h++)vals.push(evalFish(k,d0+h*H+30*MIN).p);const w=bestWindows(vals,d0,Date.now())[0];
    return w?{from:d0+w.b*H,to:d0+w.e*H,p:w.avg}:null}catch(e){return null}}

// ---- người dùng tự báo tình trạng nước thật (ảnh không cho biết mùi; phản chiếu làm sai màu) ----
const LENS_USER_WATER={
  den:{n:'Nước đen, hôi',warn:2,d:'Nước đen, có mùi hôi là dấu hiệu ô nhiễm hữu cơ / nước thải: cá thường ăn kém, thiếu ôxy lúc sáng sớm. KHÔNG nên giữ cá ăn – câu giải trí rồi thả.'},
  phusa:{n:'Đục phù sa',warn:0,d:'Nước phù sa – cá ăn theo mùi nhiều hơn nhìn, nên dùng mồi tanh, mồi có mùi.'},
  tao:{n:'Xanh rêu (tảo)',warn:1,d:'Nước xanh rêu đậm – có thể tảo nở hoa, sáng sớm cá dễ thiếu ôxy, ăn kém; hạn chế giữ cá ăn.'},
  ok:{n:'Bình thường, không mùi',warn:0,d:'Nước không mùi lạ – vẫn nên xem thêm dữ liệu ô nhiễm nơi này.'}};
// ---- dữ liệu ô nhiễm nơi câu (tin báo, nguồn thải dọc dòng chảy, vùng ô nhiễm) – cùng cách tính lớp "An toàn ăn cá" ----
const LENS_EAT_N=['Ít rủi ro','Hạn chế ăn','Không nên ăn'];
// M4: ảnh chụp CHÍNH mặt nước → bắt vào dòng nước như khi chạm bản đồ (onWater) – cùng kết luận với bấm giữ / waterRisk (trước lệch Cao ↔ Trung bình)
async function lensWaterRisk(lat,lon,name){try{const hab=(typeof currentHab==='function'&&currentHab().hab)||'kenh';
    const run=(async()=>{await loadWQ();let F=null;await Promise.all([polFetch(lat,lon,name).catch(()=>null),flowQuick(lat,lon,true).then(x=>{F=x}).catch(()=>{})]);
      const FM=!!(F&&F.fa);const pol=FM?flowNews(F,lat,lon,name):polFor(lat,lon,name);let risk=null;try{risk=FM?flowRisk(F):await wqRisk(lat,lon)}catch(e){}
      const eat=eatAssess(hab,'',name||'',pol,risk);const tx=x=>String(x==null?'':x).replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
      return{lv:eat.lv,n:LENS_EAT_N[eat.lv],risk:risk&&risk.lvl?risk.lvl[0]:null,why:(eat.R||[]).slice(0,3).map(tx).filter(Boolean),news:(pol||[]).length}})();
    return await Promise.race([run,new Promise(r=>setTimeout(()=>r(null),10000))])}catch(e){return null}}

// ---- CHỤP THÔNG MINH (soi chỗ câu): khử phản chiếu bằng góc chụp + ghép nhiều khung ----
// Vật lý: mặt nước phản chiếu ~2% ánh sáng khi nhìn gần thẳng xuống (góc tới ≤ 40° so với phương thẳng đứng),
// ~6% ở 60°, > 20% khi chụp gần ngang → máy nghiêng xuống ≥ 50° so với phương ngang thì thấy được màu nước, vật dưới nước.
// Không phần mềm nào khôi phục được phần bị phản chiếu che hết trong 1 ảnh chụp ngang (cần kính lọc phân cực như kính câu cá).
// nới 23/11/2026 (50° / 2,5° / 0,8 s quá chặt – tay cầm rung không bao giờ tự chụp); iOS LensSmartModel dùng cùng ngưỡng
const LENS_SHOT={minPitch:45,maxPitch:88,steadyDeg:4,steadyMs:600,frames:5,gapMs:110};
// góc nghiêng hiện tại + lịch sử (ms, độ) → {ok, msg}
function lensShotGuide(pitch,hist,now){if(pitch==null)return{ok:false,msg:'Chưa đọc được góc nghiêng máy'};
  if(pitch<LENS_SHOT.minPitch)return{ok:false,msg:`Nghiêng máy xuống thêm ${Math.ceil(LENS_SHOT.minPitch-pitch)}° (chụp ngang bị phản chiếu trời)`};
  if(pitch>LENS_SHOT.maxPitch)return{ok:false,msg:'Ngẩng máy lên một chút – cần thấy cả mép bờ'};
  const rec=(hist||[]).filter(h=>now-h[0]<=LENS_SHOT.steadyMs);
  if(rec.length<3||now-rec[0][0]<LENS_SHOT.steadyMs*.8)return{ok:false,msg:'Giữ yên máy…'};
  const ps=rec.map(h=>h[1]);if(Math.max(...ps)-Math.min(...ps)>LENS_SHOT.steadyDeg)return{ok:false,msg:'Giữ yên máy…'};
  return{ok:true,msg:'Đủ góc – đang chụp'}}
// ghép N khung RGBA cùng cỡ: mỗi điểm ảnh lấy khung tối thứ 2 (theo độ sáng) – bỏ ánh loá lấp lánh trên mặt nước
// (điểm loá chỉ sáng ở vài khung) mà không làm tối cả ảnh như lấy khung tối nhất; khung lệch nhẹ do tay rung vẫn ổn
function lensFuse(frames){const n=frames.length;if(!n)return null;if(n===1)return frames[0].data.slice();
  const len=frames[0].data.length,out=new Uint8ClampedArray(len),k=Math.min(1,n-1),L=new Array(n),idx=new Array(n);
  for(let i=0;i<len;i+=4){for(let f=0;f<n;f++){const d=frames[f].data;L[f]=d[i]*299+d[i+1]*587+d[i+2]*114;idx[f]=f}
    idx.sort((a,b)=>L[a]-L[b]);const d=frames[idx[k]].data;out[i]=d[i];out[i+1]=d[i+1];out[i+2]=d[i+2];out[i+3]=255}
  return out}
