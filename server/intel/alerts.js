// ================= Luật cảnh báo (học SITECH): ngưỡng + cửa sổ kéo dài + thiếu dữ liệu + sự kiện mới + mặn =================
// Nguyên tắc: KHÔNG báo động vì 1 mẫu lẻ (mặc định ≥ 2 lần liên tiếp vượt ngưỡng), chỉ báo khi CHUYỂN sang trạng thái vi phạm
// (không lặp lại mỗi lượt), mọi cảnh báo kèm nguồn + tuổi dữ liệu, không kết luận "nước tại điểm bị ô nhiễm".
'use strict';
const {audit}=require('./keys');
const M=require('./measure');
const B=require('./brief');
const W=require('./watch');
const KINDS={nguong:'Vượt ngưỡng kéo dài',thieu_du_lieu:'Thiếu dữ liệu',su_kien:'Sự kiện mới quanh điểm',man:'Độ mặn'};
const MIN=60e3,DAY=864e5;
function cleanRule(q,{stations=[],watches=[]}={}){const kind=String(q.kind||'');if(!KINDS[kind])throw new Error('loại cảnh báo không hợp lệ');
  const r={kind,name:String(q.name||KINDS[kind]).slice(0,80),window_min:Math.max(0,Math.min(10080,Math.round(+q.window_min||0))),min_count:Math.max(1,Math.min(50,Math.round(+q.min_count||2))),
    radius_km:Math.max(1,Math.min(50,+q.radius_km||10)),channel:['app','ntfy','webhook'].includes(q.channel)?q.channel:'app',target:null,watch_id:null,station_id:null,param:null,op:null,value:null};
  if(r.channel!=='app'){const u=W.okNotify(q.target);if(!u)throw new Error('đường dẫn nhận cảnh báo phải là https công khai');r.target=u}
  if(q.station_id!=null){if(!stations.some(s=>+s.id===+q.station_id))throw new Error('không có trạm này');r.station_id=+q.station_id}
  if(q.watch_id!=null){if(!watches.some(w=>+w.id===+q.watch_id))throw new Error('không có điểm theo dõi này');r.watch_id=+q.watch_id}
  if(kind==='nguong'){const p=M.paramCode(q.param);if(!p)throw new Error('thông số không nhận ra');if(!['gt','lt'].includes(q.op))throw new Error('phép so sánh gt hoặc lt');
    if(!isFinite(+q.value))throw new Error('ngưỡng phải là số');if(!r.station_id&&!r.watch_id)throw new Error('cần chọn trạm hoặc điểm theo dõi');Object.assign(r,{param:p,op:q.op,value:+q.value})}
  if(kind==='thieu_du_lieu'&&!r.station_id)throw new Error('cảnh báo thiếu dữ liệu cần chọn trạm');
  if((kind==='su_kien'||kind==='man')&&!r.watch_id)throw new Error('cần chọn điểm theo dõi');
  if(kind==='man'){if(!isFinite(+q.value))throw new Error('ngưỡng mặn (g/L) phải là số');r.value=+q.value;r.param='salinity';r.op='gt'}
  if(kind==='thieu_du_lieu'&&!r.window_min)r.window_min=0;   // 0 = tự lấy 3 × chu kỳ trạm
  return r}
const viol=(op,v,lim)=>op==='gt'?v>lim:v<lim;
// đánh giá 1 luật. ctx: {readings (của trạm hoặc quanh điểm, mọi trạng thái trừ 'rejected'), station, watch, events, salinity, now}
function evaluate(rule,ctx){const now=ctx.now||Date.now();
  if(rule.kind==='nguong'){const rs=(ctx.readings||[]).filter(r=>r.param===rule.param&&r.status!=='rejected').sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
    if(!rs.length)return{firing:false,why:'chưa có số đo'};let streak=[];for(const r of rs){if(viol(rule.op,r.value,rule.value))streak.push(r);else streak=[]}
    const span=streak.length?(Date.parse(streak[streak.length-1].at)-Date.parse(streak[0].at))/MIN:0;
    const firing=streak.length>=rule.min_count&&span>=rule.window_min;const last=rs[rs.length-1];const unit=M.stdUnit(rule.param);
    return{firing,level:2,title:`${rule.name}: ${rule.param.toUpperCase()} ${rule.op==='gt'?'>':'<'} ${rule.value} ${unit}`,
      detail:{last_value:last.value,last_at:last.at,streak:streak.length,span_min:Math.round(span),need_count:rule.min_count,need_min:rule.window_min,
        status_note:last.status==='pending'?'số đo chưa duyệt':'số đo đã duyệt',source:ctx.station?ctx.station.name:'số đo quanh điểm theo dõi'}}}
  if(rule.kind==='thieu_du_lieu'){const st=ctx.station;if(!st)return{firing:false,why:'không có trạm'};
    const lim=(rule.window_min||3*(st.interval_min||60))*MIN;const ts=(ctx.readings||[]).map(r=>Date.parse(r.at)).filter(isFinite);
    const last=Math.max(st.last_seen?Date.parse(st.last_seen):0,...ts,0)||null;const late=last?now-last:Infinity;
    return{firing:late>lim,level:1,title:`${rule.name}: trạm ${st.name} không gửi dữ liệu`,detail:{last_seen:last?new Date(last).toISOString():null,late_min:isFinite(late)?Math.round(late/MIN):null,limit_min:Math.round(lim/MIN)}}}
  if(rule.kind==='su_kien'){const w=ctx.watch;if(!w)return{firing:false,why:'không có điểm theo dõi'};const since=rule.last_eval?Date.parse(rule.last_eval):now-7*DAY;
    const fresh=(ctx.events||[]).filter(e=>e.lat!=null&&B.kmBetween(w.lat,w.lon,e.lat,e.lon)<=rule.radius_km&&Date.parse(e.created_at||e.occurred_on)>since&&now-Date.parse(e.occurred_on)<=30*DAY);
    return{firing:fresh.length>0,edge:true,level:fresh.some(e=>(e.kinds||[]).some(k=>/xả thải|nước đen|cá chết/.test(k)))?2:1,title:`${rule.name}: ${fresh.length} sự kiện mới quanh "${w.label}"`,
      detail:{events:fresh.slice(0,5).map(e=>({id:e.id,title:e.title,date:e.occurred_on,km:+B.kmBetween(w.lat,w.lon,e.lat,e.lon).toFixed(1)})),radius_km:rule.radius_km}}}
  if(rule.kind==='man'){const s=ctx.salinity;if(!s||!s.available)return{firing:false,why:'không có trạm mặn đủ gần'};
    const ok=s.km<=30&&s.age_days<=15;return{firing:ok&&s.latest.value>rule.value,level:s.latest.value>=4?2:1,title:`${rule.name}: mặn ${s.latest.value} g/L tại ${s.station}`,
      detail:{station:s.station,km:s.km,age_days:s.age_days,trend:s.trend?s.trend.text:null,limit:rule.value,note:s.note}}}
  return{firing:false}}
// chạy mọi luật đang bật của 1 chủ (hoặc tất cả khi owner=null): ghi alerts khi CHUYỂN sang vi phạm (sự kiện: mỗi lần có tin mới), gửi ntfy/webhook
async function runAlerts(db,{owner=null,now=Date.now(),fetchFn=globalThis.fetch}={}){const w={active:true};if(owner)w.owner=owner;
  const rules=await db.get('alert_rules',w,{limit:500});const out={rules:rules.length,fired:0,sent:0};if(!rules.length)return out;
  const evs=await db.get('events',{occurred_on:['gte',new Date(now-30*DAY).toISOString().slice(0,10)]},{limit:1000}).catch(()=>[]);
  let salBul=null;const salinityAt=async(lat,lon)=>{if(salBul===null)salBul=(await db.get('app_data',{key:'salinity'}).catch(()=>[]))[0]?.data||false;
    const box={lat:[['gte',lat-0.6],['lte',lat+0.6]],lon:[['gte',lon-0.6],['lte',lon+0.6]]};const rows=await db.get('measurements',{param:'salinity',...box},{limit:2000}).catch(()=>[]);
    return B.salinityBrief(lat,lon,rows,{now,bulletin:salBul||null})};
  for(const r of rules){let ctx={now};
    try{if(r.station_id){ctx.station=(await db.get('stations',{id:r.station_id}))[0];ctx.readings=await db.get('measurements',{station_id:r.station_id,at:['gte',new Date(now-7*DAY).toISOString()]},{order:'at.asc',limit:5000})}
      if(r.watch_id){ctx.watch=(await db.get('watches',{id:r.watch_id}))[0];if(ctx.watch){ctx.events=evs;
        if(r.kind==='nguong'&&!r.station_id){const wv=ctx.watch,box={lat:[['gte',wv.lat-0.1],['lte',wv.lat+0.1]],lon:[['gte',wv.lon-0.1],['lte',wv.lon+0.1]]};
          ctx.readings=(await db.get('measurements',{param:r.param,...box},{limit:2000})).filter(m=>B.kmBetween(wv.lat,wv.lon,m.lat,m.lon)<=r.radius_km&&now-Date.parse(m.at)<=30*DAY);
          // + số đo MỚI NHẤT của trạm quan trắc công khai trong bán kính (chuỗi trạm nằm ở mstation_readings, không còn ghi vào measurements)
          const ms=await db.get('monitoring_stations',box,{limit:2000}).catch(()=>[]);
          for(const s of ms){if(s.kind==='xa_thai'||!s.latest)continue;const x=s.latest[r.param];if(!x||!x.at||!isFinite(+x.value)||!['thuc_do','ban_tin'].includes(x.kind||'thuc_do'))continue;
            if(B.kmBetween(wv.lat,wv.lon,s.lat,s.lon)<=r.radius_km&&now-Date.parse(x.at)<=30*DAY)ctx.readings.push({param:r.param,value:+x.value,unit:x.unit,at:x.at,lat:s.lat,lon:s.lon,status:'published',lab:s.name,mstation_id:s.id})}
          ctx.readings.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))}
        if(r.kind==='man')ctx.salinity=await salinityAt(ctx.watch.lat,ctx.watch.lon)}}
      const ev=evaluate(r,ctx);const fire=ev.firing&&(ev.edge||!r.last_state);
      if(fire){const row=(await db.insert('alerts',{rule_id:r.id,owner:r.owner,at:new Date(now).toISOString(),level:ev.level||1,title:ev.title,detail:ev.detail||null,read:false}))[0];out.fired++;
        if(r.channel!=='app'&&r.target&&fetchFn)try{const res=await fetchFn(r.target,{method:'POST',headers:{'Content-Type':'text/plain; charset=utf-8','Title':'Ho So Con Nuoc','Priority':ev.level>=2?'high':'default','Tags':'warning'},
          body:ev.title+'\n'+JSON.stringify(ev.detail||{})});if(res&&res.ok)out.sent++}catch(e){}
        await audit(db,{actor:'alerts',action:'alert.fire',entity:'alert_rules',entity_id:r.id,detail:{alert:row&&row.id}})}
      await db.update('alert_rules',{id:r.id},{last_state:!!ev.firing&&!ev.edge,last_eval:new Date(now).toISOString(),...(fire?{last_fired:new Date(now).toISOString()}:{})})}
    catch(e){out.error=(out.error||0)+1}}
  return out}
module.exports={cleanRule,evaluate,runAlerts,KINDS};
