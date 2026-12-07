// Isolated deterministic latency model. No network, credentials or live writes.
import {mkdir,writeFile} from 'node:fs/promises';
import {integrationFixture} from '../tests/integration-fixture.js';
import {subscriberDomainAction} from '../server/subscriber-domains.js';
import {routingScope} from '../server/domain-hosts.js';
import {createMiddleware} from '../middleware.js';
const f=await integrationFixture(),hostname='cd4-benchmark.travelprox.com';
const facts={...routingScope,hostname,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000};
let state=await subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'claim',label:'cd4-benchmark'});
await subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'verify',label:'cd4-benchmark',revision:state.domain.revision},{adapters:{scope:routingScope,verifyDomain:async()=>facts}});
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch};
const delay=()=>new Promise(r=>setTimeout(r,10));let counts;
const db={get:async p=>{counts.reads++;await delay();return f.db.get(p);},runTransaction:async fn=>{counts.transactions++;await delay();const out=await f.db.runTransaction(tx=>{const cache=new Map();return fn({...tx,get:p=>{if(!cache.has(p))cache.set(p,(async()=>{counts.reads++;await delay();return tx.get(p);})());return cache.get(p).then(structuredClone);}});});await delay();return out;}};
const router=createMiddleware({connect:async()=>db,env}),samples=[];
for(let i=0;i<4;i++){counts={reads:0,transactions:0};const start=performance.now(),r=await router(new Request('https://'+hostname+'/',{headers:{host:hostname}}));if(r.status!==200)throw Error('benchmark routing failed');samples.push({request:i+1,...counts,elapsedMs:Math.round(performance.now()-start)});}
await mkdir('artifacts',{recursive:true});const report={model:'10ms per unique REST read and transaction begin/commit; isolated memory fixture, not live latency',samples};
await writeFile('artifacts/cd4-routing-'+(process.argv[2]||'current')+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
