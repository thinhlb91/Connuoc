// ================= GIẢI MÃ Ô BẢN ĐỒ VECTOR (Mapbox Vector Tile / protobuf) =================
// Dùng cho lớp sông/kênh/rạch từ OpenFreeMap (dữ liệu OpenStreetMap, schema OpenMapTiles) – không cần thư viện ngoài.
function mvtDecode(buf,z,x,y,want){const b=new Uint8Array(buf);let p=0;
  const varint=()=>{let r=0,s=0,c;do{c=b[p++];r+=(c&0x7f)*2**s;s+=7}while(c&0x80);return r};
  const skip=t=>{if(t===0)varint();else if(t===1)p+=8;else if(t===2){const l=varint();p+=l}else if(t===5)p+=4};
  const td=new TextDecoder(),str=e=>td.decode(b.subarray(p,e));
  const layers={};const end0=b.length;
  while(p<end0){const k=varint(),f=k>>3,t=k&7;if(f!==3||t!==2){skip(t);continue}const L=varint(),le=p+L;
    let name='',ext=4096;const keys=[],vals=[],feats=[];
    while(p<le){const k2=varint(),f2=k2>>3,t2=k2&7;
      // tên lớp đứng đầu (theo đặc tả) → lớp không cần thì nhảy qua luôn, khỏi giải mã đối tượng (ô thành phố có nhà, đường… nặng tới ~0,7 MB)
      if(f2===1&&t2===2){const l=varint();name=str(p+l);p+=l;if(want&&!want.includes(name)){p=le;break}}
      else if(f2===3&&t2===2){const l=varint();keys.push(str(p+l));p+=l}
      else if(f2===4&&t2===2){const l=varint(),ve=p+l;let v=null;while(p<ve){const k3=varint(),f3=k3>>3,t3=k3&7;
          if(f3===1){const l3=varint();v=str(p+l3);p+=l3}else if(f3===2){v=new DataView(b.buffer,b.byteOffset+p,4).getFloat32(0,true);p+=4}
          else if(f3===3){v=new DataView(b.buffer,b.byteOffset+p,8).getFloat64(0,true);p+=8}else if(f3===6){const n=varint();v=(n%2?-(n+1)/2:n/2)}else if(f3===4||f3===5){v=varint()}else if(f3===7){v=!!varint()}else skip(t3)}vals.push(v)}
      else if(f2===5&&t2===0)ext=varint();
      else if(f2===2&&t2===2){const l=varint(),fe=p+l;const ft={tags:[],type:0,geom:[]};
        while(p<fe){const k3=varint(),f3=k3>>3,t3=k3&7;
          if(f3===2&&t3===2){const l3=varint(),e3=p+l3;while(p<e3)ft.tags.push(varint())}
          else if(f3===3)ft.type=varint();else if(f3===4&&t3===2){const l3=varint(),e3=p+l3;while(p<e3)ft.geom.push(varint())}else skip(t3)}
        feats.push(ft)}
      else skip(t2)}
    if(want&&!want.includes(name))continue;
    const n2=2**z,toLL=(gx,gy)=>{const X=(x+gx/ext)/n2,Y=(y+gy/ext)/n2;return[+(Math.atan(Math.sinh(Math.PI*(1-2*Y)))*180/Math.PI).toFixed(6),+(X*360-180).toFixed(6)]};
    layers[name]=feats.map(ft=>{const props={};for(let i=0;i<ft.tags.length;i+=2)props[keys[ft.tags[i]]]=vals[ft.tags[i+1]];
      const parts=[];let cx=0,cy=0,cur=null,i=0;const g=ft.geom;
      while(i<g.length){const c=g[i++],id=c&7,cnt=c>>3;
        if(id===1||id===2){for(let j=0;j<cnt;j++){const dx=g[i++],dy=g[i++];cx+=(dx>>>1)^-(dx&1);cy+=(dy>>>1)^-(dy&1);if(id===1){cur=[];parts.push(cur)}cur.push(toLL(cx,cy))}}
        else if(id===7&&cur&&cur.length)cur.push(cur[0])}
      return{type:ft.type,props,parts}})}
  return layers}
const lon2tile=(lon,z)=>Math.floor((lon+180)/360*2**z),lat2tile=(lat,z)=>{const r=lat*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*2**z)};
if(typeof module!=='undefined')module.exports={mvtDecode,lon2tile,lat2tile};
