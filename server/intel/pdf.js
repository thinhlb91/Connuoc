// ================= PDF tối giản (không thư viện ngoài) – xuất hồ sơ sự cố M5 =================
// Nhúng phông TrueType (DejaVu Sans, giấy phép Bitstream Vera – server/intel/fonts/LICENSE-DejaVu.txt) dạng Type0/CIDFontType2,
// Identity-H; CHỈ giữ glyph đã dùng (đánh lại mã glyph, CIDToGIDMap) → PDF ~20–60 KB. Có ToUnicode → chữ tiếng Việt
// chọn / tìm / chép được. Bố cục: khối (h1, h2, p, li, small, row bảng 2–3 cột), tự ngắt dòng theo bề rộng glyph, tự sang trang, số trang.
'use strict';
const fs=require('fs'),path=require('path'),zlib=require('zlib');

// ---------- đọc TrueType ----------
function parseTTF(buf){const u16=o=>buf.readUInt16BE(o),i16=o=>buf.readInt16BE(o),u32=o=>buf.readUInt32BE(o);
  const n=u16(4),T={};for(let i=0;i<n;i++){const r=12+16*i;T[buf.toString('latin1',r,r+4)]={off:u32(r+8),len:u32(r+12)}}
  const head=T.head.off,upm=u16(head+18),locFmt=i16(head+50),bbox=[i16(head+36),i16(head+38),i16(head+40),i16(head+42)];
  const hh=T.hhea.off,asc=i16(hh+4),desc=i16(hh+6),nH=u16(hh+34),nG=u16(T.maxp.off+4);
  const adv=new Array(nG);for(let g=0;g<nG;g++)adv[g]=u16(T.hmtx.off+4*Math.min(g,nH-1));
  // cmap: ưu tiên bảng 12 (đủ Unicode), rồi bảng 4
  const cm=T.cmap.off,map=new Map();let best=null;
  for(let i=0;i<u16(cm+2);i++){const r=cm+4+8*i,pid=u16(r),eid=u16(r+2),o=cm+u32(r+4),f=u16(o);
    if(pid===3&&(eid===10||eid===1)&&(f===12||f===4)&&(!best||f===12))best={o,f}}
  if(best&&best.f===12){const o=best.o,ng=u32(o+12);for(let i=0;i<ng;i++){const s=u32(o+16+12*i),e=u32(o+20+12*i),g=u32(o+24+12*i);for(let c=s;c<=e;c++)map.set(c,g+c-s)}}
  else if(best){const o=best.o,seg=u16(o+6)/2,ends=o+14,starts=ends+2*seg+2,deltas=starts+2*seg,ros=deltas+2*seg;
    for(let i=0;i<seg;i++){const e=u16(ends+2*i),s=u16(starts+2*i),d=i16(deltas+2*i),ro=u16(ros+2*i);
      for(let c=s;c<=e&&c!==0xFFFF;c++){let g;if(!ro)g=(c+d)&0xFFFF;else{const gi=ros+2*i+ro+2*(c-s);g=u16(gi);if(g)g=(g+d)&0xFFFF}if(g)map.set(c,g)}}}
  const loca=g=>locFmt?u32(T.loca.off+4*g):2*u16(T.loca.off+2*g);
  return{buf,T,upm,locFmt,bbox,asc,desc,adv,map,nG,loca}}

// font con: chỉ giữ glyph đã dùng (+ glyph thành phần của glyph ghép), ĐÁNH LẠI mã glyph 0..n-1; PDF ánh xạ mã cũ (CID trong nội dung)
// → mã mới bằng luồng CIDToGIDMap. Bỏ bảng không cần cho phông nhúng (post, kern, GPOS, GSUB, name…).
function subsetTTF(F,used){const {buf,T}=F;const keep=new Set([0,...used]);const st=[...keep];
  const comps=o=>{const out=[];let p=o+10;for(;;){const fl=buf.readUInt16BE(p);out.push({at:p+2,g:buf.readUInt16BE(p+2)});
    p+=4+(fl&1?4:2)+(fl&8?2:fl&0x40?4:fl&0x80?8:0);if(!(fl&0x20))break}return out};
  while(st.length){const g=st.pop();const s=F.loca(g),e=F.loca(g+1);if(e<=s)continue;const o=T.glyf.off+s;if(buf.readInt16BE(o)>=0)continue;
    for(const c of comps(o))if(!keep.has(c.g)){keep.add(c.g);st.push(c.g)}}
  const order=[...keep].sort((a,b)=>a-b),nid=new Map(order.map((g,i)=>[g,i])),n=order.length;
  const parts=[],loc=[0];let off=0;const hm=Buffer.alloc(4*n);const nH=buf.readUInt16BE(T.hhea.off+34);
  order.forEach((g,i)=>{const s=F.loca(g),e=F.loca(g+1);let b=Buffer.from(buf.subarray(T.glyf.off+s,T.glyf.off+e));
    if(b.length&&b.readInt16BE(0)<0)for(const c of comps(T.glyf.off+s))b.writeUInt16BE(nid.get(c.g),c.at-(T.glyf.off+s));   // glyph ghép: sửa mã thành phần
    if(b.length%4)b=Buffer.concat([b,Buffer.alloc(4-b.length%4)]);parts.push(b);off+=b.length;loc.push(off);
    const lsb=g<nH?buf.readInt16BE(T.hmtx.off+4*g+2):buf.readInt16BE(T.hmtx.off+4*nH+2*(g-nH));hm.writeUInt16BE(F.adv[g],4*i);hm.writeInt16BE(lsb,4*i+2)});
  const glyf=Buffer.concat(parts),locaB=Buffer.alloc(4*loc.length);loc.forEach((v,i)=>locaB.writeUInt32BE(v,4*i));
  const cp=t=>Buffer.from(buf.subarray(T[t].off,T[t].off+T[t].len));
  const headB=cp('head');headB.writeInt16BE(1,50);headB.writeUInt32BE(0,8);const hheaB=cp('hhea');hheaB.writeUInt16BE(n,34);const maxpB=cp('maxp');maxpB.writeUInt16BE(n,4);
  const tabs={head:headB,hhea:hheaB,maxp:maxpB,hmtx:hm,loca:locaB,glyf};
  for(const t of ['cvt ','fpgm','prep'])if(T[t])tabs[t]=cp(t);
  const names=Object.keys(tabs).sort(),nt=names.length,hdr=Buffer.alloc(12+16*nt);hdr.writeUInt32BE(0x00010000,0);hdr.writeUInt16BE(nt,4);
  let es=0;while((1<<(es+1))<=nt)es++;hdr.writeUInt16BE(16*(1<<es),6);hdr.writeUInt16BE(es,8);hdr.writeUInt16BE(16*nt-16*(1<<es),10);
  const body=[];let o=hdr.length;
  names.forEach((nm,i)=>{const d=tabs[nm];const pad=(4-d.length%4)%4;const r=12+16*i;hdr.write(nm,r,'latin1');
    let sum=0;const dd=Buffer.concat([d,Buffer.alloc(pad)]);for(let k=0;k<dd.length;k+=4)sum=(sum+dd.readUInt32BE(k))>>>0;
    hdr.writeUInt32BE(sum,r+4);hdr.writeUInt32BE(o,r+8);hdr.writeUInt32BE(d.length,r+12);body.push(dd);o+=dd.length});
  // CIDToGIDMap: 2 byte mã glyph mới cho mỗi CID (= mã glyph cũ) 0..max
  const maxC=order[order.length-1],c2g=Buffer.alloc(2*(maxC+1));for(const [g,i] of nid)c2g.writeUInt16BE(i,2*g);
  return{ttf:Buffer.concat([hdr,...body]),c2g}}

const FONTS={};
function font(bold){const k=bold?'b':'r';if(FONTS[k])return FONTS[k];
  const f=path.join(__dirname,'fonts',bold?'DejaVuSans-Bold.ttf':'DejaVuSans.ttf');
  return FONTS[k]=parseTTF(fs.readFileSync(f))}

// ---------- dựng trang ----------
const PW=595.28,PH=841.89,ML=48,MR=48,MT=52,MB=56;
const STY={h1:{s:17,b:1,lh:1.3,sb:4,sa:6},h2:{s:12.5,b:1,lh:1.3,sb:12,sa:4,col:[0.04,0.43,0.39]},p:{s:10,lh:1.42,sa:3},li:{s:10,lh:1.42,sa:1.5,ind:12},
  small:{s:8.5,lh:1.35,sa:2,col:[0.36,0.4,0.44]},disc:{s:9,lh:1.4,sa:6,col:[0.36,0.4,0.44],ind:8,bar:1}};

function makePDF(blocks,{title='',footer=''}={}){
  const R=font(false),B=font(true);const used={r:new Set(),b:new Set()};
  const gid=(F,c)=>F.map.get(c)||F.map.get(0x3F)||0;
  const width=(F,t,s)=>{let w=0;for(const ch of t){w+=F.adv[gid(F,ch.codePointAt(0))]}return w*s/F.upm};
  const pages=[];let ops=[],y=PH-MT;
  const newPage=()=>{if(ops.length)pages.push(ops);ops=[];y=PH-MT};
  const text=(F,k,s,x,yy,t,col)=>{const hex=[];for(const ch of t.normalize('NFC')){const g=gid(F,ch.codePointAt(0));used[k].add(g);hex.push(g.toString(16).padStart(4,'0'))}
    ops.push(`${col?col.join(' ')+' rg ':'0.1 0.12 0.14 rg '}BT /F${k} ${s} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td <${hex.join('')}> Tj ET`)};
  // ngắt dòng theo từ (từ quá dài – URL – cắt theo ký tự)
  const wrap=(F,t,s,w)=>{const out=[];for(const para of String(t).split('\n')){let line='';
      const push=()=>{out.push(line.trimEnd());line=''};
      for(const tok of para.split(/(\s+)/)){if(!tok)continue;
        if(width(F,line+tok,s)<=w){line+=tok;continue}
        if(/^\s+$/.test(tok)){push();continue}
        if(line.trim())push();
        if(width(F,tok,s)<=w){line=tok;continue}
        for(const ch of tok){if(width(F,line+ch,s)>w&&line)push();line+=ch}}   // từ quá dài (URL): cắt theo ký tự
      out.push(line.trimEnd())}return out};
  const W=PW-ML-MR;
  for(const bl of blocks){
    if(bl.t==='pagebreak'){newPage();continue}
    if(bl.t==='row'){// hàng bảng: cột theo tỉ lệ
      const st=STY.p,s=9.2,lh=s*1.38,cols=bl.cols,ws=bl.w||cols.map(()=>1/cols.length);const F=bl.head?B:R,k=bl.head?'b':'r';
      const lines=cols.map((c,i)=>wrap(F,String(c==null?'':c),s,W*ws[i]-6));const h=Math.max(...lines.map(l=>l.length))*lh+4;
      if(y-h*(bl.head?3:1)<MB)newPage();let x=ML;   // dòng tiêu đề bảng không bị bỏ lại một mình cuối trang
      ops.push(`0.85 0.88 0.9 RG 0.5 w ${ML} ${(y-h+1).toFixed(2)} m ${PW-MR} ${(y-h+1).toFixed(2)} l S`);
      lines.forEach((ls,i)=>{ls.forEach((l,j)=>text(F,k,s,x+2,y-s-j*lh,l,bl.head?[0.04,0.43,0.39]:null));x+=W*ws[i]});y-=h+1;void st;continue}
    const st=STY[bl.t]||STY.p,F=st.b?B:R,k=st.b?'b':'r',s=st.s,lh=s*st.lh,ind=st.ind||0;
    y-=st.sb||0;const pre=bl.t==='li'?(bl.mark||'•')+' ':'';
    const lines=wrap(F,pre+bl.text,s,W-ind-(bl.t==='li'?2:0));
    if(y-lh*Math.min(lines.length,3)-(bl.t==='h2'?40:0)<MB)newPage();   // tiêu đề mục kèm ít nhất vài dòng nội dung
    const top=y;
    lines.forEach((l,j)=>{if(y-lh<MB){newPage()}text(F,k,s,ML+ind+(j&&bl.t==='li'?width(F,pre,s):0),y-s,l,st.col);y-=lh});
    if(st.bar)ops.push(`0.04 0.43 0.39 RG 1.6 w ${ML+2} ${top.toFixed(2)} m ${ML+2} ${(y+2).toFixed(2)} l S`);
    y-=st.sa||0}
  newPage();
  // số trang + chân trang
  const N=pages.length;pages.forEach((p,i)=>{ops=p;const t=`${footer?footer+' · ':''}trang ${i+1}/${N}`;text(R,'r',7.5,ML,30,t,[0.45,0.5,0.55])});
  // ---------- ghi tệp PDF ----------
  const objs=[];const add=s=>{objs.push(s);return objs.length};
  const fontObj=(F,k,name)=>{const g=[...used[k]].sort((a,b)=>a-b);const sub=subsetTTF(F,g),raw=sub.ttf,ttf=zlib.deflateSync(raw);
    const c2g=add({stream:zlib.deflateSync(sub.c2g),dict:'/Filter /FlateDecode'});
    const ff=add({stream:ttf,dict:`/Length1 ${raw.length} /Filter /FlateDecode`});
    const sc=1000/F.upm;const fd=add(`<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${F.bbox.map(v=>Math.round(v*sc)).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(F.asc*sc)} /Descent ${Math.round(F.desc*sc)} /CapHeight ${Math.round(F.asc*sc*0.7)} /StemV 80 /FontFile2 ${ff} 0 R >>`);
    const W=g.map(x=>`${x} [${Math.round(F.adv[x]*sc)}]`).join(' ');
    const cid=add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${fd} 0 R /W [${W}] /CIDToGIDMap ${c2g} 0 R >>`);
    // ToUnicode: glyph → mã Unicode (đảo bảng cmap; glyph trùng lấy mã nhỏ nhất)
    const rev=new Map();for(const [c,gg] of F.map)if(used[k].has(gg)&&(!rev.has(gg)||c<rev.get(gg)))rev.set(gg,c);
    const ent=[...rev].map(([gg,c])=>`<${gg.toString(16).padStart(4,'0')}> <${c>0xFFFF?Buffer.from(String.fromCodePoint(c),'utf16le').swap16().toString('hex'):c.toString(16).padStart(4,'0')}>`);
    let cm='/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
    for(let i=0;i<ent.length;i+=100){const c=ent.slice(i,i+100);cm+=`${c.length} beginbfchar\n${c.join('\n')}\nendbfchar\n`}
    cm+='endcmap CMapName currentdict /CMap defineresource pop end end';
    const tu=add({stream:zlib.deflateSync(Buffer.from(cm)),dict:'/Filter /FlateDecode'});
    return add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`)};
  const fr=fontObj(R,'r','AAAAAA+DejaVuSans'),fb=used.b.size?fontObj(B,'b','AAAAAB+DejaVuSans-Bold'):null;
  const pagesId=objs.length+pages.length*2+1;   // đối tượng Pages đặt sau các trang
  const kids=[];
  for(const p of pages){const c=add({stream:zlib.deflateSync(Buffer.from(p.join('\n'))),dict:'/Filter /FlateDecode'});
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /Fr ${fr} 0 R${fb?` /Fb ${fb} 0 R`:''} >> >> /Contents ${c} 0 R >>`))}
  const pid=add(`<< /Type /Pages /Kids [${kids.map(k=>k+' 0 R').join(' ')}] /Count ${kids.length} >>`);
  if(pid!==pagesId)throw new Error('pdf: sai thứ tự đối tượng');
  const info=add(`<< /Title <feff${Buffer.from(title,'utf16le').swap16().toString('hex')}> /Producer (Con Nuoc) >>`);
  const cat=add(`<< /Type /Catalog /Pages ${pid} 0 R >>`);
  const chunks=[Buffer.from('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n','latin1')];let off=chunks[0].length;const xref=[];
  objs.forEach((o,i)=>{xref.push(off);let b;
    if(typeof o==='string')b=Buffer.from(`${i+1} 0 obj\n${o}\nendobj\n`,'latin1');
    else{const d=o.dict;b=Buffer.concat([Buffer.from(`${i+1} 0 obj\n<< /Length ${o.stream.length} ${d} >>\nstream\n`,'latin1'),o.stream,Buffer.from('\nendstream\nendobj\n','latin1')])}
    chunks.push(b);off+=b.length});
  let x=`xref\n0 ${objs.length+1}\n0000000000 65535 f \n`+xref.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('');
  x+=`trailer\n<< /Size ${objs.length+1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${off}\n%%EOF\n`;
  chunks.push(Buffer.from(x,'latin1'));return Buffer.concat(chunks)}

module.exports={makePDF,parseTTF,subsetTTF};
