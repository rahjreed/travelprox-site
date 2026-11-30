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

class MemoryStore {
  docs = new Map();
  queue = Promise.resolve();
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
