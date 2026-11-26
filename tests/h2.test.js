// App iOS "Hồ Sơ Con Nước" (ios-hoso/): (1) biên dịch THẬT phần lõi (Core – chỉ Foundation) bằng swiftc trên Linux và giải mã mọi
// JSON mẫu của máy chủ (tests/fixtures/hoso – chạy h1 trước) bằng chính mô hình của app; (2) kiểm cú pháp toàn bộ tệp SwiftUI
// (swiftc -parse); (3) kiểm cấu hình XcodeGen; (4) kiểm kiểu TOÀN BỘ app (cả giao diện) với SwiftUI/MapKit/Charts/… GIẢ
// (tests/swift/stubs – chỉ chữ ký theo SDK iOS 17) – bắt sớm lỗi kiểu, nhưng không thay được Xcode (stub có thể dễ dãi hơn SDK thật).
// Cần SWIFTC=<đường dẫn swiftc> (vd. Swift 6.0.3 Linux). Không có → bỏ qua phần Swift (không tính lỗi), vẫn kiểm cấu hình.
const {check,summary}=require('./harness');const fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const ROOT=path.join(__dirname,'..','ios-hoso'),FIX=path.join(__dirname,'fixtures','hoso');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const files=walk(path.join(ROOT,'HoSo')).filter(f=>f.endsWith('.swift'));const core=files.filter(f=>f.includes(path.sep+'Core'+path.sep));
console.log('— cấu hình');
const yml=fs.readFileSync(path.join(ROOT,'project.yml'),'utf8');
check('project.yml: tên hiển thị "Hồ Sơ Con Nước", bundle id riêng (không trùng app câu cá), iOS 17',/CFBundleDisplayName: "Hồ Sơ Con Nước"/.test(yml)&&/PRODUCT_BUNDLE_IDENTIFIER: io\.github\.thinhlebaodn\.hoso/.test(yml)&&/iOS: "17\.0"/.test(yml));
check('project.yml: quyền vị trí có lời giải thích',/NSLocationWhenInUseUsageDescription/.test(yml));
check(`${files.length} tệp Swift, lõi ${core.length} tệp chỉ dùng Foundation`,files.length>=15&&core.length>=4&&core.every(f=>!/import (SwiftUI|MapKit|UIKit)/.test(fs.readFileSync(f,'utf8'))));
check('app không còn chứa khoá bí mật nào (chỉ mã thiết bị)',!files.some(f=>/sb_secret|service_role|eyJhbGci/.test(fs.readFileSync(f,'utf8'))));
check('mọi đường /v2 app gọi đều có trên máy chủ',(()=>{const api=fs.readFileSync(path.join(ROOT,'HoSo','Core','APIClient.swift'),'utf8');
  const srv=fs.readFileSync(path.join(__dirname,'..','server','intel','app.js'),'utf8')+fs.readFileSync(path.join(__dirname,'..','server','intel','routes.js'),'utf8');
  const paths=[...api.matchAll(/"(\/v2\/[a-z\-\/]+)/g)].map(m=>m[1].replace(/\/$/,''));const miss=paths.filter(p=>{const seg=p.split('/').filter(Boolean).slice(1).filter(s=>!/^\d+$/.test(s));
    return!seg.every(s=>srv.includes(s.replace(/-/g,'\\-'))||srv.includes(s))});if(miss.length)console.log('    thiếu:',miss);return paths.length>30&&!miss.length})());
const SW=process.env.SWIFTC;
if(!SW||!fs.existsSync(SW)){console.log('  · bỏ qua biên dịch Swift (đặt SWIFTC=<swiftc>)');process.exit(summary()?1:0)}
console.log('— Swift (swiftc '+cp.execFileSync(SW,['--version']).toString().split('\n')[0].replace(/^.*version /,'')+')');
const bad=[];for(const f of files){try{cp.execFileSync(SW,['-parse',f],{stdio:'pipe'})}catch(e){bad.push(path.basename(f)+': '+String(e.stderr).split('\n').slice(0,3).join(' | '))}}
check('cú pháp mọi tệp Swift (swiftc -parse)',!bad.length,bad.slice(0,5).join(' || '));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hoso-'));fs.copyFileSync(path.join(__dirname,'swift','hoso_contract.swift'),path.join(tmp,'main.swift'));
try{cp.execFileSync(SW,[...core,path.join(tmp,'main.swift'),'-o',path.join(tmp,'contract')],{stdio:'pipe'});check('biên dịch lõi app (Models, APIClient, Format, JSONValue) – kiểm kiểu thật',true)}
catch(e){check('biên dịch lõi app (Models, APIClient, Format, JSONValue) – kiểm kiểu thật',false,String(e.stderr).slice(0,1500))}
if(fs.existsSync(path.join(tmp,'contract'))){for(const [f,t] of [['overview.json','h1'],['mstations.json','h3'],['pollution_map.json','h4']])if(!fs.existsSync(path.join(FIX,f)))cp.execFileSync(process.execPath,[path.join(__dirname,t+'.test.js')],{stdio:'ignore'});
  let out='',ok=true;try{out=cp.execFileSync(path.join(tmp,'contract'),[FIX]).toString()}catch(e){ok=false;out=String(e.stdout)}
  console.log(out.split('\n').map(l=>'    '+l).join('\n'));check('giải mã mọi JSON mẫu của máy chủ bằng mô hình của app',ok)}
// (4) dựng module giả theo thứ tự phụ thuộc vào thư mục tạm rồi kiểm kiểu mọi tệp Swift của app với chúng.
// Muốn mô phỏng SDK Xcode 15 (View không @MainActor) thì thêm -D SDK_IOS17_XCODE15 khi dựng stub (xem SwiftUI.swift).
{const STUBS=path.join(__dirname,'swift','stubs'),LBL='kiểm kiểu giao diện với SwiftUI giả (stub) – không thay được Xcode';
  const so=fs.mkdtempSync(path.join(os.tmpdir(),'hoso-stub-'));let err='';
  for(const m of ['Combine','UniformTypeIdentifiers','CoreLocation','UIKit','SwiftUI','MapKit','Charts']){
    try{cp.execFileSync(SW,['-emit-module','-parse-as-library','-module-name',m,'-I',so,'-emit-module-path',path.join(so,m+'.swiftmodule'),path.join(STUBS,m+'.swift')],{stdio:'pipe'})}
    catch(e){err='dựng stub '+m+' lỗi: '+String(e.stderr).slice(0,1500);break}}
  if(!err){// báo (không tính lỗi) thân hàm kiểm kiểu > 1 s: SDK thật nhiều overload hơn → dễ thành "unable to type-check… in reasonable time"
    const r=cp.spawnSync(SW,['-typecheck','-I',so,'-Xfrontend','-warn-long-function-bodies=1000',...core,...files.filter(f=>!core.includes(f))],{encoding:'utf8',maxBuffer:64<<20});
    const lines=String(r.stderr||'').split('\n'),rel=l=>l.replace(ROOT+path.sep,'');
    const errs=lines.filter(l=>/^\/.*error:/.test(l)),slow=lines.filter(l=>/^\/.*warning: .*took \d+ms to type-check/.test(l));
    if(slow.length)console.log('    ⚠ kiểm kiểu chậm (nên tách biểu thức / dùng Text(verbatim:)):\n      '+slow.map(rel).join('\n      '));
    if(r.status!==0)err=(errs.length||'?')+' lỗi kiểu:\n      '+(errs.length?errs.slice(0,15).map(rel).join('\n      '):String(r.stderr||r.error).slice(0,1500))}
  fs.rmSync(so,{recursive:true,force:true});check(LBL,!err,err)}
process.exit(summary()?1:0);
