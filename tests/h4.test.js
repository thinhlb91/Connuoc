// Bản đồ ô nhiễm theo SỐ ĐO + mô hình (app Hồ Sơ): phân loại trạm theo QCVN 08:2023 (bỏ trạm xả thải / nước ngầm / chưa kiểm chứng; Fe, Mn, Cl
// vượt Bảng 1 có thể do tự nhiên → không nâng mức), tô đoạn sông: đo trực tiếp > cùng dòng ≤ 3 km > mô hình v2 > số đo cũ > không đủ dữ liệu;
// API /v2/pollution-map; thẻ điểm dùng số đo trạm cho chiều "số đo". Ghi JSON mẫu cho Swift (h2).
const {check,summary}=require('./harness');const http=require('http'),fs=require('fs'),path=require('path');
const P=require('../server/intel/pollution'),{makeRouter}=require('../server/intel/routes'),{memDb}=require('../server/intel/db');
const FIX=path.join(__dirname,'fixtures','hoso');fs.mkdirSync(FIX,{recursive:true});const save=(n,j)=>fs.writeFileSync(path.join(FIX,n+'.json'),JSON.stringify(j,null,1));
const NOW=Date.now(),iso=t=>new Date(t).toISOString(),DAY=864e5,DEV='A1B2C3D4-0000-4000-8000-0000000000B4';
const val=(v,at,kind='thuc_do')=>({value:v,at:iso(at),kind});
(async()=>{
  console.log('— phân loại trạm');
  const dirty={id:'hcm:K1',name:'Kênh Thử – cầu 1',kind:'chat_luong_dinh_ky',lat:10.82,lon:106.62,latest:{do:val(1.2,NOW-30*DAY),bod5:val(25,NOW-30*DAY),cod:val(48,NOW-30*DAY),coliform:val(9e4,NOW-30*DAY)}};
  const q1=P.classifyStation(dirty,NOW);check('kênh đen: QCVN mức D → Cao, còn mới',q1&&q1.cls==='D'&&q1.level===2&&q1.fresh,JSON.stringify(q1));
  const clean={id:'x:2',name:'Sông Sạch',kind:'chat_luong_dinh_ky',lat:10.9,lon:106.7,latest:{do:val(6.5,NOW-10*DAY),bod5:val(3,NOW-10*DAY),cod:val(8,NOW-10*DAY),fe:val(1.2,NOW-10*DAY)}};
  const q2=P.classifyStation(clean,NOW);check('Fe vượt Bảng 1 (phèn, có thể tự nhiên) → KHÔNG nâng mức, vẫn ghi chú',q2.level===0&&q2.exceed.some(e=>/tự nhiên/.test(e)));
  const nh4={...clean,id:'x:3',latest:{...clean.latest,nh4:val(1.5,NOW-10*DAY)}};check('Amoni vượt Bảng 1 → Cao',P.classifyStation(nh4,NOW).level===2);
  check('trạm xả thải / nước ngầm / chỉ 1 chỉ tiêu / chưa kiểm chứng → không phân loại',P.classifyStation({...dirty,kind:'xa_thai'},NOW)===null&&P.classifyStation({...dirty,kind:'nuoc_duoi_dat'},NOW)===null&&
    P.classifyStation({...dirty,latest:{do:val(2,NOW)}},NOW)===null&&P.classifyStation({...dirty,latest:{do:val(2,NOW,'chua_kiem_chung'),bod5:val(30,NOW,'chua_kiem_chung')}},NOW)===null);
  check('WQI (QĐ 1460): 40 → Cao, 80 → Thấp',P.classifyStation({...dirty,latest:{wqi:val(40,NOW)}},NOW).level===2&&P.classifyStation({...dirty,latest:{wqi:val(80,NOW)}},NOW).level===0);
  check('số đo 2022 → "cũ" (> 365 ngày)',P.classifyStation({...dirty,latest:{do:val(2,NOW-900*DAY),bod5:val(20,NOW-900*DAY)}},NOW).fresh===false);

  console.log('— tô màu đoạn sông');
  const line=(name,a,b,n=6)=>({name,kind:'Kênh',ww:'canal',g:Array.from({length:n},(_,i)=>[a[0]+(b[0]-a[0])*i/(n-1),a[1]+(b[1]-a[1])*i/(n-1)])});
  const lines=[line('Kênh Thử',[10.8200,106.6150],[10.8200,106.6250]),        // trạm K1 nằm sát (≤ 300 m)
    line('Kênh Thử',[10.8200,106.6260],[10.8200,106.6400]),                    // cùng tên, cách ~1–2 km
    line('Kênh Thử',[10.8200,106.6500],[10.8200,106.6600]),                    // cùng tên nhưng > 3 km
    line('Rạch Mô Hình',[10.8400,106.6200],[10.8400,106.6300]),                // có đoạn pz
    line('Rạch Cũ',[10.8600,106.6200],[10.8600,106.6300]),                     // chỉ có số đo cũ
    line('',[10.8800,106.6200],[10.8800,106.6300])];                           // không có gì
  const st=[{...dirty,quality:P.classifyStation(dirty,NOW)},{id:'old',name:'Điểm cũ',lat:10.8601,lon:106.625,quality:P.classifyStation({...dirty,latest:{do:val(5.5,NOW-800*DAY),bod5:val(5,NOW-800*DAY)}},NOW)}];
  const pz=[{name:'Rạch Mô Hình',level:1,needs_evidence:true,res_only:true,pts:[[10.8400,106.6250],[10.8400,106.6260]]}];
  const r=P.colorWater({lines,polys:[{name:'Hồ X',kind:'Hồ',rings:[[[10.95,106.6],[10.96,106.6],[10.96,106.61],[10.95,106.61],[10.95,106.6]]]}],stations:st,pz,covered:true});
  const S=r.lines.map(l=>l.state);
  check('đoạn có trạm mới = đo trực tiếp; cùng sông ≤ 6 km = ước lượng (mô hình + số đo); xa trạm = theo mô hình',S[0]==='verified'&&S[1]==='estimated'&&S[3]==='inferred'&&S[5]==='inferred',JSON.stringify(S));
  check('đoạn đo trực tiếp: mức Cao, căn cứ = tên trạm, ngày đo, mức QCVN',r.lines[0].level===2&&r.lines[0].basis.station==='Kênh Thử – cầu 1'&&r.lines[0].basis.cls==='D');
  check('ước lượng cùng dòng: mô hình Thấp + trạm D cách ~1 km → nâng lên Cao, có độ tin cậy',r.lines[1].level===2&&r.lines[1].basis.model===0&&r.lines[1].basis.confidence>0.5,JSON.stringify(r.lines[1].basis));
  check('cùng tên nhưng > 3 km: ảnh hưởng giảm theo khoảng cách (độ tin cậy thấp hơn đoạn gần)',(r.lines[2].basis.confidence||0)<r.lines[1].basis.confidence);
  check('MỌI đoạn đều có mức khi trong vùng mô hình (như app câu cá): đoạn không trạm, không pz = Thấp',r.lines[5].level===0&&r.lines[5].state==='inferred'&&r.summary.none===0);
  check('mô hình "Cao chỉ do dân cư" giữ cờ cần xác minh',r.lines[3].needs_evidence===true&&r.lines[3].level===1);
  check('chỉ có số đo cũ gần đoạn → "chủ yếu số đo cũ"',r.lines[4].state==='measured_old');
  check('trạm chỉ gắn 1 đoạn (đo trực tiếp chỉ 1 đoạn)',r.lines.filter(l=>l.state==='verified').length===1);
  const big=[[10.60,106.70],[10.60,106.80],[10.61,106.80],[10.61,106.70],[10.60,106.70]];
  const rl={...line('Sông Lớn',[10.605,106.70],[10.605,106.80],12),ip:0},rc={...line('Kênh Bẩn',[10.605,106.75],[10.6052,106.752]),ip:0};
  const rp=P.colorWater({lines:[rl,rc],polys:[{name:'Sông Lớn',kind:'Sông',rings:[big]},{name:'Ao',kind:'Ao',rings:[[[10.7,106.7],[10.7,106.701],[10.701,106.701],[10.701,106.7],[10.7,106.7]]]}],stations:[],
    pz:[{name:'Kênh Bẩn',level:2,pts:[[10.605,106.751]]}],covered:true});
  check('mặt sông lớn: trung bình theo ĐỘ DÀI đường tim (cửa kênh bẩn ngắn không làm đỏ cả sông)',rp.polys.find(p=>p.name==='Sông Lớn').level===0&&rp.lines[1].level===2,JSON.stringify(rp.polys.map(p=>[p.name,p.label])));
  check('ao / kênh dạng mặt nước KHÔNG có đường tim vẫn có mức (mô hình: Thấp) – như app câu cá',rp.polys.find(p=>p.name==='Ao').level===0&&rp.polys.length===2);
  {const sq=(a,b,d)=>[[a,b],[a,b+d],[a+d,b+d],[a+d,b],[a,b]];const ps=[{name:'Ao nhỏ',kind:'Ao',rings:[sq(10.6,106.6,0.0005)]},{name:'Hồ lớn',kind:'Hồ',rings:[sq(10.62,106.62,0.01)]},{name:'Hồ vừa',kind:'Hồ',rings:[sq(10.64,106.64,0.004)]}];
   const rz=P.colorWater({lines:[],polys:ps,stations:[],pz:[],covered:true,detail:{minPolyM:100,maxPoly:1}});
   check('thu nhỏ: bỏ ao < ngưỡng, giữ mặt nước lớn nhất khi vượt số tối đa',rz.polys.length===1&&rz.polys[0].name==='Hồ lớn'&&rz.polys_total===2,JSON.stringify(rz.polys.map(p=>p.name)));
   const rc=P.colorWater({lines:[{name:'Kênh A',g:[[10.5,106.5],[10.501,106.5]]},{name:'Kênh B',g:[[12.5,106.5],[12.501,106.5]]}],stations:[],pz:[],covered:q=>q[0]<11});
   check('vùng mô hình theo từng đoạn: trong vùng = Thấp, ngoài vùng = không đủ dữ liệu',rc.lines[0].level===0&&rc.lines[1].level===null)}
  const r0=P.colorWater({lines:[lines[5]],stations:[],pz:[],covered:false});check('ngoài vùng mô hình, không trạm → không đủ dữ liệu',r0.lines[0].level===null);
  // trạm tên "Nhà Bè" gắn vào SÔNG Nhà Bè (≤ 600 m) dù 1 kênh nhánh gần hơn
  const nb=[line('Sông Nhà Bè',[10.6900,106.7400],[10.6900,106.7600]),line('Rạch Nhánh',[10.6935,106.7440],[10.6990,106.7440])];
  const stNB={id:'hcm:NB',name:'Nhà Bè',lat:10.6940,lon:106.7445,quality:P.classifyStation({...dirty,latest:dirty.latest},NOW)};
  const rn=P.colorWater({lines:nb,stations:[stNB],pz:[],covered:true});check('trạm tên "Nhà Bè" gắn vào sông Nhà Bè, không gắn nhầm rạch nhánh gần hơn',rn.lines[0].state==='verified'&&rn.lines[1].state!=='verified',JSON.stringify(rn.lines.map(l=>l.state)));
  console.log('— API');
  const water={z:13,lines:lines.map(l=>({...l,hab:'kenh',ip:0})),polys:[]};const calls=[];
  const call=async(fn,args)=>{calls.push(fn);return fn==='waterIn'?water:null};
  const db=memDb({monitoring_stations:[{...dirty,source:'hcm',status:'hoat_dong',last_seen:iso(NOW-30*DAY)},{id:'hcm:XT',name:'Nhà máy A',kind:'xa_thai',lat:10.8201,lon:106.6201,source:'hcm',latest:{cod:val(300,NOW)}}],
    measurements:[{id:1,param:'do',value:2,unit:'mg/L',at:iso(NOW-5*DAY),lat:10.8600,lon:106.6210,status:'approved'},{id:2,param:'bod5',value:30,unit:'mg/L',at:iso(NOW-5*DAY),lat:10.8600,lon:106.6210,status:'approved'}]});
  const route=makeRouter({db,call,env:{INTEL_DEV_PER_MIN:'500'}});const srv=http.createServer((q,res)=>route(q,res,'7.7.7.7')).listen(0);await new Promise(x=>srv.once('listening',x));
  const B=`http://127.0.0.1:${srv.address().port}`;const get=async p=>{const x=await fetch(B+p,{headers:{'x-device-id':DEV}});return{s:x.status,j:await x.json()}};
  const pm=await get('/v2/pollution-map?s=10.81&w=106.61&n=10.89&e=106.67&z=13');save('pollution_map',pm.j);
  check('bản đồ ô nhiễm: tô theo số đo trạm + mẫu người dùng đã duyệt (Rạch Cũ thành "đo trực tiếp")',pm.s===200&&pm.j.lines[0].state==='verified'&&pm.j.lines[4].state==='verified'&&pm.j.lines[4].basis.station.startsWith('Mẫu'),JSON.stringify(pm.j.lines.map(l=>l.state)));
  check('CSDL thử không có pz_meta → ngoài vùng mô hình: đoạn xa trạm không đủ dữ liệu',pm.j.lines[5].level===null);
  check('trạm xả thải KHÔNG tô sông, không có trong danh sách trạm phân loại',!pm.j.stations.some(s=>s.id==='hcm:XT')&&pm.j.stations.some(s=>s.id==='hcm:K1'&&s.cls==='D'));
  check('chú giải + phương pháp + nguồn',pm.j.legend.order.length===5&&/QCVN 08:2023/.test(pm.j.legend.method)&&/xả thải/.test(pm.j.legend.method));
  check('khung > 1,2° → 400 (phóng to)',(await get('/v2/pollution-map?s=10&w=106&n=11.5&e=106.5')).s===400);
  check('khung 0,5° (zoom ~10) vẫn tính',(await get('/v2/pollution-map?s=10.4&w=106.4&n=10.9&e=106.9&z=10')).s===200);
  {const x=await fetch(B+'/v2/pollution-map?s=10.81&w=106.61&n=10.89&e=106.67&z=13',{headers:{'x-device-id':DEV,'accept-encoding':'gzip'}});
   check('trả về nén gzip khi máy khách nhận (gói bản đồ nhẹ ~5 lần)',x.headers.get('content-encoding')==='gzip'&&Array.isArray((await x.json()).lines))}
  const n0=calls.length;await get('/v2/pollution-map?s=10.81&w=106.61&n=10.89&e=106.67&z=13');check('bộ đệm 10 phút: gọi lại cùng khung không dựng lại lớp sông',calls.length===n0);
  const ms=await get('/v2/mstations?lat=10.82&lon=106.62&km=2');check('danh sách trạm kèm phân loại QCVN',ms.j.stations.find(s=>s.id==='hcm:K1').quality.cls==='D');
  const pt=await fetch(B+'/v2/brief',{method:'POST',headers:{'x-device-id':DEV,'content-type':'application/json'},body:JSON.stringify({lat:10.8201,lon:106.6201,name:'Kênh Thử'})}).then(x=>x.json());
  check('thẻ điểm: chiều "số đo" lấy từ trạm công khai ≤ 1 km → đã xác minh, mức Cao (không lấy trạm xả thải)',pt.assessment&&pt.assessment.state==='verified'&&pt.assessment.dims.measured.level===2&&pt.assessment.dims.measured.cls==='D',JSON.stringify(pt.assessment&&pt.assessment.dims.measured));
  srv.close();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
