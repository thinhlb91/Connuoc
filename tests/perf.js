const {load}=require('./harness');
(async()=>{const E=load();const js=E.js;await E.call('prefetch');
 for(const run of [1,2]){const t=Date.now();
  const r=await js(`(async()=>{const T={};let t=Date.now();const det=await detectWater(10.6948,106.6390,true);T.detect=Date.now()-t;t=Date.now();
    const at=det.snap;const fa=await flowAnalysis(det,at[0],at[1]);T.analysis=Date.now()-t;t=Date.now();
    wqAssess(fa,true,fa.P,fa.tags);T.assess=Date.now()-t;T.edges=fa.up.length+fa.down.length;return JSON.stringify(T)})()`);
  console.log('lần',run,r,'tổng',Date.now()-t,'ms')}
 // tách riêng: tải ô vs tính
 const r=await js(`(async()=>{let t=Date.now();const la=10.689,lo=106.6286;const b=R=>[la-R/110540,lo-R/(111320*Math.cos(la*Math.PI/180)),la+R/110540,lo+R/(111320*Math.cos(la*Math.PI/180))];
   const a=b(5500),c=b(15500);await Promise.all([vtWater(a[0],a[1],a[2],a[3],{land:true}),vtWater(c[0],c[1],c[2],c[3],{land:true,z:12})]);return 'ô (đã cache): '+(Date.now()-t)+' ms'})()`);
 console.log(r);process.exit(0)})();
