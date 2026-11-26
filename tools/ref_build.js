#!/usr/bin/env node
// Dữ liệu tham khảo của app (loài cá, tập tính, kiểu ăn mồi, điểm câu biên soạn, khảo sát, tên khoa học, ảnh, trạm KTTV)
// nằm ở refdata/*.js (sửa tay, có chú thích) → gói thành 1 khối JSON → CSDL app_data, khoá "ref".
// App (src/ref.js) và máy chủ tính toán đọc từ CSDL; app không còn đóng gói dữ liệu này.
//   node tools/ref_build.js            → ghi data/ref.json (xem thử)
//   SUPABASE_SERVICE_ROLE_KEY=… node tools/ref_build.js   → ghi thêm vào CSDL
// Dùng chung: require('./ref_build').refData() → đối tượng dữ liệu (các công cụ khác).
const fs=require('fs'),path=require('path'),vm=require('vm');
const ROOT=path.join(__dirname,'..'),DIR=path.join(ROOT,'refdata');
const FILES=['data.js','species2.js','bite.js','sci.js','vnsrc.js','fishphotos.js'];
const KEYS=['WATERS','METHODS','FISH','SPOTS','RULES','BEHAV','BITE_TYPES','BITE','BITE_NOTE','SCI','SURVEYS','KTTV_TIDE','FPHOTO'];
function refData(){const ctx=vm.createContext({console});
  vm.runInContext(FILES.map(f=>fs.readFileSync(path.join(DIR,f),'utf8')).join('\n')+`;this.__o={${KEYS.join(',')}}`,ctx);
  return JSON.parse(JSON.stringify(ctx.__o))}
module.exports={refData,KEYS};
if(require.main===module)(async()=>{
  const data=refData(),now=new Date().toISOString();
  for(const k of KEYS)if(data[k]==null)throw new Error('thiếu '+k);
  // lưu dạng CHUỖI JSON: cột jsonb tự sắp lại thứ tự khoá (thứ tự loại nước, loài… trong app sẽ đổi)
  const doc={v:2,updated:now,json:JSON.stringify(data)};const js=JSON.stringify(doc);
  fs.mkdirSync(path.join(ROOT,'data'),{recursive:true});fs.writeFileSync(path.join(ROOT,'data','ref.json'),js);
  console.log(`ref: ${Object.keys(data.FISH).length} loài, ${data.SPOTS.length} điểm câu, ${Object.keys(data.SURVEYS).length} khảo sát · ${(js.length/1024).toFixed(0)} KB → data/ref.json`);
  const KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!KEY)return console.log('Không có SUPABASE_SERVICE_ROLE_KEY: chỉ ghi tệp');
  const BASE=require('../server/config').load().db;
  const H={apikey:KEY,'Content-Type':'application/json','User-Agent':'connuoc-ref/1.0',Prefer:'resolution=merge-duplicates,return=minimal'};if(!KEY.startsWith('sb_'))H.Authorization='Bearer '+KEY;
  const r=await fetch(BASE+'/rest/v1/app_data?on_conflict=key',{method:'POST',headers:H,body:JSON.stringify([{key:'ref',data:doc,source:'Con Nước – dữ liệu tham khảo (refdata/)',updated_at:now}])});
  if(!r.ok)throw new Error('ghi CSDL '+r.status+' '+(await r.text()).slice(0,200));console.log('↑ CSDL app_data.ref')})().catch(e=>{console.error(e);process.exit(1)});
