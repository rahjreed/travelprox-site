import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const [originArg,action='status']=process.argv.slice(2);
const origin=new URL(originArg);
assert.equal(origin.protocol,'https:');
assert.ok(origin.hostname==='preview.travelprox.com'||/^travelprox-[a-z0-9-]+\.vercel\.app$/.test(origin.hostname));
const secret=(await readFile('.env.lr3b-timing.local','utf8')).trim();
const response=await fetch(new URL('/api/billing?timing=lr3b',origin),{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({action}),signal:AbortSignal.timeout(120000)});
const result=await response.json();
console.log(JSON.stringify({status:response.status,...result},null,2));
await mkdir('artifacts',{recursive:true});
await writeFile('artifacts/lr3b-timing-'+action+'.json',JSON.stringify({origin:origin.origin,action,observedAt:new Date().toISOString(),status:response.status,result},null,2));
assert.equal(response.status,200,result.error||'timing request failed');
