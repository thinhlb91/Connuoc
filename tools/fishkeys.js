// In ra JSON {FISH:{key:tên}, SCI:{key:[tên khoa học...]}, GENUS:{key:[chi...]}} để ghép loài cộng đồng với loài của app.
const fs=require('fs'),vm=require('vm'),p=f=>fs.readFileSync(__dirname+'/../'+(f==='where.js'?'src/':'refdata/')+f,'utf8');
const w=p('where.js');const ga=w.match(/const GENUS_ALIAS=[\s\S]*?\};/)[0];
const code=p('data.js')+'\n'+p('species2.js')+'\n'+p('sci.js')+'\n'+ga+
 '\n;globalThis.__o={FISH:Object.fromEntries(Object.entries(FISH).map(([k,v])=>[k,v.n])),SCI:Object.fromEntries(Object.entries(SCI).map(([k,v])=>[k,[v[0],v[1],v[2]]])),GENUS:GENUS_ALIAS}';
const ctx={console};vm.createContext(ctx);vm.runInContext(code,ctx);process.stdout.write(JSON.stringify(ctx.__o));
