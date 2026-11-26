#!/usr/bin/env node
// Ghi mọi tệp JSON trong 1 thư mục vào bảng app_data (khoá = tên tệp, không đuôi). Dùng cho dữ liệu chia ô (vd. hydrorivers).
//   node tools/app_data_push.js data/hydrorivers "HydroRIVERS v1.0"
// Cần SUPABASE_SERVICE_ROLE_KEY.
const fs=require('fs'),path=require('path');
const BASE=require('../server/config').load().db,KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!KEY){console.error('Thiếu SUPABASE_SERVICE_ROLE_KEY');process.exit(1)}
const H={apikey:KEY,'Content-Type':'application/json','User-Agent':'connuoc-db-sync/1.0 (GitHub Actions)',Prefer:'resolution=merge-duplicates,return=minimal'};if(!KEY.startsWith('sb_'))H.Authorization='Bearer '+KEY;
(async()=>{const dir=process.argv[2],source=process.argv[3]||null;const fs_=fs.readdirSync(dir).filter(f=>f.endsWith('.json'));let n=0;
  for(let i=0;i<fs_.length;i+=8){const rows=fs_.slice(i,i+8).map(f=>({key:f.replace(/\.json$/,''),data:JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')),source,updated_at:new Date().toISOString()}));
    const r=await fetch(BASE+'/rest/v1/app_data?on_conflict=key',{method:'POST',headers:H,body:JSON.stringify(rows)});if(!r.ok)throw new Error(r.status+' '+(await r.text()).slice(0,300));n+=rows.length}
  console.log('Đã ghi',n,'hàng app_data')})().catch(e=>{console.error(e.message);process.exit(1)});
