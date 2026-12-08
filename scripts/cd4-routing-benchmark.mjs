// Models Firestore REST round trips in memory. No network or live writes.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {integrationFixture} from '../tests/integration-fixture.js';
import {subscriberDomainAction} from '../server/subscriber-domains.js';
import {funnelAction,migrateFunnels} from '../server/funnels.js';
import {routingScope} from '../server/domain-hosts.js';
import {createMiddleware} from '../middleware.js';

const label=process.argv[2]||'current';
assert.match(label,/^[a-z0-9-]+$/i);
const fixture=await integrationFixture(),hostname='cd4-benchmark.travelprox.com';
const facts={...routingScope,hostname,verified:true,configured:true,tlsReady:true,tlsExpiresAt:Date.now()+86400000};
const reserved=await subscriberDomainAction(fixture.db,fixture.uid,{action:'subdomain',operation:'claim',label:'cd4-benchmark'});
await subscriberDomainAction(fixture.db,fixture.uid,{action:'subdomain',operation:'verify',label:'cd4-benchmark',revision:reserved.domain.revision},{adapters:{scope:routingScope,verifyDomain:async()=>facts}});
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch};
const delay=()=>new Promise(resolve=>setTimeout(resolve,10));
let counts;
const db={
 async get(path){counts.reads++;await delay();return fixture.db.get(path);},
 async runTransaction(action){
  counts.transactions++;await delay();
  const result=await fixture.db.runTransaction(tx=>{
   const reads=new Map();
   return action({...tx,get(path){
    if(!reads.has(path)){
     counts.reads++;
     reads.set(path,delay().then(()=>tx.get(path)));
    }
    return reads.get(path).then(structuredClone);
   }});
  });
  await delay();
  return result;
 }
};
const router=createMiddleware({connect:async()=>db,env});
const scenarios=[];
async function measure(name,path,target){
 const samples=[];
 for(let i=0;i<8;i++){
  counts={reads:0,transactions:0};
  const start=performance.now();
  const response=await router(new Request('https://'+hostname+path,{headers:{host:hostname}}));
  assert.equal(response.status,200);
  assert.equal(new URL(response.headers.get('x-middleware-rewrite')).pathname,target);
  samples.push({...counts,elapsedMs:Math.round(performance.now()-start)});
 }
 const warm=samples.slice(1).map(sample=>sample.elapsedMs).sort((a,b)=>a-b);
 scenarios.push({name,path,warmMedianMs:warm[Math.floor(warm.length/2)],samples});
}
await measure('Legacy root','/','/domain-site/index.html');
await migrateFunnels(fixture.db,fixture.uid);
const edit=(operation,fields)=>funnelAction(fixture.db,fixture.uid,{action:'funnel',operation,operationId:randomUUID(),...fields});
const destination=await edit('create',{name:'Greece',slug:'greece',sourceId:'primary'});
await edit('publish',{id:destination.id,revision:0});
await measure('Migrated root','/','/domain-site/index.html');
await measure('Independent site','/greece','/domain-site/index.html');
await measure('Independent quiz','/greece/quiz','/domain-quiz/index.html');

const report={model:'10 ms per unique REST read and transaction begin/commit. The first request per path is excluded from the warm median. No live measurements.',scenarios};
await mkdir('artifacts',{recursive:true});
await writeFile('artifacts/cd4-routing-'+label+'.json',JSON.stringify(report,null,2)+'\n');
for(const {name,warmMedianMs,samples} of scenarios)console.log(name,warmMedianMs+' ms warm median',samples[0].reads+' reads',samples[0].transactions+' transaction');
