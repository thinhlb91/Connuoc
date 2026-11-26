// ================= M0 – THỜI TIẾT THƯƠNG MẠI: MET Norway Locationforecast → đúng dạng Open-Meteo engine đang dùng =================
// Open-Meteo API miễn phí chỉ cho phi thương mại. MET Norway (NLOD 2.0 / CC BY 4.0) cho phép thương mại, cần User-Agent có liên hệ
// và ghi nguồn "Data from MET Norway". Máy chủ đặt CN_WX=metno → mọi yêu cầu api.open-meteo.com/v1/forecast của engine được trả
// bằng dữ liệu MET Norway đã đổi dạng (timeformat=unixtime, current/hourly/daily, cùng tên chuỗi) – engine không phải sửa.
// Giới hạn: MET không có dữ liệu QUÁ KHỨ (past_days) → chuỗi giờ bắt đầu từ hiện tại; biển (marine-api) và GloFAS vẫn dùng Open-Meteo.
'use strict';
const METNO_URL=(lat,lon)=>`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${(+lat).toFixed(4)}&lon=${(+lon).toFixed(4)}`;
// symbol_code của MET → mã thời tiết WMO gần đúng
const SYM=[[/thunder/,95],[/heavyrain/,65],[/lightrain/,61],[/rain/,63],[/sleet|snow/,71],[/fog/,45],[/^cloudy/,3],[/partlycloudy/,2],[/fair/,1],[/clearsky/,0]];
const wmoOf=s=>{s=String(s||'');for(const [re,c] of SYM)if(re.test(s))return c;return null};
// nhiệt độ cảm nhận (Steadman / Australian BoM apparent temperature, gồm độ ẩm + gió) – Open-Meteo dùng công thức tương tự
function apparent(T,RH,ws){if(T==null||RH==null)return T;const e=RH/100*6.105*Math.exp(17.27*T/(237.7+T));return+(T+0.33*e-0.7*(ws||0)-4).toFixed(1)}
const r1=v=>v==null?null:+(+v).toFixed(1);
function metnoToOpenMeteo(j,{utcOffset=7*3600,lat=null,lon=null}={}){const ts=(j&&j.properties&&j.properties.timeseries)||[];
  const H={time:[],temperature_2m:[],apparent_temperature:[],relative_humidity_2m:[],precipitation:[],precipitation_probability:[],weather_code:[],pressure_msl:[],cloud_cover:[],
    wind_speed_10m:[],wind_direction_10m:[],wind_gusts_10m:[]};
  for(const t of ts){const d=t.data||{},i=(d.instant||{}).details||{},n1=d.next_1_hours||{},n6=d.next_6_hours||{};
    const ws=i.wind_speed;const n=n1.details?n1:n6;
    H.time.push(Math.floor(Date.parse(t.time)/1000));H.temperature_2m.push(r1(i.air_temperature));H.relative_humidity_2m.push(r1(i.relative_humidity));
    H.apparent_temperature.push(apparent(i.air_temperature,i.relative_humidity,ws));
    H.precipitation.push(n1.details?r1(n1.details.precipitation_amount):n6.details?r1(n6.details.precipitation_amount/6):null);
    H.precipitation_probability.push((n.details||{}).probability_of_precipitation??null);
    H.weather_code.push(wmoOf((n.summary||{}).symbol_code));H.pressure_msl.push(r1(i.air_pressure_at_sea_level));H.cloud_cover.push(r1(i.cloud_area_fraction));
    H.wind_speed_10m.push(ws!=null?r1(ws*3.6):null);H.wind_direction_10m.push(r1(i.wind_from_direction));H.wind_gusts_10m.push(i.wind_speed_of_gust!=null?r1(i.wind_speed_of_gust*3.6):null)}
  // current = mốc đầu tiên; daily = gộp theo ngày ĐỊA PHƯƠNG (utcOffset)
  const cur={time:H.time[0]||Math.floor(Date.now()/1000),interval:3600};for(const k of ['temperature_2m','apparent_temperature','relative_humidity_2m','precipitation','weather_code','cloud_cover','pressure_msl','wind_speed_10m','wind_direction_10m','wind_gusts_10m'])cur[k]=H[k][0]??null;
  const days=new Map();H.time.forEach((t,i)=>{const d0=Math.floor((t+utcOffset)/86400)*86400-utcOffset;const o=days.get(d0)||days.set(d0,{tx:-1e9,tn:1e9,p:0,w:0,c:null}).get(d0);
    const T=H.temperature_2m[i];if(T!=null){o.tx=Math.max(o.tx,T);o.tn=Math.min(o.tn,T)}o.p+=H.precipitation[i]||0;o.w=Math.max(o.w,H.wind_speed_10m[i]||0);
    const c=H.weather_code[i];if(c!=null&&(o.c==null||c>o.c))o.c=c});
  const D={time:[],weather_code:[],temperature_2m_max:[],temperature_2m_min:[],precipitation_sum:[],wind_speed_10m_max:[]};
  for(const [t,o] of [...days].sort((a,b)=>a[0]-b[0])){D.time.push(t);D.weather_code.push(o.c);D.temperature_2m_max.push(o.tx>-1e9?o.tx:null);D.temperature_2m_min.push(o.tn<1e9?o.tn:null);D.precipitation_sum.push(r1(o.p));D.wind_speed_10m_max.push(r1(o.w))}
  const g=(j&&j.geometry&&j.geometry.coordinates)||[];
  return{latitude:lat??g[1]??null,longitude:lon??g[0]??null,utc_offset_seconds:utcOffset,timezone:'Asia/Bangkok',timezone_abbreviation:'+07',
    current:cur,hourly:H,daily:D,attribution:'Data from MET Norway',source:'met-norway'}}
// URL Open-Meteo của engine → toạ độ (để gọi MET thay thế)
function forecastCoords(u){if(!/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/.test(u))return null;const q=new URL(u).searchParams;
  const lat=+q.get('latitude'),lon=+q.get('longitude');return isFinite(lat)&&isFinite(lon)?{lat,lon}:null}
async function fetchMetno(lat,lon,{ua=process.env.CN_UA||'ConNuoc/1.0'   /* MET yêu cầu liên hệ: đặt CN_UA trên máy chủ */,fetchFn=fetch}={}){
  const r=await fetchFn(METNO_URL(lat,lon),{headers:{'User-Agent':ua}});if(!r.ok)throw new Error('MET Norway '+r.status);return metnoToOpenMeteo(await r.json(),{lat,lon})}
module.exports={METNO_URL,metnoToOpenMeteo,fetchMetno,forecastCoords,wmoOf,apparent};
