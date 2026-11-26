// ================= M1 – TRUY CẬP KHO BẰNG CHỨNG (Supabase PostgREST hoặc bộ nhớ cho test) =================
// Giao diện nhỏ, giống nhau ở 2 bản:
//   get(table, where, {order:'col.desc', limit, select})   where: {col: v} (bằng) | {col: ['gte'|'lte'|'gt'|'lt'|'neq'|'in'|'is', v]}
//   insert(table, rows, {upsert, onConflict})               → các hàng đã ghi (có id)
//   update(table, where, patch)                             → các hàng đã đổi
//   remove(table, where)                                    xoá (bắt buộc có điều kiện)
// Bản thật dùng khoá service role (chỉ trên máy chủ, đọc từ biến môi trường – KHÔNG đưa vào repo).
'use strict';
const OPS=new Set(['eq','gte','lte','gt','lt','neq','in','is']);
function norm(where){const out=[];for(const [k,v] of Object.entries(where||{})){
  if(Array.isArray(v)&&Array.isArray(v[0])&&OPS.has(v[0][0])){for(const [op,x] of v)out.push([k,op,x])}   // nhiều điều kiện 1 cột: {lat:[['gte',a],['lte',b]]}
  else if(Array.isArray(v)&&OPS.has(v[0]))out.push([k,v[0],v[1]]);else out.push([k,'eq',v])}return out}

// ---------- bản thật: PostgREST ----------
function restDb({url,key,fetchFn}){const F=fetchFn||fetch;url=url.replace(/\/$/,'');
  const H={apikey:key,'Content-Type':'application/json'};if(!/^sb_/.test(key))H.Authorization='Bearer '+key;
  const enc=(op,v)=>op==='in'?`in.(${v.map(x=>JSON.stringify(String(x))).join(',')})`:op==='is'?`is.${v===null?'null':v}`:`${op}.${encodeURIComponent(v)}`;
  const qs=(where,o={})=>{const p=norm(where).map(([k,op,v])=>`${encodeURIComponent(k)}=${enc(op,v)}`);
    if(o.select)p.push('select='+encodeURIComponent(o.select));if(o.order)p.push('order='+encodeURIComponent(o.order));if(o.limit)p.push('limit='+o.limit);if(o.offset)p.push('offset='+o.offset);return p.join('&')};
  async function req(method,path,body,prefer){const r=await F(`${url}/rest/v1/${path}`,{method,headers:{...H,...(prefer?{Prefer:prefer}:{})},body:body==null?undefined:JSON.stringify(body)});
    const t=await r.text();if(!r.ok)throw new Error(`CSDL ${r.status}: ${t.slice(0,200)}`);return t?JSON.parse(t):[]}
  return{kind:'rest',
    get:(t,w,o)=>req('GET',`${t}?${qs(w,o)}`),
    insert:(t,rows,o={})=>req('POST',`${t}${o.onConflict?'?on_conflict='+encodeURIComponent(o.onConflict):''}`,Array.isArray(rows)?rows:[rows],
      `return=representation${o.upsert?',resolution=merge-duplicates':o.onConflict?',resolution=ignore-duplicates':''}`),
    update:(t,w,patch)=>req('PATCH',`${t}?${qs(w)}`,patch,'return=representation'),
    remove:(t,w)=>{if(!norm(w).length)throw new Error('xoá phải có điều kiện');return req('DELETE',`${t}?${qs(w)}`,null,'return=minimal')},
    rpc:(fn,args)=>req('POST',`rpc/${fn}`,args||{})}}

// ---------- bản bộ nhớ: test, chạy thử không có CSDL ----------
function memDb(seed){const T=new Map();let seq=1;const tab=t=>T.get(t)||T.set(t,[]).get(t);
  for(const [t,rows] of Object.entries(seed||{}))for(const r of rows)tab(t).push({...r});
  const cmp=(a,op,b)=>op==='eq'?a===b||(a!=null&&b!=null&&String(a)===String(b)):op==='neq'?String(a)!==String(b):op==='gte'?a>=b:op==='lte'?a<=b:op==='gt'?a>b:op==='lt'?a<b:
    op==='in'?b.map(String).includes(String(a)):op==='is'?(b===null?a==null:a===b):false;
  const match=(r,w)=>norm(w).every(([k,op,v])=>cmp(r[k],op,v));
  return{kind:'mem',tables:T,
    async get(t,w,o={}){let rows=tab(t).filter(r=>match(r,w));if(o.order){const [c,d]=o.order.split('.');rows=rows.slice().sort((a,b)=>(a[c]>b[c]?1:a[c]<b[c]?-1:0)*(d==='desc'?-1:1))}
      if(o.offset)rows=rows.slice(o.offset);if(o.limit)rows=rows.slice(0,o.limit);return rows.map(r=>({...r}))},
    async insert(t,rows,o={}){rows=Array.isArray(rows)?rows:[rows];const out=[];const keys=o.onConflict?o.onConflict.split(','):null;
      for(const r0 of rows){const r={...r0};if(keys){const old=tab(t).find(x=>keys.every(k=>String(x[k])===String(r[k])));
          if(old){if(o.upsert){Object.assign(old,r);out.push({...old})}continue}}   // trùng khoá: gộp (upsert) hoặc bỏ qua như PostgREST
        if(r.id==null)r.id=seq++;if(r.created_at==null)r.created_at=new Date().toISOString();tab(t).push(r);out.push({...r})}return out},
    async update(t,w,patch){const out=[];for(const r of tab(t))if(match(r,w)){Object.assign(r,patch);out.push({...r})}return out},
    async remove(t,w){if(!norm(w).length)throw new Error('xoá phải có điều kiện');const a=tab(t),keep=a.filter(r=>!match(r,w));T.set(t,keep);return[]},
    async rpc(){throw new Error('rpc không có ở CSDL bộ nhớ')}}}

// Supabase trả tối đa 1.000 dòng / lần (max-rows) → đọc theo trang tới `max` dòng (cần `order` ổn định)
async function getAll(db,table,where,o={},max=50000){const out=[];const page=1000;
  for(let off=0;off<max;off+=page){const r=await db.get(table,where,{...o,limit:Math.min(page,max-off),offset:off});out.push(...r);if(r.length<page)break}return out}
// CSDL theo môi trường: INTEL_DB_URL + INTEL_DB_KEY (hoặc SUPABASE_SERVICE_ROLE_KEY). Không có khoá → null (các API /v2 cần CSDL trả 503).
function fromEnv(env=process.env){const key=env.INTEL_DB_KEY||env.SUPABASE_SERVICE_ROLE_KEY;if(!key)return null;
  return restDb({url:env.INTEL_DB_URL||require('../config').load().db,key})}
module.exports={restDb,memDb,fromEnv,getAll};
