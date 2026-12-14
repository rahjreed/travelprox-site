import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
import {HttpError} from './http.js';
import {memberContext} from './member.js';
import {requireWorkspace} from './accounts.js';
import {readSnapshot} from './firestore.js';
import {trustedPreviewOrigin,validId} from './admin.js';
import {kitConfigured,kitRequest,kitTokens,revokeKit} from './kit-provider.js';
import {emptyKitSettings,kitLeadEligible} from './kit-queue.js';
export {kitConfigured};
export const kitCallback='https://preview.travelprox.com/api/kit?callback=1';
const hash=value=>createHash('sha256').update(value).digest('hex');
const connectionPath=ctx=>ctx.path+'/integrations/kit';
const locked=record=>(record?.lease?.until||0)>Date.now();
const assertFree=record=>{if(locked(record))throw new HttpError(409,'kit-busy-retry');};

export function encryptKit(value,workspaceId,key=process.env.TPX_KIT_TOKEN_KEY){
  if(!/^[0-9a-f]{64}$/i.test(key||''))throw new HttpError(503,'integration-not-configured');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);cipher.setAAD(Buffer.from(workspaceId));
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return {version:1,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')};
}
export function decryptKit(value,workspaceId,key=process.env.TPX_KIT_TOKEN_KEY){
  const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),Buffer.from(value.iv,'base64'));cipher.setAAD(Buffer.from(workspaceId));cipher.setAuthTag(Buffer.from(value.tag,'base64'));return JSON.parse(Buffer.concat([cipher.update(Buffer.from(value.data,'base64')),cipher.final()]).toString());
}
// Disconnect remains available after paid access expires. The same verified personal owner is still required.
async function ownContext(tx,uid){const profile=await tx.get('users/'+uid);if(!profile)throw new HttpError(404,'account-not-provisioned');const workspaceId=profile.personalWorkspaceId;await requireWorkspace(tx,uid,workspaceId);return {profile,workspaceId,path:'workspaces/'+workspaceId};}
async function quizChoices(tx,ctx){
  const [legacy,funnels]=await Promise.all([tx.get(ctx.path+'/state/quizzes'),tx.list(ctx.path+'/funnels',{limit:25})]);
  const drafts=await Promise.all(funnels.filter(f=>f.data.ownerUid===ctx.profile.uid&&f.data.workspaceId===ctx.workspaceId&&!f.data.archived).map(f=>tx.get(ctx.path+'/funnels/'+f.id+'/content/draft')));
  return [...new Map([...(legacy?.data||[]),...drafts.map(d=>d?.quiz).filter(Boolean)].map(q=>[q.id,{id:q.id,title:q.title,type:q.type}])).values()];
}
export async function kitStatus(db,uid){return readSnapshot(db,async tx=>{
  const ctx=await ownContext(tx,uid),record=await tx.get(connectionPath(ctx)),queue=await tx.get(ctx.path+'/kitQueue/current');
  let eligible=false,quizzes=[];try{await memberContext(tx,uid,true);eligible=true;quizzes=await quizChoices(tx,ctx);}catch(error){if(error.status!==403)throw error;}
  const connected=record?.status==='connected'&&!!record.connectionId&&!!record.accountId,totals={synced:0,suppressed:0,failed:0,...record?.totals};totals.failed+=queue?.overflow||0;
  return {configured:kitConfigured(),eligible,connected,requiresDisconnect:record?.status==='connected'&&!connected,status:record?.status==='connected'&&!connected?'reconnect-required':record?.status||'disconnected',accountName:record?.accountName||'',syncEnabled:kitConfigured()&&eligible&&connected&&!!record.settings&&record.settings.scope!=='off',settings:record?.settings||emptyKitSettings(),revision:record?.settingsRevision||0,pending:Object.keys(queue?.jobs||{}).length,lastResult:queue?.overflow?{status:'failed',error:'kit-queue-full-use-consented-csv',at:queue.overflowAt}:record?.lastResult||null,totals,revocationPending:!!record?.revocation,quizzes};
});}
export async function startKit(db,uid,origin='https://preview.travelprox.com'){
  if(!kitConfigured())throw new HttpError(503,'integration-not-configured');
  if(!trustedPreviewOrigin(origin))throw new HttpError(403,'invalid-origin');
  const nonce=randomBytes(32).toString('base64url'),attempt=hash(nonce),callback=origin+'/api/kit?callback=1';
  await db.runTransaction(async tx=>{const ctx=await memberContext(tx,uid,true),path=connectionPath(ctx),record=await tx.get(path);assertFree(record);if(record?.revocation)throw new HttpError(409,'kit-revocation-pending');if(record?.status==='connected')throw new HttpError(409,'kit-already-connected');tx.set('kitOAuth/'+attempt,{uid,workspaceId:ctx.workspaceId,callback,expiresAt:Date.now()+600000,used:false},true);tx.set(path,{...record,status:record?.status||'disconnected',oauthAttempt:attempt});});
  return {url:'https://api.kit.com/v4/oauth/authorize?'+new URLSearchParams({client_id:process.env.TPX_KIT_CLIENT_ID,response_type:'code',redirect_uri:callback,state:nonce}),nonce};
}
export async function finishKit(db,state,code,cookie,request=fetch){
  if(!kitConfigured())throw new HttpError(503,'integration-not-configured');
  if(typeof state!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(state)||cookie!==state||typeof code!=='string'||!code||code.length>4096)throw new HttpError(400,'invalid-oauth-state');
  const attempt=hash(state),statePath='kitOAuth/'+attempt;
  const session=await db.runTransaction(async tx=>{const current=await tx.get(statePath);if(!current||current.used||current.expiresAt<=Date.now())throw new HttpError(400,'expired-oauth-state');const ctx=await memberContext(tx,current.uid,true),record=await tx.get(connectionPath(ctx));if(ctx.workspaceId!==current.workspaceId||record?.oauthAttempt!==attempt)throw new HttpError(403,'workspace-access-denied');tx.set(statePath,{...current,used:true});return current;});
  const tokens=await kitTokens({grant_type:'authorization_code',code,redirect_uri:session.callback},request);
  try{
    const {account}=await kitRequest('account',{token:tokens.access_token},request);if(!Number.isSafeInteger(account?.id)||account.id<1)throw new HttpError(502,'kit-invalid-response');
    await db.runTransaction(async tx=>{const ctx=await memberContext(tx,session.uid,true),path=connectionPath(ctx),record=await tx.get(path),bindingPath='kitAccounts/'+hash(String(account.id)),binding=await tx.get(bindingPath);assertFree(record);if(ctx.workspaceId!==session.workspaceId||record?.oauthAttempt!==attempt)throw new HttpError(403,'workspace-access-denied');if(binding&&binding.workspaceId!==ctx.workspaceId)throw new HttpError(409,'kit-account-already-assigned');
      tx.set(bindingPath,{workspaceId:ctx.workspaceId});tx.set(path,{status:'connected',connectionId:randomUUID(),accountId:account.id,accountName:String(account.name||'Kit account').slice(0,150),tokens:encryptKit(tokens,ctx.workspaceId),connectedAt:Date.now(),settings:emptyKitSettings(),settingsRevision:(record?.settingsRevision||0)+1,totals:record?.totals||{synced:0,suppressed:0,failed:0}});
    });
  }catch(error){await revokeKit(tokens,request).catch(()=>{});throw error;}
  return {connected:true,syncEnabled:false};
}
// A durable workspace lease serializes refresh rotation, provider mutations and configuration changes.
export async function withKitConnection(db,uid,action,request=fetch){
  if(!kitConfigured())throw new HttpError(503,'integration-not-configured');
  const lease={id:randomUUID(),until:Date.now()+120000};
  const state=await db.runTransaction(async tx=>{const ctx=await memberContext(tx,uid,true),record=await tx.get(connectionPath(ctx));assertFree(record);if(record?.status!=='connected'||!record.connectionId||!record.accountId)throw new HttpError(409,'kit-connect-required');tx.set(connectionPath(ctx),{...record,lease});return {ctx,record:{...record,lease}};});
  const {ctx}=state;
  const update=async change=>db.runTransaction(async tx=>{await memberContext(tx,uid,true);const path=connectionPath(ctx),record=await tx.get(path);if(record?.lease?.id!==lease.id||record.connectionId!==state.record.connectionId||!locked(record))throw new HttpError(409,'kit-busy-retry');const next={...record,...change};tx.set(path,next);state.record=next;});
  let tokens;
  try{
    try{tokens=decryptKit(state.record.tokens,ctx.workspaceId);}catch{throw new HttpError(409,'kit-reconnect-required');}
    const refresh=async()=>{const fresh=await kitTokens({grant_type:'refresh_token',refresh_token:tokens.refresh_token},request);await update({tokens:encryptKit(fresh,ctx.workspaceId)});tokens=fresh;};
    if(!Number.isSafeInteger(tokens.expiresAt)||tokens.expiresAt<=Date.now()+60000)await refresh();
    const api=async(path,options={})=>{
      // Membership/lease/disconnect checked immediately before each external mutation/read.
      await readSnapshot(db,async tx=>{await memberContext(tx,uid,true);const current=await tx.get(connectionPath(ctx));if(current?.status!=='connected'||current.lease?.id!==lease.id||!locked(current))throw new HttpError(409,'kit-busy-retry');});
      try{return await kitRequest(path,{...options,token:tokens.access_token},request);}catch(error){if(error.status!==401)throw error;await refresh();return kitRequest(path,{...options,token:tokens.access_token},request);}
    };
    return await action({ctx,record:state.record,api,update});
  }catch(error){if(error.message==='kit-reconnect-required')await update({status:'reconnect-required'}).catch(()=>{});throw error;}
  finally{await db.runTransaction(async tx=>{const path=connectionPath(ctx),current=await tx.get(path);if(current?.lease?.id===lease.id)tx.set(path,{...current,lease:null});});}
}
export async function kitTags(db,uid,request=fetch){return withKitConnection(db,uid,async({api})=>{
  const data=await api('tags?per_page=100');if(!Array.isArray(data.tags))throw new HttpError(502,'kit-invalid-response');return {tags:data.tags.filter(t=>Number.isSafeInteger(t.id)&&t.id>0).map(t=>({id:String(t.id),name:String(t.name).slice(0,150)})),more:!!data.pagination?.has_next_page};
},request);}
export async function configureKit(db,uid,{settings,revision,acknowledged},request=fetch){
  if(!settings||Object.keys(settings).some(k=>!['scope','quizIds','tagIds'].includes(k))||!['off','travel','selected'].includes(settings.scope)||!Array.isArray(settings.quizIds)||settings.quizIds.length>25||settings.quizIds.some(id=>!validId(id))||!Array.isArray(settings.tagIds)||settings.tagIds.length>3||settings.tagIds.some(id=>typeof id!=='string'||!/^[1-9][0-9]{0,15}$/.test(id))||new Set(settings.tagIds).size!==settings.tagIds.length||!Number.isSafeInteger(revision)||settings.scope!=='off'&&acknowledged!==true)throw new HttpError(400,'invalid-integration-preferences');
  return withKitConnection(db,uid,async({ctx,record,api})=>{
    if(settings.tagIds.length){const {tags}=await api('tags?per_page=100');if(!Array.isArray(tags)||settings.tagIds.some(id=>!tags.some(t=>String(t.id)===id)))throw new HttpError(400,'kit-invalid-tag');}
    await db.runTransaction(async tx=>{await memberContext(tx,uid,true);const current=await tx.get(connectionPath(ctx)),choices=await quizChoices(tx,ctx);if(current?.lease?.id!==record.lease.id)throw new HttpError(409,'kit-busy-retry');if(current.settingsRevision!==revision)throw new HttpError(409,'save-conflict');if(settings.scope==='selected'&&(!settings.quizIds.length||settings.quizIds.some(id=>!choices.some(q=>q.id===id))))throw new HttpError(400,'kit-invalid-quiz');tx.set(connectionPath(ctx),{...current,settings:{scope:settings.scope,quizIds:settings.scope==='selected'?[...new Set(settings.quizIds)]:[],tagIds:settings.tagIds},settingsRevision:revision+1});});
    return {saved:true};
  },request);
}
export async function disconnectKit(db,uid,request=fetch){
  const state=await db.runTransaction(async tx=>{const ctx=await ownContext(tx,uid),path=connectionPath(ctx),record=await tx.get(path);assertFree(record);const revocation=record?.tokens||record?.revocation||null;const next={status:'disconnected',connectionId:randomUUID(),settings:emptyKitSettings(),settingsRevision:(record?.settingsRevision||0)+1,accountId:record?.accountId||null,revocation,totals:record?.totals||{synced:0,suppressed:0,failed:0}};tx.set(path,next);tx.set(ctx.path+'/kitQueue/current',{jobs:{}});return {ctx,next};});
  if(state.next.revocation){try{
    await revokeKit(decryptKit(state.next.revocation,state.ctx.workspaceId),request);
    await db.runTransaction(async tx=>{const path=connectionPath(state.ctx),record=await tx.get(path),bindingPath='kitAccounts/'+hash(String(state.next.accountId)),binding=await tx.get(bindingPath);if(record?.connectionId!==state.next.connectionId)return;tx.set(path,{...record,revocation:null});if(binding?.workspaceId===state.ctx.workspaceId)tx.delete(bindingPath);});
  }catch{return {connected:false,syncEnabled:false,revocationPending:true};}}
  return {connected:false,syncEnabled:false,revocationPending:false};
}
export async function drainKit(db,uid,request=fetch){
  return withKitConnection(db,uid,async({ctx,record,api})=>{
    const queuePath=ctx.path+'/kitQueue/current',jobRoot=ctx.path+'/kitJobs/';
    const jobs=await readSnapshot(db,async tx=>{const queue=await tx.get(queuePath);const ids=Object.keys(queue?.jobs||{});return (await Promise.all(ids.map(async id=>({id,job:await tx.get(jobRoot+id)})))).filter(({job})=>job&&job.nextAt<=Date.now()).sort((a,b)=>a.job.createdAt-b.job.createdAt).slice(0,2);});
    let processed=0;
    for(const {id,job}of jobs){
      let outcome='synced',code='',retryAt=0;
      try{
        const lead=await readSnapshot(db,tx=>tx.get(ctx.path+'/members/'+uid+'/leads/'+id));
        if(job.connectionId!==record.connectionId||job.settingsRevision!==record.settingsRevision||!kitLeadEligible(lead,record.settings))outcome='suppressed';
        else{
          const email=lead.email.trim().toLowerCase(),found=await api('subscribers?'+new URLSearchParams({email_address:email,status:'all',per_page:'100'}));
          if(!Array.isArray(found.subscribers))throw new HttpError(502,'kit-invalid-response');
          const matches=found.subscribers.filter(s=>typeof s.email_address==='string'&&s.email_address.toLowerCase()===email);
          // Never reactivate an unsubscribed, bounced, complained or unconfirmed contact, or tag them into an automation.
          if(matches.some(s=>s.state!=='active'))outcome='suppressed';
          else{
            const subscriber=matches[0]||(await api('subscribers',{method:'POST',data:{email_address:email,first_name:lead.name.trim().split(/\s+/)[0].slice(0,100),state:'active'}})).subscriber;
            if(!Number.isSafeInteger(subscriber?.id)||subscriber.id<1||typeof subscriber.email_address!=='string'||subscriber.email_address.toLowerCase()!==email)throw new HttpError(502,'kit-invalid-response');
            if(subscriber.state!=='active')outcome='suppressed';
            else for(const tag of record.settings.tagIds){
              // Fresh status before each tag also respects unsubscription between lookup/create and tagging.
              const current=await api('subscribers/'+subscriber.id);if(current.subscriber?.state!=='active'){outcome='suppressed';break;}
              await api('tags/'+tag+'/subscribers/'+subscriber.id,{method:'POST',data:{}});
            }
          }
        }
      }catch(error){code=error.message?.startsWith('kit-')?error.message:'kit-temporary-failure';outcome='failed';if(code!=='kit-reconnect-required'&&(error.status===429||!error.status||error.status>=500||error.status===409)&&job.attempts<5){outcome='pending';retryAt=Date.now()+Math.max((error.retryAfter||0)*1000,Math.min(3600000,30000*2**job.attempts));}}
      await db.runTransaction(async tx=>{const path=connectionPath(ctx),current=await tx.get(path),queue=await tx.get(queuePath)||{jobs:{}};if(current?.lease?.id!==record.lease.id||!locked(current))throw new HttpError(409,'kit-busy-retry');const result={...job,status:outcome,attempts:job.attempts+1,error:code,nextAt:retryAt,updatedAt:Date.now()};if(outcome!=='pending')delete queue.jobs[id];tx.set(jobRoot+id,result);tx.set(queuePath,queue);const totals={...current.totals};if(outcome!=='pending')totals[outcome]=(totals[outcome]||0)+1;tx.set(path,{...current,...(code==='kit-reconnect-required'?{status:'reconnect-required'}:{}),totals,lastResult:{status:outcome,error:code,at:Date.now()}});});
      processed++;
      if(code==='kit-reconnect-required')break;
    }
    return {processed};
  },request);
}
// Public lead capture is durable before this bounded background work starts. No contact data is returned publicly.
export async function syncKitPublication(db,id,request=fetch){
  if(!kitConfigured()||!validId(id))return;
  const asset=await readSnapshot(db,tx=>tx.get('published/'+id));if(!asset?.ownerUid)return;
  try{await drainKit(db,asset.ownerUid,request);}catch(error){if(![403,409].includes(error.status))console.warn('TPX Kit sync deferred');}
}
