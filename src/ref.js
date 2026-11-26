// ================= DỮ LIỆU THAM KHẢO (CSDL app_data.ref) =================
// Loài cá, tập tính, kiểu ăn mồi, điểm câu biên soạn, khảo sát, tên khoa học, ảnh loài, trạm KTTV: sửa ở refdata/*.js,
// tools/ref_build.js đẩy lên CSDL. App KHÔNG đóng gói dữ liệu này: mở app → dùng bản lưu trên máy (nếu có) ngay,
// rồi hỏi CSDL bản mới ở nền (áp dụng lần mở sau). Lần đầu chưa có bản lưu → tải đồng bộ từ CSDL (cần mạng).
// Máy chủ tính toán / test truyền sẵn dữ liệu qua biến toàn cục __REF.
const REF=(function(){const LS='connuoc_ref2',U=COMM.url+'/rest/v1/app_data?key=eq.ref&select=data,updated_at';
  if(typeof __REF!=='undefined'&&__REF)return __REF.json?JSON.parse(__REF.json):__REF;
  let c=null;try{c=JSON.parse(localStorage.getItem(LS))}catch(e){}
  if(!c||!c.d){
    try{const x=new XMLHttpRequest();x.open('GET',U,false);x.setRequestHeader('apikey',COMM.key);x.send();
      if(x.status===200){const j=JSON.parse(x.responseText)[0];if(j){c={d:JSON.parse(j.data.json),at:j.updated_at};try{localStorage.setItem(LS,JSON.stringify(c))}catch(e){}}}}catch(e){}
    if(!c){try{document.body.insertAdjacentHTML('afterbegin','<div style="padding:40px 20px;text-align:center;color:#fff">Cần kết nối mạng để tải dữ liệu lần đầu. Hãy bật mạng rồi mở lại app.</div>')}catch(e){}
      throw new Error('Chưa tải được dữ liệu tham khảo (lần đầu cần mạng)')}}
  else setTimeout(()=>{const h={headers:{apikey:COMM.key}};
    fetch(COMM.url+'/rest/v1/app_data?key=eq.ref&select=updated_at',h).then(r=>r.json()).then(j=>{if(!j[0]||j[0].updated_at===c.at)return;
      return fetch(U,h).then(r=>r.json()).then(k=>{if(k[0])try{localStorage.setItem(LS,JSON.stringify({d:JSON.parse(k[0].data.json),at:k[0].updated_at}))}catch(e){}})}).catch(()=>{})},5000);
  return c.d})();
const WATERS=REF.WATERS,METHODS=REF.METHODS,FISH=REF.FISH,SPOTS=REF.SPOTS,RULES=REF.RULES,BEHAV=REF.BEHAV,
  BITE_TYPES=REF.BITE_TYPES,BITE=REF.BITE,BITE_NOTE=REF.BITE_NOTE,SCI=REF.SCI,SURVEYS=REF.SURVEYS,KTTV_TIDE=REF.KTTV_TIDE,FPHOTO=REF.FPHOTO;
function sciLinks(k){const s=SCI[k];if(!s)return'';const [,rank,names,db]=s;
  const q=encodeURIComponent(names[0]);
  const gb=`<a href="https://www.gbif.org/species/search?q=${q}" target="_blank" rel="noopener">GBIF</a>`;
  if(rank==='species'){const base=db==='slb'?'https://www.sealifebase.se':'https://www.fishbase.se';return`<a href="${base}/summary/${names[0].replace(/ /g,'-')}.html" target="_blank" rel="noopener">${db==='slb'?'SeaLifeBase':'FishBase'}</a> · ${gb}`}
  return gb;
}
function kttvBulletinUrl(){const n=new Date();if(n.getHours()<10)n.setDate(n.getDate()-1);return`https://kttv.gov.vn/upload/haivan/${n.getFullYear()}/${n.getMonth()+1}/${n.getDate()}/dbqg-tthv-${n.getFullYear()}${String(n.getMonth()+1).padStart(2,'0')}${String(n.getDate()).padStart(2,'0')}_0930.pdf`}
