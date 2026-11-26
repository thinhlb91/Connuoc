// Ống kính – xuất danh sách loài cho tools/lens_protos.py: [{key,name,names}] (khoá FISH + nhóm cá độc/quý hiếm 'safe_…' trong names.json)
//   node tools/lens_keys.js > keys.json
const path=require('path'),fs=require('fs');process.chdir(path.join(__dirname,'..','tests'));const {load}=require('../tests/harness');
(async()=>{const E=load({});await E.call('prefetch');
  const fish=JSON.parse(E.js(`JSON.stringify(Object.keys(FISH).filter(k=>SCI[k]).map(k=>({key:k,name:SCI[k][0],names:SCI[k][2]})))`));
  const nm=JSON.parse(fs.readFileSync(path.join(__dirname,'..','server/vision/protos/names.json'),'utf8'));
  const have=new Set(fish.map(x=>x.key));for(const [k,v] of Object.entries(nm))if(!have.has(k))fish.push({key:k,name:v[0],names:v});
  process.stdout.write(JSON.stringify(fish));process.exit(0)})();
