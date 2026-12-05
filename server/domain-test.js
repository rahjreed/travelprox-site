import {createHash} from 'node:crypto';
import {body,HttpError,previewOnly} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
import {provisionIndividual} from './accounts.js';
import {saveMemberState,publishAsset} from './member.js';
import {customDomainAction,customDomainId,readCustomDomain} from './custom-domains.js';
import {controlledTestHostname,isControlledTestHost,mutationWindow} from './domain-test-scope.js';
import {integrationConfig,integrationAccessToken,installationPath} from './vercel-integration.js';
import {domainAutomationConfig,domainVerificationAdapters} from './domain-verification.js';
import {ensureDomainFresh} from './domain-maintenance.js';

export function createDomainTestHandler({identity,connect,env=process.env}={}){
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  try{
   previewOnly();
   if(req.headers.host!=='preview.travelprox.com'||req.method!=='POST'||req.headers.origin!=='https://preview.travelprox.com')throw new HttpError(403,'domain-test-origin-denied');
   const user=await identity(req),db=await connect();
   await db.runTransaction(tx=>requireSuperAdmin(tx,user.uid));
   const input=body(req,['operation']);
   if(!['health','prepare','inspect','verify','revalidate','evidence','disconnect','cleanup'].includes(input.operation))throw new HttpError(400,'invalid-operation');
   const host=controlledTestHostname;
   if(!isControlledTestHost(host,env))throw new HttpError(503,'domain-test-not-configured');
   const manifestPath='platformDomainTests/'+customDomainId(host),uid='domain-test-'+createHash('sha256').update(user.uid+':'+host).digest('hex').slice(0,32);
   const manifest=await db.runTransaction(async tx=>{
    await requireSuperAdmin(tx,user.uid);
    const current=await tx.get(manifestPath);
    if(current&&(current.operatorUid!==user.uid||current.uid!==uid||current.hostname!==host))throw new HttpError(409,'domain-test-owner-mismatch');
    if(current?.nextOperationAt>Date.now())throw new HttpError(429,'domain-test-rate-limited');
    if(input.operation==='health'&&current?.nextHealthAt>Date.now())throw new HttpError(429,'domain-test-rate-limited');
    tx.set(manifestPath,{...current,operatorUid:user.uid,uid,hostname:host,nextOperationAt:Date.now()+3000,nextHealthAt:input.operation==='health'?Date.now()+30000:current?.nextHealthAt||0});
    return current;
   });
   if(input.operation==='health'){
    const auth=integrationConfig(env);if(!auth)throw new HttpError(503,'vercel-auth-not-configured');
    // Exercise the real automatic renewal path with a stricter operator-only
    // validity threshold, then confirm the default path reuses the verified cache.
    const first=await integrationAccessToken(db,auth,{minimumValidityMs:7200000});
    const second=await integrationAccessToken(db,auth);
    if(first!==second)throw new HttpError(503,'domain-token-cache-check-failed');
    const installed=await db.get(installationPath),cache=await db.get('vercelIntegrationTokens/'+installed.installationId);
    await db.runTransaction(async tx=>{await requireSuperAdmin(tx,user.uid);audit(tx,user.uid,'domain-test-token-renewal',host);});
    return res.status(200).json({renewalVerified:true,cachedReuseVerified:true,tokenExpiresAt:new Date(cache.expiresAt).toISOString(),mutationsEnabled:mutationWindow(host,env)});
   }
   const now=Date.now();
   if(input.operation==='prepare'){
    const account=await provisionIndividual(db,{uid,name:'CD2B isolated validation',email:uid+'@example.invalid'}),path='workspaces/'+account.workspaceId;
    if(!manifest?.workspaceId){
     await db.runTransaction(async tx=>{await requireSuperAdmin(tx,user.uid);tx.set(path+'/entitlements/current',{status:'active',source:'complimentary',plan:'business',lifetime:false,validUntil:new Date(now+86400000).toISOString()});});
     const quiz={id:'domain-validation',type:'travel',brand:'TPX Domain Validation',title:'Choose your test destination',intro:'Isolated Preview validation; no purchase or marketing emails.',questions:[{text:'Which test trip?',options:[{text:'Beach',result:0},{text:'City',result:1}]}],results:[{title:'Beach test',description:'Validation complete.'},{title:'City test',description:'Validation complete.'}],cta:'This is a temporary test.'};
     if(!await db.get(path+'/state/quizzes'))await saveMemberState(db,uid,{resource:'quizzes',data:[quiz],revision:0});await publishAsset(db,uid,{type:'quiz',quizId:quiz.id,publish:true});
     if(!await db.get(path+'/state/website'))await saveMemberState(db,uid,{resource:'website',data:{template:'travel-education',brandName:'TPX Isolated Domain Test',primary:'#0f172a',accent:'#fbbf24',domain:host,whiteLabel:true,quiz:quiz.id},revision:0});await publishAsset(db,uid,{type:'site',publish:true});
     if(!await db.get(path+'/state/links'))await saveMemberState(db,uid,{resource:'links',data:[{id:'domain-campaign',name:'CD2B Gold campaign',type:'quiz',quizId:quiz.id}],revision:0});
     await db.runTransaction(async tx=>{await requireSuperAdmin(tx,user.uid);tx.set(manifestPath,{operatorUid:user.uid,uid,hostname:host,workspaceId:account.workspaceId,nextOperationAt:now+3000});audit(tx,user.uid,'domain-test-prepared',host);});
    }
    let state=await customDomainAction(db,uid,{action:'domain',operation:'claim',hostname:host},{operatorUid:user.uid});
    if(state.domain.status==='connected')return res.status(200).json(state);
    state=await customDomainAction(db,uid,{action:'domain',operation:'challenge',hostname:host,revision:state.domain.revision},{operatorUid:user.uid});
    return res.status(200).json(state);
   }
   if(!manifest?.workspaceId)throw new HttpError(409,'domain-test-prepare-required');
   const state=await readCustomDomain(db,uid);
   if(input.operation==='inspect')return res.status(200).json(state);
   if(input.operation==='evidence'){
    const profile=await db.get('users/'+uid),workspace=await db.get('workspaces/'+manifest.workspaceId);
    if(profile?.personalWorkspaceId!==manifest.workspaceId||workspace?.ownerUid!==uid)throw new HttpError(409,'domain-test-owner-mismatch');
    const path='workspaces/'+manifest.workspaceId,leads=await db.list(path+'/members/'+uid+'/leads',{limit:10}),analytics=await db.get(path+'/state/analytics');
    return res.status(200).json({leads:leads.map(row=>({id:row.id,source:row.data.source,contactConsent:row.data.contactConsent,marketingConsent:row.data.marketingConsent})),analytics:analytics?.data||null,siteId:manifest.workspaceId+'_site',quizId:manifest.workspaceId+'_domain-validation'});
   }
   if(input.operation==='verify'){
    const automation=domainVerificationAdapters(domainAutomationConfig(env),db);
    return res.status(200).json(await customDomainAction(db,uid,{action:'domain',operation:'verify',hostname:host,revision:state.domain.revision},{operatorUid:user.uid,automation}));
   }
   if(input.operation==='revalidate'){
    await db.runTransaction(async tx=>{await requireSuperAdmin(tx,user.uid);const path='customDomains/'+customDomainId(host),claim=await tx.get(path);if(claim?.ownerUid!==uid||claim.status!=='connected')throw new HttpError(409,'domain-test-not-connected');tx.set(path,{...claim,provider:{...claim.provider,nextCheckAt:0}});});
    await ensureDomainFresh(db,host);return res.status(200).json(await readCustomDomain(db,uid));
   }
   if(input.operation==='disconnect')return res.status(200).json(await customDomainAction(db,uid,{action:'domain',operation:'disconnect',hostname:host,revision:state.domain.revision},{operatorUid:user.uid}));
   const automation=domainVerificationAdapters(domainAutomationConfig(env),db);
   if(!automation||state.domain.status!=='disconnected')throw new HttpError(409,'domain-test-disconnect-first');
   const result=await automation.verifyDomain.remove(host,()=>db.runTransaction(async tx=>{
    await requireSuperAdmin(tx,user.uid);const claim=await tx.get('customDomains/'+customDomainId(host));
    if(claim?.ownerUid!==uid||claim.workspaceId!==manifest.workspaceId||claim.status!=='disconnected'||claim.revision!==state.domain.revision)throw new HttpError(409,'domain-claim-changed');
   }));
   await db.runTransaction(async tx=>{
    await requireSuperAdmin(tx,user.uid);const path='workspaces/'+manifest.workspaceId,workspace=await tx.get(path),grant=await tx.get(path+'/entitlements/current');
    const site=await tx.get('published/'+manifest.workspaceId+'_site'),quiz=await tx.get('published/'+manifest.workspaceId+'_domain-validation');
    if(workspace?.ownerUid!==uid||grant?.source!=='complimentary'||grant.lifetime===true||[site,quiz].some(asset=>asset&&(asset.ownerUid!==uid||asset.workspaceId!==manifest.workspaceId)))throw new HttpError(409,'domain-test-owner-mismatch');
    tx.set(path+'/entitlements/current',{...grant,status:'revoked'});tx.delete('published/'+manifest.workspaceId+'_site');tx.delete('published/'+manifest.workspaceId+'_domain-validation');
    audit(tx,user.uid,'domain-test-attachment-removed',host);
   });
   return res.status(200).json(result);
  }catch(error){return res.status(error instanceof HttpError?error.status:503).json({error:error instanceof HttpError?error.message:'domain-test-unavailable'});}
 };
}
