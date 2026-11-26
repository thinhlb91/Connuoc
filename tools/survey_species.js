// Trích danh sách loài trong app từ một bài khảo sát thành phần loài cá (văn bản PDF/Word).
// Dùng:  pdftotext -layout bai.pdf bai.txt && node tools/survey_species.js bai.txt
//        (file Word: soffice --headless --convert-to "txt:Text (encoded):UTF8" bai.doc)
// Cách làm: lấy mọi tên dạng "Chi loài" → speciesFor() của app (sci.js + where.js) → chỉ giữ tên nằm trên
// dòng giống bảng danh lục (số thứ tự, tác giả mô tả, dấu +/x, tên "Cá …"). In "Chỉ thấy ngoài bảng" để soát tay.
// Lưu ý đã gặp: bài cũ viết tên cũ (Oxyeleotris marmoratus, Ctenopharyngodon idellus) hoặc viết tắt chi (C. striata)
// – soát tay các loài app đã có mà công cụ không thấy trước khi kết luận là sai.
const fs=require('fs'),vm=require('vm');const src=require('path').join(__dirname,'..','src')+'/';const ctx={};vm.createContext(ctx);
vm.runInContext(['data.js','species2.js','sci.js'].map(f=>fs.readFileSync(src.replace(/src\/$/,'refdata/')+f,'utf8')).join('\n')+';this.SCI=SCI;this.FISH=FISH;',ctx);
const w=fs.readFileSync(src+'where.js','utf8');vm.runInContext(w.slice(w.indexOf('const GENUS_ALIAS'),w.indexOf('// ---- Nhận diện môi trường'))+';this.speciesFor=speciesFor;',ctx);
const txt=fs.readFileSync(process.argv[2],'utf8').replace(/­/g,'');const lines=txt.split('\n');
const rowLike=l=>/\+{2,}|\bx\s+x\b|[●♣♠♦]/.test(l)||/\([A-Z][A-Za-zăéèü.&' -]{2,40}\)/.test(l)||/^\s*\d{1,3}[\s.)]/.test(l)||/\(?[A-Z][a-zA-Z.&' ]+,\s*1[789]\d\d\)?/.test(l)||/\bCá\s/.test(l)||/\b(Lươn|Chình)\b/i.test(l);
const ok={},weak={};
lines.forEach((l,i)=>{for(const m of l.matchAll(/\b([A-Z][a-z]{2,})\s+(?:cf\.\s+|aff\.\s+)?([a-z]{3,})\b/g)){const n=m[1]+' '+m[2];const k=ctx.speciesFor(n);if(!k)continue;
  if(rowLike(l)||rowLike(lines[i+1]||'')&&l.trim().length<70){(ok[k]=ok[k]||new Set()).add(n)}else (weak[k]=weak[k]||[]).push(l.trim().slice(0,110))}});
let keys=Object.keys(ok);if(/Oreochromis sp\.[^\n]*Diêu hồng/i.test(txt)&&!keys.includes('dieuhong'))keys.push('dieuhong');if(keys.includes('dieuhong')&&!/diêu hồng/i.test(txt))keys=keys.filter(k=>k!=='dieuhong');
const onlyWeak=Object.keys(weak).filter(k=>!ok[k]);
console.log('Trong bảng danh lục:',keys.length,'loài');console.log('KEYS:'+JSON.stringify(keys.sort()));
if(onlyWeak.length){console.log('Chỉ thấy ngoài bảng (loại):');onlyWeak.forEach(k=>console.log('   ',k,'←',weak[k][0]))}
