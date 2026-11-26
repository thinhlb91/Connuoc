const {load}=require('./harness');
(async()=>{const E=load();const js=E.js;await E.call('prefetch');
 const r=await js(`(async()=>{const la=10.6948,lo=106.6390,T={};const tm=async(k,p)=>{const t=Date.now();const v=await p;T[k]=Date.now()-t;return v};
   const det=await tm('detect',detectWater(la,lo,true));const at=det.snap;
   const b=R=>[at[0]-R/110540,at[1]-R/(111320*Math.cos(at[0]*Math.PI/180)),at[0]+R/110540,at[1]+R/(111320*Math.cos(at[0]*Math.PI/180))];const bn=b(5500),bf=b(15500);
   await Promise.all([tm('o_z14',vtWater(bn[0],bn[1],bn[2],bn[3],{land:true})),tm('o_z12',vtWater(bf[0],bf[1],bf[2],bf[3],{land:true,z:12})),tm('psrc',wqSources(bf[0],bf[1],bf[2],bf[3])),tm('flow_Q',wqFlow(at[0],at[1],det.el.tags,{A:det.g[det.i],B:det.g[det.i+1]})),
     tm('overpass',Promise.race([overpass('[out:json];node(1);out;',7000,true).catch(()=>null),new Promise(r=>setTimeout(()=>r('timeout'),2500))])),tm('polFetch',polFetch(la,lo,''))]);
   T.analysis_total=0;let t=Date.now();await flowAnalysis(det,at[0],at[1]);T.analysis_total=Date.now()-t;return JSON.stringify(T)})()`);
 console.log(r);process.exit(0)})();
