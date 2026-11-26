// Kiểm tra job "vùng nước ô nhiễm tính sẵn" (tools/pollution_zones_build.js) trên mạng kênh giả lập – không cần mạng.
// Cần osmium-tool. So khớp số với mô hình của app (wqAssess trong src/wqmodel.js) để chắc máy chủ và app cho cùng kết quả.
const fs=require('fs'),path=require('path'),os=require('os'),vm=require('vm'),{execFileSync}=require('child_process');
const {check,summary}=require('./harness');
const ROOT=path.join(__dirname,'..'),T=fs.mkdtempSync(path.join(os.tmpdir(),'pz-'));
try{execFileSync('osmium',['--version'])}catch(e){console.log('Bỏ qua: chưa cài osmium-tool');process.exit(0)}

// ---- dựng tệp OSM ----
let nid=1,wid=1;const nodes=[],ways=[],D=0.001;   // ~100 m
const node=(la,lo,tags)=>{nodes.push({id:nid,la,lo,tags});return nid++};
const line=(la0,lo0,dla,dlo,n)=>Array.from({length:n},(_,i)=>node(+(la0+dla*i).toFixed(6),+(lo0+dlo*i).toFixed(6)));
const way=(refs,tags)=>ways.push({id:wid++,refs,tags});
const poly=(la,lo,h,w,tags)=>{const r=[node(la,lo),node(la,lo+w),node(la+h,lo+w),node(la+h,lo)];way([...r,r[0]],tags)};
// A) Miền Bắc, không triều: kênh chảy Đông 10 km; KCN ~20 ha sát bờ Bắc ở km 2 → hạ nguồn bẩn, thượng nguồn sạch
const A=line(21.5,105.5,0,D,101);way(A,{waterway:'canal',name:'Kênh Thử A'});
poly(21.5008,105.519,0.0018,0.011,{landuse:'industrial',name:'KCN Thử'});
// nhánh mương đổ vào kênh A ở km 6 (nút chung) – nước từ KCN không chảy lên nhánh
const A6=A[60];const tr=line(21.53,105.56,-D,0,30);tr.push(A6);way(tr,{waterway:'ditch',name:'Mương Nhánh'});
// B) ĐBSCL (vùng triều): rạch 8 km, điểm xả ở km 4 → cả hai phía bẩn
const Bw=line(10.0,106.0,0,D,81);way(Bw,{waterway:'stream',name:'Rạch Thử B'});node(10.0005,106.04,{man_made:'outfall'});
// C) mương giữa đồng, có tin xả thải kèm hình kênh → "chính đoạn này"
const Cw=line(20.0,105.0,0,D,31);way(Cw,{waterway:'ditch',name:'Mương Thử C'});
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const tg=t=>Object.entries(t||{}).map(([k,v])=>`<tag k="${k}" v="${esc(v)}"/>`).join('');
fs.writeFileSync(path.join(T,'t.osm'),`<?xml version="1.0" encoding="UTF-8"?>\n<osm version="0.6">\n`+
  nodes.map(n=>`<node id="${n.id}" version="1" lat="${n.la}" lon="${n.lo}">${tg(n.tags)}</node>`).join('\n')+'\n'+
  ways.map(w=>`<way id="${w.id}" version="1">${w.refs.map(r=>`<nd ref="${r}"/>`).join('')}${tg(w.tags)}</way>`).join('\n')+'\n</osm>\n');
const today=new Date().toISOString().slice(0,10);
fs.writeFileSync(path.join(T,'news.json'),JSON.stringify({events:[{id:'t1',kind:['xả thải'],date:today,title:'Mương Thử C nổi bọt đen',url:'https://example.org/t1',
  place:{lat:20.0,lon:105.015},geom:[[20.0,105.01],[20.0,105.015],[20.0,105.02]]}]}));
fs.mkdirSync(path.join(T,'hr'));
execFileSync('osmium',['cat',path.join(T,'t.osm'),'-o',path.join(T,'t.pbf'),'-O']);
execFileSync('bash',[path.join(ROOT,'tools','pollution_zones_prep.sh'),path.join(T,'t.pbf'),T],{stdio:'ignore'});
const t0=Date.now();
console.log(execFileSync('node',[path.join(ROOT,'tools','pollution_zones_build.js'),path.join(T,'ways.opl'),path.join(T,'src.geojsonseq')],
  {env:{...process.env,SUPABASE_SERVICE_ROLE_KEY:'',PZ_OUT:path.join(T,'out'),PZ_NEWS_FILE:path.join(T,'news.json'),PZ_HR_DIR:path.join(T,'hr')}}).toString().trim());
const meta=JSON.parse(fs.readFileSync(path.join(T,'out','pz_meta.json'),'utf8'));
const psm=JSON.parse(fs.readFileSync(path.join(T,'out','ps_meta.json'),'utf8')),ps=JSON.parse(fs.readFileSync(path.join(T,'out','ps_21_105.json'),'utf8'));
check('ps_* cho app: KCN + điểm xả, mọi ô trong bbox đều done',psm.v===2&&psm.done.ps_21_105&&psm.done.ps_8_102&&psm.tiles.includes('ps_21_105')&&ps.s.some(x=>x[0]==='i'&&x[5].length>=8)&&JSON.parse(fs.readFileSync(path.join(T,'out','ps_10_106.json'),'utf8')).s.some(x=>x[0]==='o'),psm.tiles.join(' '));
check('pz_meta có danh sách ô',meta.v===1&&Object.keys(meta.tiles).length>0,Object.keys(meta.tiles).join(' '));
const tiles=Object.keys(meta.tiles).map(k=>JSON.parse(fs.readFileSync(path.join(T,'out',k+'.json'),'utf8')));
const dec=a=>{const o=[];let la=0,lo=0;for(let i=0;i<a.length;i+=2){la+=a[i];lo+=a[i+1];o.push([la/1e5,lo/1e5])}return o};
const segs=tiles.flatMap(t=>t.z.map(z=>({lvl:z[0],Id:z[1],Ip:z[2],Q:z[3],tidal:z[5],name:z[6],ww:z[7],pts:dec(z[8]),cont:z[9].map(c=>({s:t.src[c[0]],along:c[1],side:c[2],pct:c[3],h:c[4],d:c[5],p:c[6]}))})));
const on=n=>segs.filter(s=>s.name===n);
// A
const a=on('Kênh Thử A'),minLon=Math.min(...a.flatMap(s=>s.pts.map(p=>p[1])));
check('A: hạ nguồn KCN có đoạn ô nhiễm',a.length>0,a.length+' đoạn');
check('A: thượng nguồn KCN sạch (không triều)',minLon>=105.515,'bắt đầu ở lon '+minLon);
check('A: nguồn chính là KCN',a.every(s=>s.cont[0]&&s.cont[0].s[0]==='i'&&s.cont[0].side===0));
check('A: nhánh mương không nhận nước bẩn từ KCN',!on('Mương Nhánh').length);
// so khớp số với mô hình của app
const ctx=vm.createContext({console,store:{get:()=>null,set(){}},COMM:{}});vm.runInContext(fs.readFileSync(path.join(ROOT,'src','wqmodel.js'),'utf8')+';this.M={WQM,wqAssess,wqCls}',ctx);
const s0=a.filter(s=>s.cont.length===1).sort((x,y)=>y.cont[0].along-x.cont[0].along)[0]||a[0],c0=s0.cont[0],u=ctx.M.wqCls({waterway:'canal'}).u;
const fe=ctx.M.wqAssess({here:[],found:[{kind:'industrial',ha:c0.s[4].ha,side:'up',along:c0.along,t:c0.h*3600}],flow:null},false,[0,0],{waterway:'canal'});
const rel=(x,y)=>Math.abs(x-y)/Math.max(1e-9,Math.abs(y));
check('A: Id/Ip khớp wqAssess của app (≤ 2%)',rel(s0.Id,fe.Id)<0.02&&rel(s0.Ip,fe.Ip)<0.02&&s0.lvl===fe.lvl,`máy chủ ${s0.Id}/${s0.Ip} lvl ${s0.lvl} · app ${fe.Id.toFixed(3)}/${fe.Ip.toFixed(3)} lvl ${fe.lvl} (along ${c0.along} m, ${c0.h} giờ)`);
check('A: thời gian nước chảy theo vận tốc kênh',Math.abs(c0.h*3600-c0.along/u)<400,`${c0.h} giờ cho ${c0.along} m`);
// B
const b=on('Rạch Thử B'),bl=b.flatMap(s=>s.pts.map(p=>p[1]));
check('B: vùng triều – bẩn cả hai phía điểm xả',b.length&&Math.min(...bl)<106.035&&Math.max(...bl)>106.045,`${Math.min(...bl)}–${Math.max(...bl)}`);
check('B: có đóng góp do triều đẩy lên (side=down)',b.some(s=>s.tidal&&s.cont.some(c=>c.side===1)));
// C
const cc=on('Mương Thử C');
check('C: tin xả thải → chính đoạn này, mức Cao',cc.some(s=>s.lvl===2&&s.cont.some(c=>c.side===2&&c.s[0]==='n'&&c.s[4]&&c.s[4].id==='t1')));
check('chạy nhanh (< 20 s)',Date.now()-t0<20000,(Date.now()-t0)+' ms');
// ---- app (engine dùng chung web/iOS) đọc kết quả tính sẵn: CSDL giả = thư mục kết quả ----
(async()=>{const {load}=require('./harness');const OUTD=path.join(T,'out');
  globalThis.fetch=async(url)=>{const m=String(url).match(/app_data\?key=eq\.(pz_[\w]+)&select=data/);
    if(m){const f=path.join(OUTD,m[1]+'.json');return new Response(fs.existsSync(f)?`[{"data":${fs.readFileSync(f,'utf8')}}]`:'[]',{status:200})}
    if(String(url).includes('supabase.co'))return new Response('[]',{status:200});throw new Error('offline (test)')};
  const E=load();
  // không có ô bản đồ vector cho kênh giả lập → nhận diện vùng nước = đường thẳng qua điểm
  E.js(`detectWater=async(lat,lon)=>{const t={'21.5':{waterway:'canal',name:'Kênh Thử A'},'20':{waterway:'ditch',name:'Mương Thử C'}}[String(lat)];return t?{kind:'line',el:{tags:t},g:[[lat,lon-.001],[lat,lon+.001]],i:0,t:.5,d:0}:null};flowFor=async()=>{throw new Error('không được gọi lần dòng chảy trên máy')}`);
  const R=async(la,lo,hab,name,kind)=>JSON.parse(await E.call('waterRisk',la,lo,hab,name,kind,true));
  let t=Date.now();const r1=await R(21.5,105.55,'kenh','Kênh Thử A','Kênh');const ms=Date.now()-t;
  check('app: hạ nguồn KCN – dùng kết quả tính sẵn, Trung bình',r1.flow&&r1.risk&&r1.risk.pre&&r1.risk.label==='Trung bình',JSON.stringify(r1.risk&&{l:r1.risk.label,why:r1.risk.why}));
  check('app: lý do nêu KCN ngược dòng',r1.risk&&r1.risk.why.some(w=>/khu\/cụm công nghiệp cách .* ngược dòng/.test(w)));
  check('app: trả kết quả nhanh (< 300 ms)',ms<300,ms+' ms');
  const r2=await R(21.5,105.505,'kenh','Kênh Thử A','Kênh');
  check('app: thượng nguồn KCN – Thấp (tính sẵn)',r2.risk&&r2.risk.pre&&r2.risk.label==='Thấp',r2.risk&&r2.risk.label);
  const r3=await R(20,105.015,'kenh','Mương Thử C','Mương');
  check('app: mương có tin xả thải – Cao, Không nên ăn',r3.risk&&r3.risk.label==='Cao'&&r3.eat.level===2,r3.risk&&r3.risk.label+' / '+r3.eat.label+' · '+r3.eat.reasons.join(' · '));
  check('app: tin về chính kênh này nằm trong danh sách tin',(r3.news||[]).some(n=>/nổi bọt đen/.test(n.title)&&/chính kênh này/.test(n.where)));
  const z=JSON.parse(await E.call('pollutedZones',21.45,105.45,21.55,105.65));
  check('app: lớp bản đồ đoạn ô nhiễm',z.segments.length>0&&z.segments.every(x=>x.pts.length>=2),z.segments.length+' đoạn');
  fs.rmSync(T,{recursive:true,force:true});
  process.exit(summary()?1:0)})().catch(e=>{console.log('LỖI',e);process.exit(1)});
