import {createHash,randomUUID} from 'node:crypto';
import {body,HttpError,previewOnly} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
import {provisionIndividual} from './accounts.js';
import {saveMemberState,publishAsset,listLeads} from './member.js';
import {customDomainId,registryHostname} from './custom-domains.js';
import {readSubscriberDomain,subscriberDomainAction} from './subscriber-domains.js';
import {readOnlyDomainAdapters} from './domain-verification.js';
import {ensureDomainFresh} from './domain-maintenance.js';
import {subscriberAuditHostname,subscriberAuditEnabled,liveFunnelAuditHostname,liveFunnelAuditEnabled} from './domain-test-scope.js';
import {liveFunnelOperations,liveFunnelOperation} from './live-funnel-audit.js';
import {readFunnels} from './funnels.js';
import {managedScope,managedAdapters,activateReservedDomains} from './managed-domains.js';
export const managedAuditHostname='tpx-cd4-audit.travelprox.com';
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
async function protectedHash(tx,uid){const user=await tx.get('users/'+uid),path=user?.personalWorkspaceId?'workspaces/'+user.personalWorkspaceId:null;const role=await tx.get('platformAdmins/'+uid),grant=path?await tx.get(path+'/entitlements/current'):null,billing=path?await tx.get(path+'/billing/test'):null;return createHash('sha256').update(JSON.stringify(canonical({role,grant,billing}))).digest('hex');}
export function createSubscriberDomainTestHandler({identity,connect,env=process.env,adaptersFactory,multi=false,managed=false}={}){
 const hostname=managed?managedAuditHostname:multi?liveFunnelAuditHostname:subscriberAuditHostname,label=hostname.split('.')[0],enabled=managed?e=>!!managedScope(e)?.hosts.includes(hostname):multi?liveFunnelAuditEnabled:subscriberAuditEnabled;
 const factory=adaptersFactory||(managed?managedAdapters:(db,env)=>readOnlyDomainAdapters(db,env,registryHostname));
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');let db,token,manifestPath;
  try{
   previewOnly();if(req.method!=='POST'||req.headers.host!=='preview.travelprox.com'||req.headers.origin!=='https://preview.travelprox.com')throw new HttpError(403,'domain-audit-origin-denied');
   const operator=await identity(req);db=await connect();await db.runTransaction(tx=>requireSuperAdmin(tx,operator.uid));
   const input=body(req,['operation']);if(!['prepare','inspect','verify','revalidate','evidence','disconnect','cleanup',...(multi?liveFunnelOperations:[])].includes(input.operation))throw new HttpError(400,'invalid-operation');
   if(!enabled(env)&&!['inspect','evidence','disconnect','cleanup'].includes(input.operation))throw new HttpError(503,'domain-audit-window-disabled');
   const uid='domain-audit-'+createHash('sha256').update(operator.uid+':'+hostname).digest('hex').slice(0,32),otherUid=uid+'-other';
   manifestPath='platformDomainTests/subscriber-'+customDomainId(hostname);token=randomUUID();
   const manifest=await db.runTransaction(async tx=>{
    await requireSuperAdmin(tx,operator.uid);const old=await tx.get(manifestPath);
    if(old&&(old.operatorUid!==operator.uid||old.uid!==uid||old.hostname!==hostname))throw new HttpError(409,'domain-audit-owner-mismatch');
    if(old?.leaseUntil>Date.now()||old?.retryAt>Date.now())throw new HttpError(429,'domain-audit-busy');
    if(!old&&input.operation!=='prepare')throw new HttpError(409,'domain-audit-prepare-required');
    if(old?.cleanedAt&&!['inspect','evidence','cleanup'].includes(input.operation))throw new HttpError(409,'domain-audit-completed');
    const baselineHash=old?.baselineHash||await protectedHash(tx,operator.uid);
    tx.set(manifestPath,{...old,operatorUid:operator.uid,uid,otherUid,hostname,baselineHash,token,leaseUntil:Date.now()+90000,retryAt:Date.now()+3000});return {...old,baselineHash};
   });
   const fixtureContext=async tx=>{
    await requireSuperAdmin(tx,operator.uid);const m=await tx.get(manifestPath);
    if(m?.token!==token||m.operatorUid!==operator.uid||m.uid!==uid||m.hostname!==hostname)throw new HttpError(409,'domain-audit-owner-mismatch');return m;
   };
   if(input.operation==='prepare'){
    await db.runTransaction(async tx=>{await fixtureContext(tx);const claim=await tx.get('customDomains/'+customDomainId(hostname));if(claim&&claim.ownerUid!==uid)throw new HttpError(409,'subdomain-unavailable');});
    for(const ownerUid of [uid,otherUid]){
     const account=await provisionIndividual(db,{uid:ownerUid,name:'Disposable TPX hostname audit',email:ownerUid+'@example.invalid'}),path='workspaces/'+account.workspaceId;
     await db.runTransaction(async tx=>{
      await fixtureContext(tx);const w=await tx.get(path),grant=await tx.get(path+'/entitlements/current');
      if(w?.ownerUid!==ownerUid||(!account.created&&w.auditFixture!==hostname)||grant?.lifetime===true||!['none','complimentary'].includes(grant?.source))throw new HttpError(409,'domain-audit-fixture-collision');
      tx.set(path,{...w,auditFixture:hostname});tx.set(path+'/entitlements/current',{status:'active',source:'complimentary',plan:'business',lifetime:false,validUntil:new Date(Date.now()+(multi?7200000:86400000)).toISOString()});
     });
     const quiz={id:'audit-quiz',type:'travel',brand:'TPX Controlled Host Audit',title:'Choose your audit destination',intro:'Disposable controlled Preview validation.',cta:'Your controlled test is complete.',questions:[{text:'Which destination?',options:['Greece','Africa','China','Other'].map((text,result)=>({text,result}))},{text:'Which travel style?',options:['Culture','Nature','City','Beach'].map((text,result)=>({text,result}))}],results:['Greece','Africa','China','Other'].map(title=>({title:title+' audit result',description:'A disposable test result.',videoUrl:'https://vimeo.com/76979871',buttonText:'Visit Travel Pro X',buttonUrl:'https://travelprox.com/'}))};
     const oldQuiz=await db.get(path+'/state/quizzes');await saveMemberState(db,ownerUid,{resource:'quizzes',data:[quiz],revision:oldQuiz?.revision||0});await publishAsset(db,ownerUid,{type:'quiz',quizId:quiz.id,publish:true});
     const oldSite=await db.get(path+'/state/website');await saveMemberState(db,ownerUid,{resource:'website',data:{template:'mediterranean-escape',brandName:ownerUid===uid?'TPX Controlled Host Audit':'Other Isolated Audit Workspace',primary:'#0f172a',accent:'#fbbf24',whiteLabel:true,quiz:quiz.id},revision:oldSite?.revision||0});await publishAsset(db,ownerUid,{type:'site',publish:true});
     if(ownerUid===uid){const links=await db.get(path+'/state/links');await saveMemberState(db,uid,{resource:'links',data:[{id:'audit-campaign',name:'Controlled hostname audit',type:'quiz',quizId:quiz.id}],revision:links?.revision||0});}
     await db.runTransaction(async tx=>{const m=await fixtureContext(tx);tx.set(manifestPath,{...m,[ownerUid===uid?'workspaceId':'otherWorkspaceId']:account.workspaceId});});
    }
    const state=await subscriberDomainAction(db,uid,{action:'subdomain',operation:'claim',label});
    if(managed)await activateReservedDomains(db,uid,{env,adapters:factory(db,env)});
    await db.runTransaction(async tx=>{await fixtureContext(tx);audit(tx,operator.uid,'subscriber-domain-audit-prepared',hostname);});return res.status(200).json({...(managed?await readSubscriberDomain(db,uid):state),hostname,realFirestore:true});
   }
   if(!manifest.workspaceId||!manifest.otherWorkspaceId)throw new HttpError(409,'domain-audit-prepare-required');
   if(input.operation==='evidence'&&manifest.cleanedAt)return res.status(200).json({cleanedAt:manifest.cleanedAt,protectedFounderRecordsUnchanged:await db.runTransaction(async tx=>{await fixtureContext(tx);return (await protectedHash(tx,operator.uid))===manifest.baselineHash;})});
   if(multi&&liveFunnelOperations.includes(input.operation))return res.status(200).json(await liveFunnelOperation({db,uid,manifest,fixtureContext,manifestPath,hostname},input.operation));
   const state=await readSubscriberDomain(db,uid);
   if(input.operation==='inspect')return res.status(200).json({...state,hostname,realFirestore:true,cleanedAt:manifest.cleanedAt||null,automationEnabled:false});
   if(input.operation==='verify')return res.status(200).json(await subscriberDomainAction(db,uid,{action:'subdomain',operation:'verify',label,revision:state.domain.revision},{adapters:factory(db,env)}));
   if(input.operation==='disconnect')return res.status(200).json(await subscriberDomainAction(db,uid,{action:'subdomain',operation:'disconnect',label,revision:state.domain.revision}));
   if(input.operation==='revalidate'){
    await db.runTransaction(async tx=>{await fixtureContext(tx);const path='customDomains/'+customDomainId(hostname),claim=await tx.get(path);if(claim?.ownerUid!==uid||claim.workspaceId!==manifest.workspaceId||claim.status!=='connected')throw new HttpError(409,'domain-audit-not-connected');tx.set(path,{...claim,provider:{...claim.provider,nextCheckAt:0}});});
    await ensureDomainFresh(db,hostname,{env});return res.status(200).json(await readSubscriberDomain(db,uid));
   }
   if(input.operation==='evidence'){
    const guard=await db.runTransaction(async tx=>{await fixtureContext(tx);return (await protectedHash(tx,operator.uid))===manifest.baselineHash;});
    const leadState=await listLeads(db,uid),other=await listLeads(db,otherUid),stats=await db.get('workspaces/'+manifest.workspaceId+'/state/analytics');
    return res.status(200).json({hostname,siteId:manifest.workspaceId+'_site',quizId:manifest.workspaceId+'_audit-quiz',foreignSiteId:manifest.otherWorkspaceId+'_site',leads:leadState.leads.map(l=>({id:l.id,source:l.source,...(multi?{funnelId:l.funnelId||null,entryPath:l.entryPath||null,publicationRevision:l.publicationRevision||null}:{}),contactConsent:l.contactConsent,marketingConsent:l.marketingConsent,responses:l.responses.length})),otherWorkspaceLeads:other.leads.length,...(multi?{funnels:await readFunnels(db,uid)}:{}),analytics:stats?.data||null,protectedFounderRecordsUnchanged:guard,realFirestore:true});
   }
   if(state.domain?.status!=='disconnected')throw new HttpError(409,'domain-audit-disconnect-first');
   // Cleanup confirms the exact assignment is absent, even with a compatible wildcard.
   const exactOnly={allowWildcard:false};
   const adapters=adaptersFactory?adaptersFactory(db,env,exactOnly):readOnlyDomainAdapters(db,env,registryHostname,exactOnly);
   if(!adapters)throw new HttpError(503,'domain-audit-provider-check-required');
   let absent=false;try{await adapters.verifyDomain(hostname,()=>{throw new Error('read-only');});}catch(error){if(error.message==='vercel-domain-missing')absent=true;else throw error;}
   if(!absent)throw new HttpError(409,'domain-audit-remove-attachment-first');
   const result=await db.runTransaction(async tx=>{
    const m=await fixtureContext(tx),rows=[];
    for(const [owner,workspace]of [[uid,m.workspaceId],[otherUid,m.otherWorkspaceId]]){const path='workspaces/'+workspace,w=await tx.get(path),grant=await tx.get(path+'/entitlements/current'),site=await tx.get('published/'+workspace+'_site'),quiz=await tx.get('published/'+workspace+'_audit-quiz');if(w?.ownerUid!==owner||w.auditFixture!==hostname||grant?.source!=='complimentary'||grant.lifetime===true||[site,quiz].some(asset=>asset&&(asset.ownerUid!==owner||asset.workspaceId!==workspace)))throw new HttpError(409,'domain-audit-fixture-collision');const funnels=multi?await tx.list(path+'/funnels',{limit:26}):[],publishing=multi?await tx.get(path+'/publishing/current'):null;if(funnels.length>25||funnels.some(row=>row.data.ownerUid!==owner||row.data.workspaceId!==workspace))throw new HttpError(409,'domain-audit-fixture-collision');rows.push({path,workspace,grant,funnels,publishing});}
    const guard=(await protectedHash(tx,operator.uid))===m.baselineHash;
    for(const row of rows){tx.set(row.path+'/entitlements/current',{...row.grant,status:'revoked'});tx.delete('published/'+row.workspace+'_site');tx.delete('published/'+row.workspace+'_audit-quiz');for(const f of row.funnels)if(f.data.status==='published')tx.set(row.path+'/funnels/'+f.id,{...f.data,status:'draft',revision:f.data.revision+1});if(row.publishing)tx.set(row.path+'/publishing/current',{...row.publishing,publishedIds:[],revision:row.publishing.revision+1});}
    const cleanedAt=new Date().toISOString();tx.set(manifestPath,{...m,cleanedAt});audit(tx,operator.uid,'subscriber-domain-audit-cleaned',hostname);return {providerAttachmentAbsent:true,fixtureMembershipsRevoked:true,fixturePublicationsRemoved:true,protectedFounderRecordsUnchanged:guard,cleanedAt};
   });return res.status(200).json(result);
  }catch(error){return res.status(error instanceof HttpError?error.status:503).json({error:error instanceof HttpError?error.message:'domain-audit-unavailable'});}
  finally{if(db&&token&&manifestPath)await db.runTransaction(async tx=>{const m=await tx.get(manifestPath);if(m?.token===token)tx.set(manifestPath,{...m,token:null,leaseUntil:0});}).catch(()=>{});}
 };
}
