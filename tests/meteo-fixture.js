// Dữ liệu thời tiết / biển MẪU cho test – CHỈ dùng khi Open-Meteo thật trả lỗi hoặc báo hết hạn mức theo IP
// (máy chạy test gọi quá nhiều lần trong ngày). Đúng định dạng Open-Meteo (timeformat=unixtime, timezone=auto),
// khác nhau theo vĩ độ để phân biệt các nơi. Mọi chỗ dùng đều ưu tiên dữ liệu thật.
let used=0;
function fixture(url){const u=new URL(url);const lat=+u.searchParams.get('latitude')||10,lon=+u.searchParams.get('longitude')||106;
  const past=+(u.searchParams.get('past_days')||0),fd=+(u.searchParams.get('forecast_days')||7),off=7*3600;
  const nowS=Math.floor(Date.now()/1000),day0=Math.floor((nowS+off)/86400)*86400-off-past*86400,H=(past+fd)*24;
  const time=Array.from({length:H},(_,i)=>day0+i*3600),hl=t=>((t+off)/3600)%24;
  const base=27-(lat-10)*0.7,diurnal=t=>Math.sin((hl(t)-9)/24*2*Math.PI);
  const pick=(names,fn)=>Object.fromEntries((names||'').split(',').filter(Boolean).map(n=>[n,fn(n)]));
  const hourlyNames=u.searchParams.get('hourly'),curNames=u.searchParams.get('current'),dailyNames=u.searchParams.get('daily');
  let hv;
  if(/marine-api/.test(u.host))hv=(n,t)=>({sea_level_height_msl:1.1*Math.sin(2*Math.PI*(t/3600)/12.42+lon)+0.3*Math.sin(2*Math.PI*(t/3600)/23.93),sea_surface_temperature:base+1,wave_height:0.6+0.3*Math.sin(t/40000),wave_period:6,wave_direction:90,swell_wave_height:0.45,swell_wave_period:8,swell_wave_direction:95,wind_wave_height:0.3,ocean_current_velocity:0.8,ocean_current_direction:200}[n]);
  else hv=(n,t)=>({temperature_2m:+(base+4*diurnal(t)).toFixed(1),apparent_temperature:+(base+3+5*diurnal(t)).toFixed(1),relative_humidity_2m:75-15*diurnal(t),
    precipitation:hl(t)>=15&&hl(t)<17?0.4:0,precipitation_probability:hl(t)>=14&&hl(t)<18?45:15,weather_code:hl(t)>=15&&hl(t)<17?61:2,
    pressure_msl:+(1009+1.2*Math.sin(2*Math.PI*hl(t)/12)).toFixed(1),cloud_cover:40,wind_speed_10m:9+4*diurnal(t),wind_direction_10m:110,wind_gusts_10m:18}[n]);
  const out={latitude:lat,longitude:lon,utc_offset_seconds:off,timezone:'Asia/Bangkok',timezone_abbreviation:'+07',elevation:5,fixture:true};
  if(hourlyNames)out.hourly={time,...pick(hourlyNames,n=>time.map(t=>hv(n,t)))};
  if(curNames)out.current={time:nowS,interval:900,...pick(curNames,n=>hv(n,nowS))};
  if(dailyNames){const dt=Array.from({length:past+fd},(_,i)=>day0+i*86400);
    out.daily={time:dt,...pick(dailyNames,n=>dt.map(()=>({weather_code:61,temperature_2m_max:+(base+4).toFixed(1),temperature_2m_min:+(base-4).toFixed(1),precipitation_sum:0.8,wind_speed_10m_max:14,river_discharge:600}[n])))}}
  used++;return JSON.stringify(out)}
const isMeteo=u=>/^https:\/\/(api|marine-api|flood-api)\.open-meteo\.com\//.test(String(u));
const isLimit=(status,text)=>status>=400||(typeof text==='string'&&text.length<400&&/"error"\s*:\s*true/.test(text));
// thay fetch toàn cục của Node (máy chủ chạy trong test): Open-Meteo lỗi/hết hạn mức → dữ liệu mẫu
function patchGlobalFetch(){const f0=global.fetch;global.fetch=async(u,o)=>{if(!isMeteo(u))return f0(u,o);
  try{const r=await f0(u,o);const t=await r.text();if(!isLimit(r.status,t))return new Response(t,{status:r.status,headers:r.headers})}catch(e){}
  return new Response(fixture(String(u)),{status:200,headers:{'content-type':'application/json'}})}}
// trang web trong Playwright: chặn Open-Meteo, lấy thật trước, lỗi/hết hạn mức → dữ liệu mẫu
async function routePage(pg){await pg.route(/open-meteo\.com\//,async route=>{const url=route.request().url();
  try{const r=await route.fetch();const t=await r.text();if(!isLimit(r.status(),t))return route.fulfill({response:r,body:t})}catch(e){}
  return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:fixture(url)})})}
module.exports={fixture,isMeteo,isLimit,patchGlobalFetch,routePage,used:()=>used};
