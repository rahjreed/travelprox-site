// One bounded, explicit Preview run. No automatic HTTP retries or fixture reset.
throw new Error('Hosted load testing is suspended. Use npm run test:capacity:local.');
// node --use-system-ca --env-file=.env.rc3-workload.local scripts/check-public-workload.mjs <preview-origin> <evidence-file>
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [origin,output,mode]=process.argv.slice(2),url=new URL(origin);
assert.ok(mode===undefined||mode==='--resume-writes');
assert.equal(url.protocol,'https:');
assert.ok(url.hostname==='preview.travelprox.com'||/^travelprox-[a-z0-9]+-roger-reeds-projects\.vercel\.app$/.test(url.hostname));
assert.equal(url.origin,origin);assert.ok(output&&process.env.TPX_RC3_WORKLOAD_SECRET);
const evidence={origin,startedAt:new Date().toISOString(),responses:[]};
let initialized=false;
const endpoint=origin+'/api/public?workload=rc3';
async function request(label,body,authorized=true,read=false){
  const start=performance.now();
  try{
  const response=await fetch(endpoint+(read?'&publicationId=rc3-public-a':''),{method:body?'POST':'GET',headers:{...(authorized?{authorization:'Bearer '+process.env.TPX_RC3_WORKLOAD_SECRET}:{}),...(body?{'content-type':'application/json'}:{}),...(label==='submit-0'?{'x-vercel-forwarded-for':'192.0.2.123','x-rc3-ingress-probe':'1'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(45000)});
  const data=await response.json();
  evidence.responses.push({label,status:response.status,at:new Date().toISOString(),durationMs:Math.round(performance.now()-start),retryAfter:response.headers.get('retry-after'),cacheControl:response.headers.get('cache-control'),requestId:response.headers.get('x-vercel-id'),error:data.error||null});
  return {status:response.status,data};
  }catch(error){
    const failure={label,status:0,at:new Date().toISOString(),durationMs:Math.round(performance.now()-start),error:'client-fetch-failed',cause:typeof error.cause?.code==='string'?error.cause.code:null};
    evidence.responses.push(failure);return {status:0,data:{error:failure.error}};
  }
}
const submit=(i,id='rc3-public-a')=>({action:'submit',id,eventId:'rc3-submit-'+i,source:'RC3 workload',answers:[0],name:'RC3 synthetic lead',email:'rc3@example.invalid',contactConsent:true,marketingConsent:false});
try{
  assert.equal((await request('unauthorized',null,false)).status,401);
  if(mode==='--resume-writes'){
    const status=await request('resume-status');assert.equal(status.status,200);
    assert.equal(status.data.state.closed,false);assert.equal(status.data.state.requests,0);
    assert.ok(status.data.tenants.every(t=>t.analytics===null&&!t.events.length&&!t.leads.length));
    evidence.initial=status.data;evidence.resumedWritesOnly=true;initialized=true;
  }else{
    assert.equal((await request('initialize',{action:'initialize'})).status,200);
    initialized=true;
    evidence.initial=(await request('initial-status')).data;
    const readsStarted=performance.now();
    await Promise.allSettled(Array.from({length:100},(_,i)=>request('read-'+i,null,true,true)));
    evidence.readBurst={requestedConcurrency:100,durationMs:Math.round(performance.now()-readsStarted)};
    console.log('100-request read burst recorded');
  }
  await new Promise(resolve=>setTimeout(resolve,(60000-Date.now()%60000)+500));
  const viewStart=performance.now(),viewWindow=Math.floor(Date.now()/60000);
  for(let i=0;i<100;i+=4){
    const batch=await Promise.all(Array.from({length:4},(_,j)=>request('view-'+(i+j),{action:'view',id:'rc3-public-a',eventId:'rc3-view-'+(i+j),source:'RC3 workload'})));
    if(batch.some(r=>r.status===503||r.status===0))throw Error('view-provider-or-client-failure-stop');
  }
  evidence.visitorWindow={window:viewWindow,sameWindow:Math.floor(Date.now()/60000)===viewWindow,durationMs:Math.round(performance.now()-viewStart)};
  console.log('100-view window recorded');
  // Align once near the start of a UTC window. Do not loop or repeat if too slow.
  const delay=(60000-Date.now()%60000)+500;
  await new Promise(resolve=>setTimeout(resolve,delay));
  evidence.window=Math.floor(Date.now()/60000);
  for(let i=0;i<32;i+=2)await Promise.all([request('submit-'+i,submit(i)),request('submit-'+(i+1),submit(i+1))]);
  evidence.sameWindow=Math.floor(Date.now()/60000)===evidence.window;
  await request('duplicate',submit(0));
  await request('conflict',{...submit(0),source:'RC3 conflict'});
  await request('other-workspace',submit(32,'rc3-public-b'));
  evidence.final=(await request('final-status')).data;
  const submits=evidence.responses.filter(r=>/^submit-/.test(r.label));
  evidence.summary={submitStatuses:Object.fromEntries([...new Set(submits.map(r=>r.status))].map(status=>[status,submits.filter(r=>r.status===status).length])),requests:evidence.final.state.requests};
}catch(error){evidence.failure=error.message;process.exitCode=1;}
finally{
  try{if(initialized){
    evidence.closure=await request('close',{action:'close'});assert.equal(evidence.closure.status,200);assert.equal(evidence.closure.data.closed,true);
    const status=await request('closed-status');assert.equal(status.status,200);evidence.closed=status.data;assert.equal(evidence.closed.state.closed,true);
    assert.equal((await request('closed-write',submit(33))).status,409);
  }}catch(error){evidence.closeFailure=error.message;process.exitCode=1;}
  evidence.finishedAt=new Date().toISOString();
  await writeFile(output,JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({output,summary:evidence.summary,sameWindow:evidence.sameWindow,failure:evidence.failure,closed:evidence.closed?.state?.closed}));
}
