import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createMiddleware} from '../middleware.js';
import {createHandler} from '../api/public.js';
import {requestDestination,customRoutingScope,routingScope,customerRoute,customerCacheHeaders} from '../server/domain-hosts.js';
import {customDomainAction,customDomainId} from '../server/custom-domains.js';
import {provisionIndividual} from '../server/accounts.js';
import {saveMemberState,publishAsset} from '../server/member.js';
import {vercelScope} from '../server/vercel-integration.js';

const env={VERCEL_ENV:'preview',VERCEL_PROJECT_ID:routingScope.projectId,VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,
  TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,
  VERCEL_URL:'travelprox-fixture-roger-reeds-projects.vercel.app',TPX_CUSTOM_DOMAIN_AUTOMATION:'false'};
const saved={};before(()=>{for(const [k,v] of Object.entries(env)){saved[k]=process.env[k];process.env[k]=v;}});
after(()=>{for(const [k,v] of Object.entries(saved)){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
class Store{
  docs=new Map();queue=Promise.resolve();
  async get(path){return structuredClone(this.docs.get(path)||null);}
  async list(collection,{limit=25,after=''}={}){return [...this.docs.entries()].filter(([key])=>key.startsWith(collection+'/')&&key.split('/').length===collection.split('/').length+1).map(([key,data])=>({id:key.split('/').at(-1),data:structuredClone(data)})).filter(row=>!after||row.id>after).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,limit);}
  async runTransaction(fn){const previous=this.queue;let done;this.queue=new Promise(r=>done=r);await previous;const copy=structuredClone(this.docs);let writing=false;try{const result=await fn({get:async key=>{assert.equal(writing,false);return structuredClone(copy.get(key)||null);},set:(key,value,create)=>{writing=true;if(create)assert.equal(copy.has(key),false);copy.set(key,structuredClone(value));},delete:key=>{writing=true;copy.delete(key);}});this.docs=copy;return result;}finally{done();}}
}
const quiz={id:'quiz',type:'travel',brand:'Travel agency',title:'Choose a trip',intro:'Your preferences',questions:[{text:'What fits?',options:[{text:'Beach',result:0},{text:'City',result:1}]}],results:[{title:'Beach',description:'Relax'},{title:'City',description:'Explore'}],cta:'Ask your advisor'};
async function fixture(){
  const db=new Store(),tenants=[];
  for(const uid of ['alice','bob']){
    const {workspaceId}=await provisionIndividual(db,{uid,name:uid,email:uid+'@example.invalid'}),path='workspaces/'+workspaceId,hostname=uid+'.example.com';
    db.docs.set(path+'/entitlements/current',{status:'active',source:'complimentary',plan:'business',lifetime:true,validUntil:null});
    await saveMemberState(db,uid,{resource:'quizzes',data:[quiz],revision:0});await publishAsset(db,uid,{type:'quiz',quizId:'quiz',publish:true});
    await saveMemberState(db,uid,{resource:'website',data:{template:'travel-education',brandName:uid+' agency',primary:'#0f172a',accent:'#fbbf24',domain:'',whiteLabel:true,quiz:'quiz'},revision:0});await publishAsset(db,uid,{type:'site',publish:true});
    await customDomainAction(db,uid,{action:'domain',operation:'claim',hostname});
    const claimPath='customDomains/'+customDomainId(hostname),claim=db.docs.get(claimPath);
    // Synthetic trusted-provider outcome only; never writes to live Firestore.
    db.docs.set(claimPath,{...claim,status:'connected',ownershipVerifiedAt:Date.now(),provider:{...routingScope,schemaVersion:2,tlsReady:true,tlsExpiresAt:Date.now()+86400000,nextCheckAt:Date.now()+300000,verifiedAt:Date.now(),validUntil:Date.now()+600000}});
    db.docs.set(path+'/state/links',{data:[{id:'campaign',name:'Gold campaign',type:'quiz',quizId:'quiz'}]});
    tenants.push({uid,workspaceId,path,hostname,claimPath,siteId:workspaceId+'_site',quizId:workspaceId+'_quiz'});
  }
  return {db,a:tenants[0],b:tenants[1]};
}
function req(host,path='/',method='GET',extra={}){return new Request('https://'+host+path,{method,headers:{host,...extra}});}
async function api(db,host,{method='GET',query={},body,headers={}}={}){
  const result={headers:{}};const res={setHeader(k,v){result.headers[k.toLowerCase()]=v;},status(v){result.status=v;return this;},json(v){result.data=v;return this;}};
  await createHandler({connect:async()=>db})({method,url:'/api/public',headers:{host,...headers},query,body},res);return result;
}
const unavailable=r=>{assert.equal(r.status,404);assert.match(r.headers.get('cache-control'),/no-store/);};

test('routing scope matches verified integration scope and never enables domain automation',()=>{
  assert.deepEqual(routingScope,vercelScope);assert.ok(customRoutingScope(env));assert.equal(env.TPX_CUSTOM_DOMAIN_AUTOMATION,'false');
  for(const patch of [{VERCEL_ENV:'production'},{VERCEL_GIT_COMMIT_REF:'main'},{TPX_CUSTOM_DOMAIN_PROJECT_ID:'other'},{TPX_CUSTOM_DOMAIN_TEAM_ID:'other'},{TPX_CUSTOM_DOMAIN_GIT_BRANCH:'other'},{VERCEL_PROJECT_ID:'other'}])assert.equal(customRoutingScope({...env,...patch}),null);
});
test('Host authority ignores forwarded, original-host and tenant override headers',()=>{
  assert.deepEqual(requestDestination(req('alice.example.com','/', 'GET',{'x-forwarded-host':'preview.travelprox.com','forwarded':'host=preview.travelprox.com','x-tpx-host':'bob.example.com'}),env),{platform:false,hostname:'alice.example.com'});
  assert.equal(requestDestination(req('preview.travelprox.com','/','GET',{'x-forwarded-host':'alice.example.com'}),env).platform,true);
  assert.throws(()=>requestDestination({url:'https://preview.travelprox.com/',headers:{host:'alice.example.com'}},env));
  for(const host of ['',undefined,['alice.example.com','preview.travelprox.com'],'alice.example.com,preview.travelprox.com','alice.example.com:443','alice.example.com/','alice.example.com\n','127.0.0.1','other.vercel.app'])assert.throws(()=>requestDestination({headers:{host}},env));
});
test('platform and deployment URLs retain existing routing, without registry/database reads',async()=>{
  const router=createMiddleware({env,connect:()=>assert.fail('platform must bypass lookup')});
  for(const host of ['preview.travelprox.com','travelprox.com','www.travelprox.com',env.VERCEL_URL]){
    const response=await router(req(host,'/dashboard/account/'));assert.equal(response.headers.get('x-middleware-next'),'1');
  }
});
test('valid custom hosts rewrite to public shells, and responses are never shared-cacheable',async()=>{
  const {db,a,b}=await fixture(),router=createMiddleware({env,connect:async()=>db});
  for(const tenant of [a,b])for(const [path,target] of [['/','/domain-site/index.html'],['/p/','/domain-site/index.html'],['/q/?id='+tenant.quizId,'/domain-quiz/index.html'],['/go/?id='+tenant.quizId+'&linkId=campaign','/domain-link/index.html']]){
    const response=await router(req(tenant.hostname,path));assert.equal(response.status,200);const rewritten=new URL(response.headers.get('x-middleware-rewrite'));assert.equal(rewritten.hostname,tenant.hostname);assert.equal(rewritten.pathname,target);
    for(const [key,value] of Object.entries(customerCacheHeaders))assert.equal(response.headers.get(key),value);
  }
});
test('customer hosts cannot reach private pages, auth, billing, internal shells, platform scripts or encoded bypasses',async()=>{
  const {db,a}=await fixture(),router=createMiddleware({env,connect:()=>assert.fail('forbidden routes must reject before DB')});
  for(const path of ['/dashboard/','/dashboard/account/','/super-admin/','/auth/account/','/login/','/api/admin','/api/account','/api/billing','/api/member','/api/backend-health','/api/public/','/member/client.js','/domain-site/index.html','/dashboard/business/website/brand.css','/%64ashboard/','/domain-assets/%2e%2e/member/client.js','/domain-assets/visitor.js/extra'])unavailable(await router(req(a.hostname,path)));
  assert.equal(customerRoute('/api/public','DELETE'),null);assert.equal(customerRoute('/','POST'),null);
});
test('unknown, disconnected, pending, failed, unverified, stale or foreign-provider hosts fail closed',async()=>{
  const {db,a}=await fixture(),router=createMiddleware({env,connect:async()=>db}),saved=structuredClone(db.docs.get(a.claimPath));
  unavailable(await router(req('unknown.example.com')));
  for(const patch of [{status:'disconnected'},{status:'pending'},{status:'verification_required'},{status:'failed'},{ownershipVerifiedAt:null},{provider:{...saved.provider,validUntil:0}},{provider:{...saved.provider,projectId:'other'}},{provider:{...saved.provider,teamId:'other'}},{provider:{...saved.provider,gitBranch:'main'}}]){
    db.docs.set(a.claimPath,{...saved,...patch});unavailable(await router(req(a.hostname)));
  }
});
test('a domain cannot serve another workspace through claim, publication or pointer tampering',async()=>{
  for(const kind of ['workspace','owner','publication','pointer']){
    const {db,a,b}=await fixture();
    if(kind==='workspace')db.docs.get(a.claimPath).workspaceId=b.workspaceId;
    if(kind==='owner')db.docs.get(a.claimPath).ownerUid=b.uid;
    if(kind==='publication')db.docs.get(a.claimPath).publicationId=b.siteId;
    if(kind==='pointer')db.docs.get(a.path+'/domains/primary').claimId=customDomainId(b.hostname);
    unavailable(await createMiddleware({env,connect:async()=>db})(req(a.hostname)));
  }
});
test('membership, ownership and publication changes take effect on the next request without a cached tenant mapping',async()=>{
  for(const kind of ['economy','launch','expiry','revoked','suspended','unpublished']){
    const {db,a}=await fixture(),router=createMiddleware({env,connect:async()=>db});assert.equal((await router(req(a.hostname))).status,200);
    const grant=db.docs.get(a.path+'/entitlements/current');
    if(['economy','launch'].includes(kind))grant.plan=kind;
    if(kind==='expiry'){grant.lifetime=false;grant.validUntil='2000-01-01';}if(kind==='revoked')grant.status='revoked';
    if(kind==='suspended')db.docs.get(a.path+'/members/'+a.uid).active=false;if(kind==='unpublished')db.docs.delete('published/'+a.siteId);
    unavailable(await router(req(a.hostname)));
  }
});
test('custom API defaults to its own website; arbitrary site/quiz IDs cannot cross tenant boundaries',async()=>{
  const {db,a,b}=await fixture();
  const own=await api(db,a.hostname);assert.equal(own.status,200);assert.equal(own.data.data.brandName,'alice agency');assert.equal(own.data.publicationId,a.siteId);
  for(const id of [b.siteId,b.quizId]){const result=await api(db,a.hostname,{query:{id,workspaceId:b.workspaceId,hostname:b.hostname}});assert.equal(result.status,404);assert.equal(JSON.stringify(result.data).includes('bob'),false);}
  const platform=await api(db,'preview.travelprox.com',{query:{id:b.siteId}});assert.equal(platform.status,200);assert.equal(platform.data.data.brandName,'bob agency');
  const ownQuiz=await api(db,a.hostname,{query:{id:a.quizId}});assert.equal(ownQuiz.status,200);assert.equal(ownQuiz.data.type,'quiz');assert.equal(ownQuiz.data.data.whiteLabel,true);
  for(const key of ['cache-control','cdn-cache-control','vercel-cdn-cache-control'])assert.match(own.headers[key],/no-store/);
});
test('quiz leads and source attribution stay with the hostname owner, with existing event idempotency',async()=>{
  const {db,a,b}=await fixture(),body={action:'submit',id:a.quizId,eventId:'one-lead',source:'Gold campaign',answers:[0],name:'Prospect',email:'prospect@example.invalid',contactConsent:true,marketingConsent:false};
  assert.equal((await api(db,a.hostname,{method:'POST',body})).status,200);
  assert.equal((await api(db,a.hostname,{method:'POST',body})).status,200);
  const lead=db.docs.get(a.path+'/members/alice/leads/one-lead');assert.equal(lead.ownerUid,'alice');assert.equal(lead.source,'Gold campaign');assert.equal(db.docs.get(a.path+'/state/analytics').data.leads,1);
  const before=structuredClone([...db.docs]);for(const patch of [{name:''},{email:''},{contactConsent:false,name:'',email:''}]){const denied=await api(db,a.hostname,{method:'POST',body:{...body,...patch,eventId:'invalid-contact'}});assert.equal(denied.status,400);assert.deepEqual([...db.docs],before);}
  const result=await api(db,a.hostname,{method:'POST',body:{...body,id:b.quizId,eventId:'foreign'}});assert.equal(result.status,404);assert.deepEqual([...db.docs],before);
});
test('Smart Marketing Links preserve source and cannot pivot to another tenant',async()=>{
  const {db,a,b}=await fixture();
  const own=await api(db,a.hostname,{query:{id:a.quizId,linkId:'campaign'}});assert.equal(own.status,200);assert.equal(own.data.url,'/q/?id='+a.quizId+'&utm_source=Gold%20campaign');
  assert.equal((await api(db,a.hostname,{query:{id:b.quizId,linkId:'campaign'}})).status,404);
  db.docs.set('published/'+a.quizId,{...db.docs.get('published/'+a.quizId),workspaceId:b.workspaceId,ownerUid:b.uid});
  assert.equal((await api(db,a.hostname,{query:{id:a.siteId,linkId:'campaign'}})).status,404);
});
test('backend independently rechecks domains even when middleware is bypassed or state changes after page loading',async()=>{
  const {db,a}=await fixture();assert.equal((await api(db,a.hostname)).status,200);db.docs.get(a.claimPath).status='disconnected';
  assert.equal((await api(db,a.hostname)).status,404);assert.equal((await api(db,'unknown.example.com')).status,404);
});
test('routing leaves verified credentials, founder lifetime, billing and private data unchanged',async()=>{
  const {db,a}=await fixture();db.docs.set('platformIntegrations/vercelDomains',{status:'connected',installationId:'icfg_fixture'});db.docs.set('vercelIntegrationTokens/icfg_fixture',{encrypted:{data:'sealed'}});db.docs.set('platformAdmins/alice',{role:'super-admin',active:true});db.docs.set(a.path+'/billing/test',{status:'complete',customerId:'cus_fixture'});
  db.docs.get(a.path+'/entitlements/current').plan='first';
  const before=structuredClone([...db.docs]);const response=await api(db,a.hostname);assert.equal(response.status,200);assert.equal(JSON.stringify(response.data).includes('sealed'),false);assert.deepEqual([...db.docs],before);
});
test('two-host middleware and API requests keep brand, quiz and attribution targets distinct',async()=>{
  const {db,a,b}=await fixture(),router=createMiddleware({env,connect:async()=>db});
  const results=await Promise.all([a,b,a,b].map(async tenant=>{
    const response=await router(req(tenant.hostname,'/?utm_source=Campaign'));
    assert.equal(new URL(response.headers.get('x-middleware-rewrite')).hostname,tenant.hostname);
    const data=await api(db,tenant.hostname,{query:{id:''}});assert.equal(data.data.quizId,tenant.quizId);assert.equal(data.data.publicationId,tenant.siteId);return data.data.data.brandName;
  }));assert.deepEqual(results,['alice agency','bob agency','alice agency','bob agency']);
});
test('consolidated public blog preserves platform list/detail/cursor behavior and rejects customer hosts and writes',async()=>{
  const {db,a}=await fixture(),post={slug:'news',title:'TPX news',excerpt:'An update',author:'TPX',category:'Company',publishedAt:'2026-12-05',body:'Published article',privateField:'never-public'};
  db.docs.set('blogPublished/news',post);db.docs.set('blogDrafts/private-draft',{...post,title:'Private draft'});
  const listing=await api(db,'preview.travelprox.com',{query:{resource:'blog'}});assert.equal(listing.status,200);assert.equal(listing.data.posts.length,1);assert.equal('body' in listing.data.posts[0],false);
  const article=await api(db,'preview.travelprox.com',{query:{resource:'blog',slug:'news'}});assert.equal(article.status,200);assert.equal(article.data.post.body,post.body);assert.equal('privateField' in article.data.post,false);
  assert.equal((await api(db,'preview.travelprox.com',{query:{resource:'blog',after:'news'}})).data.posts.length,0);
  assert.equal((await api(db,'preview.travelprox.com',{query:{resource:'blog',slug:'private-draft'}})).status,404);
  assert.equal((await api(db,'preview.travelprox.com',{method:'POST',query:{resource:'blog'},body:{}})).status,405);
  assert.equal((await api(db,a.hostname,{query:{resource:'blog',slug:'news'}})).status,404);
});

test('public quiz branding honors live membership and published website preference',async()=>{
 const {db,a}=await fixture();const host='preview.travelprox.com',query={id:a.quizId};
 assert.equal((await api(db,host,{query})).data.data.whiteLabel,true);
 db.docs.get('published/'+a.siteId).data.whiteLabel=false;
 assert.equal((await api(db,host,{query})).data.data.whiteLabel,false);
 db.docs.get('published/'+a.siteId).data.whiteLabel=true;db.docs.get(a.path+'/entitlements/current').plan='economy';
 assert.equal((await api(db,host,{query})).data.data.whiteLabel,false);
});
