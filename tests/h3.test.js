// Trạm quan trắc CÔNG KHAI: bộ chuyển đổi (KTTV triều / mặn, OSM, nguồn mạng ở tools/stations/*.js), đồng bộ vào CSDL (không nhân đôi,
// CHUỖI số đo → mstation_readings theo giấy phép nguồn, nhịp lưu theo loại trạm), API /v2/mstations (quanh điểm, tóm tắt, chi tiết, chuỗi,
// diễn biến theo giai đoạn), lớp bản đồ, thẻ điểm, tra vùng.
// Ghi JSON mẫu vào tests/fixtures/hoso/ cho test giải mã Swift (h2).
const {check,summary}=require('./harness');const http=require('http'),fs=require('fs'),path=require('path');
const {makeRouter}=require('../server/intel/routes'),{memDb}=require('../server/intel/db');const MS=require('../server/intel/mstations');
const SY=require('../tools/stations_sync');
const FIX=path.join(__dirname,'fixtures','hoso');fs.mkdirSync(FIX,{recursive:true});const save=(n,j)=>fs.writeFileSync(path.join(FIX,n+'.json'),JSON.stringify(j,null,1));
const NOW=Date.now(),iso=t=>new Date(t).toISOString();const DEV='A1B2C3D4-0000-4000-8000-000000000009';
(async()=>{
  console.log('— bộ chuyển đổi');
  const tide=MS.fromKttvTide({url:'https://kttv.gov.vn/x.pdf',issued:'2026-11-25T09:30:00+07:00',stations:[{name:'Vũng Tàu',lat:10.34,lon:107.07,days:[{d:'2026-11-26',hi:{h:410,t:'04:00'},lo:{h:-10,t:'15:00'}}]},{name:'Ngoài khơi',lat:40,lon:150,days:[]}]});
  check('KTTV triều: mực nước DỰ BÁO (không phải thực đo), toạ độ xấp xỉ',tide.stations[0].kind==='trieu'&&tide.stations[0].latest.trieu_cao.kind==='du_bao'&&tide.stations[0].loc_quality==='xap_xi');
  const sal=MS.fromKttvSalinity({issued:'2026-11-20',url:'u',stations:[{station:'Cát Lái',river:'Sài Gòn',smax_gl:1.5,province:'Hồ Chí Minh',loc:{lat:10.7697,lon:106.7831,via:'Wikipedia: Cát Lái'}},{station:'Không toạ độ',smax_gl:2}]});
  check('KTTV mặn: Smax là "bản tin", bỏ trạm thiếu toạ độ, toạ độ Wikipedia = xấp xỉ',sal.stations.length===1&&sal.stations[0].latest.salinity.kind==='ban_tin'&&sal.stations[0].loc_quality==='xap_xi');
  const osm=MS.fromOsm({elements:[{type:'node',id:5,lat:10.9,lon:106.8,tags:{man_made:'monitoring_station','monitoring:water_level':'yes',name:'Trạm thủy văn Biên Hòa',operator:'KTTV'}},
    {type:'way',id:6,center:{lat:10.1,lon:105.6},tags:{man_made:'monitoring_station','monitoring:water_quality':'yes'}}]});
  check('OSM: phân loại mực nước / chất lượng nước, có link OSM, tên mặc định khi thiếu',osm.stations[0].kind==='muc_nuoc'&&osm.stations[1].kind==='chat_luong_tu_dong'&&/openstreetmap\.org\/way\/6/.test(osm.stations[1].url)&&osm.stations[1].name);
  check('chuẩn hoá: ngoài Việt Nam / thiếu tên → bỏ; mã ổn định "<nguồn>:<mã>"',MS.normalize('kttv_tide',tide.stations[1])===null&&MS.normalize('osm',osm.stations[0]).id==='osm:node5');
  const adapters=Object.keys(SY.ADAPTERS);check('job có đủ nguồn KTTV triều, mặn, OSM (+ tools/stations/*.js)',['kttv_tide','kttv_salinity','osm'].every(a=>adapters.includes(a)),adapters.join(','));

  console.log('— nguồn thật (dữ liệu mẫu rút gọn tests/fixtures/stations, không gọi mạng)');
  const FX=n=>fs.readFileSync(path.join(__dirname,'fixtures','stations',n),'utf8'),FJ=n=>JSON.parse(FX(n));const AD=SY.ADAPTERS;
  const kh=AD.kttv_hydro.parseHome(FX('kttv_home.html'));check('KTTV thuỷ văn: đọc marker trạm thuỷ văn (bỏ trạm hải văn)',kh.length===3&&kh.every(x=>/^\d{5,6}$/.test(x.station_id)&&x.lat>8),JSON.stringify(kh));
  const ks=AD.kttv_hydro.parseStation(FX('kttv_station.html'),new Date('2026-11-26T08:00:00+07:00'));
  check('KTTV thuỷ văn: tên, sông, chuỗi mực nước theo thời gian tăng dần (giờ VN)',ks.name==='Hà Nội'&&ks.river==='Sông Hồng'&&ks.points.length>=60&&ks.points.every((p,i,a)=>!i||a[i-1].at<=p.at)&&/\+07:00$/.test(ks.points[0].at),ks.points.length+' điểm');
  const cw=AD.cewafo.convert(FJ('cewafo.json'));check('CEWAFO: giếng nước dưới đất + mực nước mới nhất (m) + mốc giờ hợp lệ',cw.stations.length===2&&cw.stations[0].kind==='nuoc_duoi_dat'&&cw.stations.every(x=>!x.last_seen||isFinite(Date.parse(x.last_seen)))&&!AD.cewafo.storeReadings);
  const ev=AD.envisoft.convert(JSON.parse(fs.readFileSync(path.join(__dirname,'..','refdata','stations','envisoft_2026-11-26.json'),'utf8')));
  check('Envisoft (bản chụp): ~1.200 trạm nước mặt/biển/xả thải, không số điện thoại trong địa chỉ',ev.stations.length>1100&&ev.stations.some(x=>x.kind==='xa_thai')&&!ev.stations.some(x=>/0\d{2,3}[\s.]?\d{3}\s?\d{3}/.test((x.meta&&x.meta.address)||'')));
  const sh=AD.songhuong.convert(FJ('songhuong_list.json'),FJ('songhuong_locs.json'));check('sông Hương: giá trị gắn nhãn "chưa kiểm chứng", không lưu chuỗi',sh.stations.length===2&&Object.values(sh.stations[0].latest||{}).every(v=>v.kind==='chua_kiem_chung')&&!AD.songhuong.storeReadings);
  const hA=AD.hcm.convert(FJ('hcm_auto.json').data,{}),hF=AD.hcm.convert(FJ('hcm_fixed.json').data,{fixed:true});
  check('TP.HCM: bỏ trạm khí / ống khói; trạm xả thải không lưu chuỗi; điểm định kỳ có lưu',hA.stations.every(x=>x.kind!=='khac')&&!hA.readings.some(r=>hA.stations.find(x=>x.code===r.code).kind==='xa_thai')&&hF.readings.length>0,`${hA.stations.length} tự động, ${hF.stations.length} định kỳ`);
  check('TP.HCM: mã thông số chuẩn (DO, pH, COD…) để so QCVN',hF.stations.some(x=>x.latest&&(x.latest.do||x.latest.ph)));
  const ct=AD.cantho.convert(FJ('cantho.json'));check('Cần Thơ: bỏ trạm không khí, độ mặn → trạm "mặn"',ct.stations.length===2&&ct.stations.every(x=>x.kind==='man'&&x.latest.salinity),JSON.stringify(ct.stations.map(x=>x.name)));
  const mk=AD.mkdc.convertPoints(FJ('mkdc_points.json').features);const cm=mk.find(x=>/Ấp 4/.test(x.name));
  check('MKDC: toạ độ VN-2000 (mét, Cà Mau) đổi sang độ ≈ 9,37°N 104,39°E, đánh dấu xấp xỉ',mk.length===2&&cm&&Math.abs(cm.lat-9.373)<0.01&&Math.abs(cm.lon-104.386)<0.01&&cm.loc_quality==='xap_xi',cm&&cm.lat+','+cm.lon);
  const mr=AD.mrc.convert(FJ('mrc_tel.json'),FJ('mrc_inv.json'));check('MRC: chỉ trạm Việt Nam, gộp trạm tự động + chuỗi, không lưu chuỗi (giấy phép không mở)',mr.stations.length>=2&&mr.stations.every(x=>x.lat<24)&&!AD.mrc.storeReadings);
  const wq=AD.mkdc_wq.convert(JSON.parse(FX('mkdc_wq.json')).features);const wqc=require('../server/intel/pollution').classifyStation(wq.stations[0]);
  check('MKDC số đo: lượt mới nhất mỗi điểm, mã chỉ tiêu chuẩn (NH4+, BOD5…), phân loại QCVN được, ghi "số đo cũ"',wq.stations.length===2&&wq.stations[0].latest.bod5&&wqc&&wqc.fresh===false,JSON.stringify(wqc));
  // Cà Mau: bản tin PDF (pdftotext -layout) – ô tên điểm / xã vắt dòng, số kiểu Việt (0,054 · 4.600 · <1 · KPH · Âm tính)
  {const C=AD.camau_ts;const a=C.parse(FX('camau_ts_nguon.txt')),b=C.parse(FX('camau_ts_tom.txt'));const r1=a.find(x=>x.stt===1&&x.bang==='nguon'),r3=a.find(x=>x.stt===3);
   check('camau_ts: bảng nguồn nước cấp + cá rô phi, ngày lấy mẫu, tên xã vắt dòng ghép đúng',a.filter(x=>x.bang==='nguon').length===12&&a.filter(x=>x.bang==='ca').length===6&&r1.name==='Sông Tắc Vân'&&r1.commune==='Phường Tân Thành'&&r3.commune==='Xã Tân Thuận'&&r1.at==='2026-11-08T08:00:00+07:00'&&a.find(x=>x.bang==='ca').at==='2026-11-09T08:00:00+07:00',JSON.stringify(a.map(x=>x.name+'|'+x.commune)));
   check('camau_ts: số kiểu Việt (thập phân phẩy, nghìn chấm, KPH = 0, <1 bỏ)',r3.v.nh4===0.435&&r3.v.coliform===11000&&r3.v.tss===416&&a.find(x=>x.stt===7&&x.bang==='nguon').v.vibrio===undefined&&a.find(x=>x.bang==='ca').v.h2s===0&&C.num('4.600')===4600&&C.num('0,054')===0.054);
   check('camau_ts: bảng tôm nước lợ 23 điểm (TP, Chl-a, V. parahaemolyticus), tên 2 dòng',b.length===23&&b[0].bang==='tom'&&b[0].v.chla===15.8&&b.find(x=>x.stt===17).name==='Cống Đá kênh 4 – Hòa Mỹ'&&b.find(x=>x.stt===20).name==='Sông Đường Chéo (Đường Kéo)'&&b[0].at==='2026-11-01T08:00:00+07:00',JSON.stringify(b.map(x=>x.name)));
   const geo={};for(const x of a)geo[C.keyOf(x)]={lat:9.1,lon:105.1,how:'sông + xã'};delete geo[C.keyOf(r3)];const cv=C.convert(a,geo);
   check('camau_ts: chỉ điểm đã định vị, toạ độ xấp xỉ, mức phân loại được (≥ 2 chỉ tiêu chính)',cv.stations.length===17&&cv.stations.every(s=>s.loc_quality==='xap_xi'&&s.kind==='chat_luong_dinh_ky')&&!!require('../server/intel/pollution').classifyStation(cv.stations[0])&&!cv.history.some(h=>h.param==='ehp'))}
  // DAWACO: JSON nước thô Cầu Đỏ – chỉ thông số sông (mặn cửa thu, pH, độ đục nước thô, mực nước), bỏ nước đã xử lý
  {const D=AD.dawaco;const r0=D.reading(FJ('dawaco.json'));const cv=D.convert([r0,null]);
   check('dawaco: giờ VN, mặn cửa thu (Cl⁻ mg/L), pH, độ đục, mực nước; không lấy nước đã xử lý',r0.at==='2026-11-26T18:54:00+07:00'&&r0.v.cl===39&&r0.v.ph===6.7&&r0.v.turbidity===33&&r0.v.water_level_m===0.84&&Object.keys(r0.v).length===5&&cv.stations[0].latest.cl.unit==='mg/L'&&cv.history.length===5,JSON.stringify(r0));
   check('dawaco: thời điểm lỗi → bỏ',D.atOf('2026-11-26')===null&&D.reading({update:'x'})===null)}
  // MarineMekong: điểm thuỷ lợi có toạ độ, mỗi dòng có mọi thông số của lượt đo; gộp 2 lần gọi (DO, Sal) theo ngày
  {const MM=AD.marinemekong;const r=MM.convert(FJ('marinemekong_st.json'),new Map([[9,FJ('marinemekong_9.json')]]));const q9=r.stations.find(s=>s.code==='QL09');
   check('marinemekong: điểm Sóc Trăng cũ QL09 có DO, BOD5, COD, Coliform, mặn (‰) + lịch sử theo ngày, định kỳ',q9&&q9.kind==='chat_luong_dinh_ky'&&['do','bod5','cod','coliform','salinity'].every(k=>q9.latest[k])&&q9.latest.salinity.unit==='‰'&&r.history.filter(h=>h.code==='QL09').length>=40&&new Set(r.history.filter(h=>h.code==='QL09').map(h=>h.at)).size<=12,JSON.stringify(q9&&q9.latest));
   check('marinemekong: điểm chưa có số đo vẫn có vị trí, không latest',r.stations.find(s=>s.code==='QL13').latest===null&&r.stations.length===3)}
  // TP.HCM WQI theo tháng: danh sách (tháng mới nhất) + lịch sử 1 điểm → chuỗi wqi đầu tháng giờ VN, không trùng
  {const W=AD.hcm_wqi;const r=W.convert(FJ('hcm_wqi_list.json').data,new Map([['RSG2',FJ('hcm_wqi_RSG2.json')]]));
   const rsg=r.history.filter(x=>x.code==='RSG2');
   check('hcm_wqi: WQI theo tháng (2023-01 … 2026-8), đầu tháng giờ VN, gắn vào trạm hcm',W.attach==='hcm'&&rsg.length===34&&rsg.every(x=>x.param==='wqi'&&/-01T00:00:00\+07:00$/.test(x.at))&&r.history.some(x=>x.code==='RSG5')&&r.stations.length===0,String(rsg.length));
   check('hcm_wqi: tháng lỗi bị bỏ',W.monthAt('2025-13')===null&&W.monthAt('3021-1')===null&&W.monthAt('abc')===null)}
  for(const id of ['kttv_hydro','cewafo','envisoft','songhuong','hcm','cantho','mkdc','mkdc_wq','mrc','hcm_wqi','marinemekong','camau_ts','dawaco'])check(`nguồn ${id} có trong job + bảng kê giấy phép`,!!AD[id]&&require('../server/intel/licenses').DATASETS.some(d=>d.id===AD[id].dataset));
  const {getAll,memDb:MD}=require('../server/intel/db');const big=MD({t:Array.from({length:2500},(_,i)=>({id:i}))});
  const capped={get:async(t,w,o)=>(await big.get(t,w,o)).slice(0,1000)};   // giả lập Supabase: tối đa 1.000 dòng / lần
  check('đọc theo trang vượt giới hạn 1.000 dòng của Supabase (lỗi thật: tóm tắt chỉ ra 1.000 trạm)',(await getAll(capped,'t',{},{order:'id.asc'})).length===2500);
  console.log('— đồng bộ vào CSDL');
  const db=memDb({app_data:[{key:'salinity',data:{issued:'2026-11-20',stations:[]}}]});
  const fake={dataset:'osm',name:'giả',storeReadings:true,load:async()=>({stations:[...osm.stations,{code:'q1',name:'Trạm chất lượng nước Q1',kind:'chat_luong_tu_dong',lat:10.82,lon:106.63,operator:'Sở NN&MT',
      latest:{do:{value:3.2,unit:'mg/L',at:iso(NOW-3600e3),kind:'thuc_do'}},last_seen:iso(NOW-3600e3),status:'hoat_dong'}],
    readings:[{code:'q1',param:'do',value:3.2,unit:'mg/L',at:iso(NOW-3600e3)},{code:'q1',param:'do',value:4.1,unit:'mg/L',at:iso(NOW-7200e3)},{code:'khong-co',param:'do',value:1,at:iso(NOW)}]})};
  const r1=await SY.syncOne(db,'thu',fake,{});const r2=await SY.syncOne(db,'thu',fake,{});
  check('ghi trạm + chuỗi số đo (bỏ số liệu của trạm không có)',r1.stations===3&&r1.series_new===2&&(await db.get('monitoring_stations',{})).length===3,JSON.stringify(r1));
  check('chạy lại không nhân đôi trạm / chuỗi',(await db.get('monitoring_stations',{})).length===3&&(await db.get('mstation_readings',{})).length===2&&r2.series_new===0,JSON.stringify(r2));
  check('chuỗi: 1 dòng / trạm / thời điểm, mọi thông số trong v, ghi nguồn',(await db.get('mstation_readings',{})).every(m=>m.station_id==='thu:q1'&&m.source==='thu'&&m.v.do>0&&m.kind==='thuc_do'));
  check('bảng measurements không còn nhận chuỗi trạm (trừ độ mặn)',(await db.get('measurements',{})).length===0);
  const heavy={...fake,minHours:144};check('nguồn nặng (minHours): vừa nạp → bỏ lượt; --force → nạp lại',(await SY.syncOne(db,'thu',heavy,{})).skipped&&!(await SY.syncOne(db,'thu',heavy,{force:true})).skipped);
  const r3=await SY.syncOne(db,'cewafo',{...fake,dataset:'cewafo'},{});check('nguồn giấy phép không cho (CEWAFO) → chỉ trạm, không chuỗi',r3.series===0&&r3.stations===3&&(await db.get('mstation_readings',{source:'cewafo'})).length===0,JSON.stringify(r3));
  const r3b=await SY.syncOne(memDb({}),'cewafo',{...fake,dataset:'cewafo'},{env:{STORE_SERIES_ALSO:'cewafo'}});check('có văn bản đồng ý → bật bằng STORE_SERIES_ALSO',r3b.series===2);
  // nhịp lưu theo loại trạm: tự động 1 giờ (2 lượt cùng giờ → 1 dòng), xả thải 24 giờ, định kỳ giữ đúng thời điểm; dự báo / chưa kiểm chứng không vào chuỗi
  {const H=Date.UTC(2026,10,20,3,0,0);const st=[{id:'x:a',code:'a',kind:'chat_luong_tu_dong'},{id:'x:b',code:'b',kind:'xa_thai'},{id:'x:c',code:'c',kind:'chat_luong_dinh_ky'}];
   const sr=SY.seriesRows('x',st,{readings:[{code:'a',param:'do',value:5,at:iso(H+5*60e3)},{code:'a',param:'cod',value:9,at:iso(H+40*60e3)},{code:'a',param:'do',value:4,at:iso(H+65*60e3)},
     {code:'b',param:'cod',value:80,at:iso(H)},{code:'b',param:'cod',value:90,at:iso(H+5*3600e3)},{code:'c',param:'do',value:6,at:'2026-11-20T08:17:00+07:00'},
     {code:'a',param:'do',value:1,at:iso(H),kind:'du_bao'},{code:'a',param:'do',value:1,at:iso(H+3*3600e3),kind:'chua_kiem_chung'}]});
   const a=sr.filter(r=>r.station_id==='x:a');
   check('nhịp lưu: tự động gộp theo giờ (do + cod cùng giờ 1 dòng), xả thải 1 dòng/ngày, định kỳ đúng thời điểm, bỏ dự báo',
     a.length===2&&a[0].v.do===5&&a[0].v.cod===9&&sr.filter(r=>r.station_id==='x:b').length===1&&sr.find(r=>r.station_id==='x:c').at==='2026-11-20T01:17:00.000Z',JSON.stringify(sr))}
  await SY.syncOne(db,'kttv_salinity',{dataset:'kttv',load:async()=>sal},{});await SY.syncOne(db,'kttv_tide',{dataset:'kttv',load:async()=>tide},{});
  // gắn chuỗi WQI vào trạm có sẵn của nguồn khác (attach): không tạo trạm mới, nhịp theo job_state
  await db.insert('monitoring_stations',[{id:'hcm:RSG2',source:'hcm',code:'RSG2',name:'RSGI - Suối Giữa',kind:'chat_luong_dinh_ky',lat:11.00175,lon:106.648333,
    latest:{do:{value:4.1,unit:'mg/L',at:'2026-08-10T07:00:00.000Z',kind:'thuc_do'},cod:{value:12,unit:'mg/L',at:'2026-08-10T07:00:00.000Z',kind:'thuc_do'}},updated_at:iso(NOW)}]);
  {const W=AD.hcm_wqi;const conv=W.convert(FJ('hcm_wqi_list.json').data,new Map([['RSG2',FJ('hcm_wqi_RSG2.json')]]));const Wa={...W,load:async()=>conv};const n0=(await db.get('monitoring_stations',{})).length;
   const a1=await SY.syncOne(db,'hcm_wqi',Wa,{});const a2=await SY.syncOne(db,'hcm_wqi',Wa,{});const a3=await SY.syncOne(db,'hcm_wqi',Wa,{force:true});
   check('attach: WQI gắn vào trạm hcm:RSG2 có sẵn (bỏ điểm chưa có trạm), không tạo trạm',a1.stations_matched===1&&a1.series_new===34&&(await db.get('monitoring_stations',{})).length===n0&&(await db.get('mstation_readings',{station_id:'hcm:RSG2'})).length===34,JSON.stringify(a1));
   check('attach: nhịp 7 ngày theo job_state; --force chạy lại không nhân đôi',!!a2.skipped&&a3.series_new===0,JSON.stringify([a2,a3]))}

  console.log('— API');
  const route=makeRouter({db,call:async()=>null,env:{INTEL_DEV_PER_MIN:'500'}});const srv=http.createServer((q,r)=>route(q,r,'9.9.9.9')).listen(0);await new Promise(r=>srv.once('listening',r));
  const B=`http://127.0.0.1:${srv.address().port}`;const get=async p=>{const r=await fetch(B+p,{headers:{'x-device-id':DEV}});return{s:r.status,j:await r.json()}};
  const post=async(p,b)=>{const r=await fetch(B+p,{method:'POST',headers:{'x-device-id':DEV,'content-type':'application/json'},body:JSON.stringify(b)});return{s:r.status,j:await r.json()}};
  const ls=await get('/v2/mstations?lat=10.8264&lon=106.6292&km=30');save('mstations',ls.j);
  check('quanh điểm: xếp theo khoảng cách, có loại (chữ), tuổi số liệu',ls.s===200&&ls.j.stations[0].name==='Trạm chất lượng nước Q1'&&ls.j.stations[0].km<1&&ls.j.stations[0].kind_text&&ls.j.stations[0].age_days!=null,JSON.stringify(ls.j.stations.map(s=>[s.name,s.km])));
  check('trạm trùng giữa 2 nguồn gộp làm 1, ghi nguồn còn lại (also_in)',ls.j.stations.filter(s=>s.name==='Trạm chất lượng nước Q1').length===1&&ls.j.stations[0].also_in.length===1);
  check('lọc theo loại + tìm không dấu',(await get('/v2/mstations?kind=man')).j.stations.every(s=>s.kind==='man')&&(await get('/v2/mstations?q=cat lai')).j.total===1);
  const sm=await get('/v2/mstations/summary');save('mstation_summary',sm.j);check('tóm tắt theo nguồn / loại',sm.j.total>=5&&sm.j.sources.length>=3&&sm.j.kinds.some(k=>k.id==='man'));
  const dt=await get('/v2/mstations/'+encodeURIComponent('thu:q1'));save('mstation_detail',dt.j);
  check('chi tiết trạm: số liệu đã lưu (từ chuỗi) + thông số + ghi chú "Con Nước không đo"',dt.s===200&&dt.j.measurements.length===2&&dt.j.params[0].code==='do'&&dt.j.series_stored===2&&/không đo/.test(dt.j.note),JSON.stringify(dt.j.measurements));
  check('trạm không có → 404',(await get('/v2/mstations/'+encodeURIComponent('x:y'))).s===404);
  const se=await get('/v2/measurements/series?mstation_id='+encodeURIComponent('thu:q1')+'&param=DO');check('chuỗi theo trạm công khai (đọc bảng chuỗi)',se.j.points.length===2&&se.j.thresholds.A.lo===6,JSON.stringify(se.j.points));
  // diễn biến theo giai đoạn: 1 trạm định kỳ 6 lượt đo / 2 năm (COD tăng dần) + trạm tự động
  {const rows=[];const base=Date.UTC(2025,0,15,1);
   for(let i=0;i<6;i++)rows.push({station_id:'thu:q1',at:iso(base+i*120*864e5),v:{do:6-i*0.7,cod:10+i*6,bod5:4+i*2,nh4:0.2+i*0.1},kind:'thuc_do',source:'thu'});
   await db.insert('mstation_readings',rows,{onConflict:'station_id,at'});
   const hi=await get('/v2/mstations/'+encodeURIComponent('thu:q1')+'/history?range=5y&param=COD');save('mstation_history',hi.j);
   check('diễn biến: gộp theo tháng, chọn COD, có ngưỡng QCVN',hi.s===200&&hi.j.bucket==='month'&&hi.j.param==='cod'&&hi.j.series.length>=6&&hi.j.thresholds&&hi.j.params.some(p=>p.code==='do'),JSON.stringify(hi.j.series));
   check('diễn biến: mức ô nhiễm từng lượt (Thấp → Cao) + xu hướng xấu đi',hi.j.levels.length>=6&&hi.j.levels[0].worst<hi.j.levels[hi.j.levels.length-2].worst&&hi.j.trend.assessment==='xau_di'&&/tăng/.test(hi.j.trend.text)&&/Cao/.test(hi.j.level_trend.text),JSON.stringify([hi.j.levels,hi.j.trend,hi.j.level_trend]));
   const hd=await get('/v2/mstations/'+encodeURIComponent('thu:q1')+'/history?range=5y&param=do');check('DO giảm = xấu đi (chiều ngược)',hd.j.trend.assessment==='xau_di'&&hd.j.trend.direction==='giam');
   const h7=await get('/v2/mstations/'+encodeURIComponent('thu:q1')+'/history?range=7d');check('khoảng 7 ngày: gộp theo giờ, chỉ lượt trong khoảng',h7.j.bucket==='hour'&&h7.j.total===2,JSON.stringify([h7.j.bucket,h7.j.total]));
   const hb=await get('/v2/mstations/'+encodeURIComponent('thu:q1')+'/history?range=all&bucket=year');check('chọn khung năm',hb.j.bucket==='year'&&hb.j.series.length>=2&&hb.j.stored_since);
   check('trạm không có → 404',(await get('/v2/mstations/'+encodeURIComponent('x:y')+'/history')).s===404);
   const hw=await get('/v2/mstations/'+encodeURIComponent('hcm:RSG2')+'/history');save('mstation_history_wqi',hw.j);
   check('trạm TP.HCM: mặc định WQI theo tháng (như cổng TP.HCM), mọi lượt từ 2023, mức theo WQI',hw.s===200&&hw.j.range==='all'&&hw.j.param==='wqi'&&hw.j.bucket==='month'&&hw.j.series.length>=33&&hw.j.levels.length>=30&&hw.j.trend,JSON.stringify([hw.j.range,hw.j.param,hw.j.bucket,hw.j.series.length,hw.j.levels.length]));
   const SR=require('../server/intel/series');check('đầu khung theo giờ Việt Nam (tuần bắt đầu thứ Hai)',new Date(SR.bucketStart(Date.parse('2026-11-26T20:00:00Z'),'week')).toISOString()==='2026-11-22T17:00:00.000Z'&&new Date(SR.bucketStart(Date.parse('2026-11-30T18:00:00Z'),'month')).toISOString()==='2026-11-30T17:00:00.000Z')}
  const mp=await get('/v2/map?s=10.7&w=106.5&n=10.95&e=106.9&layers=mstations');check('lớp bản đồ trạm công khai',mp.j.mstations.length>=3,String(mp.j.mstations&&mp.j.mstations.length));
  const bf=await post('/v2/brief',{lat:10.8264,lon:106.6292,name:'Kênh Tham Lương'});check('thẻ điểm có trạm công khai gần nhất',bf.s===200&&bf.j.stations.length>=1&&bf.j.stations[0].km<1,JSON.stringify(bf.j).slice(0,200));
  const ar=await post('/v2/query/area',{lat:10.8264,lon:106.6292,km:5});check('tra bán kính có trạm công khai',ar.j.mstations.some(s=>s.name==='Trạm chất lượng nước Q1'));
  const far=await post('/v2/brief',{lat:21.5,lon:105.5,name:'x'});check('không có trạm trong 30 km → ghi vào "điều chưa biết"',far.j.stations.length===0&&far.j.unknowns.some(u=>/trạm quan trắc/.test(u)));
  srv.close();process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
