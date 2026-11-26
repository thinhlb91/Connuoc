// TP.HCM – WQI theo THÁNG của ~128 điểm nước mặt định kỳ (cổng thongtinquantrac.moitruonghcm.vn – đúng biểu đồ "WQI theo tháng" của trang).
// Chỉ dùng 2 đường công khai mà trang tự gọi: /api/wqi (tháng mới nhất mỗi điểm) và /api/wqi/<mã>/history-by-month (lịch sử từ 01/2023).
// Mã điểm trùng mã trạm định kỳ của nguồn "hcm" → GẮN chuỗi vào trạm hcm:<mã> đã có (attach), không tạo trạm mới.
// WQI do Sở tính theo QĐ 1460/QĐ-TCMT (thang 0–100: ≥ 91 rất tốt · 76–90 tốt · 51–75 trung bình · 26–50 xấu · 10–25 kém · < 10 ô nhiễm nặng).
// Chạy 1 lần/tuần (dữ liệu theo tháng); ~130 yêu cầu nhỏ (~14 KB), cách nhau 0,3 s.
'use strict';
const BASE='https://thongtinquantrac.moitruonghcm.vn';
const H={headers:{Accept:'application/json'}};
// "2025-9" → đầu tháng giờ VN
const monthAt=s=>{const m=/^(\d{4})-(\d{1,2})$/.exec(String(s||'').trim());if(!m)return null;const y=+m[1],mo=+m[2];
  if(y<2000||y>new Date().getUTCFullYear()+1||mo<1||mo>12)return null;return `${y}-${String(mo).padStart(2,'0')}-01T00:00:00+07:00`};
function convert(list,hist=new Map()){const out=[];const seen=new Set();
  const add=(key,r)=>{if(!key||!r)return;const at=monthAt(r.datetime);const w=r.wqiResult&&r.wqiResult.wqi;if(!at||w==null||!isFinite(+w))return;
    const k=key+'|'+at;if(seen.has(k))return;seen.add(k);out.push({code:key,param:'wqi',value:+w,at,kind:'thuc_do'})};
  for(const p of list||[])for(const r of (p&&p.data)||[])add(p.point&&p.point.key,r);
  for(const [key,arr] of hist)for(const p of Array.isArray(arr)?arr:[])for(const r of (p&&p.data)||[])add((p.point&&p.point.key)||key,r);
  return{stations:[],readings:[],history:out}}
async function load(ctx){const L=await ctx.fetchJSON(BASE+'/api/wqi',{...H,timeout:120e3});const list=Array.isArray(L)?L:(L.data||[]);
  const hist=new Map();
  for(const p of list){const k=p&&p.point&&p.point.key;if(!k)continue;
    try{hist.set(k,await ctx.fetchJSON(`${BASE}/api/wqi/${encodeURIComponent(k)}/history-by-month`,{...H,timeout:60e3}))}catch(e){ctx.log&&ctx.log('hcm_wqi',k,e.message)}
    await new Promise(r=>setTimeout(r,300))}
  return convert(list,hist)}
module.exports={minHours:168,attach:'hcm',id:'hcm_wqi',name:'TP.HCM – WQI theo tháng điểm nước mặt (lịch sử từ 01/2023)',dataset:'hcm-qt',convert,monthAt,load};
