// M0 – Nền an toàn (25/11/2026): khoá API + phạm vi, giới hạn lượt, nhật ký, bảng kê giấy phép, thời tiết MET Norway,
// và lỗi DÙNG LẪN VỊ TRÍ giữa các yêu cầu trên máy chủ (24/11/2026: yêu cầu không kèm vị trí nhận vị trí / tên nơi câu của người trước).
process.env.POOL='1';
const {check,summary,MF}=require('./harness');const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..');
const K=require('../server/intel/keys'),L=require('../server/intel/licenses'),MN=require('../server/intel/metno'),{memDb}=require('../server/intel/db');
(async()=>{
  console.log('— khoá API');
  const env={INTEL_KEYS:'nhabao:test_key_read_000000000001:read,case;duyet:test_key_review_0000000001:review'};
  const ks=K.keyStore({env});
  const a=await ks.verify('test_key_read_000000000001');check('khoá đúng → chủ + phạm vi',a&&a.owner==='nhabao'&&a.scopes.join()==='read,case');
  check('khoá sai / quá ngắn / trống → từ chối',!(await ks.verify('test_key_read_000000000002'))&&!(await ks.verify('ngan'))&&!(await ks.verify('')));
  check('chỉ lưu mã băm SHA-256 (64 ký tự hex), không lưu khoá thô',ks._rows().every(r=>/^[0-9a-f]{64}$/.test(r.key_hash)&&!JSON.stringify(r).includes('test_key_read')));
  const db=memDb({api_keys:[{key_hash:K.hashKey('db_key_000000000000000001'),owner:'lab',scopes:['measure'],day_limit:10,active:true},
    {key_hash:K.hashKey('db_key_revoked_0000000001'),owner:'cu',scopes:['read'],active:false}]});
  const ks2=K.keyStore({db,env:{}});check('khoá trong CSDL dùng được; khoá đã thu hồi (active=false) bị từ chối',(await ks2.verify('db_key_000000000000000001')).owner==='lab'&&!(await ks2.verify('db_key_revoked_0000000001')));
  const nk=K.newKey();check('khoá mới ngẫu nhiên đủ dài',/^cn_[\w-]{30,}$/.test(nk)&&nk!==K.newKey());
  console.log('— giới hạn lượt');
  let t=0;const rl=K.rateLimiter({perMin:3,now:()=>t});const r=[rl('k'),rl('k'),rl('k'),rl('k')];
  check('4 yêu cầu/phút với giới hạn 3 → lần 4 bị chặn, có thời gian chờ',r.slice(0,3).every(x=>x.ok)&&!r[3].ok&&r[3].retry>0);
  t+=61e3;check('sau 1 phút được gọi lại',rl('k').ok);
  const rd=K.rateLimiter({perMin:100,now:()=>t});rd('d',2);rd('d',2);check('hết hạn mức ngày → chặn',!rd('d',2).ok&&/ngày/.test(rd('d',2).why));
  check('khoá khác nhau không ảnh hưởng nhau',rl('khac').ok);
  console.log('— nhật ký thao tác');
  const adb=memDb();await K.audit(adb,{actor:'duyet',action:'geocode.approve',entity:'events',entity_id:'e1',detail:{lat:10}});
  const lg=await adb.get('audit_log',{});check('ghi audit_log: ai, làm gì, bản ghi nào',lg.length===1&&lg[0].actor==='duyet'&&lg[0].entity_id==='e1'&&lg[0].at);
  const bad={insert:async()=>{throw new Error('CSDL lỗi')}};check('ghi nhật ký lỗi KHÔNG làm hỏng thao tác chính',(await K.audit(bad,{actor:'x',action:'y'}))===null);
  console.log('— giấy phép');
  const by=L.byId;check('Open-Meteo miễn phí: KHÔNG thương mại; MET Norway: được thương mại',by('open-meteo').commercial==='no'&&by('met-norway').commercial==='yes');
  check('OSM: cần xem xét (ODbL share-alike), có ghi nguồn',by('osm').commercial==='check'&&/OpenStreetMap/.test(by('osm').attribution));
  check('mọi bộ dữ liệu có id, giấy phép, trạng thái thương mại hợp lệ',L.DATASETS.every(d=>d.id&&d.license&&['yes','no','check'].includes(d.commercial)));
  check('tin báo: không phân phối lại toàn văn',by('news').redistribute==='no');
  console.log('— MET Norway → dạng Open-Meteo của engine');
  const met={geometry:{coordinates:[106.7,10.8,5]},properties:{timeseries:[
    {time:'2026-11-25T16:00:00Z',data:{instant:{details:{air_temperature:27,relative_humidity:80,air_pressure_at_sea_level:1011.2,wind_speed:5,wind_from_direction:200,cloud_area_fraction:40}},
      next_1_hours:{summary:{symbol_code:'lightrain'},details:{precipitation_amount:0.6,probability_of_precipitation:55}}}},
    {time:'2026-11-25T17:00:00Z',data:{instant:{details:{air_temperature:31,relative_humidity:60,air_pressure_at_sea_level:1010,wind_speed:2,wind_from_direction:180,cloud_area_fraction:10}},
      next_1_hours:{summary:{symbol_code:'clearsky_night'},details:{precipitation_amount:0,probability_of_precipitation:5}}}}]}};
  const o=MN.metnoToOpenMeteo(met);
  check('giờ dạng unixtime (giây) như timeformat=unixtime',o.hourly.time[0]===Date.parse('2026-11-25T16:00:00Z')/1000);
  check('gió m/s → km/h (5 m/s = 18 km/h)',o.hourly.wind_speed_10m[0]===18);
  check('có đủ chuỗi engine cần (apparent_temperature, precipitation_probability, weather_code…)',['temperature_2m','apparent_temperature','relative_humidity_2m','precipitation','precipitation_probability','weather_code','pressure_msl','cloud_cover','wind_speed_10m','wind_direction_10m','wind_gusts_10m'].every(k=>Array.isArray(o.hourly[k])&&o.hourly[k].length===2));
  check('mã thời tiết: mưa nhỏ → 61, trời quang → 0',o.hourly.weather_code[0]===61&&o.hourly.weather_code[1]===0);
  check('current = mốc đầu; daily gộp theo ngày giờ VN (16:00Z, 17:00Z = 23h, 0h → 2 ngày)',o.current.temperature_2m===27&&o.daily.time.length===2&&o.utc_offset_seconds===25200);
  check('ghi nguồn "Data from MET Norway"',/MET Norway/.test(o.attribution));
  check('nhận ra URL dự báo Open-Meteo của engine → toạ độ; URL biển/GloFAS thì không',(c=>c&&c.lat===10.8287&&c.lon===106.6262)(MN.forecastCoords('https://api.open-meteo.com/v1/forecast?latitude=10.8287&longitude=106.6262&timezone=auto&timeformat=unixtime'))&&!MN.forecastCoords('https://marine-api.open-meteo.com/v1/marine?latitude=1&longitude=1'));
  const api=fs.readFileSync(ROOT+'/server/api.js','utf8');
  check('máy chủ: CN_WX=metno thay dự báo Open-Meteo; mặc định giữ Open-Meteo',/process\.env\.CN_WX==='metno'&&!binary&&METNO\.forecastCoords\(url\)/.test(api));
  console.log('— máy chủ: cách ly vị trí giữa các yêu cầu (chạy engine thật)');
  MF.patchGlobalFetch();
  const A=require('../server/api.js');await A.boot();
  const raw={waterRgb:[150,115,70],reflect:.1,waterFrac:.5,trashPct:0,trashBoxes:[],polClip:.1};
  const TL={lat:10.8287,lon:106.6262,name:'Kênh Tham Lương'};
  const r1=JSON.parse((await A.handle('lensSpot',[JSON.stringify(raw)],{loc:TL,water:'ngot'})).v);
  const r2=JSON.parse((await A.handle('lensSpot',[JSON.stringify(raw)],{water:'ngot'})).v);
  const r3=JSON.parse((await A.handle('lensSpot',[JSON.stringify(raw)],{loc:null,water:'ngot',fish:['loc']})).v);
  check('có vị trí → kết quả gắn nơi câu',r1.place==='Kênh Tham Lương',r1.place);
  check('yêu cầu KHÔNG kèm vị trí → không nhận tên nơi câu / dữ liệu nơi câu của người trước',!r2.place&&!r2.siteRisk&&!r3.place&&!r3.siteRisk,JSON.stringify([r2.place,r3.place]));
  // /v2 gắn vào máy chủ: không khoá → 401, health công khai
  const srv=A.srv.listen(0);await new Promise(r=>srv.once('listening',r));const port=srv.address().port;
  const h=await (await fetch(`http://127.0.0.1:${port}/v2/health`)).json();
  const p401=await fetch(`http://127.0.0.1:${port}/v2/point`,{method:'POST',body:'{"lat":10.8,"lon":106.6}'});
  const v1=await fetch(`http://127.0.0.1:${port}/v1/call`,{method:'POST',body:JSON.stringify({fn:'catalog',args:[],state:{}})});
  check('/v2/health công khai; /v2/point không khoá → 401; /v1 của app vẫn không cần khoá',h.ok===true&&p401.status===401&&v1.status===200,`${p401.status} ${v1.status}`);
  srv.close();
  process.exit(summary()?1:0)})().catch(e=>{console.error(e);process.exit(1)});
