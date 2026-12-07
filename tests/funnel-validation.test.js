import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AuditStore} from './integration-fixture.js';
import {provisionIndividual} from '../server/accounts.js';
import {routingScope} from '../server/domain-hosts.js';
import {createFunnelValidationHandler} from '../server/funnel-validation.js';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:routingScope.gitBranch,TPX_CUSTOM_DOMAIN_PROJECT_ID:routingScope.projectId,TPX_CUSTOM_DOMAIN_TEAM_ID:routingScope.teamId,TPX_CUSTOM_DOMAIN_GIT_BRANCH:routingScope.gitBranch,TPX_FUNNEL_VALIDATION_UNTIL:new Date(Date.now()+3600000).toISOString()};
const sorted=value=>Array.isArray(value)?value.map(sorted):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().reverse().map(key=>[key,sorted(value[key])])):value;
class FirestoreOrderStore extends AuditStore{async runTransaction(fn){const result=await super.runTransaction(fn);this.docs=new Map([...this.docs].map(([path,value])=>[path,sorted(value)]));return result;}}
for(const Store of [AuditStore,FirestoreOrderStore])test(Store===AuditStore?'bounded deployed-API fixture validates migration, quotas, atomic swap and lead retry; cleanup preserves operator lifetime access':'Firestore map ordering cannot invalidate a correct persisted swap or submission retry',async()=>{
 const old=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';try{
 const db=new Store(),account=await provisionIndividual(db,{uid:'operator',name:'Operator',email:'operator@example.invalid'}),grant={plan:'first',status:'active',source:'complimentary',lifetime:true,validUntil:null};db.docs.set('platformAdmins/operator',{active:true,role:'super-admin'});db.docs.set('workspaces/'+account.workspaceId+'/entitlements/current',grant);
 const handler=createFunnelValidationHandler({identity:async()=>({uid:'operator'}),connect:async()=>db,env});const invoke=async(operation,extra={},origin='https://preview.travelprox.com')=>{const result={};await handler({method:'POST',headers:{host:'preview.travelprox.com',origin},body:{operation,...extra}},{setHeader(){},status(code){result.status=code;return this;},json(data){result.data=data;}});return result;};
 assert.equal((await invoke('prepare',{uid:'victim'})).status,400);assert.equal((await invoke('prepare',{},'https://evil.example')).status,403);
 for(const stage of ['prepare','migrate','drafts','quota','swap','submit']){const result=await invoke(stage);assert.equal(result.status,200,stage+': '+JSON.stringify(result.data));}
 const evidence=await invoke('evidence');assert.equal(evidence.data.founderRecordsUnchanged,true);assert.equal(evidence.data.lead.entryPath,'/africa');assert.equal(evidence.data.lead.marketingConsent,false);assert.equal(evidence.data.standaloneQuizzesPreserved,true);
 const manifest=[...db.docs].find(([path])=>path.startsWith('platformFunnelTests/'))[1];db.docs.get('workspaces/'+manifest.workspaceId+'/entitlements/current').validUntil='2020-01-01T00:00:00.000Z';assert.equal((await invoke('resume')).status,200);assert.equal((await invoke('swap')).status,200);db.docs.get('workspaces/'+manifest.workspaceId+'/entitlements/current').validUntil='2020-01-01T00:00:00.000Z';
 const clean=await invoke('cleanup');assert.equal(clean.data.fixtureMembershipRevoked,true);assert.equal(clean.data.founderRecordsUnchanged,true);assert.deepEqual(db.docs.get('workspaces/'+account.workspaceId+'/entitlements/current'),grant);assert.equal((await invoke('prepare')).data.error,'funnel-validation-completed');
 }finally{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;}
});
