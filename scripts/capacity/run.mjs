import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile,stat,readdir} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {cpus,totalmem} from 'node:os';
import {execFileSync} from 'node:child_process';
import {project,authOrigin,firestoreOrigin,localRoot,localOnlyUrl,emulatorAdapters} from './adapters.mjs';
import {createReadTransport,runVisitors} from '../lib/visitor-load.mjs';
import {provisionIndividual} from '../../server/accounts.js';
import {saveMemberState,publishAsset} from '../../server/member.js';
import {auditQuiz} from '../../tests/integration-fixture.js';
import {createHandler as publicHandler} from '../../api/public.js';
import {createHandler as memberHandler} from '../../api/member.js';
import {createHandler as workspaceHandler} from '../../api/workspace.js';
import {createHandler as leadsHandler} from '../../api/leads.js';
import {observePublicStore} from '../../server/public-observation.js';

const evidence={startedAt:new Date().toISOString(),scope:'local-emulators-only',project,hostedCapacity:'UNVERIFIED — hosted load testing suspended',model:{visitors:100,creators:10,holdMs:120000,rampMs:50000,leadSubmissions:20,leadWindowMs:60000},machine:{node:process.version,platform:process.platform,architecture:process.arch,cpu:cpus()[0]?.model,logicalCpus:cpus().length,memoryGiB:Math.round(totalmem()/2**30)},responses:[],blockedEgress:[]};
const metrics={transactions:0,retries:0,reads:0,queries:0,writeAttempts:0};
const concurrency={activeApi:0,peakApi:0,activePublicReads:0,peakPublicReads:0,activeHandlers:0};
const nativeFetch=globalThis.fetch,allowedPorts=['8087','9097'];
let networkAbort=new AbortController(),deadline;
globalThis.fetch=(value,options)=>{
  try{localOnlyUrl(typeof value==='string'||value instanceof URL?value:value.url,allowedPorts);}
  catch(error){evidence.blockedEgress.push('non-loopback-request');throw error;}
  return nativeFetch(value,{...options,signal:options?.signal?AbortSignal.any([options.signal,networkAbort.signal]):networkAbort.signal,redirect:'error'});
};
process.env.VERCEL_ENV='preview'; // Local handler guard only; never a deployment.
const {db,identity}=emulatorAdapters(globalThis.fetch);
let server,transport;
const sleep=ms=>new Promise(r=>setTimeout(r,Math.max(0,ms)));
async function json(url,method='GET',data,headers={}){
  const response=await fetch(url,{method,headers:{'content-type':'application/json',...headers},...(data!==undefined?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(20000)});
  return {status:response.status,data:await response.json()};
}
async function authCall(operation,data){
  const result=await json(authOrigin+'/identitytoolkit.googleapis.com/v1/accounts:'+operation+'?key=local-capacity','POST',data);
  assert.equal(result.status,200,'emulator auth '+operation+': '+result.data.error?.message);return result.data;
}
async function account(index){
  evidence.setupPhase='account-'+index+':authentication';
  const email='capacity-'+index+'@example.invalid',password=randomBytes(24).toString('base64url');
  const created=await authCall('signUp',{email,password,returnSecureToken:true});
  await authCall('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:created.idToken});
  const codes=await json(authOrigin+'/emulator/v1/projects/'+project+'/oobCodes');assert.equal(codes.status,200);
  const code=codes.data.oobCodes.find(row=>row.email===email&&row.requestType==='VERIFY_EMAIL');assert.ok(code,'local verification code');
  await authCall('update',{oobCode:code.oobCode});
  const login=await authCall('signInWithPassword',{email,password,returnSecureToken:true});
  const identityValue=await identity({headers:{authorization:'Bearer '+login.idToken}});
  evidence.setupPhase='account-'+index+':provision';
  const {workspaceId}=await provisionIndividual(db,{...identityValue,name:'Capacity '+index});
  const path='workspaces/'+workspaceId;
  await db.runTransaction(async tx=>{await tx.get(path+'/entitlements/current');tx.set(path+'/entitlements/current',{status:'active',source:'complimentary',plan:'economy',lifetime:true,validUntil:null});});
  evidence.setupPhase='account-'+index+':content';
  await saveMemberState(db,identityValue.uid,{resource:'quizzes',revision:0,data:[auditQuiz()]});
  await publishAsset(db,identityValue.uid,{type:'quiz',quizId:'audit-quiz',publish:true});
  await saveMemberState(db,identityValue.uid,{resource:'website',revision:0,data:{template:'travel-education',brandName:'Local Capacity '+index,primary:'#0f172a',accent:'#fbbf24',quiz:'audit-quiz'}});
  await publishAsset(db,identityValue.uid,{type:'site',publish:true});
  return {uid:identityValue.uid,token:login.idToken,workspaceId,path,quizId:workspaceId+'_audit-quiz',siteId:workspaceId+'_site'};
}
async function protectedSnapshot(accounts){
  const paths=['capacitySentinels/untouched'];for(const a of accounts)paths.push('users/'+a.uid,a.path,a.path+'/members/'+a.uid,a.path+'/entitlements/current','published/'+a.quizId,'published/'+a.siteId);
  return Object.fromEntries(await Promise.all(paths.map(async path=>[path,await db.get(path)])));
}
async function buildDigest(directory){
  const hash=createHash('sha256');let files=0;
  async function walk(path){for(const entry of (await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const full=resolve(path,entry.name);if(entry.isDirectory())await walk(full);else{hash.update(full.slice(directory.length).replaceAll('\\','/'));hash.update(await readFile(full));files++;}}}
  await walk(directory);return {sha256:hash.digest('hex'),files};
}
try{
  evidence.emulators={firebaseCli:'15.39.0',firestoreVersion:'1.22.0',firestoreEdition:JSON.parse(await readFile('firebase.capacity.json','utf8')).emulators.firestore.edition||'standard',auth:'Firebase Auth Emulator',identitySignature:'unsigned emulator tokens; production signature verification not measured'};
  evidence.sourceCommit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  evidence.sourceWorkingTree=execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim()?'modified DX4 worktree; source hashes below':'clean';
  evidence.sourceHashes={};for(const file of ['server/firestore.js','server/answer-rows.js','server/public-coalesce.js','server/public-marketing.js','server/member.js','server/public-observation.js','server/domain-routing.js','api/public.js','scripts/capacity/run.mjs','scripts/capacity/adapters.mjs','firebase.capacity.json'])evidence.sourceHashes[file]=createHash('sha256').update(await readFile(file)).digest('hex');
  const dist=resolve('dist');assert.ok((await stat(resolve(dist,'q/index.html'))).isFile());evidence.build=await buildDigest(dist);
  const accounts=[];for(let i=0;i<10;i++)accounts.push(await account(i));
  evidence.setupPhase='ready';
  await db.runTransaction(tx=>{tx.set('capacitySentinels/untouched',{kind:'preserved-local-subscriber',value:'unchanged'});});
  const before=await protectedSnapshot(accounts),logs=[];
  const tracked=observePublicStore(db,metrics),connect=async()=>tracked;
  const handlers={'/api/public':publicHandler({connect,identity,observe:row=>logs.push(row)}),'/api/member':memberHandler({connect,identity}),'/api/workspace':workspaceHandler({connect,identity}),'/api/leads':leadsHandler({connect,identity})};
  server=createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      if(handlers[url.pathname]){
        const publicRead=url.pathname==='/api/public'&&req.method==='GET';
        concurrency.activeApi++;concurrency.peakApi=Math.max(concurrency.peakApi,concurrency.activeApi);
        if(publicRead){concurrency.activePublicReads++;concurrency.peakPublicReads=Math.max(concurrency.peakPublicReads,concurrency.activePublicReads);}
        let accounted=false;const finished=()=>{if(accounted)return;accounted=true;concurrency.activeApi--;if(publicRead)concurrency.activePublicReads--;};
        res.once('finish',finished);res.once('close',finished);
        let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>20000)throw Error('capacity-body-cap');}
        // Host projection exercises existing platform routing without a DNS/network call.
        const request={method:req.method,query:Object.fromEntries(url.searchParams),headers:{...req.headers,host:'preview.travelprox.com','x-vercel-forwarded-for':'127.0.0.1'},body};
        if(url.pathname==='/api/member'&&req.method==='POST'&&JSON.parse(body).action!=='save'){res.writeHead(400);res.end('{}');return;}
        const output={setHeader:(k,v)=>res.setHeader(k,v),status(code){res.statusCode=code;return output;},json(value){res.setHeader('content-type','application/json');res.end(JSON.stringify(value));}};
        concurrency.activeHandlers++;
        try{await handlers[url.pathname](request,output);}finally{concurrency.activeHandlers--;}
        return;
      }
      const path=resolve(dist,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
      if(!path.startsWith(dist+sep)||req.method!=='GET'){res.writeHead(404);res.end();return;}
      const content=await readFile(path);res.setHeader('content-type',({'.html':'text/html','.css':'text/css','.js':'text/javascript'})[extname(path)]||'application/octet-stream');res.end(content);
    }catch{if(!res.headersSent)res.writeHead(500);res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=String(server.address().port),origin='http://127.0.0.1:'+port;allowedPorts.push(port);
  async function call(label,path,{method='GET',data,token,expected=200}={}){
    if(evidence.responses.length>=2000)throw Error('capacity-client-request-cap');
    const started=performance.now();let row;
    try{const result=await json(origin+path,method,data,token?{authorization:'Bearer '+token}:{});row={label,status:result.status,expected,durationMs:Math.round(performance.now()-started)};evidence.responses.push(row);assert.equal(result.status,expected,label+': '+result.data.error);return result.data;}
    catch(error){if(!row)evidence.responses.push({label,status:0,expected,durationMs:Math.round(performance.now()-started),error:error.cause?.code||error.name});throw error;}
  }
  transport=createReadTransport({sockets:100,maxRequests:1000});
  const start=performance.now(),first=accounts[0];
  deadline=setTimeout(()=>{evidence.deadlineExceeded=true;networkAbort.abort();},300000);
  const visitorOffset=performance.now()-start;
  const visitors=runVisitors({users:100,rampMs:50000,roundSpreadMs:25000,visit:async user=>{
    for(const path of ['/q/','/corporate.css','/member/universal-quiz.css?v=2','/member/public-quiz.js','/member/universal-quiz.js']){const row=await transport.get(origin+path,{label:'static-'+user+' '+path});assert.equal(row.status,200);assert.ok(row.body.length>0);}
    await call('view-'+user,'/api/public',{method:'POST',data:{action:'view',id:first.quizId,eventId:'capacity-view-'+user,source:'Local capacity'}});
  },request:async(user,round)=>{const row=await transport.get(origin+'/api/public?id='+first.quizId,{label:'visitor-'+user+'-'+round});assert.equal(row.status,200);assert.equal(JSON.parse(row.body).data.title,'Audit travel quiz');}});
  const creatorOffset=performance.now()-start;
  const creators=runVisitors({users:10,rampMs:50000,rounds:[0,30000,60000,90000,120000],visit:async()=>{},request:async(user,round)=>{
    const a=accounts[user],state=await call('creator-read-'+user+'-'+round,'/api/member',{token:a.token});
    if(round)assert.equal(state.progress.data.capacityOwner,a.uid);
    assert.equal(state.progress.revision,round);
    await call('creator-save-'+user+'-'+round,'/api/member',{method:'POST',token:a.token,data:{action:'save',resource:'progress',revision:round,data:{capacityOwner:a.uid,round}}});
  }});
  const leads=(async()=>{
    await sleep(start+50000-performance.now());const began=performance.now();let original;
    for(let i=0;i<20;i++){
      await sleep(began+i*3000-performance.now());
      const input={action:'submit',id:first.quizId,eventId:'capacity-lead-'+i,source:'Local capacity',answers:[0,1],name:'Synthetic Local Lead',email:'capacity@example.invalid',contactConsent:true,marketingConsent:false};
      const [a,b]=await Promise.all([call('lead-'+i,'/api/public',{method:'POST',data:input}),call('duplicate-'+i,'/api/public',{method:'POST',data:input})]);assert.deepEqual(a,b);original=input;
    }
    const elapsed=performance.now()-began;
    evidence.leadWindow={unique:20,duplicateReplays:20,durationMs:Math.round(elapsed),windowMs:60000};
    await call('conflicting-reuse','/api/public',{method:'POST',data:{...original,source:'Changed source'},expected:409});
    evidence.leadWindow.conflictingReuseDenied=true;
    assert.ok(elapsed<60000,'20 leads missed the minute');
  })();
  const isolation=(async()=>{
    await sleep(start+80000-performance.now());
    for(let i=0;i<10;i++){
      const a=accounts[i],other=accounts[(i+1)%10];
      await call('own-workspace-'+i,'/api/workspace?id='+a.workspaceId,{token:a.token});
      await call('foreign-workspace-'+i,'/api/workspace?id='+other.workspaceId,{token:a.token,expected:403});
      await call('foreign-write-'+i,'/api/leads',{method:'POST',token:a.token,expected:403,data:{workspaceId:other.workspaceId,name:'Must not persist',email:'foreign@example.invalid',notes:'Denied'}});
      for(const [label,path,method,data,expected] of [
        ['rules-own','/users/'+a.uid,'GET',undefined,200],
        ['rules-foreign','/users/'+other.uid,'GET',undefined,403],
        ['rules-write','/users/'+other.uid,'PATCH',{fields:{unexpected:{booleanValue:true}}},403]
      ]){
        const began=performance.now(),result=await json(firestoreOrigin+'/v1/'+localRoot+path,method,data,{authorization:'Bearer '+a.token});
        evidence.responses.push({label:label+'-'+i,status:result.status,expected,durationMs:Math.round(performance.now()-began)});assert.equal(result.status,expected,label);
      }
    }
  })();
  const burst=(async()=>{
    await sleep(start+80000-performance.now());
    const rows=await Promise.all(Array.from({length:100},(_,i)=>transport.get(origin+'/api/public?id='+first.quizId,{label:'burst-'+i})));
    assert.ok(rows.every(row=>row.status===200&&JSON.parse(row.body).data.title==='Audit travel quiz'));
  })();
  const jobs=await Promise.allSettled([visitors,creators,leads,isolation,burst]);
  evidence.visitors=jobs[0].value;evidence.creators=jobs[1].value;evidence.jobFailures=jobs.filter(j=>j.status==='rejected').map(j=>j.reason.message);
  const idleStarted=performance.now();while(concurrency.activeHandlers&&performance.now()-idleStarted<60000)await sleep(100);
  if(concurrency.activeHandlers){evidence.cleanupAbortedPendingHandlers=concurrency.activeHandlers;networkAbort.abort();await sleep(1000);}
  clearTimeout(deadline);networkAbort=new AbortController();
  const finalIdle=performance.now();while(concurrency.activeHandlers&&performance.now()-finalIdle<20000)await sleep(100);
  evidence.auditQuiescent=concurrency.activeHandlers===0;
  if(!evidence.auditQuiescent)throw Error('capacity-integrity-audit-not-quiescent');
  evidence.combinedOverlapMs=Math.min(...evidence.visitors.lifecycle.map(v=>v.finishedMs+visitorOffset),...evidence.creators.lifecycle.map(v=>v.finishedMs+creatorOffset))-Math.max(...evidence.visitors.lifecycle.map(v=>v.startedMs+visitorOffset),...evidence.creators.lifecycle.map(v=>v.startedMs+creatorOffset));
  const protectedEqual=JSON.stringify(await protectedSnapshot(accounts))===JSON.stringify(before);
  const saved=[];for(const [i,a] of accounts.entries()){
    const progress=await db.get(a.path+'/state/progress'),rows=await db.list(a.path+'/members/'+a.uid+'/leads',{limit:30});
    saved.push({creator:i,progressRevision:progress?.revision||0,progressOwnerCorrect:progress?.data.capacityOwner===a.uid,round:progress?.data.round,leads:rows.length,leadAttributionAndConsentCorrect:rows.every(row=>row.data.ownerUid===a.uid&&row.data.contactConsent&&!row.data.marketingConsent)});
  }
  const stats=(await db.get(first.path+'/state/analytics'))?.data||{views:0,submissions:0,leads:0};
  const events=await db.list(first.path+'/marketingEvents',{limit:150});
  const buildEqual=JSON.stringify(await buildDigest(dist))===JSON.stringify(evidence.build);
  const count=prefix=>evidence.responses.filter(row=>row.label.startsWith(prefix)&&row.status===row.expected).length;
  evidence.integrity={protectedRecordsEqual:protectedEqual,publicationLinksUnchanged:protectedEqual,buildUnchanged:buildEqual,uniqueEvents:events.length,analytics:{views:stats.views,submissions:stats.submissions,leads:stats.leads},creators:saved,foreignReadsDenied:count('foreign-workspace-'),foreignWritesDenied:count('foreign-write-'),clientRules:{ownReadsAllowed:count('rules-own-'),foreignReadsDenied:count('rules-foreign-'),foreignWritesDenied:count('rules-write-')}};
  const cohort=(value,total)=>value?.peakActive===total&&value.allActiveDurationMs>=119900&&!value.failures.length&&value.lifecycle.every(v=>v.complete);
  evidence.requirements={publicVisitors:cohort(evidence.visitors,100),authenticatedCreators:cohort(evidence.creators,10),cohortOverlap:evidence.combinedOverlapMs>=119900,simultaneousPublicRequests:concurrency.peakPublicReads>=100,leadRate:evidence.leadWindow?.unique===20&&evidence.leadWindow.durationMs<60000,duplicateHandling:evidence.leadWindow?.duplicateReplays===20&&evidence.leadWindow.conflictingReuseDenied===true&&saved[0].leads===20,dataIntegrity:protectedEqual&&buildEqual&&events.length===120&&stats.views===100&&stats.submissions===20&&stats.leads===20&&saved.every((row,i)=>row.progressRevision===5&&row.progressOwnerCorrect&&row.round===4&&row.leads===(i===0?20:0)&&row.leadAttributionAndConsentCorrect),isolation:count('foreign-workspace-')===10&&count('foreign-write-')===10&&count('rules-foreign-')===10&&count('rules-write-')===10,externalTraffic:evidence.blockedEgress.length===0};
  evidence.passed=Object.values(evidence.requirements).every(Boolean)&&evidence.jobFailures.length===0;
  if(!evidence.passed){evidence.failure='local-capacity-criteria-not-met';process.exitCode=1;}
}catch(error){evidence.failure=error.message;process.exitCode=1;}
finally{
  clearTimeout(deadline);
  if(transport){evidence.responses.push(...transport.rows.map(({body,...row})=>({...row,expected:200})));evidence.transport=transport.stats();transport.close();}
  const groups={};for(const row of evidence.responses){const key=row.label.split('-')[0];(groups[key]||=[]).push(row);}
  evidence.latency=Object.fromEntries(Object.entries(groups).map(([key,rows])=>{const sorted=rows.map(r=>r.durationMs).sort((a,b)=>a-b);return [key,{requests:rows.length,p50Ms:sorted[Math.ceil(sorted.length*.5)-1],p95Ms:sorted[Math.ceil(sorted.length*.95)-1],maxMs:sorted.at(-1),unexpected:rows.filter(r=>r.status!==r.expected).length}];}));
  evidence.errorRate=evidence.responses.filter(r=>r.status!==r.expected).length/Math.max(1,evidence.responses.length);evidence.operations=metrics;
  evidence.concurrency=concurrency;
  const slow=Object.entries(evidence.latency).filter(([key,row])=>['visitor','burst','creator','lead','duplicate','view'].includes(key)&&row.p95Ms>5000);
  if(slow.length){evidence.passed=false;evidence.failure||='local-capacity-p95-over-5-seconds';process.exitCode=1;}
  evidence.finishedAt=new Date().toISOString();
  await writeFile('docs/evidence/dx4-local-capacity.json',JSON.stringify(evidence,null,2)+'\n');
  networkAbort.abort();if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}globalThis.fetch=nativeFetch;
  console.log(JSON.stringify({passed:evidence.passed||false,failure:evidence.failure,errorRate:evidence.errorRate,visitors:evidence.visitors?.peakActive,creators:evidence.creators?.peakActive,leadWindow:evidence.leadWindow,latency:evidence.latency}));
}
