import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT,jwtVerify} from 'jose';
import {provisionIndividual,accountSummary,effectiveEntitlements} from '../server/accounts.js';
import {provisionOrganization,assignSeat,organizationSummary} from '../server/organizations.js';
import {privateLead} from '../server/leads.js';
import {createIdentityVerifier} from '../server/identity.js';
import {Firestore,encode,decode} from '../server/firestore.js';
import {createHandler as accountHandler} from '../api/account.js';
import {createHandler as workspaceHandler} from '../api/workspace.js';
import health from '../api/backend-health.js';
import {adminSession,adminDirectory,manageGrant,inspectGrant} from '../server/admin.js';
import {saveDraft,publishDraft,readDraft,readBlog} from '../server/blog.js';
import {createHandler as adminHandler} from '../api/admin.js';
import {readMemberState,saveMemberState,publishAsset,listLeads,updateLead} from '../server/member.js';
import {readPublication,recordMarketing,resolveSmartLink} from '../server/public-marketing.js';
import {encryptKit,decryptKit,startKit,kitStatus} from '../server/kit.js';
import {organizationTools} from '../server/organizations.js';

class MemoryStore {
  docs = new Map();
  queue = Promise.resolve();
  async get(path) { return structuredClone(this.docs.get(path) || null); }
  async list(collection,{limit=25,after=''}={}) {
    return [...this.docs].filter(([path])=>path.startsWith(collection+'/')&&path.split('/').length===collection.split('/').length+1&&path.split('/').at(-1)>after).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([path,data])=>({id:path.split('/').at(-1),data:structuredClone(data)}));
  }
  async runTransaction(action) {
    const previous = this.queue;
    let release;
    this.queue = new Promise(resolve => { release = resolve; });
    await previous;
    const snapshot = structuredClone(this.docs);
    let writing = false;
    try {
      const result = await action({
        get: async path => { assert.equal(writing,false,'all reads before writes'); return structuredClone(snapshot.get(path) || null); },
        list: async (collection,options) => {assert.equal(writing,false);return this.list(collection,options);},
        set: (path,value,create) => { writing = true; if (create) assert.equal(snapshot.has(path),false); snapshot.set(path,structuredClone(value)); },
        delete: path => { writing = true; snapshot.delete(path); }
      });
      this.docs = snapshot;
      return result;
    } finally { release(); }
  }
}
const alice = {uid:'alice',email:'alice@example.invalid',name:'Alice'};
const bob = {uid:'bob',email:'bob@example.invalid',name:'Bob'};
const eve = {uid:'eve',email:'eve@example.invalid',name:'Eve'};
const future = () => new Date(Date.now()+3600000).toISOString();
async function fixture() {
  const db = new MemoryStore();
  const a = await provisionIndividual(db,alice), b = await provisionIndividual(db,bob);
  await provisionIndividual(db,eve);
  return {db,a:a.workspaceId,b:b.workspaceId};
}
function grant(db,id,overrides={}) {
  db.docs.set('workspaces/' + id + '/entitlements/current',{status:'active',source:'subscription',plan:'economy',validUntil:future(),...overrides});
}
async function orgFixture() {
  const f = await fixture();
  const {organizationId:id} = await provisionOrganization(f.db,alice,{name:'Agency',seats:50});
  const org = f.db.docs.get('organizations/' + id);
  org.subscription = {status:'active',plan:'economy',seatCapacity:50,validUntil:future()};
  return {...f,id};
}
const denied = fn => assert.rejects(fn,error => error.status === 403);

test('concurrent provisioning creates exactly one complete account',async () => {
  const db = new MemoryStore();
  const results = await Promise.all(Array.from({length:12},()=>provisionIndividual(db,alice)));
  assert.equal(results.filter(r=>r.created).length,1);
  assert.equal(new Set(results.map(r=>r.workspaceId)).size,1);
  assert.equal(db.docs.size,4);
  assert.equal((await accountSummary(db,alice.uid)).entitlements.active,false);
});
test('repeat signup preserves a paid grant and inactive membership',async () => {
  const {db,a} = await fixture(); grant(db,a);
  db.docs.get('workspaces/' + a + '/members/alice').active = false;
  assert.equal((await provisionIndividual(db,alice)).created,false);
  assert.equal(db.docs.get('workspaces/' + a + '/entitlements/current').status,'active');
  await denied(()=>accountSummary(db,'alice'));
});
test('partial accounts fail closed without granting or replacing data',async () => {
  const {db,a} = await fixture(); db.docs.delete('workspaces/' + a + '/members/alice');
  const before = structuredClone(db.docs);
  await assert.rejects(()=>provisionIndividual(db,alice),e=>e.status===409);
  assert.deepEqual(db.docs,before);
});
test('cross-tenant members and forged workspace paths are rejected',async () => {
  const {db,a} = await fixture(); grant(db,a);
  await denied(()=>db.runTransaction(tx=>effectiveEntitlements(tx,'bob',a)));
  await assert.rejects(()=>db.runTransaction(tx=>effectiveEntitlements(tx,'alice','../users/bob')),e=>e.status===400);
  db.docs.set('workspaces/' + a + '/members/bob',{active:true,role:'admin'});
  await denied(()=>db.runTransaction(tx=>effectiveEntitlements(tx,'bob',a)));
});
for (const [name,overrides] of Object.entries({expired:{validUntil:'2000-01-01'},invalidDate:{validUntil:'bad'},pending:{status:'pending'},unknownSource:{source:'client'},unknownPlan:{plan:'jet'}})) {
  test('invalid entitlement denies access: ' + name,async () => {
    const {db,a} = await fixture(); grant(db,a,overrides);
    assert.equal((await accountSummary(db,'alice')).entitlements.active,false);
    await denied(()=>privateLead(db,'alice',{workspaceId:a,name:'Lead',email:'lead@example.invalid'},true));
  });
}
test('authorized lead write and read, tenant denial, and expired access',async () => {
  const {db,a,b} = await fixture(); grant(db,a); grant(db,b);
  const lead = await privateLead(db,'alice',{workspaceId:a,name:'Lead',email:'lead@example.invalid'},true);
  assert.equal((await privateLead(db,'alice',{workspaceId:a,id:lead.id})).email,'lead@example.invalid');
  await denied(()=>privateLead(db,'bob',{workspaceId:a,id:lead.id}));
  await assert.rejects(()=>privateLead(db,'bob',{workspaceId:b,id:lead.id}),e=>e.status===404);
  grant(db,a,{validUntil:'2000-01-01'});
  await denied(()=>privateLead(db,'alice',{workspaceId:a,id:lead.id}));
});
test('Launch has no paid lead dashboard or funnels',async () => {
  const {db,a} = await fixture(); grant(db,a,{plan:'launch'});
  await denied(()=>privateLead(db,'alice',{workspaceId:a,name:'Lead',email:'lead@example.invalid'},true));
});
test('Private Jet provisioning is idempotent and starts without paid seats',async () => {
  const {db} = await fixture();
  const first = await provisionOrganization(db,alice,{name:'Agency',seats:100});
  assert.equal((await provisionOrganization(db,alice,{name:'Agency',seats:100})).created,false);
  const org = db.docs.get('organizations/' + first.organizationId);
  assert.equal(org.monthlyCents,100000); assert.equal(org.subscription.seatCapacity,0);
  assert.equal(org.subscription.plan,'economy');
  await denied(()=>assignSeat(db,'alice',{organizationId:first.organizationId,seatId:'1',uid:'bob'}));
  await denied(()=>organizationSummary(db,'eve',first.organizationId));
});
test('reassigning an organization seat immediately revokes the previous recipient',async () => {
  const {db,a,b,id} = await orgFixture();
  await assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'alice'});
  assert.equal((await accountSummary(db,'alice')).entitlements.active,true);
  await assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'bob'});
  assert.equal((await accountSummary(db,'alice')).entitlements.active,false);
  assert.equal((await accountSummary(db,'bob')).entitlements.active,true);
  assert.equal(db.docs.get('organizations/' + id).assignedSeats,1);
  assert.equal((await assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'bob'})).changed,false);
  await denied(()=>privateLead(db,'alice',{workspaceId:b,id:'anything'}));
  await denied(()=>privateLead(db,'bob',{workspaceId:a,id:'anything'}));
});
test('seat assignment rejects non-admins, over-capacity seats, and duplicate recipients',async () => {
  const {db,id} = await orgFixture();
  await denied(()=>assignSeat(db,'eve',{organizationId:id,seatId:'1',uid:'eve'}));
  await denied(()=>assignSeat(db,'alice',{organizationId:id,seatId:'51',uid:'bob'}));
  await assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'bob'});
  await assert.rejects(()=>assignSeat(db,'alice',{organizationId:id,seatId:'2',uid:'bob'}),e=>e.status===409);
  assert.equal(db.docs.get('organizations/' + id).assignedSeats,1);
});
test('organization expiry, inactive membership, and seat removal revoke access',async () => {
  for (const change of ['expiry','membership','seat']) {
    const {db,id} = await orgFixture();
    await assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'bob'});
    if (change === 'expiry') db.docs.get('organizations/' + id).subscription.validUntil = '2000-01-01';
    if (change === 'membership') db.docs.get('organizations/' + id + '/members/bob').active = false;
    if (change === 'seat') db.docs.get('organizations/' + id + '/seats/1').active = false;
    assert.equal((await accountSummary(db,'bob')).entitlements.active,false);
  }
});
test('seat reassignment cannot overwrite an existing personal subscription',async () => {
  const {db,b,id} = await orgFixture(); grant(db,b);
  await assert.rejects(()=>assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'bob'}),e=>e.status===409);
  assert.equal(db.docs.get('organizations/' + id).assignedSeats,0);
});
test('Private Jet seats cannot grant features above the included Economy plan',async () => {
  const {db,id} = await orgFixture();
  db.docs.get('organizations/' + id).subscription.plan = 'first';
  await denied(()=>assignSeat(db,'alice',{organizationId:id,seatId:'1',uid:'bob'}));
});

const pair = await generateKeyPair('RS256');
const issuer = 'https://securetoken.google.com/travel-pro-x-dev';
const now = () => Math.floor(Date.now()/1000);
async function token(overrides={}) {
  return new SignJWT({sub:'alice',iat:now(),exp:now()+3600,auth_time:now()-1,aud:'travel-pro-x-dev',iss:issuer,email_verified:true,firebase:{sign_in_provider:'password'},...overrides}).setProtectedHeader({alg:'RS256'}).sign(pair.privateKey);
}
function verifier(user={localId:'alice',email:'alice@example.invalid',emailVerified:true,validSince:'0'}) {
  return createIdentityVerifier({verify:jwt=>jwtVerify(jwt,pair.publicKey,{issuer,audience:'travel-pro-x-dev',algorithms:['RS256'],requiredClaims:['exp','iat','auth_time','sub']}),request:async()=>Response.json({users:[user]})});
}
test('verified signed Firebase identity is accepted',async () => {
  assert.equal((await verifier()({headers:{authorization:'Bearer ' + await token()}})).uid,'alice');
});
for (const [name,claims] of Object.entries({expired:{exp:now()-10},wrongProject:{aud:'another-project'},wrongIssuer:{iss:'https://attacker.invalid'},unverified:{email_verified:false},anonymous:{firebase:{sign_in_provider:'anonymous'}},futureLogin:{auth_time:now()+100},pathUid:{sub:'../other'}})) {
  test('identity rejects ' + name,async () => {
    await assert.rejects(()=>verifier()({headers:{authorization:'Bearer '}}));
    await assert.rejects(async()=>verifier()({headers:{authorization:'Bearer ' + await token(claims)}}),e=>[401,403].includes(e.status));
  });
}
test('forged signatures, disabled and revoked accounts are rejected',async () => {
  const signed = await token();
  const parts = signed.split('.'); parts[2] = 'x'.repeat(parts[2].length);
  await assert.rejects(()=>verifier()({headers:{authorization:'Bearer '+parts.join('.')}}),e=>e.status===401);
  for (const overrides of [{disabled:true},{validSince:String(now()+1)},{emailVerified:false}]) {
    await assert.rejects(()=>verifier({localId:'alice',emailVerified:true,...overrides})({headers:{authorization:'Bearer '+signed}}),e=>[401,403].includes(e.status));
  }
});
function response() {
  return {headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(value){this.value=value;return this;},end(){return this;}};
}
test('API rejects caller-selected UID, role, plan and grants before database access',async () => {
  process.env.VERCEL_ENV = 'preview';
  for (const input of [{uid:'bob'},{role:'admin'},{plan:'first'},{entitlements:{active:true}}]) {
    let connected = false;
    const handler = accountHandler({identity:async()=>alice,connect:async()=>{connected=true;}}),res=response();
    await handler({method:'POST',headers:{},body:input},res);
    assert.equal(res.code,400); assert.equal(connected,false);
  }
});
test('API provision/read flow returns server-derived entitlements',async () => {
  const db = new MemoryStore(); process.env.VERCEL_ENV='preview';
  const handler = accountHandler({identity:async()=>alice,connect:async()=>db});
  const created=response(); await handler({method:'POST',headers:{},body:{}},created);
  assert.equal(created.code,200); assert.equal(created.value.created,true);
  const summary=response(); await handler({method:'GET',headers:{}},summary);
  assert.equal(summary.value.entitlements.active,false); assert.equal(summary.headers['Cache-Control'],'no-store');
  const isolated=response(); await workspaceHandler({identity:async()=>bob,connect:async()=>db})({method:'GET',headers:{},query:{id:created.value.workspaceId}},isolated);
  assert.equal(isolated.code,403);
});
test('production guards hide API and diagnostic routes',async () => {
  process.env.VERCEL_ENV='production';
  const res=response(); await accountHandler({identity:async()=>{throw new Error('must-not-authenticate');}})({method:'GET'},res); assert.equal(res.code,404);
  const diagnostic=response(); await health({method:'GET'},diagnostic); assert.equal(diagnostic.code,404);
  process.env.VERCEL_ENV='preview';
});
test('Firestore encoding preserves supported nested values',()=> {
  const doc={empty:{},list:[],n:42,flag:false,nil:null,nested:{list:['a',1,true]}};
  assert.deepEqual(decode(encode(doc)),doc);
});
test('Firestore transaction retries ABORTED and never commits partial writes',async () => {
  const calls=[]; let commits=0;
  const db=new Firestore('short-lived-token',async(url,options)=> {
    calls.push({url,body:options.body&&JSON.parse(options.body)});
    if(url.endsWith(':beginTransaction'))return Response.json({transaction:'transaction-'+commits});
    if(url.endsWith(':commit'))return ++commits===1?Response.json({error:{}},{status:409}):Response.json({});
    if(url.endsWith(':rollback'))return Response.json({});
    return Response.json({fields:encode({value:1}).mapValue.fields});
  });
  let callbacks=0;
  await db.runTransaction(async tx=>{callbacks++; const doc=await tx.get('test/doc'); tx.set('test/doc',{value:doc.value+1});});
  assert.equal(callbacks,2); assert.equal(commits,2);
  assert.ok(calls.some(c=>c.url.endsWith(':rollback')));
});

const article = {slug:'a-travel-marketing-checkup',title:'A practical travel marketing checkup',excerpt:'A few useful questions to guide your next marketing decision.',body:'Start with the person you want to help.\n\n## Make the next step clear\n\nChoose a useful next action.',author:'Travel Pro X',category:'Marketing',revision:0};
function superAdmin(db,uid='alice'){db.docs.set('platformAdmins/'+uid,{active:true,role:'super-admin'});}
test('ordinary users and organization owners cannot become platform administrators',async()=>{
  const {db,id}=await orgFixture();
  assert.ok(db.docs.has('organizations/'+id+'/members/alice'));
  await denied(()=>adminSession(db,alice));
  await denied(()=>adminDirectory(db,'alice','users'));
  await denied(()=>saveDraft(db,'alice',article));
  assert.equal([...db.docs.keys()].some(path=>path.startsWith('blog')),false);
  db.docs.set('platformAdmins/alice',{active:true,role:'admin'});
  await denied(()=>adminSession(db,alice));
});
test('role revocation takes effect on the next admin read or mutation',async()=>{
  const {db}=await fixture();superAdmin(db);
  assert.equal((await adminSession(db,alice)).role,'super-admin');
  db.docs.get('platformAdmins/alice').active=false;
  await denied(()=>adminDirectory(db,'alice','users'));
  await denied(()=>saveDraft(db,'alice',article));
});
test('private drafts cannot be read through the public blog',async()=>{
  const {db}=await fixture();superAdmin(db);
  const {post}=await saveDraft(db,'alice',article);
  assert.equal(post.revision,1);assert.equal(post.isPublic,false);
  assert.equal((await readBlog(db)).posts.length,0);
  await assert.rejects(()=>readBlog(db,article.slug),e=>e.status===404);
  await denied(()=>readDraft(db,'bob',article.slug));
});
test('publishing uses an explicit snapshot; edits stay private until republished',async()=>{
  const {db}=await fixture();superAdmin(db);
  let {post}=await saveDraft(db,'alice',article);
  ({post}=await publishDraft(db,'alice',{slug:post.slug,revision:post.revision,publish:true}));
  assert.equal((await readBlog(db,post.slug)).post.title,article.title);
  const visible=await readBlog(db,post.slug);assert.equal('revision' in visible.post,false);assert.equal('isPublic' in visible.post,false);
  ({post}=await saveDraft(db,'alice',{...article,title:'An edited title',revision:post.revision}));
  assert.equal(post.isPublic,true);assert.equal((await readBlog(db,post.slug)).post.title,article.title);
  ({post}=await publishDraft(db,'alice',{slug:post.slug,revision:post.revision,publish:true}));
  assert.equal((await readBlog(db,post.slug)).post.title,'An edited title');
  await publishDraft(db,'alice',{slug:post.slug,revision:post.revision,publish:false});
  await assert.rejects(()=>readBlog(db,post.slug),e=>e.status===404);
  assert.ok((await readDraft(db,'alice',post.slug)).post);
  assert.equal([...db.docs.keys()].filter(path=>path.startsWith('platformAudit/')).length,5);
});
test('stale editor revisions fail without overwriting content or adding audit events',async()=>{
  const {db}=await fixture();superAdmin(db);await saveDraft(db,'alice',article);
  const before=structuredClone(db.docs);
  await assert.rejects(()=>saveDraft(db,'alice',article),e=>e.status===409);
  await assert.rejects(()=>publishDraft(db,'alice',{slug:article.slug,revision:0,publish:true}),e=>e.status===409);
  assert.deepEqual(db.docs,before);
});
test('blog input rejects path traversal, oversized content and malformed cursors',async()=>{
  const {db}=await fixture();superAdmin(db);
  for(const input of [{...article,slug:'../users'},{...article,body:'a'.repeat(16001)},{...article,revision:-1}])await assert.rejects(()=>saveDraft(db,'alice',input),e=>e.status===400);
  await assert.rejects(()=>readBlog(db,null,'../users'),e=>e.status===400);
});
test('admin directory is limited, paginated and does not expose leads',async()=>{
  const {db}=await fixture();superAdmin(db);
  for(let i=0;i<30;i++)db.docs.set('users/test-'+String(i).padStart(2,'0'),{uid:'test-'+i});
  const first=await adminDirectory(db,'alice','users');assert.equal(first.entries.length,25);assert.ok(first.next);
  const second=await adminDirectory(db,'alice','users',first.next);assert.equal(second.entries.length,8);
  assert.equal(new Set([...first.entries,...second.entries].map(row=>row.id)).size,33);
  await assert.rejects(()=>adminDirectory(db,'alice','leads'),e=>e.status===400);
});
test('manual membership grants activate, expire and revoke with audit records',async()=>{
  const {db,b}=await fixture();superAdmin(db);
  await denied(()=>manageGrant(db,'bob',{workspaceId:b,operation:'grant',reason:'Partner membership',plan:'economy',source:'affiliate',validUntil:future(),expectedRevision:0}));
  const request={workspaceId:b,operation:'grant',reason:'Partner membership',plan:'economy',source:'affiliate',validUntil:future(),expectedRevision:0};
  await manageGrant(db,'alice',request);
  assert.equal((await accountSummary(db,'bob')).entitlements.active,true);
  assert.equal((await inspectGrant(db,'alice',b)).grant.revision,1);
  await assert.rejects(()=>manageGrant(db,'alice',request),e=>e.status===409);
  await manageGrant(db,'alice',{workspaceId:b,operation:'revoke',reason:'Partnership ended',expectedRevision:1});
  assert.equal((await accountSummary(db,'bob')).entitlements.active,false);
  assert.equal([...db.docs.keys()].filter(path=>path.startsWith('platformAudit/')).length,2);
});
test('manual grants cannot replace billing grants or create indefinite access',async()=>{
  const {db,b}=await fixture();superAdmin(db);
  const request={workspaceId:b,operation:'grant',reason:'Partner membership',plan:'economy',source:'complimentary',validUntil:future(),expectedRevision:0};
  for(const overrides of [{validUntil:'invalid'},{validUntil:'2000-01-01'},{source:'subscription'},{validUntil:new Date(Date.now()+400*86400000).toISOString()}])await assert.rejects(()=>manageGrant(db,'alice',{...request,...overrides}),e=>e.status===400);
  grant(db,b);await assert.rejects(()=>manageGrant(db,'alice',request),e=>e.status===409);
});
test('admin API rejects arbitrary role, collection and privilege fields',async()=>{
  const {db}=await fixture();superAdmin(db);process.env.VERCEL_ENV='preview';
  const handler=adminHandler({identity:async()=>alice,connect:async()=>db});
  for(const input of [{action:'set-role',uid:'bob'},{action:'save-post',...article,role:'super-admin'}]){
    const res=response();await handler({method:'POST',body:input,headers:{}},res);assert.equal(res.code,400);
  }
});

for(const plan of ['launch','economy','business','first'])test('lifetime complimentary access supports '+plan,async()=>{
  const {db,b}=await fixture();superAdmin(db);await manageGrant(db,'alice',{workspaceId:b,operation:'grant',reason:'Lifetime founder membership',expectedRevision:0,source:'complimentary',plan,lifetime:true,validUntil:null});
  const summary=await accountSummary(db,'bob');assert.equal(summary.entitlements.active,true);assert.equal(summary.entitlements.lifetime,true);assert.equal(summary.entitlements.validUntil,null);assert.equal(summary.dashboardUrl,'/dashboard/');
  await manageGrant(db,'alice',{workspaceId:b,operation:'revoke',reason:'End lifetime grant for test',expectedRevision:1});assert.equal((await accountSummary(db,'bob')).entitlements.active,false);
});
test('indefinite access requires an explicit complimentary lifetime grant',async()=>{
  const {db,b}=await fixture();superAdmin(db);
  for(const source of ['promotion','affiliate','subscription'])await assert.rejects(()=>manageGrant(db,'alice',{workspaceId:b,operation:'grant',reason:'Invalid lifetime source',expectedRevision:0,source,plan:'first',lifetime:true,validUntil:null}),e=>e.status===400);
  grant(db,b,{source:'complimentary',validUntil:null});assert.equal((await accountSummary(db,'bob')).entitlements.active,false);
});
const quizDraft={id:'test-quiz',type:'travel',title:'Travel interests',brand:'Test brand',intro:'Choose what fits you.',cta:'Explore your travel options.',questions:[{text:'Your preferred vacation?',options:[{text:'Relaxing',result:0},{text:'Adventure',result:1}]}],results:[{title:'Relaxation',description:'Explore quiet places.'},{title:'Adventure',description:'Explore active trips.'}]};
test('member saves are persistent, revisioned and enforce server quiz limits',async()=>{
  const {db,a}=await fixture();grant(db,a);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});assert.equal((await readMemberState(db,'alice')).quizzes.data[0].title,quizDraft.title);
  await assert.rejects(()=>saveMemberState(db,'alice',{resource:'quizzes',data:[],revision:0}),e=>e.status===409);
  await assert.rejects(()=>saveMemberState(db,'alice',{resource:'quizzes',data:Array.from({length:3},(_,i)=>({...quizDraft,id:'q'+i})),revision:1}),e=>e.status===400);
  await denied(()=>saveMemberState(db,'bob',{resource:'quizzes',data:[quizDraft],revision:0}));
});
test('publication snapshot, server scoring, consent and idempotent private leads',async()=>{
  const {db,a,b}=await fixture();grant(db,a);grant(db,b);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});const {id}=await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});
  const publicData=await readPublication(db,id);assert.deepEqual(publicData.data.questions[0].options,['Relaxing','Adventure']);assert.equal('results' in publicData.data,false);assert.equal('ownerUid' in publicData,false);
  const request={action:'submit',id,eventId:'submission-test',source:'instagram',answers:[1],name:'Test lead',email:'lead@example.invalid',contactConsent:true,marketingConsent:false};
  const first=await recordMarketing(db,request);assert.equal(first.result.title,'Adventure');assert.deepEqual(await recordMarketing(db,request),first);
  assert.equal((await listLeads(db,'alice')).leads.length,1);assert.equal((await listLeads(db,'bob')).leads.length,0);
  const lead=(await listLeads(db,'alice')).leads[0];assert.equal(lead.marketingConsent,false);assert.equal(lead.responses[0][1],'Adventure');
  await assert.rejects(()=>recordMarketing(db,{...request,answers:[0]}),e=>e.status===409);
  await assert.rejects(()=>recordMarketing(db,{...request,eventId:'invalid-consent',contactConsent:false}),e=>e.status===400);
   await assert.rejects(()=>recordMarketing(db,{action:'submit',id,eventId:'anonymous-response',source:'direct',answers:[0],name:'',email:'',contactConsent:false,marketingConsent:false}),e=>e.status===400&&e.message==='contact-consent-required');
   for(const [index,patch] of [{name:' '},{email:''},{email:'not-an-email'},{email:'x@@example.com'},{name:undefined}].entries())await assert.rejects(()=>recordMarketing(db,{...request,...patch,eventId:'missing-contact-'+index}),e=>e.status===400&&e.message==='invalid-contact');
   assert.equal((await listLeads(db,'alice')).leads.length,1);
  await assert.rejects(()=>updateLead(db,'bob',{id:lead.id,status:'Contacted',notes:'',follow:'',revision:0}),e=>e.status===404);
  await updateLead(db,'alice',{id:lead.id,status:'Contacted',notes:'Private note',follow:'',revision:0});assert.equal((await listLeads(db,'alice')).leads[0].notes,'Private note');
  grant(db,a,{status:'revoked'});await assert.rejects(()=>readPublication(db,id),e=>e.status===404);
});
test('smart links resolve only an owned published destination',async()=>{
  const {db,a}=await fixture();grant(db,a);await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});const {id}=await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});
  await saveMemberState(db,'alice',{resource:'links',data:[{id:'campaign',name:'Instagram',type:'quiz',quizId:quizDraft.id}],revision:0});
  assert.ok((await resolveSmartLink(db,id,'campaign')).url.startsWith('/q/?id='+id));
  await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:false});await assert.rejects(()=>resolveSmartLink(db,id,'campaign'),e=>e.status===404);
});
test('Kit credentials are encrypted and bound to the tenant, and connection is disabled by default',async()=>{
  const {db,a}=await fixture();grant(db,a);const secret='ab'.repeat(32),tokens={access_token:'test-access',refresh_token:'test-refresh'},encrypted=encryptKit(tokens,a,secret);
  assert.equal(JSON.stringify(encrypted).includes('test-access'),false);assert.deepEqual(decryptKit(encrypted,a,secret),tokens);assert.throws(()=>decryptKit(encrypted,'other-workspace',secret));
  assert.equal((await kitStatus(db,'alice')).configured,false);await assert.rejects(()=>startKit(db,'alice'),e=>e.status===503);
});
test('organization branding and shared templates require organization administration',async()=>{
  const {db,id}=await orgFixture();const branding={brandName:'Agency',tagline:'Travel together',primary:'#0f172a',accent:'#fbbf24',logoUrl:''};
  await denied(()=>organizationTools(db,'bob',id,{action:'branding',branding}));await organizationTools(db,'alice',id,{action:'branding',branding});
  await organizationTools(db,'alice',id,{action:'templates',templates:[quizDraft]});const result=await organizationTools(db,'alice',id);assert.equal(result.branding.brandName,'Agency');assert.equal(result.sharedTemplates.length,1);
});


test('guided mission recognizes saved quizzes, connected website and publication without changing URLs',async()=>{
  const {journey}=await import('../server/journey.js');
  const {db,a}=await fixture();grant(db,a);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});
  const site={template:'personal-brand',brandName:'Test',primary:'#112233',accent:'#aabbcc',quiz:quizDraft.id};
  await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
  let result=await journey(db,'alice');assert.ok(result.completed.quiz);assert.ok(result.completed.website);assert.ok(!result.completed.publish);
  const quiz=await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});
  await publishAsset(db,'alice',{type:'site',publish:true});
  await journey(db,'alice',{operation:'check',lesson:'publish',answer:0});result=await journey(db,'alice');assert.ok(result.completed.publish);
  let state=await readMemberState(db,'alice');assert.equal(state.publications[quizDraft.id],true);
  await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:false});
  state=await readMemberState(db,'alice');assert.equal(state.publications[quizDraft.id],false);
  const again=await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});assert.equal(again.url,quiz.url);
});
test('guided mission Launch eligibility and navigation never award XP',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a,{plan:'launch'});
  const first=await journey(db,'alice');assert.deepEqual(first.eligible,['brief','script','record']);assert.equal(first.next,'brief');
  const results=await Promise.all(Array.from({length:4},()=>journey(db,'alice')));assert.ok(results.every(r=>r.xp===0));
  await assert.rejects(()=>journey(db,'alice',{step:'brief'}),e=>e.status===400);await denied(()=>journey(db,'eve'));
});
test('itinerary celebration delivery is atomic, server-derived and never replays on refresh',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a,b}=await fixture();grant(db,a);grant(db,b);
  const claim=()=>journey(db,'alice',{action:'journey',operation:'celebrate'});
  assert.equal((await claim()).celebration,null);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});
  const claims=await Promise.all([claim(),claim(),claim()]);
  const earned=claims.filter(r=>r.celebration);assert.equal(earned.length,1);
  assert.deepEqual(earned[0].celebration.achievements,['quiz']);assert.equal(earned[0].celebration.earnedXP,25);
  assert.equal(earned[0].celebration.fromXP,0);assert.equal(earned[0].celebration.toXP,25);
  assert.equal((await claim()).celebration,null);
  assert.equal((await journey(db,'bob',{operation:'celebrate'})).xp,0);
  await assert.rejects(()=>journey(db,'alice',{operation:'celebrate',xp:9999}),e=>e.status===400);
  await denied(()=>journey(db,'eve',{operation:'celebrate'}));
});
test('itinerary baseline skips historic rewards and repeat daily XP uses the actual server delta',async()=>{
  const {journey}=await import('../server/journey.js');const {activity}=await import('../server/activity.js');const {db,a}=await fixture();grant(db,a);
  await activity(db,'alice',{kind:'script',operation:'generate',fields:promptFields});
  let result=await journey(db,'alice',{operation:'celebrate'});assert.equal(result.celebration,null);assert.equal(result.xp,25);
  await activity(db,'alice',{kind:'script',operation:'generate',fields:{...promptFields,topic:'How to pack a carry-on for a coastal trip'}});
  result=await journey(db,'alice',{operation:'celebrate'});assert.equal(result.celebration.earnedXP,5);assert.equal(result.celebration.kind,'script');assert.equal(result.celebration.toXP,30);
  await activity(db,'alice',{kind:'script',operation:'generate',fields:promptFields});
  assert.equal((await journey(db,'alice',{operation:'celebrate'})).celebration,null);
});
test('itinerary resumes first unfinished eligible task and does not replay republished missions',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  const path='workspaces/'+a+'/state/accomplishments',at=new Date().toISOString();
  db.docs.set(path,{version:2,migrated:true,achievements:{brief:{at,xp:25}},xp:25,days:{}});
  const claim=()=>journey(db,'alice',{operation:'celebrate'});
  assert.equal((await claim()).next,'quiz');
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});
  let result=await claim();assert.equal(result.next,'quiz');
  await journey(db,'alice',{operation:'check',lesson:'quiz',answer:1});result=await claim();assert.equal(result.next,'website');
  const site={template:'personal-brand',brandName:'Test',primary:'#112233',accent:'#aabbcc',quiz:''};
  await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
  result=await claim();assert.equal(result.next,'website');assert.ok(!result.completed.website);
  await saveMemberState(db,'alice',{resource:'website',data:{...site,quiz:quizDraft.id},revision:1});
  await journey(db,'alice',{operation:'check',lesson:'website',answer:2});result=await claim();assert.equal(result.next,'publish');assert.equal(result.publication.quizLive,false);
  await journey(db,'alice',{operation:'check',lesson:'publish',answer:0});
  await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});await claim();
  await publishAsset(db,'alice',{type:'site',publish:true});result=await claim();assert.equal(result.next,'script');assert.deepEqual(result.celebration.missions,['publish']);
  const xp=result.xp;
  await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:false});await claim();
  await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});result=await claim();
  assert.equal(result.xp,xp);assert.equal(result.celebration,null);
});
test('guided mission preserves observed achievements and archives unsupported self reports',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  const at=new Date().toISOString();db.docs.set('workspaces/'+a+'/state/journey',{completed:{quiz:at,script:at,record:at},rewards:{quiz:25,script:25,record:25},lessons:{travel:['a'],business:[]}});
  await saveMemberState(db,'alice',{resource:'progress',data:{missions:[true,true,true],xp:999999},revision:0});
  const result=await journey(db,'alice');assert.ok(result.completed.quiz);assert.ok(!result.completed.script);assert.ok(!result.completed.record);assert.equal(result.xp,25);
  assert.deepEqual(result.lessons.travel,[]);assert.equal((await journey(db,'alice')).xp,25);
});
test('guided mission publishing requires the live website to reference the connected quiz',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});
  const site={template:'personal-brand',brandName:'Test',primary:'#112233',accent:'#aabbcc',quiz:''};
  await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
  await publishAsset(db,'alice',{type:'site',publish:true});await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});
  await saveMemberState(db,'alice',{resource:'website',data:{...site,quiz:quizDraft.id},revision:1});
  assert.ok(!(await journey(db,'alice')).completed.publish);
  await publishAsset(db,'alice',{type:'site',publish:true});await journey(db,'alice',{operation:'check',lesson:'publish',answer:0});assert.ok((await journey(db,'alice')).completed.publish);
});

const promptFields={path:'travel',goal:'Educate my audience',audience:'Travel lovers',platform:'Instagram Reels',format:'Short video script',tone:'Conversational',length:'30 seconds / concise',topic:'A useful cruise packing checklist',cta:'Explore my quiz',details:''};
test('earned XP prompts are server generated, content deduplicated and capped per day',async()=>{
  const {activity}=await import('../server/activity.js');const {journey}=await import('../server/journey.js');const {db,a,b}=await fixture();grant(db,a);grant(db,b);
  const start=Date.UTC(2026,10,30,12);
  const run=(fields,now=start)=>activity(db,'alice',{operation:'generate',kind:'script',fields},{now});
  let result=await run(promptFields);assert.match(result.prompt,/A.E.R. Method/);assert.equal(result.xp,25);
  assert.equal((await run({...promptFields,topic:' A USEFUL  cruise packing checklist '})).xp,25);
  for(let i=0;i<8;i++)await run({...promptFields,topic:'Useful packing advice number '+i});
  assert.equal((await journey(db,'alice')).xp,35);assert.equal((await journey(db,'bob')).xp,0);
  result=await run({...promptFields,topic:'A different genuine cruise topic'},start+86400000);assert.equal(result.xp,40);
  assert.equal((await run(promptFields,start+86400000)).xp,40);
  await assert.rejects(()=>run({...promptFields,xp:9000}),e=>e.status===400);
});
test('earned XP lessons require timed correct answers and do not reward repeated checks',async()=>{
  const {activity,checks}=await import('../server/activity.js');const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  const start=Date.now();
  for(const lesson of Object.keys(checks)){
    const base={kind:'lesson',lesson,track:'travel'};
    const session=await activity(db,'alice',{...base,operation:'begin'},{now:start});
    assert.equal(session.notBefore,start);
    await assert.rejects(()=>activity(db,'alice',{...base,operation:'finish',token:session.token,answer:99},{now:start+1000}),e=>e.status===400);
    await activity(db,'alice',{...base,operation:'finish',token:session.token,answer:checks[lesson].answer},{now:start+1000});
    await activity(db,'alice',{...base,operation:'finish',token:session.token,answer:checks[lesson].answer},{now:start+21000});
  }
  const result=await journey(db,'alice');assert.equal(result.lessons.travel.length,6);assert.ok(result.lessons.travel.includes('relationship'));assert.equal(result.xp,25);assert.ok(result.completed.brief);
});
test('earned XP recording rejects short, premature, repaired and foreign-session claims',async()=>{
  const {activity}=await import('../server/activity.js');const {journey}=await import('../server/journey.js');const {db,a,b}=await fixture();grant(db,a);grant(db,b);
  const start=Date.now(),session=await activity(db,'alice',{kind:'record',operation:'begin'},{now:start});
  const recording={id:crypto.randomUUID(),duration:30,bytes:600000,width:720,height:1280,verified:true,needsRepair:false};
  const finish=(v=recording,now=start+31000,uid='alice')=>activity(db,uid,{kind:'record',operation:'finish',token:session.token,recording:v},{now});
  await assert.rejects(()=>finish(recording,start+1000),e=>e.status===409);
  for(const bad of [{duration:29.9},{verified:false},{needsRepair:true},{duration:4000},{bytes:0}])await assert.rejects(()=>finish({...recording,...bad}),e=>e.status===400);
  await assert.rejects(()=>finish(recording,start+31000,'bob'),e=>e.status===409);
  await Promise.all([finish(),finish()]);assert.equal((await journey(db,'alice')).xp,50);
  const second=await activity(db,'alice',{kind:'record',operation:'begin'},{now:start+40000});
  await activity(db,'alice',{kind:'record',operation:'finish',token:second.token,recording:{...recording,id:crypto.randomUUID()}},{now:start+71000});
  assert.equal((await journey(db,'alice')).xp,50);
  const nextDay=start+86400000,third=await activity(db,'alice',{kind:'record',operation:'begin'},{now:nextDay});
  await activity(db,'alice',{kind:'record',operation:'finish',token:third.token,recording},{now:nextDay+31000});
  assert.equal((await journey(db,'alice')).xp,50);
});
test('earned XP leads require verified matching independent identity with consent and deduplication',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});const {id}=await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});
  const baseline=(await journey(db,'alice')).xp;
  const input={action:'submit',id,eventId:crypto.randomUUID(),source:'test',answers:[1],name:'Prospect',email:'prospect@example.com',contactConsent:true,marketingConsent:false};
  await recordMarketing(db,input);assert.equal((await journey(db,'alice')).xp,baseline);
  await recordMarketing(db,{...input,eventId:crypto.randomUUID()},{uid:'prospect',email:'different@example.com'});assert.equal((await journey(db,'alice')).xp,baseline);
  await recordMarketing(db,{...input,eventId:crypto.randomUUID(),email:alice.email},alice);assert.equal((await journey(db,'alice')).xp,baseline);
  for(let i=0;i<6;i++)await recordMarketing(db,{...input,eventId:crypto.randomUUID(),email:'prospect'+i+'@example.com'},{uid:'prospect'+i,email:'prospect'+i+'@example.com'});
  assert.equal((await journey(db,'alice')).xp,baseline+35);
  await recordMarketing(db,{...input,eventId:crypto.randomUUID(),email:'prospect0+alias@example.com'},{uid:'prospect0',email:'prospect0+alias@example.com'});assert.equal((await journey(db,'alice')).xp,baseline+35);
});
test('earned XP artifact rewards survive concurrent saves, repeated publishing and deletion farming',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});
  await Promise.all([publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true}),publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true})]);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[],revision:1});await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:2});
  assert.equal((await journey(db,'alice')).xp,50);
});
test('earned XP API rejects completion claims and arbitrary XP fields',async()=>{
  const {createHandler}=await import('../api/member.js');const {db,a}=await fixture();grant(db,a);const handler=createHandler({identity:async()=>alice,connect:async()=>db});
  const previous=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';
  try{for(const input of [{action:'journey',step:'record'},{action:'activity',kind:'record',operation:'finish',xp:500},{action:'journey',lesson:'a',track:'travel'}]){const res=response();await handler({method:'POST',headers:{},body:input},res);assert.equal(res.code,400);}}finally{process.env.VERCEL_ENV=previous;}
});

test('earned XP Smart Links require an owned live destination and reward only once',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a}=await fixture();grant(db,a);
  const link={id:'valid-campaign',name:'Video campaign',type:'quiz',quizId:quizDraft.id};
  await saveMemberState(db,'alice',{resource:'links',data:[link],revision:0});assert.equal((await journey(db,'alice')).xp,0);
  await saveMemberState(db,'alice',{resource:'quizzes',data:[quizDraft],revision:0});await publishAsset(db,'alice',{type:'quiz',quizId:quizDraft.id,publish:true});
  await saveMemberState(db,'alice',{resource:'links',data:[link],revision:1});assert.equal((await journey(db,'alice')).xp,75);
  await saveMemberState(db,'alice',{resource:'links',data:[{...link,id:'different-campaign'}],revision:2});assert.equal((await journey(db,'alice')).xp,75);
});

test('destination knowledge checks are server scored, persistent, eligible and award no XP alone',async()=>{const {journey}=await import('../server/journey.js');const {db,a,b}=await fixture();grant(db,a);grant(db,b,{plan:'launch'});await journey(db,'alice');await assert.rejects(()=>journey(db,'alice',{operation:'check',lesson:'quiz',answer:0}),e=>e.message==='try-another-answer');const passed=await journey(db,'alice',{operation:'check',lesson:'quiz',answer:1});assert.ok(passed.destinationPassed.includes('quiz'));assert.equal(passed.xp,0);assert.ok(!passed.completed.quiz);assert.ok(!Object.hasOwn(passed.destinationChecks.quiz,'answer'));assert.ok((await journey(db,'alice')).destinationPassed.includes('quiz'));await assert.rejects(()=>journey(db,'bob',{operation:'check',lesson:'quiz',answer:1}),e=>e.status===400);});

test('manual recording confirmation advances itinerary without creating verified recording achievements or XP',async()=>{
  const {journey}=await import('../server/journey.js');const {db,a,b}=await fixture();grant(db,a,{plan:'launch'});grant(db,b,{plan:'launch'});
  await journey(db,'alice');
  await assert.rejects(()=>journey(db,'alice',{operation:'confirm-recording'}),e=>e.status===409);
  await journey(db,'alice',{operation:'check',lesson:'record',answer:1});
  const result=await journey(db,'alice',{operation:'confirm-recording'});
  assert.ok(result.completed.record);assert.equal(result.recordingConfirmed,true);assert.equal(result.recordingVerified,false);assert.equal(result.xp,0);
  assert.equal((await journey(db,'alice',{operation:'confirm-recording'})).xp,0);
  assert.ok(!(await journey(db,'bob')).completed.record);
  const ledger=db.docs.get('workspaces/'+a+'/state/accomplishments');assert.ok(!ledger.achievements.record);
});


test('Metropolitan Escape website can be saved and published; unknown template is rejected',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'metropolitan-escape',brandName:'City Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#111c30',overlayOpacity:'50',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 const state=await readMemberState(db,'alice');assert.equal(state.website.data.template,'metropolitan-escape');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
 await assert.rejects(()=>saveMemberState(db,'alice',{resource:'website',data:{...site,template:'unknown-template'},revision:1}),e=>e.status===400);
});


test('Vegas Nights website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'vegas-nights',brandName:'City Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#211528',overlayOpacity:'50',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'vegas-nights');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('African Horizons website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'african-horizons',brandName:'Safari Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#352518',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'african-horizons');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('China Discovery website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'china-discovery',brandName:'Heritage Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#25342d',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'china-discovery');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Aqua Adventure website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'aqua-adventure',brandName:'Water Park Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#064454',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'aqua-adventure');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Mediterranean Escape website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'mediterranean-escape',brandName:'Coastal Greece Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#163b62',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'mediterranean-escape');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Dubai Royale website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'dubai-royale',brandName:'Dubai Luxury Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#121c30',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'dubai-royale');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Thai Paradise website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'thai-paradise',brandName:'Thailand Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#123c38',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'thai-paradise');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Pacific Mexico website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'pacific-mexico',brandName:'Puerto Vallarta Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#163d4d',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'pacific-mexico');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Grand Resort Escape website can be saved and published',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'grand-resort-escape',brandName:'Resort Travel',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#124c55',overlayOpacity:'45',backgroundPosition:'center',backgroundApply:'both'};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 assert.equal((await readMemberState(db,'alice')).website.data.template,'grand-resort-escape');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Travelpreneur website can be saved and published with recruiting content',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'travelpreneur',brandName:'Travel Business',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#0f172a',overlayOpacity:'50',backgroundPosition:'center',backgroundApply:'both',sections:{quizTitle:'Find your business fit',disclosure:'Earnings are not guaranteed.'}};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 const state=await readMemberState(db,'alice');assert.equal(state.website.data.template,'travelpreneur');assert.equal(state.website.data.sections.quizTitle,'Find your business fit');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('Travel Collective website can be saved and published with recruiting content',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const site={template:'travel-collective',brandName:'Travel Team',primary:'#112233',accent:'#aabbcc',quiz:'',backgroundSource:'theme',overlayColor:'#172033',overlayOpacity:'50',backgroundPosition:'center',backgroundApply:'both',sections:{quizTitle:'Find your business team fit',disclosure:'Earnings are not guaranteed.'}};
 await saveMemberState(db,'alice',{resource:'website',data:site,revision:0});
 const state=await readMemberState(db,'alice');assert.equal(state.website.data.template,'travel-collective');assert.equal(state.website.data.sections.quizTitle,'Find your business team fit');
 await publishAsset(db,'alice',{type:'site',publish:true});assert.equal((await readMemberState(db,'alice')).publications.site,true);
});


test('quiz result video and destination survive publication and scoring',async()=>{
 const {db,a}=await fixture();grant(db,a);
 const q={id:'result-media-test',type:'travel',brand:'Travel Brand',title:'Travel quiz',intro:'Explore',cta:'Next step',questions:[{text:'Choose',options:[{text:'A',result:0},{text:'B',result:1}]}],results:[{title:'A',description:'First result',videoUrl:'https://www.youtube.com/watch?v=abcdefghijk',buttonText:'Explore my options',buttonUrl:'https://example.com/referral'},{title:'B',description:'Second result'}]};
 await saveMemberState(db,'alice',{resource:'quizzes',data:[q],revision:0});
 const pub=await publishAsset(db,'alice',{type:'quiz',quizId:q.id,publish:true});
 const submission=await recordMarketing(db,{action:'submit',id:pub.id,eventId:'result-media-submission',source:'direct',answers:[0],name:'Sample Lead',email:'sample@example.com',contactConsent:true,marketingConsent:false});
 assert.equal(submission.result.videoUrl,q.results[0].videoUrl);assert.equal(submission.result.buttonUrl,q.results[0].buttonUrl);assert.equal(submission.result.buttonText,q.results[0].buttonText);
 const invalid={...q,results:[{...q.results[0],buttonUrl:'javascript:alert(1)'},q.results[1]]};
 await assert.rejects(()=>saveMemberState(db,'alice',{resource:'quizzes',data:[invalid],revision:1}),e=>e.status===400);
});
