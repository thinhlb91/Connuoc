#!/usr/bin/env node
// Gói web app (bản build ở thư mục gốc repo) vào mobile/www cho Capacitor.
// Kèm bản sao dữ liệu (data/, tides/) để mở lần đầu khi chưa có mạng; app vẫn lấy bản mới nhất từ GitHub Pages khi có mạng.
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..','..'),WWW=path.join(__dirname,'..','www');
fs.rmSync(WWW,{recursive:true,force:true});fs.mkdirSync(WWW,{recursive:true});
const cp=(a,b=a)=>fs.cpSync(path.join(ROOT,a),path.join(WWW,b),{recursive:true});
if(!fs.existsSync(path.join(ROOT,'index.html')))throw new Error('Chưa có index.html – chạy python3 src/build.py trước');
cp('index.html');cp('assets');cp('manifest.webmanifest');cp('icons');cp('privacy.html');

// bản chụp dữ liệu từ CSDL (khoá publishable, chỉ đọc) để app mở được khi chưa có mạng lần đầu
const C=require('../../server/config').need(['db','key','api']),SB=C.db+'/rest/v1/',H={headers:{apikey:C.key}};
// chèn địa chỉ CSDL / máy chủ thật vào bản web đóng gói (mã nguồn chỉ có chỗ giữ chỗ)
require('../../server/config').apply([WWW],C);
const put=(f,o)=>{fs.mkdirSync(path.dirname(path.join(WWW,f)),{recursive:true});fs.writeFileSync(path.join(WWW,f),JSON.stringify(o))};
async function snapshot(){
  for(const [k,f] of [['kttv','tides/kttv.json'],['salinity','data/salinity.json'],['fresh','data/fresh.json'],['occ_vn','data/occ_vn.json'],['basins','data/basins.json'],['water_species','data/water_species.json'],['congdong','data/congdong.json']]){
    try{const j=await (await fetch(SB+`app_data?key=eq.${k}&select=data`,H)).json();if(j[0])put(f,j[0].data)}catch(e){console.warn('Bỏ qua',k,e.message)}}
  try{const j=await (await fetch(SB+'stocking_news?select=raw&order=date.desc',H)).json();if(j.length)put('data/stocking.json',{events:j.map(r=>r.raw)})}catch(e){}
  try{const j=await (await fetch(SB+'pollution_news?select=raw&order=date.desc',H)).json();if(j.length)put('data/pollution.json',{events:j.map(r=>r.raw).filter(Boolean)})}catch(e){}}
(async()=>{await snapshot();
let n=0,sz=0;(function walk(d){for(const f of fs.readdirSync(d)){const p=path.join(d,f);const st=fs.statSync(p);if(st.isDirectory())walk(p);else{n++;sz+=st.size}}})(WWW);
console.log(`www: ${n} tệp, ${(sz/1048576).toFixed(1)} MB`);
})();
