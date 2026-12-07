// Bounded operator validation against the deployed database; no domains or billing writes.
import {createHash} from 'node:crypto';
import {body,HttpError,previewOnly} from './http.js';
import {requireSuperAdmin} from './admin.js';
import {provisionIndividual} from './accounts.js';
import {readFunnels} from './funnels.js';
import {createHandler as memberHandler} from '../api/member.js';
import {createHandler as publicHandler} from '../api/public.js';
import {funnelValidationEnabled} from './domain-test-scope.js';
const hash=value=>createHash('sha256').update(value).digest('hex');
const canonical=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v;
async function guardHash(tx,uid){const user=await tx.get('users/'+uid),path=user?'workspaces/'+user.personalWorkspaceId:null;return hash(JSON.stringify(canonical({admin:await tx.get('platformAdmins/'+uid),grant:path?await tx.get(path+'/entitlements/current'):null,billing:path?await tx.get(path+'/billing/test'):null})));}
export function createFunnelValidationHandler({identity,connect,env=process.env}={}){
 return async(req,res)=>{res.setHeader('Cache-Control','no-store');let db,manifestPath,lease;
 try{
  previewOnly();if(req.method!=='POST'||req.headers.host!=='preview.travelprox.com'||req.headers.origin!=='https://preview.travelprox.com')throw new HttpError(403,'funnel-validation-origin-denied');
  const operator=await identity(req);db=await connect();const input=body(req,['operation']);if(!['prepare','migrate','drafts','quota','swap','submit','evidence','cleanup'].includes(input.operation))throw new HttpError(400,'invalid-operation');
  if(!funnelValidationEnabled(env)&&!['evidence','cleanup'].includes(input.operation))throw new HttpError(503,'funnel-validation-disabled');
  const uid='funnel-audit-'+hash(operator.uid+':multi-funnel-v1').slice(0,32);manifestPath='platformFunnelTests/'+uid;lease=hash(String(Date.now())+Math.random());
  const manifest=await db.runTransaction(async tx=>{await requireSuperAdmin(tx,operator.uid);const m=await tx.get(manifestPath);if(m&&(m.operatorUid!==operator.uid||m.uid!==uid))throw new HttpError(409,'funnel-validation-owner-mismatch');if(m?.leaseUntil>Date.now())throw new HttpError(429,'funnel-validation-busy');if(!m&&input.operation!=='prepare')throw new HttpError(409,'funnel-validation-prepare-required');if(m?.cleanedAt&&!['evidence','cleanup'].includes(input.operation))throw new HttpError(409,'funnel-validation-completed');const baseline=m?.baseline||await guardHash(tx,operator.uid);tx.set(manifestPath,{...m,uid,operatorUid:operator.uid,baseline,lease,leaseUntil:Date.now()+90000});return {...m,uid,baseline};});
  const check=async tx=>{await requireSuperAdmin(tx,operator.uid);const m=await tx.get(manifestPath);if(m?.lease!==lease||m.uid!==uid||m.operatorUid!==operator.uid)throw new HttpError(409,'funnel-validation-owner-mismatch');return m;};
  const mark=async values=>db.runTransaction(async tx=>{const m=await check(tx);tx.set(manifestPath,{...m,...values});});
  const expect=(condition,code)=>{if(!condition)throw new HttpError(409,code);};
  const member=memberHandler({identity:async()=>({uid}),connect:async()=>db}),publicApi=publicHandler({connect:async()=>db});
  async function invoke(handler,input,query={},method='POST'){
   await db.runTransaction(check);let status,data;await handler({method,url:'/api/'+(handler===member?'member':'public'),headers:{host:'preview.travelprox.com',origin:'https://preview.travelprox.com'},query,body:input},{setHeader(){},status(value){status=value;return this;},json(value){data=value;}});return {status,data};
  }
  const mutate=async(operation,args={})=>{const result=await invoke(member,{action:'funnel',operation,...args});expect(result.status===200,'funnel-validation-step-failed');return result.data;};
  const library=()=>readFunnels(db,uid);
  if(input.operation==='prepare'){
   if(manifest.workspaceId)return res.status(200).json({prepared:true,alreadyPrepared:true});
   const account=await provisionIndividual(db,{uid,email:uid+'@example.invalid',name:'Disposable independent funnel audit'}),path='workspaces/'+account.workspaceId;
   await db.runTransaction(async tx=>{await check(tx);const w=await tx.get(path),grant=await tx.get(path+'/entitlements/current');expect(w?.ownerUid===uid&&(account.created||w.funnelAuditFixture===uid)&&!grant?.lifetime&&['none','complimentary'].includes(grant?.source),'funnel-validation-fixture-collision');tx.set(path,{...w,funnelAuditFixture:uid});tx.set(path+'/entitlements/current',{plan:'economy',status:'active',source:'complimentary',lifetime:false,validUntil:new Date(Date.now()+3600000).toISOString()});});
   const quiz={id:'legacy-audit',type:'travel',brand:'Disposable funnel audit',title:'Choose an audit trip',intro:'Disposable validation only.',cta:'Thank you for testing.',questions:[{text:'Choose a destination',options:['Greece','Africa','China','Other'].map((text,result)=>({text,result}))}],results:['Greece','Africa','China','Other'].map(title=>({title,description:'Disposable result.'}))};
   for(const [resource,data]of [['quizzes',[quiz]],['website',{template:'mediterranean-escape',brandName:'Disposable funnel audit',primary:'#0f172a',accent:'#fbbf24',whiteLabel:false,quiz:quiz.id}]]){const current=await db.get(path+'/state/'+resource);const result=await invoke(member,{action:'save',resource,data,revision:current?.revision||0});expect(result.status===200,'funnel-validation-step-failed');}
   for(const type of ['quiz','site'])expect((await invoke(member,{action:'publish',type,...(type==='quiz'?{quizId:quiz.id}:{}),publish:true})).status===200,'funnel-validation-step-failed');
   await mark({workspaceId:account.workspaceId,prepared:true});return res.status(200).json({prepared:true,realFirestore:true});
  }
  expect(!!manifest.workspaceId,'funnel-validation-prepare-required');const path='workspaces/'+manifest.workspaceId;
  await db.runTransaction(async tx=>{await check(tx);const w=await tx.get(path),grant=await tx.get(path+'/entitlements/current');expect(w?.ownerUid===uid&&w.funnelAuditFixture===uid&&grant?.source==='complimentary'&&grant.lifetime===false,'funnel-validation-fixture-collision');});
  if(input.operation==='migrate'){const review=await mutate('review');await mutate('migrate');const repeated=await mutate('migrate');expect(repeated.alreadyMigrated,'funnel-validation-migration-failed');await mark({migrationVerified:true});return res.status(200).json({migrationVerified:true,review});}
  if(input.operation==='drafts'){const ids={};for(const slug of ['greece','africa'])ids[slug]=(await mutate('create',{name:slug,slug,sourceId:'primary',operationId:'audit-create-'+slug})).id;await mark({ids});return res.status(200).json({draftsPrepared:true});}
  if(input.operation==='quota'){
   expect(!!manifest.ids,'funnel-validation-drafts-required');let state=await library(),item=state.items.find(x=>x.id===manifest.ids.greece);if(!item.active)await mutate('publish',{id:item.id,revision:item.revision,operationId:'audit-publish-greece'});
   state=await library();item=state.items.find(x=>x.id===manifest.ids.africa);const denied=await invoke(member,{action:'funnel',operation:'publish',id:item.id,revision:item.revision,operationId:'audit-denied-africa'});expect(denied.status===409&&denied.data.error==='funnel-publishing-limit','funnel-validation-quota-failed');await mark({quotaVerified:true});return res.status(200).json({quotaVerified:true,published:state.published,limit:state.limit});
  }
  if(input.operation==='swap'){
   expect(!!manifest.quotaVerified,'funnel-validation-quota-required');const state=await library(),incoming=state.items.find(x=>x.id===manifest.ids.africa),outgoing=state.items.find(x=>x.id===manifest.ids.greece);
   if(!incoming.active){const args={id:incoming.id,outgoingId:outgoing.id,revision:incoming.revision,outgoingRevision:outgoing.revision,operationId:'audit-swap'};const first=await mutate('swap',args),retry=await mutate('swap',args);expect(JSON.stringify(first)===JSON.stringify(retry),'funnel-validation-retry-failed');}
   const after=await library();expect(after.published===2&&after.items.find(x=>x.id===outgoing.id).status==='draft'&&!!await db.get(path+'/funnels/'+outgoing.id+'/content/draft'),'funnel-validation-swap-failed');await mark({swapVerified:true});return res.status(200).json({swapVerified:true,retryVerified:true,published:after.published});
  }
  if(input.operation==='submit'){
   expect(!!manifest.swapVerified,'funnel-validation-swap-required');const state=await library(),item=state.items.find(x=>x.id===manifest.ids.africa),quiz=await invoke(publicApi,null,{id:item.quiz},'GET');expect(quiz.status===200,'funnel-validation-publication-failed');
   const payload={action:'submit',id:item.quiz,publicationRevision:quiz.data.publicationRevision,eventId:'funnel-audit-lead-v1',source:'Independent funnel audit',answers:[0],name:'Disposable funnel visitor',email:'funnel-visitor@example.invalid',contactConsent:true,marketingConsent:false};
   const first=await invoke(publicApi,payload),retry=await invoke(publicApi,payload);expect(first.status===200&&retry.status===200&&JSON.stringify(first.data)===JSON.stringify(retry.data),'funnel-validation-submission-failed');await mark({leadVerified:true});return res.status(200).json({leadVerified:true,duplicateSubmissionVerified:true});
  }
  if(input.operation==='cleanup'&&!manifest.cleanedAt){const state=await library();for(const item of state.items.filter(x=>x.status==='published'))await mutate('unpublish',{id:item.id,revision:item.revision,operationId:'audit-cleanup-'+item.id});await db.runTransaction(async tx=>{const m=await check(tx),grant=await tx.get(path+'/entitlements/current');expect(grant?.source==='complimentary'&&!grant.lifetime,'funnel-validation-fixture-collision');tx.set(path+'/entitlements/current',{...grant,status:'revoked'});tx.set(manifestPath,{...m,cleanedAt:new Date().toISOString()});});}
  const evidence=await db.runTransaction(async tx=>{const m=await check(tx),unchanged=(await guardHash(tx,operator.uid))===m.baseline,lead=await tx.get(path+'/members/'+uid+'/leads/funnel-audit-lead-v1'),quizzes=await tx.get(path+'/state/quizzes'),grant=await tx.get(path+'/entitlements/current');return {realFirestore:true,migrationVerified:!!m.migrationVerified,quotaVerified:!!m.quotaVerified,swapVerified:!!m.swapVerified,leadVerified:!!m.leadVerified,lead:lead?{funnelId:lead.funnelId,entryPath:lead.entryPath,source:lead.source,contactConsent:lead.contactConsent,marketingConsent:lead.marketingConsent}:null,standaloneQuizzesPreserved:quizzes?.data?.length===1,founderRecordsUnchanged:unchanged,cleanedAt:m.cleanedAt||null,fixtureMembershipRevoked:grant?.status==='revoked',automationEnabled:false};});return res.status(200).json(evidence);
 }catch(error){return res.status(error instanceof HttpError?error.status:503).json({error:error instanceof HttpError?error.message:'funnel-validation-unavailable'});}
 finally{if(db&&manifestPath&&lease)await db.runTransaction(async tx=>{const m=await tx.get(manifestPath);if(m?.lease===lease)tx.set(manifestPath,{...m,lease:null,leaseUntil:0});}).catch(()=>{});}
 };
}
