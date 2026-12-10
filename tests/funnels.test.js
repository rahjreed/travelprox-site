import {test} from 'node:test';
import assert from 'node:assert/strict';
import {integrationFixture,auditQuiz} from './integration-fixture.js';
import {funnelAction,readFunnels,migrateFunnels,funnelSlug,funnelPath,funnelPublicationForPath} from '../server/funnels.js';
import {readPublication,recordMarketing,resolveSmartLink} from '../server/public-marketing.js';
import {saveMemberState} from '../server/member.js';
import {randomUUID} from 'node:crypto';
import {createMiddleware} from '../middleware.js';
import {createHandler as publicHandler} from '../api/public.js';
import {createHandler as memberHandler} from '../api/member.js';
import {routingScope} from '../server/domain-hosts.js';
import {customDomainAction,customDomainId} from '../server/custom-domains.js';
import {subscriberDomainAction,readSubscriberDomain} from '../server/subscriber-domains.js';
import {listLeads,marketingAnalytics,saveMemberState as saveState} from '../server/member.js';
const action=(f,operation,args={})=>funnelAction(f.db,f.uid,{action:'funnel',operation,...args});
const op=()=>randomUUID();
async function fixture(plan='economy'){const f=await integrationFixture();f.db.docs.set(f.path+'/entitlements/current',{plan,status:'active',source:'complimentary',lifetime:true,validUntil:null});await migrateFunnels(f.db,f.uid);if(plan=='economy'){const current=await readFunnels(f.db,f.uid,'primary');await action(f,'save',{id:'primary',revision:current.selected.revision,data:{website:{...current.draft.website,whiteLabel:false},quiz:current.draft.quiz}});}return f;}
async function create(f,slug='greece'){const {id}=await action(f,'create',{name:slug,slug,sourceId:'primary',operationId:op()});return id;}
async function current(f,id){const value=await readFunnels(f.db,f.uid,id);return {value,revision:value.selected.revision};}
async function publish(f,id){const {revision}=await current(f,id);return action(f,'publish',{id,revision,operationId:op()});}
test('safe workspace paths reject reserved, encoded, traversal and infrastructure routes',()=>{
 assert.equal(funnelSlug('Greece'),'greece');assert.deepEqual(funnelPath('/greece/quiz'),{slug:'greece',quiz:true});
 for(const slug of ['api','dashboard','quiz','_vercel','coconut-escape','../greece','greece/africa','greece%2fquiz','greece?x=1','greece#x','greece--test','☀','a'.repeat(61)])assert.throws(()=>funnelSlug(slug));
 assert.equal(funnelPath('/api/billing'),null);assert.equal(funnelPath('/%67reece'),null);
});
test('migration preserves independent draft/public versions, legacy quizzes, links and leads; repeats do nothing',async()=>{
 const f=await integrationFixture(),oldQuizzes=await f.db.get(f.path+'/state/quizzes'),oldSite=await readPublication(f.db,f.siteId);
 const legacyEvent={action:'submit',id:f.quizId,eventId:op(),source:'Historic campaign',answers:[0,0],name:'Historic visitor',email:'historic@example.invalid',contactConsent:true,marketingConsent:false};await recordMarketing(f.db,legacyEvent);
 await saveMemberState(f.db,f.uid,{resource:'links',revision:0,data:[{id:'historic',name:'Historic campaign',type:'quiz',quizId:'audit-quiz'}]});
 const oldLead=await f.db.get(f.path+'/members/'+f.uid+'/leads/'+legacyEvent.eventId),oldLinks=await f.db.get(f.path+'/state/links');
 const draft=await f.db.get(f.path+'/state/website');await saveMemberState(f.db,f.uid,{resource:'website',revision:draft.revision,data:{...draft.data,brandName:'Unpublished edit'}});
 const before=f.db.docs.size,review=await action(f,'review');assert.equal(review.writes,0);assert.equal(f.db.docs.size,before);
 await migrateFunnels(f.db,f.uid);const library=await readFunnels(f.db,f.uid,'primary');assert.equal(library.published,1);assert.equal(library.draft.website.brandName,'Unpublished edit');
 assert.deepEqual(await f.db.get(f.path+'/members/'+f.uid+'/leads/'+legacyEvent.eventId),oldLead);assert.deepEqual(await f.db.get(f.path+'/state/links'),oldLinks);assert.match((await resolveSmartLink(f.db,f.quizId,'historic')).url,/utm_source=Historic%20campaign/);assert.match((await f.db.get(f.path+'/migrations/multiFunnelV1')).sourceHashes.websiteDraft,/^[a-f0-9]{64}$/);
 assert.equal((await readPublication(f.db,f.siteId)).data.brandName,oldSite.data.brandName);assert.deepEqual(await f.db.get(f.path+'/state/quizzes'),oldQuizzes);assert.equal((await readPublication(f.db,f.quizId)).type,'quiz');assert.equal((await readPublication(f.db,f.quizId)).data.whiteLabel,true);
 const snapshot=structuredClone([...f.db.docs]);assert.equal((await migrateFunnels(f.db,f.uid)).alreadyMigrated,true);assert.deepEqual([...f.db.docs],snapshot);
 await assert.rejects(saveMemberState(f.db,f.uid,{resource:'website',revision:2,data:draft.data}),/funnel-editor-required/);
});
test('root occupies one slot; drafts do not; competing final-slot publishes cannot exceed Economy capacity',async()=>{
 const f=await fixture(),a=await create(f),b=await create(f,'africa');assert.equal((await readFunnels(f.db,f.uid)).published,1);
 const results=await Promise.allSettled([publish(f,a),publish(f,b)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal((await readFunnels(f.db,f.uid)).published,2);
 assert.equal((await f.db.get(f.path+'/state/quizzes')).data.length,1);
});
test('atomic swap keeps data and snapshots, is idempotent and cannot swap a foreign or stale funnel',async()=>{
 const f=await fixture(),a=await create(f),b=await create(f,'africa');await publish(f,a);
 const input={id:b,outgoingId:a,revision:(await current(f,b)).revision,outgoingRevision:(await current(f,a)).revision,operationId:op()};
 const response=await action(f,'swap',input);assert.equal(response.swappedOut,a);assert.deepEqual(await action(f,'swap',input),response);
 const library=await readFunnels(f.db,f.uid);assert.equal(library.published,2);assert.equal(library.items.find(x=>x.id===a).status,'draft');
 const outgoing=library.items.find(x=>x.id===a);await assert.rejects(readPublication(f.db,outgoing.site),/publication-unavailable/);assert.ok(await f.db.get(f.path+'/funnels/'+a+'/content/draft'));assert.ok(await f.db.get(f.path+'/funnels/'+a+'/publications/current'));
 await assert.rejects(action(f,'swap',{...input,operationId:op()}),/save-conflict|invalid-funnel-swap/);
 await assert.rejects(action(f,'save',{id:'foreign',revision:0,data:{website:null,quiz:null}}),/funnel-not-found/);
});
test('unique claims, tombstones, publication snapshots and independent quizzes survive editing and renaming',async()=>{
 const f=await fixture('business'),a=await create(f);await publish(f,a);const {value,revision}=await current(f,a),website={...value.draft.website,brandName:'New Greece draft'},quiz={...auditQuiz(),title:'Independent Greece'};
 await action(f,'save',{id:a,revision,data:{website,quiz}});assert.notEqual((await readPublication(f.db,value.items.find(x=>x.id===a).site)).data.brandName,'New Greece draft');
 await action(f,'rename',{id:a,revision:revision+1,slug:'greek-islands'});await assert.rejects(create(f,'greece'),/funnel-path-unavailable/);
 const route={workspaceId:f.workspaceId,ownerUid:f.uid};const id=await f.db.runTransaction(tx=>funnelPublicationForPath(tx,route,'greek-islands'));assert.equal(id,value.items.find(x=>x.id===a).site);await assert.rejects(f.db.runTransaction(tx=>funnelPublicationForPath(tx,route,'greece')),/publication-unavailable/);
});
test('downgrade pauses excess publications without deleting content; Launch serves zero; founder roles remain intact',async()=>{
 const f=await fixture('business');f.db.docs.set('platformAdmins/'+f.uid,{active:true,role:'super-admin'});
 for(const slug of ['greece','africa','china'])await publish(f,await create(f,slug));
 f.db.docs.set(f.path+'/entitlements/current',{plan:'economy',status:'active',source:'complimentary',lifetime:true,validUntil:null});let library=await readFunnels(f.db,f.uid);assert.equal(library.published,2);assert.equal(library.items.filter(x=>x.paused).length,2);assert.equal(library.items.length,4);
 const paused=library.items.find(x=>x.paused);await assert.rejects(readPublication(f.db,paused.site),/publication-unavailable/);
 await action(f,'priority',{ids:['primary',paused.id],manifestRevision:library.manifestRevision});assert.equal((await readPublication(f.db,paused.site)).type,'site');
 f.db.docs.get(f.path+'/entitlements/current').plan='launch';assert.equal((await readFunnels(f.db,f.uid)).published,0);await assert.rejects(readPublication(f.db,f.siteId),/publication-unavailable/);assert.equal(f.db.docs.get('platformAdmins/'+f.uid).role,'super-admin');assert.equal(f.db.docs.get(f.path+'/entitlements/current').lifetime,true);
});
test('funnel scoring and attribution use published snapshot; stale publication cannot silently score changed questions',async()=>{
 const f=await fixture(),id=await create(f);await publish(f,id);let library=await readFunnels(f.db,f.uid,id);const item=library.items.find(x=>x.id===id),q=await readPublication(f.db,item.quiz);
 assert.equal(q.data.questions.length,2);assert.equal(q.data.results,undefined);
 const input={action:'submit',id:item.quiz,eventId:op(),publicationRevision:q.publicationRevision,source:'Greece campaign',answers:[0,0],name:'Test visitor',email:'test@example.invalid',contactConsent:true,marketingConsent:false};
 const result=await recordMarketing(f.db,input);assert.deepEqual(await recordMarketing(f.db,input),result);
 const lead=await f.db.get(f.path+'/members/'+f.uid+'/leads/'+input.eventId);assert.equal(lead.funnelId,id);assert.equal(lead.entryPath,'/greece');assert.equal(lead.marketingConsent,false);
 await publish(f,id);await assert.rejects(recordMarketing(f.db,{...input,eventId:op()}),/funnel-publication-changed/);
});
for(const [plan,limit]of [['economy',2],['business',5],['first',10]])test(plan+' publication capacity includes root and is independent of standalone quiz allowance',async()=>{
 const f=await fixture(plan);for(let i=1;i<limit;i++)await publish(f,await create(f,'destination-'+i));const extra=await create(f,'excess-draft');await assert.rejects(publish(f,extra),/funnel-publishing-limit/);const library=await readFunnels(f.db,f.uid);assert.equal(library.published,limit);assert.equal(library.items.length,limit+1);assert.equal((await f.db.get(f.path+'/state/quizzes')).data.length,1);
});
test('competing slug claims and create retries preserve uniqueness and draft storage count',async()=>{
 const f=await fixture();const results=await Promise.allSettled([create(f),create(f)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const input={name:'Africa',slug:'africa',operationId:op()},first=await action(f,'create',input);assert.deepEqual(await action(f,'create',input),first);assert.equal((await readFunnels(f.db,f.uid)).items.length,3);
 await assert.rejects(action(f,'create',{...input,name:'Different'}),/operation-conflict/);
});
test('incomplete or stale swap is rejected without unpublishing the outgoing funnel',async()=>{
 const f=await fixture(),live=await create(f);await publish(f,live);const {id}=await action(f,'create',{name:'Empty',slug:'empty',operationId:op()});
 const before=structuredClone([...f.db.docs]);await assert.rejects(action(f,'swap',{id,outgoingId:live,revision:0,outgoingRevision:(await current(f,live)).revision,operationId:op()}),/funnel-not-ready/);assert.deepEqual([...f.db.docs],before);
 await assert.rejects(action(f,'save',{id:live,revision:999,data:{website:null,quiz:null}}),/save-conflict/);
});
test('25 saved funnel storage guard rejects new drafts without deleting retained content',async()=>{
 const f=await fixture();for(let i=1;i<25;i++)await create(f,'draft-'+i);await assert.rejects(create(f,'overflow'),/funnel-draft-limit/);assert.equal((await readFunnels(f.db,f.uid)).items.length,25);
});
test('tenant-bound reporting and marketing links use immutable funnel attribution',async()=>{
 const f=await fixture(),id=await create(f);await publish(f,id);const lib=await readFunnels(f.db,f.uid),item=lib.items.find(x=>x.id===id),q=await readPublication(f.db,item.quiz);
 await recordMarketing(f.db,{action:'submit',id:item.quiz,publicationRevision:q.publicationRevision,eventId:op(),source:'Campaign',answers:[0,0],name:'Visitor',email:'visitor@example.invalid',contactConsent:true,marketingConsent:false});
 assert.equal((await listLeads(f.db,f.uid,'',id)).leads.length,1);assert.equal((await marketingAnalytics(f.db,f.uid,id)).leads,1);assert.equal((await marketingAnalytics(f.db,f.uid,'primary')).leads,0);await assert.rejects(listLeads(f.db,f.other.uid,'',id),/funnel-not-found/);
 await assert.rejects(saveState(f.db,f.uid,{resource:'links',revision:0,data:[{id:'foreign',name:'Foreign',type:'funnel',publicationId:f.other.siteId}]}),/workspace-access-denied/);
});
test('migrated funnel API requires exact mutation origin and rejects caller-controlled owners and workspaces',async()=>{
 const f=await fixture(),old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';try{const handler=memberHandler({identity:async()=>({uid:f.uid}),connect:async()=>f.db});async function invoke(body,origin='https://preview.travelprox.com'){const result={};await handler({method:'POST',headers:{origin},body},{setHeader(){},status(code){result.status=code;return this;},json(data){result.data=data;}});return result;}
 assert.equal((await invoke({action:'funnel',operation:'create',name:'Greece',slug:'greece',operationId:op()},'https://evil.example')).status,403);assert.equal((await invoke({action:'funnel',operation:'create',name:'Greece',slug:'greece',operationId:op(),ownerUid:f.other.uid})).status,400);
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;}
});
test('personalized and customer-owned hosts resolve identical independent paths; root unpublish does not disable other funnels',async()=>{
 const f=await fixture('business'),id=await create(f);await publish(f,id);const lib=await readFunnels(f.db,f.uid),item=lib.items.find(x=>x.id===id);
 const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_AUTOMATION:'false'},prior={};for(const[k,v]of Object.entries(env)){prior[k]=process.env[k];process.env[k]=v;}
 try{
  await subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'claim',label:'funnel-test'});await customDomainAction(f.db,f.uid,{action:'domain',operation:'claim',hostname:'funnel-test.example.com'});
  const hosts=['funnel-test.travelprox.com','funnel-test.example.com'];for(const host of hosts){const path='customDomains/'+customDomainId(host),claim=await f.db.get(path);f.db.docs.set(path,{...claim,status:'connected',ownershipVerifiedAt:Date.now(),provider:{...routingScope,schemaVersion:2,tlsReady:true,tlsExpiresAt:Date.now()+86400000,validUntil:Date.now()+600000,nextCheckAt:Date.now()+300000}});}
  const middleware=createMiddleware({connect:async()=>f.db,env,refresh:async()=>true});
  for(const host of hosts){for(const path of ['/greece','/greece/quiz']){const response=await middleware(new Request('https://'+host+path,{headers:{host}}));assert.equal(response.status,200);assert.ok(response.headers.get('x-middleware-rewrite'));assert.match(response.headers.get('cache-control'),/no-store/);}for(const path of ['/unknown','/api/member','/dashboard/','/greece?id='+f.other.siteId])assert.equal((await middleware(new Request('https://'+host+path,{headers:{host}}))).status,404);
   const result={};await publicHandler({connect:async()=>f.db})({method:'GET',url:'/api/public',headers:{host},query:{slug:'greece'}},{setHeader(){},status(code){result.status=code;return this;},json(data){result.data=data;}});assert.equal(result.status,200);assert.equal(result.data.publicationId,item.site);
  }
  await action(f,'unpublish',{id:'primary',revision:(await current(f,'primary')).revision,operationId:op()});assert.equal((await readSubscriberDomain(f.db,f.uid)).domain.effectiveConnected,true);
  for(const host of hosts){assert.equal((await middleware(new Request('https://'+host+'/',{headers:{host}}))).status,404);assert.equal((await middleware(new Request('https://'+host+'/greece',{headers:{host}}))).status,200);}
 }finally{for(const[k,v]of Object.entries(prior)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});

test('Launch API denies publication and reporting after downgrade while retaining the workspace',async t=>{
 const f=await fixture('business'),id=await create(f);await publish(f,id);
 const library=await readFunnels(f.db,f.uid,id),item=library.items.find(row=>row.id===id);
 const quiz=await readPublication(f.db,item.quiz),eventId=op();
 await recordMarketing(f.db,{action:'submit',id:item.quiz,eventId,publicationRevision:quiz.publicationRevision,source:'Retained campaign',answers:[0,1],name:'Visitor',email:'visitor@example.invalid',contactConsent:true,marketingConsent:false});
 await subscriberDomainAction(f.db,f.uid,{action:'subdomain',operation:'claim',label:'launch-retained'});
 const before=structuredClone([...f.db.docs].filter(([key])=>key!==f.path+'/entitlements/current'));
 f.db.docs.get(f.path+'/entitlements/current').plan='launch';
 const oldEnv=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';t.after(()=>{if(oldEnv===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=oldEnv;});
 const handler=memberHandler({identity:async()=>({uid:f.uid}),connect:async()=>f.db});
 async function call(method,query,body){
  let status,result;
  await handler({method,query,body,headers:{origin:'https://preview.travelprox.com'}},{setHeader(){},status(code){status=code;return this;},json(data){result=data;}});
  return {status,result};
 }
 for(const body of [
  {action:'publish',type:'site',publish:true},
  {action:'publish',type:'quiz',quizId:'audit-quiz',publish:true},
  {action:'funnel',operation:'publish',id,revision:library.selected.revision,operationId:op()},
  {action:'funnel',operation:'create',name:'Extra',slug:'extra',operationId:op()},
  {action:'funnel',operation:'swap',id,outgoingId:'primary',revision:library.selected.revision,outgoingRevision:0,operationId:op()},
  {action:'funnel',operation:'priority',ids:[id],manifestRevision:library.manifestRevision},
  {action:'funnel',operation:'save',id,revision:library.selected.revision,data:{website:library.draft.website,quiz:library.draft.quiz}},
  {action:'funnel',operation:'rename',id,revision:library.selected.revision,slug:'retained-renamed'},
  {action:'funnel',operation:'unpublish',id,revision:library.selected.revision,operationId:op()},
  {action:'funnel',operation:'migrate'}
 ])assert.deepEqual(await call('POST',{},body),{status:403,result:{error:'membership-required'}});
 for(const query of ['leads','analytics','responses'])assert.equal((await call('GET',{action:query})).status,403);
 const retained=await call('GET',{action:'funnels',id});
 assert.equal(retained.status,200);assert.equal(retained.result.limit,0);assert.equal(retained.result.published,0);
 assert.deepEqual(retained.result.draft,library.draft);
 assert.equal((await readSubscriberDomain(f.db,f.uid)).domain.hostname,'launch-retained.travelprox.com');
 await assert.rejects(readPublication(f.db,item.site),/publication-unavailable/);
 assert.deepEqual([...f.db.docs].filter(([key])=>key!==f.path+'/entitlements/current'),before);
});

test('legacy website link in Domains pauses at Launch and comes back on Economy with the same publication',async()=>{
 const f=await integrationFixture();
 assert.equal((await readSubscriberDomain(f.db,f.uid)).publishedUrl,'/p/?id='+f.siteId);
 f.db.docs.get(f.path+'/entitlements/current').plan='launch';
 assert.equal((await readSubscriberDomain(f.db,f.uid)).publishedUrl,null);
 assert.ok(await f.db.get('published/'+f.siteId));
 f.db.docs.get(f.path+'/entitlements/current').plan='economy';
 assert.equal((await readSubscriberDomain(f.db,f.uid)).publishedUrl,'/p/?id='+f.siteId);
});

test('Launch can privately read a legacy saved website without migrating or changing it',async()=>{
 const f=await integrationFixture();f.db.docs.get(f.path+'/entitlements/current').plan='launch';
 const before=structuredClone([...f.db.docs]);const library=await readFunnels(f.db,f.uid);
 assert.equal(library.migrationRequired,true);assert.equal(library.legacyPreviewAvailable,true);
 const {readMemberState}=await import('../server/member.js');const state=await readMemberState(f.db,f.uid);
 assert.equal(state.website.data.brandName,'Isolated Audit Agency');assert.equal(state.quizzes.data.length,1);
 await assert.rejects(migrateFunnels(f.db,f.uid),/membership-required/);
 await assert.rejects(saveMemberState(f.db,f.uid,{resource:'website',revision:state.website.revision,data:state.website.data}),/membership-required/);
 assert.deepEqual([...f.db.docs],before);
});
