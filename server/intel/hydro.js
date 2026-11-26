// ================= M3 – THUỶ VĂN V2 (phía máy chủ): công trình + đối tượng chịu ảnh hưởng dọc đường nước =================
// Đầu vào: kết quả lần dòng chảy của engine (CN.flowAt: up/down = các đoạn [[lat,lon],[lat,lon]], sources).
// • structures: đập, đập dâng, cống, âu thuyền, trạm bơm (OSM) nằm sát đường nước → cờ "đường đi qua công trình" (độ tin cậy thấp hơn:
//   cống đóng/mở theo vận hành, đập chặn triều) – KHÔNG tự cắt đường vì chưa biết trạng thái vận hành.
// • receptors: điểm lấy nước / nhà máy nước, ao – vùng nuôi, bãi tắm (OSM) + điểm người dùng theo dõi (M7) → "phía hạ lưu có gì".
// Khoảng cách là đường chim bay tới đoạn gần nhất của đường nước (≈), không phải quãng đường dọc dòng.
'use strict';
const R=6371000,rad=Math.PI/180;
function mDist(a,b){const dLa=(b[0]-a[0])*rad,dLo=(b[1]-a[1])*rad;const x=Math.sin(dLa/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function segDist(p,a,b){const k=Math.cos(p[0]*rad)*111320,m=110540;const ax=(a[1]-p[1])*k,ay=(a[0]-p[0])*m,bx=(b[1]-p[1])*k,by=(b[0]-p[0])*m;
  const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy;let t=L?-(ax*dx+ay*dy)/L:0;t=Math.max(0,Math.min(1,t));const x=ax+t*dx,y=ay+t*dy;return Math.hypot(x,y)}
const segsOf=v=>Array.isArray(v)?v.filter(s=>Array.isArray(s)&&s.length===2&&Array.isArray(s[0])):[];
function nearTrace(p,segs){let d=Infinity;for(const [a,b] of segs){const x=segDist(p,a,b);if(x<d)d=x}return d}

// truy vấn Overpass trong khung (s,w,n,e)
const overpassQL=(s,w,n,e)=>{const b=`${s},${w},${n},${e}`;return`[out:json][timeout:25];(
  nwr["waterway"~"^(dam|weir|sluice_gate|lock_gate)$"](${b});nwr["man_made"="pumping_station"](${b});nwr["power"="plant"]["plant:source"="hydro"](${b});
  nwr["man_made"~"^(water_works|water_intake)$"](${b});nwr["landuse"="aquaculture"](${b});nwr["leisure"="swimming_area"](${b});nwr["amenity"="drinking_water"]["drinking_water"="no"](${b});
);out tags center qt 400;`};
function classify(el){const t=el.tags||{};const c=el.center?[el.center.lat,el.center.lon]:el.lat!=null?[el.lat,el.lon]:null;if(!c)return null;
  const base={osm_id:`${el.type}/${el.id}`,name:t.name||null,lat:+c[0].toFixed(6),lon:+c[1].toFixed(6)};
  if(/^(dam|weir|sluice_gate|lock_gate)$/.test(t.waterway||''))return{...base,cat:'structure',kind:t.waterway};
  if(t.man_made==='pumping_station')return{...base,cat:'structure',kind:'pumping_station'};
  if(t.power==='plant'&&t['plant:source']==='hydro')return{...base,cat:'structure',kind:'hydropower'};
  if(/^(water_works|water_intake)$/.test(t.man_made||''))return{...base,cat:'receptor',kind:'water_intake'};
  if(t.landuse==='aquaculture')return{...base,cat:'receptor',kind:'aquaculture'};
  if(t.leisure==='swimming_area')return{...base,cat:'receptor',kind:'bathing'};
  return null}
async function fetchFeatures(bbox,{overpass}){const j=await overpass(overpassQL(...bbox));return((j&&j.elements)||[]).map(classify).filter(Boolean)}
const bboxOf=(segs,padM=500)=>{let s=90,w=180,n=-90,e=-180;for(const sg of segs)for(const p of sg){s=Math.min(s,p[0]);n=Math.max(n,p[0]);w=Math.min(w,p[1]);e=Math.max(e,p[1])}
  const dl=padM/110540,dn=padM/(111320*Math.cos(((s+n)/2)*rad));return[s-dl,w-dn,n+dl,e+dn]};

// gắn công trình + đối tượng vào kết quả lần dòng chảy. features: [{cat,kind,name,lat,lon}] (OSM + điểm theo dõi M7)
function annotateFlow(flow,features,{nearStructM=60,nearRecM=300}={}){const up=segsOf(flow&&flow.up),down=segsOf(flow&&flow.down);
  const P=flow&&flow.snap?flow.snap:null;const structs=[],receptors=[];
  for(const f of features||[]){const p=[f.lat,f.lon];const du=nearTrace(p,up),dd=nearTrace(p,down);const side=du<=dd?'up':'down',d=Math.min(du,dd);
    const far=P?Math.round(mDist(P,p)):null;
    if(f.cat==='structure'&&d<=nearStructM)structs.push({...f,side,offM:Math.round(d),distM:far});
    if(f.cat==='receptor'&&d<=nearRecM)receptors.push({...f,side,offM:Math.round(d),distM:far})}
  structs.sort((a,b)=>(a.distM??0)-(b.distM??0));receptors.sort((a,b)=>(a.distM??0)-(b.distM??0));
  const flags=[];if(structs.length)flags.push('qua_cong_trinh');if(!up.length&&!down.length)flags.push('khong_co_duong_nuoc');
  if(flow&&flow.tidal)flags.push('vung_trieu');
  // đứt mạng: có đường nước nhưng lần ngược dòng < 1 km (OSM đứt / đầu mút cụt) → nguồn xa hơn KHÔNG được xét
  if(up.length&&flow&&flow.upKm!=null&&+flow.upKm<1)flags.push('dut_mang');
  // nhãn OSM nghi sai: tên "Kênh/Kinh/Rạch …" nhưng OSM gắn là sông (Q bị thổi phồng – đã sửa trong mô hình bằng wqWw, vẫn báo cho người đọc)
  if(flow&&/^sông/i.test(flow.kind||'')&&/^(kênh|kinh|rạch|k\.|r\.)/i.test(String(flow.name||'').trim()))flags.push('nhan_osm_nghi_sai');
  // M3 – DỪNG / GIẢM qua công trình: nguồn phía trên nằm XA hơn 1 đập / thuỷ điện (cùng phía thượng lưu) → "có thể bị chặn" (hồ chứa trộn, pha loãng);
  // qua đập dâng / cống / âu → "bị điều tiết". Nguồn vẫn liệt kê (không xoá) nhưng hạ độ liên quan.
  const P0=P||null;const upStructs=structs.filter(s=>s.side==='up'&&s.distM!=null);const blocked=[];
  if(P0)for(const s of (flow&&flow.sources)||[]){if(s.side!=='up')continue;const d=s.along!=null?+s.along:(s.lat!=null?mDist(P0,[s.lat,s.lon]):null);if(d==null)continue;
    const by=upStructs.filter(x=>x.distM<d).sort((a,b)=>a.distM-b.distM);if(!by.length)continue;
    const hard=by.find(x=>x.kind==='dam'||x.kind==='hydropower');const b=hard||by[0];
    blocked.push({name:s.name,by:{kind:b.kind,name:b.name||null,distM:b.distM},effect:hard?'bi_chan':'bi_dieu_tiet',
      text:hard?`nằm sau ${b.kind==='hydropower'?'thuỷ điện':'đập'}${b.name?' '+b.name:''} – nước có thể bị chặn / pha loãng trong hồ chứa, ít khả năng liên quan`:`nằm sau ${b.kind==='weir'?'đập dâng':b.kind==='sluice_gate'?'cống':b.kind==='lock_gate'?'âu thuyền':'trạm bơm'}${b.name?' '+b.name:''} – dòng chảy bị điều tiết`})}
  if(blocked.length)flags.push('nguon_sau_cong_trinh');
  const conf=flags.includes('khong_co_duong_nuoc')?'thap':flags.includes('dut_mang')||flags.includes('nhan_osm_nghi_sai')?'thap':structs.length?'trung_binh':'cao';
  const FLAG_TXT={qua_cong_trinh:'đường nước qua đập/cống',khong_co_duong_nuoc:'không có đường nước',vung_trieu:'vùng triều (2 chiều)',dut_mang:'mạng sông đứt – lần ngược dòng < 1 km',
    nhan_osm_nghi_sai:'OSM gắn kênh/rạch là sông – nghi sai nhãn',nguon_sau_cong_trinh:`${blocked.length} nguồn nằm sau đập/cống`};
  return{structures:structs,receptors,downstream:receptors.filter(r=>r.side==='down'||(flow&&flow.tidal)),flags,flag_text:flags.map(f=>FLAG_TXT[f]||f),blocked,
    confidence:conf,
    note:structs.length?`Đường nước đi qua ${structs.length} công trình (đập/cống/trạm bơm) – nước có thể bị chặn hoặc điều tiết, kết quả lần dòng chảy kém chắc chắn hơn.`:null}}
module.exports={annotateFlow,fetchFeatures,overpassQL,classify,bboxOf,nearTrace,mDist,segsOf};
