// Cà Mau (gồm Bạc Liêu cũ) – Chi cục Thuỷ sản, Sở NN&MT: THÔNG BÁO KẾT QUẢ QUAN TRẮC MÔI TRƯỜNG NƯỚC phục vụ nuôi trồng thuỷ sản (PDF, ~1–3 tuần/đợt):
//   (1) nguồn nước cấp – các điểm sông đầu nguồn (~39 điểm): nhiệt độ, pH, DO, mặn, kiềm, NO2, NH4, PO4, NO3, TSS, COD, Vibrio, Coliform
//   (2) vùng nuôi cá rô phi, tôm càng xanh (~15 điểm): … + H2S
//   (3) vùng nuôi tôm nước lợ (~23 điểm, cùng Trung tâm môi trường & bệnh thuỷ sản miền Nam – RIA2): … TP, Chl-a, Vibrio, V. parahaemolyticus, Coliform, EHP
// Trang tin công khai sonnmt.camau.gov.vn/tin-van (không robots.txt) → bài có PDF trên files-vnportalcmu.camau.gov.vn → pdftotext -layout (máy Oracle có sẵn).
// Bản tin không có toạ độ: định vị 1 lần theo "tên sông, xã/phường" (Nominatim, khung Cà Mau + Bạc Liêu cũ), lưu ở job_state "camau_ts_geo";
// toạ độ XẤP XỈ (loc_quality xap_xi). Bài đã đọc lưu ở job_state "camau_ts_seen". Nhẹ: 1 lần/ngày, ≤ 6 bài mới/lượt.
'use strict';
const BASE='https://sonnmt.camau.gov.vn';
const BBOX={s:8.5,w:104.7,n:9.65,e:105.85};   // Cà Mau + Bạc Liêu cũ
const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/\s+/g,' ').trim();
const slug=s=>fold(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
// bố cục bảng (thứ tự cột sau tên điểm)
const LAYOUT={
  nguon:['temp','ph','do','salinity','alkalinity','no2','nh4','po4','no3','tss','cod','vibrio','coliform'],
  ca:['temp','ph','do','salinity','alkalinity','no2','nh4','po4','no3','tss','cod','h2s'],
  tom:['temp','ph','do','salinity','alkalinity','no2','nh4','po4','no3','tss','tp','chla','vibrio','vibrio_para','coliform','ehp']};
const UNIT={temp:'°C',ph:'-',salinity:'‰',alkalinity:'mg/L',vibrio:'CFU/mL',vibrio_para:'CFU/mL',coliform:'MPN/100mL',chla:'µg/L',ehp:'-'};
// số kiểu Việt: "0,054" · "4.600" (nghìn) · "<1" · "KPH" (không phát hiện) · "Âm tính"
function num(t){t=String(t).trim();if(/^kph$/i.test(t))return 0;if(/^AMTINH$/.test(t))return 0;if(/^DUONGTINH$/.test(t))return 1;
  if(/^<\s*[\d,.]+$/.test(t))return null;if(/^\d{1,3}(\.\d{3})+$/.test(t))t=t.replace(/\./g,'');t=t.replace(',','.');return /^-?\d+(\.\d+)?$/.test(t)?+t:null}
const isTok=t=>/^(KPH|AMTINH|DUONGTINH|-|<\s*[\d,.]+|\d{1,3}(\.\d{3})+|-?\d+([,.]\d+)?)$/i.test(t);
const dateOf=s=>{const m=/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*(?:[–-]\s*\d{1,2}\/\d{1,2}\/(\d{4}))?/.exec(s);if(!m)return null;const y=m[3]||m[4];if(!y)return null;
  return `${y}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}T08:00:00+07:00`};
// văn bản pdftotext -layout → [{bang, name, commune, at, v:{...}}]
// Ô "Điểm quan trắc" và "Xã/phường" có thể vắt sang dòng ngay trên / dưới → ghép theo VỊ TRÍ CỘT (cột xã lấy từ chữ "Xã/" ở tiêu đề bảng).
const segsOf=(line,maxX=Infinity)=>[...String(line||'').matchAll(/\S+(?: \S+)*/g)].filter(m=>m.index<maxX).map(m=>({t:m[0],x:m.index}));
const isRow=l=>/^\s*\d{1,3}\s+\S/.test(l||'')&&(String(l).match(/\d/g)||[]).length>6;
function parse(text){const L=String(text||'').replace(/Âm tính/g,'AMTINH').replace(/Dương tính/g,'DUONGTINH').split(/\r?\n/);const out=[];let lay=null,at=null,cx=Infinity;
  for(let i=0;i<L.length;i++){const line=L[i];const f=fold(line);
    if(/ket qua (quan trac|phan tich)/.test(f)&&/(nuoc|moi truong)/.test(f)&&/(nuoi|thuy san)/.test(f+fold(L[i+1]))){
      const t=f+' '+fold(L[i+1]);lay=/tom nuoc lo/.test(t)?'tom':/ca ro phi|tom cang/.test(t)?'ca':'nguon';cx=Infinity;at=null;
      for(let k=i;k<Math.min(i+4,L.length);k++){const d=dateOf(L[k]);if(d){at=d;break}}continue}
    if(lay&&/Xã\//.test(line))cx=Math.min(cx,line.indexOf('Xã/'));
    if(!lay||!at||!isRow(line))continue;
    const m=/^\s*(\d{1,3})\s/.exec(line);const tk=[...line.matchAll(/\S+/g)];const cols=LAYOUT[lay];let n=0;
    while(n<tk.length-1&&isTok(tk[tk.length-1-n][0]))n++;
    if(n<cols.length-1)continue;   // không phải dòng dữ liệu
    const nv=Math.min(n,cols.length);const cut=tk[tk.length-nv].index;const vals=tk.slice(tk.length-nv).map(x=>x[0]);
    // ghép ô vắt dòng: dòng trên chỉ lấy phần MỞ ĐẦU ô (Sông/Kênh…, Xã/Phường…) – phần nối tiếp ở dòng trên thuộc hàng phía trên;
    // dòng dưới chỉ lấy phần NỐI TIẾP (không mở đầu bằng từ đó) – phần mở đầu ở dòng dưới thuộc hàng phía dưới
    const WATER=/^(Sông|Kênh|Kinh|Rạch|Cống|Ngã|Cửa|Vàm|Đầm|Mương|Lạch|Ao|Hồ)(?=\s|$)/,ADM=/^(Xã|Phường|Thị trấn)(?=\s|$)/;   // \b không dùng được với chữ có dấu
    const own=line.slice(0,cut).replace(/^(\s*)\d{1,3}/,(x,sp)=>sp+' '.repeat(x.length-sp.length));
    const rowSegs=segsOf(own);const isComm=g=>ADM.test(g.t)||g.x>=cx-3;
    const cxRow=(rowSegs.find(isComm)||{}).x;
    const near=(l,up)=>!l||isRow(l)||!l.trim()?[]:segsOf(l,cut).filter(g=>up?(WATER.test(g.t)||ADM.test(g.t)):!(WATER.test(g.t)||ADM.test(g.t)));
    const up=near(L[i-1],true),dn=near(L[i+1],false);
    const commX=cxRow??(up.find(g=>ADM.test(g.t))||{}).x;
    const side=g=>ADM.test(g.t)||(commX!=null&&Math.abs(g.x-commX)<=6)||g.x>=cx-3?'c':'n';
    const pick=(arr,k)=>arr.filter(g=>side(g)===k).map(g=>g.t);
    const nm=[...pick(up,'n'),...pick(rowSegs,'n'),...pick(dn,'n')].join(' ').replace(/\s+/g,' ').trim();
    const cm=[...pick(up,'c'),...pick(rowSegs,'c'),...pick(dn,'c')].join(' ').replace(/\s+/g,' ').trim();
    const v={};cols.slice(cols.length-nv).forEach((c,k)=>{const x=num(vals[k]);if(x!=null)v[c]=x});
    if(nm)out.push({bang:lay,stt:+m[1],name:nm,commune:cm,at,v})}
  return out}
const keyOf=r=>slug(r.name)+(r.commune?'--'+slug(r.commune):'');
function convert(rows,geo,now=Date.now()){const st=new Map(),history=[];
  for(const r of rows){const code=keyOf(r);const g=geo[code];if(!g)continue;
    if(!st.has(code))st.set(code,{code,name:'Điểm quan trắc thuỷ sản '+r.name+(r.commune?' – '+r.commune:''),kind:'chat_luong_dinh_ky',
      operator:'Chi cục Thuỷ sản Cà Mau (Sở NN&MT)',province:'Cà Mau',water_body:r.name,lat:g.lat,lon:g.lon,loc_quality:'xap_xi',params:[],url:BASE+'/tin-van',status:'khong_ro',
      last_seen:null,latest:null,meta:{bang:{nguon:'Nguồn nước cấp (sông đầu nguồn)',ca:'Vùng nuôi cá rô phi, tôm càng xanh',tom:'Vùng nuôi tôm nước lợ'}[r.bang],dinh_vi:g.how||null,
        note:'Số đo lab phục vụ nuôi trồng thuỷ sản (nước lợ – mặn); toạ độ xấp xỉ theo tên sông + xã'}});
    const s=st.get(code);
    for(const [k,x] of Object.entries(r.v)){if(k==='ehp')continue;history.push({code,param:k,value:x,at:r.at,kind:'thuc_do'});
      if(!s.last_seen||r.at>=s.last_seen){s.latest=s.latest||{};s.latest[k]={value:x,unit:UNIT[k]||'mg/L',at:r.at,kind:'thuc_do'}}}
    if(!s.last_seen||r.at>s.last_seen)s.last_seen=r.at}
  for(const s of st.values()){s.params=Object.keys(s.latest||{});s.status=s.last_seen&&now-Date.parse(s.last_seen)<60*864e5?'hoat_dong':'khong_ro'}
  return{stations:[...st.values()],readings:[],history}}
// định vị: "tên sông, xã" → Nominatim trong khung Cà Mau/Bạc Liêu; không ra thì xã; không ra nữa thì bỏ (ghi log)
async function geocode(ctx,r){const q=[[r.name,r.commune],[r.name],[r.commune]].filter(a=>a.every(Boolean));
  for(const parts of q){const u='https://nominatim.openstreetmap.org/search?'+new URLSearchParams({q:parts.join(', ')+', Việt Nam',format:'jsonv2',limit:'1',countrycodes:'vn',
      viewbox:`${BBOX.w},${BBOX.n},${BBOX.e},${BBOX.s}`,bounded:'1','accept-language':'vi'});
    await new Promise(x=>setTimeout(x,1200));
    try{const j=await ctx.fetchJSON(u,{timeout:30e3});if(j&&j[0])return{lat:+(+j[0].lat).toFixed(5),lon:+(+j[0].lon).toFixed(5),how:parts.length===2?'sông + xã':parts[0]===r.name?'tên sông':'trung tâm xã'}}catch(e){}}
  return null}
async function state(ctx,key){if(!ctx.db)return null;const r=(await ctx.db.get('job_state',{key}).catch(()=>[]))[0];return r?r.data:null}
const save=(ctx,key,data)=>ctx.db?ctx.db.insert('job_state',{key,data,updated_at:new Date().toISOString()},{onConflict:'key',upsert:true}):null;
async function pdfText(ctx,url){const fs=require('fs'),os=require('os'),path=require('path'),cp=require('child_process');
  let buf;try{const r=await fetch(url.replace(/ /g,'%20'),{headers:ctx.UA,signal:AbortSignal.timeout(180e3)});if(!r.ok)throw new Error(`PDF ${r.status}`);buf=Buffer.from(await r.arrayBuffer())}
  catch(e){buf=curl(url)}
  const f=path.join(os.tmpdir(),'camau_'+Date.now()+'.pdf');fs.writeFileSync(f,buf);
  try{return cp.execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8',maxBuffer:32e6,timeout:120e3})}finally{fs.rmSync(f,{force:true})}}
// trang vnportal Cà Mau chậm / thỉnh thoảng 502 → thử lại tối đa 3 lần (chờ 5 s, 15 s)
// fetch của Node lỗi (502 qua một số proxy / cổng chậm) → dự phòng bằng curl (máy Oracle và runner GitHub đều có)
const curl=(url,args=[])=>require('child_process').execFileSync('curl',['-sfL','-m','150','-A','ConNuoc-data-job/1.0',...args,url.replace(/ /g,'%20')],{maxBuffer:64e6,timeout:160e3});
async function getText(ctx,url){let e0;for(const w of [0,5e3]){if(w)await new Promise(x=>setTimeout(x,w));try{return await ctx.fetchText(url,{timeout:120e3})}catch(e){e0=e}}
  try{return curl(url).toString('utf8')}catch(e){throw e0}}
async function load(ctx){const seen=(await state(ctx,'camau_ts_seen'))||{ids:[]};const geo=(await state(ctx,'camau_ts_geo'))||{};const rows=[];
  const arts=new Map();for(const pg of ['/tin-van','/tin-van?page=2','/thuy-san']){let h='';try{h=await getText(ctx,BASE+pg)}catch(e){ctx.log&&ctx.log('camau_ts',pg,e.message);continue}
    for(const m of h.matchAll(/href="(\/(?:tin-van|thuy-san)\/[^"]*?(\d{6,}))"/g))if(/quan-trac/.test(m[1])&&/thuy-san|nuoi-tom|nuoi-trong/.test(m[1])&&!/goi-thau/.test(m[1]))arts.set(m[2],m[1])}
  const todo=[...arts].filter(([id])=>!seen.ids.includes(id)).sort((a,b)=>+b[0]-+a[0]).slice(0,6);
  for(const [id,href] of todo){try{const h=await getText(ctx,BASE+href);const pdfs=[...new Set([...h.matchAll(/https:\/\/files-vnportalcmu\.camau\.gov\.vn\/[^"<>]+?\.pdf/gi)].map(m=>m[0]))];
      let got=0;for(const u of pdfs){const p=parse(await pdfText(ctx,u));got+=p.length;rows.push(...p)}
      ctx.log&&ctx.log(`camau_ts bài ${id}: ${pdfs.length} PDF, ${got} dòng`);seen.ids.push(id)}catch(e){ctx.log&&ctx.log('camau_ts bài',id,e.message)}}
  // định vị điểm mới (lưu lại để các lượt sau không hỏi lại)
  let newGeo=0;for(const r of rows){const k=keyOf(r);if(k in geo)continue;geo[k]=await geocode(ctx,r);newGeo++;if(!geo[k])ctx.log&&ctx.log('camau_ts chưa định vị được:',r.name,'|',r.commune)}
  if(ctx.db){await save(ctx,'camau_ts_geo',geo);await save(ctx,'camau_ts_seen',{ids:seen.ids.slice(-300)})}
  const r=convert(rows,Object.fromEntries(Object.entries(geo).filter(([,g])=>g)));ctx.log&&ctx.log(`camau_ts: ${rows.length} dòng, định vị mới ${newGeo}, ${r.stations.length} điểm`);return r}
module.exports={minHours:24,id:'camau_ts',name:'Cà Mau – quan trắc môi trường nước nuôi trồng thuỷ sản (Chi cục Thuỷ sản)',dataset:'camau-ts',parse,convert,keyOf,num,geocode,load};
