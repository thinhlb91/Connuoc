#!/usr/bin/env node
// Phối hợp 2 nơi chạy job: GitHub Actions ⇄ máy chủ Oracle (ops/oracle). Không cần thư viện ngoài.
//
//   node tools/runner_state.js beat <job> <ok|fail|skip>
//       (Oracle) ghi "nhịp tim" vào CSDL job_state.runner_oracle = {at, host, jobs:{<job>:{at, ok_at}}}
//   node tools/runner_state.js gate <job> <giờ>
//       (GitHub) job nặng mà Oracle là nơi chạy chính: Oracle còn sống (nhịp tim < 26 giờ) và đã chạy <job> thành công
//       trong <giờ> giờ qua → in run=0 (bỏ lượt, chỉ tốn ~1 phút GitHub); ngược lại run=1. Ghi vào $GITHUB_OUTPUT nếu có.
//       <giờ> = 0: chỉ cần Oracle còn sống.
//   node tools/runner_state.js github <workflow.yml> <giờ> [chờ tối đa phút]
//       (Oracle) GitHub đã chạy workflow thành công trong <giờ> giờ qua chưa? Đang chạy/xếp hàng → chờ.
//       Thoát 0 = GitHub đã xong (Oracle bỏ lượt) · 1 = GitHub không chạy được / lỗi / hết hạn mức (Oracle chạy thay).
//       Không hỏi được GitHub (mất mạng, chưa có GITHUB_TOKEN) → 1.
// Biến môi trường: SUPABASE_SERVICE_ROLE_KEY, GITHUB_TOKEN (fine-grained, repo này, Actions: Read), GH_REPO (mặc định thinhlb91/Fishing).
const BASE=require('../server/config').load().db,KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
const REPO=process.env.GH_REPO||'thinhlb91/Fishing',GT=process.env.GITHUB_TOKEN;
const H=()=>{const h={apikey:KEY,'Content-Type':'application/json','User-Agent':'connuoc-runner/1.0'};if(KEY&&!KEY.startsWith('sb_'))h.Authorization='Bearer '+KEY;return h};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function getState(){const r=await fetch(`${BASE}/rest/v1/job_state?key=eq.runner_oracle&select=data`,{headers:H(),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error('job_state '+r.status);const j=await r.json();return j[0]?j[0].data:null}
async function beat(job,st){const now=new Date().toISOString();const d=(await getState().catch(()=>null))||{jobs:{}};d.jobs=d.jobs||{};
  const j=d.jobs[job]||{};if(st==='skip')j.skip_at=now;else{j.at=now;if(st==='ok')j.ok_at=now;else j.fail_at=now}d.jobs[job]=j;d.at=now;d.host=require('os').hostname();
  const r=await fetch(`${BASE}/rest/v1/job_state?on_conflict=key`,{method:'POST',headers:{...H(),Prefer:'resolution=merge-duplicates,return=minimal'},
    body:JSON.stringify([{key:'runner_oracle',data:d,updated_at:now}]),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw new Error('ghi job_state '+r.status+' '+(await r.text()).slice(0,200));console.log('♥ Oracle',job,st)}
async function gate(job,hours){let run=1,why='';
  try{const d=await getState();const age=h=>h?(Date.now()-Date.parse(h))/36e5:1e9;
    if(!d)why='chưa có máy Oracle';else if(age(d.at)>26)why=`Oracle im lặng ${age(d.at).toFixed(0)} giờ`;
    else if(hours>0&&age(d.jobs&&d.jobs[job]&&d.jobs[job].ok_at)>hours)why=`Oracle chưa chạy ${job} thành công trong ${hours} giờ`;
    else{run=0;why=`Oracle đang lo job này (nhịp tim ${age(d.at).toFixed(1)} giờ trước)`}}
  catch(e){why='không đọc được trạng thái Oracle: '+e.message}
  console.log(run?'▶ GitHub chạy:':'⏭ GitHub bỏ lượt:',why);
  if(process.env.GITHUB_OUTPUT)require('fs').appendFileSync(process.env.GITHUB_OUTPUT,`run=${run}\n`);else console.log('run='+run)}
async function github(wf,hours,waitMin){if(!GT){console.log('Chưa có GITHUB_TOKEN – coi như GitHub không chạy');return 1}
  const end=Date.now()+waitMin*60e3;
  for(;;){let runs;try{const r=await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${wf}/runs?branch=main&per_page=10`,
        {headers:{Authorization:'Bearer '+GT,Accept:'application/vnd.github+json','User-Agent':'connuoc-runner/1.0','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
      if(!r.ok){console.log('GitHub API',r.status,(await r.text()).slice(0,150));return 1}runs=(await r.json()).workflow_runs||[]}
    catch(e){console.log('Không hỏi được GitHub:',e.message);return 1}
    const since=Date.now()-hours*36e5,rec=runs.filter(x=>Date.parse(x.created_at)>=since);
    const ok=rec.find(x=>x.conclusion==='success');if(ok){console.log(`GitHub đã chạy xong ${wf} lúc ${ok.updated_at} – Oracle bỏ lượt`);return 0}
    const busy=rec.find(x=>['queued','in_progress','waiting','requested','pending'].includes(x.status));
    if(busy&&Date.now()<end){console.log(`GitHub đang chạy ${wf} (${busy.status}) – chờ`);await sleep(120e3);continue}
    const bad=rec[0];console.log(bad?`GitHub ${wf}: ${bad.status}/${bad.conclusion||'-'} (hết hạn mức hoặc lỗi) – Oracle chạy thay`:`GitHub chưa chạy ${wf} trong ${hours} giờ qua – Oracle chạy thay`);return 1}}
(async()=>{const [cmd,a,b,c]=process.argv.slice(2);
  if(cmd==='beat'){if(!KEY)process.exit(0);await beat(a,b||'ok').catch(e=>console.log('· không ghi được nhịp tim:',e.message))}
  else if(cmd==='gate')await gate(a,+b||0);
  else if(cmd==='github')process.exit(await github(a,+b||2,+c||30));
  else{console.error('Dùng: runner_state.js beat <job> ok|fail|skip · gate <job> <giờ> · github <workflow.yml> <giờ> [phút chờ]');process.exit(2)}})();
