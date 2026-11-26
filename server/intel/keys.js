// ================= M0 – KHOÁ API, GIỚI HẠN LƯỢT, NHẬT KÝ THAO TÁC =================
// Khoá thô chỉ người dùng giữ; máy chủ chỉ lưu mã băm SHA-256 (bảng api_keys) → lộ CSDL không lộ khoá.
// Phạm vi (scopes): read (tra cứu) · case (hồ sơ sự cố) · review (duyệt vị trí, số đo) · measure (nộp số đo) · watch (theo dõi điểm) · admin.
// Nguồn khoá: bảng api_keys (làm mới 5 phút/lần) + biến môi trường INTEL_KEYS="chủ:khoá:read,case;chủ2:khoá2:admin" (thử nghiệm).
'use strict';
const crypto=require('crypto');
const hashKey=k=>crypto.createHash('sha256').update(String(k)).digest('hex');
const SCOPES=['read','case','review','measure','watch','admin'];

function keyStore({db,env=process.env,now=()=>Date.now()}={}){let rows=[],at=0;
  const fromEnv=()=>String(env.INTEL_KEYS||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const [owner,key,sc,lim]=x.split(':');
    return{key_hash:hashKey(key),owner,scopes:(sc||'read').split(',').filter(s=>SCOPES.includes(s)),day_limit:+lim||5000,active:true}});
  async function refresh(force){if(!force&&now()-at<5*60e3)return;at=now();let dbRows=[];
    if(db)try{dbRows=await db.get('api_keys',{active:true})}catch(e){}rows=[...fromEnv(),...dbRows]}
  async function verify(raw){if(!raw||String(raw).length<16)return null;await refresh();const h=hashKey(raw);
    const r=rows.find(x=>x.key_hash===h&&x.active!==false);if(!r)return null;
    return{owner:r.owner,scopes:r.scopes||['read'],dayLimit:r.day_limit||5000,hash:h}}
  return{verify,refresh,_rows:()=>rows}}

// cửa sổ trượt: ≤ perMin yêu cầu/phút và ≤ dayLimit/ngày cho mỗi khoá (hoặc IP khi không có khoá)
function rateLimiter({perMin=120,now=()=>Date.now()}={}){const M=new Map(),D=new Map();
  return function hit(id,dayLimit=5000){const t=now(),day=new Date(t).toISOString().slice(0,10);
    const w=M.get(id)||[];while(w.length&&t-w[0]>60e3)w.shift();if(w.length>=perMin){M.set(id,w);return{ok:false,why:'quá nhiều yêu cầu mỗi phút',retry:Math.ceil((60e3-(t-w[0]))/1000)}}
    const d=D.get(id);const c=d&&d.day===day?d.n:0;if(c>=dayLimit)return{ok:false,why:'hết hạn mức trong ngày',retry:3600};
    w.push(t);M.set(id,w);D.set(id,{day,n:c+1});if(M.size>50000){M.clear();D.clear()}return{ok:true,left:dayLimit-c-1}}}

// nhật ký thao tác: ai, lúc nào, làm gì, với bản ghi nào, vì sao. Không bao giờ làm hỏng thao tác chính nếu ghi lỗi.
async function audit(db,{actor,action,entity,entity_id,detail}){if(!db)return null;
  try{return(await db.insert('audit_log',{actor:String(actor||'?').slice(0,80),action,entity,entity_id:entity_id==null?null:String(entity_id),detail:detail||null,at:new Date().toISOString()}))[0]}
  catch(e){return null}}

// tạo khoá mới (in ra 1 lần cho chủ khoá, chỉ lưu mã băm)
function newKey(prefix='cn'){return prefix+'_'+crypto.randomBytes(24).toString('base64url')}
module.exports={hashKey,keyStore,rateLimiter,audit,newKey,SCOPES};
