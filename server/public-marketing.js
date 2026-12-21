import {prepareKitLead} from './kit-queue.js';
import {vacationFitTemplate,hasVacationFit} from '../public/member/premium-funnel-template.js';
import {storedAnswers} from './answer-rows.js';
import {effectiveEntitlements} from './accounts.js';
import {readSnapshot} from './firestore.js';
import {createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {validId} from './admin.js';
import {memberContext} from './member.js';
import {rewardState,award,digest} from './rewards.js';
import {resolveFunnelPublication} from './funnels.js';
import {publicWriteBudget} from './public-rate-limit.js';

export async function publicContext(tx,id) {
  if(!validId(id))throw new HttpError(400,'invalid-public-id');
  const asset=await tx.get('published/'+id);
  if(!asset)throw new HttpError(404,'publication-unavailable');
  try {const [profile,entitlements]=await Promise.all([tx.get('users/'+asset.ownerUid),effectiveEntitlements(tx,asset.ownerUid,asset.workspaceId)]);if(!profile||profile.personalWorkspaceId!==asset.workspaceId||!entitlements.active||entitlements.funnels<1)throw new Error('owner-mismatch');const context={profile,workspaceId:asset.workspaceId,entitlements,path:'workspaces/'+asset.workspaceId};if(asset.funnelId)return {...context,...await resolveFunnelPublication(tx,asset,context)};if(asset.type==='site'&&asset.data.template===vacationFitTemplate&&!hasVacationFit(entitlements))throw new Error('template-unavailable');if(asset.type==='quiz'){const drafts=await tx.get(context.path+'/state/quizzes');if(!drafts?.data?.slice(0,context.entitlements.funnels).some(q=>q.id===asset.data.id))throw new Error('slot-unavailable');}return {asset,...context};}
  catch(error){if(error.status===503||error.message?.startsWith('firestore:'))throw error;throw new HttpError(404,'publication-unavailable');}
}
export async function readPublication(db,id) {
  return readSnapshot(db,async tx=>{
    const ctx=await publicContext(tx,id),{asset,workspaceId,entitlements}=ctx;
    if(asset.type==='site')return {type:'site',data:{...asset.data,whiteLabel:entitlements.whiteLabel&&asset.data.whiteLabel},quizId:asset.funnelId?ctx.quizId:asset.data.quiz?workspaceId+'_'+asset.data.quiz:null,...(asset.funnelId?{funnelId:ctx.funnelId,publicationRevision:ctx.publicationRevision,entryPath:ctx.entryPath}:{})};
    const q=asset.data;
    let site=!asset.funnelId&&entitlements.whiteLabel?await tx.get('published/'+workspaceId+'_site'):null;
    if(site?.funnelId){try{site=(await resolveFunnelPublication(tx,site,ctx)).asset;}catch(error){if(error.status!==404)throw error;site=null;}}
    const whiteLabel=asset.funnelId?Boolean(ctx.funnelWhiteLabel):Boolean(entitlements.whiteLabel&&site?.type==='site'&&site.workspaceId===workspaceId&&site.ownerUid===asset.ownerUid&&site.data?.whiteLabel===true);
    return {type:'quiz',...(asset.funnelId?{funnelId:ctx.funnelId,publicationRevision:ctx.publicationRevision,entryPath:ctx.entryPath}:{}),data:{title:q.title,intro:q.intro,brand:q.brand,whiteLabel,...(asset.funnelId?ctx.funnelColors:{}),questions:q.questions.map(question=>({text:question.text,options:question.options.map(option=>option.text)}))}};
  });
}
const validSource=v=>typeof v==='string'&&/^[a-zA-Z0-9 _.-]{0,80}$/.test(v);
export async function recordMarketing(db,input,visitor=null,budget=null) {
  if(!['view','submit'].includes(input.action)||!validId(input.eventId)||!validSource(input.source||''))throw new HttpError(400,'invalid-event');
  return db.runTransaction(async tx=>{
    const context=await publicContext(tx,input.id),{asset,path}=context;
    if(asset.funnelId&&input.action==='submit'&&input.publicationRevision!==context.publicationRevision)throw new HttpError(409,'funnel-publication-changed');
    const fingerprint=createHash('sha256').update(JSON.stringify(input)).digest('hex'),eventPath=path+'/marketingEvents/'+input.eventId;
    const previous=await tx.get(eventPath);
    if(previous){if(previous.fingerprint!==fingerprint)throw new HttpError(409,'event-conflict');return previous.result;}
    const [reserve,summary,funnelSummary]=await Promise.all([budget?publicWriteBudget(tx,path,input.id,input.action,budget):null,tx.get(path+'/state/analytics'),asset.funnelId?tx.get(path+'/funnelStats/'+context.funnelId):null]);
    const stats=summary?.data||{views:0,submissions:0,leads:0,sources:{}};
    const funnelStats=asset.funnelId?(funnelSummary||{views:0,submissions:0,leads:0,sources:{}}):null;
    const now=new Date().toISOString(),source=(input.source||'direct').trim()||'direct';
    const result={ok:true};let lead=null;
    if(input.action==='submit') {
      const q=asset.data;
      if(asset.type!=='quiz'||!Array.isArray(input.answers)||input.answers.length!==q.questions.length||input.answers.some((answer,i)=>!Number.isInteger(answer)||answer<0||answer>=q.questions[i].options.length)||typeof input.contactConsent!=='boolean'||typeof input.marketingConsent!=='boolean')throw new HttpError(400,'invalid-response');
      const scores=q.results.map(()=>0),votes=input.answers.map((answer,i)=>q.questions[i].options[answer].result);votes.forEach(i=>scores[i]++);
      const winning= votes.find(i=>scores[i]===Math.max(...scores)),response={...q.results[winning],cta:q.cta};
      result.result=response;
      if(!input.contactConsent)throw new HttpError(400,'contact-consent-required');
      if(typeof input.name!=='string'||!input.name.trim()||input.name.length>150||typeof input.email!=='string'||input.email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))throw new HttpError(400,'invalid-contact');
      {
        lead={ownerUid:asset.ownerUid,name:input.name.trim(),email:input.email.trim(),phone:'',type:q.type==='business'?'Business prospect':'Traveler',quiz:q.title,result:response.title,quizId:q.id,status:'New',notes:'',follow:'',revision:0,createdAt:now,date:now.slice(0,10),source,consent:['Email'],contactConsent:true,marketingConsent:input.marketingConsent===true,consentAt:now,noticeVersion:'tpx-contact-v1',responses:storedAnswers(q.questions,input.answers),...(asset.funnelId?{funnelId:context.funnelId,publicationRevision:context.publicationRevision,entryPath:context.entryPath}:{})};
      }
      stats.submissions++;if(lead)stats.leads++;
    } else stats.views++;
    const sourceKey=createHash('sha256').update(source).digest('hex').slice(0,16);
    if(Object.keys(stats.sources).length<100||stats.sources[sourceKey]){
      const row=stats.sources[sourceKey]||{name:source,views:0,submissions:0,leads:0};row[input.action==='view'?'views':'submissions']++;if(lead)row.leads++;stats.sources[sourceKey]=row;
    }
    if(funnelStats){funnelStats[input.action==='view'?'views':'submissions']++;if(lead)funnelStats.leads++;if(Object.keys(funnelStats.sources).length<100||funnelStats.sources[sourceKey]){const row=funnelStats.sources[sourceKey]||{name:source,views:0,submissions:0,leads:0};row[input.action==='view'?'views':'submissions']++;if(lead)row.leads++;funnelStats.sources[sourceKey]=row;}}
    // A typed address alone is not evidence of a real prospect. Reward only a
    // verified signed-in respondent whose email matches, once per identity/address.
    let rewards=null,receiptPath=null;
    const normalize=email=>email.trim().toLowerCase().replace(/\+[^@]*(?=@)/,'').replace(/^([^@]+)@(googlemail\.com)$/,'$1@gmail.com').replace(/^([^@]+)@gmail\.com$/,(_,local)=>local.replaceAll('.','')+'@gmail.com');
    if(lead&&visitor&&visitor.uid!==asset.ownerUid&&normalize(visitor.email)===normalize(lead.email)&&normalize(lead.email)!==normalize(context.profile.email)){
      receiptPath=path+'/activityReceipts/lead-'+digest(normalize(lead.email));
      const [receipt,identityReceipt,ledger]=await Promise.all([tx.get(receiptPath),tx.get(path+'/activityReceipts/visitor-'+digest(visitor.uid)),rewardState(tx,path)]);
      if(!receipt&&!identityReceipt&&award(ledger,'lead',now,{repeat:true}))rewards=ledger;
    }
    // NTTS Preview promises private TPX collection without external email transfer.
    const nttsBinding=lead?.quizId==='ntts-flight-plan'?await tx.get('platformWorkspaces/ntts'):null;
    const privateNtts=nttsBinding?.ownerUid===asset.ownerUid&&nttsBinding?.workspaceId===context.workspaceId;
    const enqueueKit=privateNtts?()=>{}:await prepareKitLead(tx,context,lead,input.eventId);
    reserve?.();
    enqueueKit();
    if(rewards){tx.set(receiptPath,{at:now,kind:'lead'});tx.set(path+'/activityReceipts/visitor-'+digest(visitor.uid),{at:now,kind:'lead'});tx.set(path+'/state/accomplishments',rewards);}
    if(lead)tx.set(path+'/members/'+asset.ownerUid+'/leads/'+input.eventId,lead,true);
    tx.set(path+'/state/analytics',{data:stats,updatedAt:now});
    if(funnelStats)tx.set(path+'/funnelStats/'+context.funnelId,funnelStats);
    tx.set(eventPath,{fingerprint,result,type:input.action,quiz:asset.type==='quiz'?asset.data.title:null,answers:input.action==='submit'?storedAnswers(asset.data.questions,input.answers):[],source,createdAt:now,...(asset.funnelId?{funnelId:context.funnelId,publicationRevision:context.publicationRevision,entryPath:context.entryPath}:{})},true);
    return result;
  });
}
export async function resolveSmartLink(db,id,linkId) {
  if(!validId(linkId))throw new HttpError(400,'invalid-link');
  return readSnapshot(db,async tx=>{
    const context=await publicContext(tx,id),links=await tx.get(context.path+'/state/links'),link=links?.data?.find(item=>item.id===linkId);
    if(!link)throw new HttpError(404,'link-unavailable');
    const target=link.type==='funnel'?link.publicationId:context.workspaceId+(link.type==='site'?'_site':'_'+link.quizId);
    const resolved=await publicContext(tx,target);if(resolved.workspaceId!==context.workspaceId||resolved.asset.ownerUid!==context.asset.ownerUid)throw new HttpError(404,'link-unavailable');
    return {url:(link.type==='quiz'?'/q/?id=':'/p/?id=')+target+'&utm_source='+encodeURIComponent(link.name)};
  });
}
