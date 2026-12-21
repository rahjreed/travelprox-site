import {arcadeSlotsUsed} from './arcade-quota.js';
import {vacationFitTemplate,hasVacationFit,vacationFitDraft} from '../public/member/premium-funnel-template.js';
import {randomUUID,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {memberContext,validateWebsite,validateQuizzes} from './member.js';
import {publicationMedia,publishWebsiteMedia} from './publication-media.js';
import {validId} from './admin.js';
import {rewardState,award} from './rewards.js';

export const draftLimit=25;
export const reservedFunnelSlugs=new Set(['api','auth','login','logout','signin','signup','register','dashboard','dashboard-preview','super-admin','admin','account','billing','checkout','payment','payments','p','q','go','quiz','member','domain-assets','domain-site','domain-quiz','domain-link','assets','static','public','_next','_vercel','vercel','firebase','robots','sitemap','favicon','manifest','marketing-hub','blog','academy','prompterson','coconut-escape','arcade-pwa','support','legal','privacy','terms','www','preview']);
export function funnelSlug(value){
 if(typeof value!=='string'||value.length>60||!/^\/?[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*\/?$/.test(value))throw new HttpError(400,'invalid-funnel-path');
 const slug=value.replace(/^\/|\/$/g,'').toLowerCase();if(!slug||reservedFunnelSlugs.has(slug)||slug.startsWith('vercel-'))throw new HttpError(400,'reserved-funnel-path');return slug;
}
export function funnelPath(pathname){
 if(pathname==='/quiz'||pathname==='/quiz/')return {slug:'',quiz:true};
 const match=/^\/([a-zA-Z0-9-]+)(\/quiz)?\/?$/.exec(pathname);if(!match)return null;
 try{return {slug:funnelSlug(match[1]),quiz:!!match[2]};}catch{return null;}
}
const base=(ctx,id)=>ctx.path+'/funnels/'+id;
const now=()=>new Date().toISOString();
const canonical=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v;
const checksum=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const embeddedId=id=>'quiz-'+id;
const publicIds=(ctx,id)=>({site:id==='primary'?ctx.workspaceId+'_site':ctx.workspaceId+'_f_'+id+'_site',quiz:ctx.workspaceId+'_f_'+id+'_quiz'});
export const effectiveFunnelIds=(manifest,entitlements)=>entitlements.active?(manifest?.publishedIds||[]).filter(id=>hasVacationFit(entitlements)||!manifest?.premiumIds?.includes(id)).slice(0,entitlements.funnels):[];
const idCheck=id=>{if(!validId(id))throw new HttpError(400,'invalid-funnel');};
async function context(tx,uid){return memberContext(tx,uid);}
async function owned(tx,ctx,id){idCheck(id);const meta=await tx.get(base(ctx,id));if(!meta||meta.workspaceId!==ctx.workspaceId||meta.ownerUid!==ctx.profile.uid)throw new HttpError(404,'funnel-not-found');return meta;}
function name(value){if(typeof value!=='string'||!value.trim()||value.length>100)throw new HttpError(400,'invalid-funnel-name');return value.trim();}
function content(data,id,entitlements,{publishing=false,root=false}={}){
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['website','quiz'].includes(k))||Buffer.byteLength(JSON.stringify(data))>740000)throw new HttpError(400,'invalid-funnel-content');
 let quiz=data.quiz?structuredClone(data.quiz):null;if(quiz){quiz.id=embeddedId(id);validateQuizzes([quiz],1);}
 let website=data.website?validateWebsite({...data.website,quiz:quiz?.id||''},publishing?entitlements:{...entitlements,whiteLabel:true,customDomain:true}):null;
 if(publishing&&(!website||(!quiz&&!root)))throw new HttpError(409,'funnel-not-ready');return {website,quiz};
}
function pointer(ctx,id,type){return {type:type==='site'?'site':'quiz',workspaceId:ctx.workspaceId,ownerUid:ctx.profile.uid,funnelId:id,schemaVersion:2};}
function revision(actual,expected){if(!Number.isSafeInteger(expected)||expected!==actual)throw new HttpError(409,'save-conflict');}
function idempotency(input){if(!validId(input.operationId))throw new HttpError(400,'operation-id-required');}

export async function migrateFunnels(db,uid,{dryRun=false}={}){
 return db.runTransaction(async tx=>{
  const ctx=await context(tx,uid),manifestPath=ctx.path+'/publishing/current',existing=await tx.get(manifestPath);
  if(!dryRun&&ctx.entitlements.funnels<1)throw new HttpError(403,'membership-required');
  if(existing){if(existing.schemaVersion!==1)throw new HttpError(409,'funnel-migration-review-required');return {migrated:true,alreadyMigrated:true};}
  const website=await tx.get(ctx.path+'/state/website'),quizzes=await tx.get(ctx.path+'/state/quizzes'),site=await tx.get('published/'+ctx.workspaceId+'_site');
  if(site&&(site.ownerUid!==uid||site.workspaceId!==ctx.workspaceId||site.funnelId))throw new HttpError(409,'funnel-migration-review-required');
  const publishedQuiz=site?.data?.quiz?await tx.get('published/'+ctx.workspaceId+'_'+site.data.quiz):null;
  if(publishedQuiz&&(publishedQuiz.ownerUid!==uid||publishedQuiz.workspaceId!==ctx.workspaceId||publishedQuiz.type!=='quiz'))throw new HttpError(409,'funnel-migration-review-required');
  const draftQuiz=quizzes?.data?.find(q=>q.id===website?.data?.quiz)||null,stamp=now(),id='primary',meta={id,emptyPrimary:!website?.data&&!site,name:'Primary website',slug:'',root:true,workspaceId:ctx.workspaceId,ownerUid:uid,revision:0,status:site?'published':'draft',createdAt:stamp,updatedAt:stamp};
  // Draft and public versions are copied separately. Standalone quizzes are never rewritten.
  const draft=content({website:website?.data||null,quiz:draftQuiz},id,ctx.entitlements,{root:true});
  const snapshot=site?content({website:site.data,quiz:publishedQuiz?.data||null},id,ctx.entitlements,{root:true}):null;
  if(dryRun)return {migrationRequired:true,rootPublished:!!site,websiteDraftRevision:website?.revision||0,standaloneQuizCount:quizzes?.data?.length||0,missingPublishedQuiz:!!site?.data?.quiz&&!publishedQuiz,writes:0};
  const originals=ctx.path+'/migrations/multiFunnelV1/sources/';
  tx.set(originals+'websiteDraft',{original:website},true);tx.set(originals+'websitePublication',{original:site},true);
  tx.set(base(ctx,id),meta,true);tx.set(base(ctx,id)+'/content/draft',{...draft,revision:0,updatedAt:stamp},true);
  if(snapshot){tx.set(base(ctx,id)+'/publications/current',{...snapshot,revision:1,publishedAt:stamp},true);const ids=publicIds(ctx,id);tx.set('published/'+ids.site,pointer(ctx,id,'site'));tx.set('published/'+ids.quiz,pointer(ctx,id,'quiz'));}
  tx.set(manifestPath,{schemaVersion:1,rootFunnelId:id,draftCount:1,publishedIds:site?[id]:[],...(snapshot?.website?.template===vacationFitTemplate?{premiumIds:[id]}:{}),revision:1});
  tx.set(ctx.path+'/migrations/multiFunnelV1',{status:'complete',schemaVersion:1,sourceWebsiteRevision:website?.revision||0,sourceQuizRevision:quizzes?.revision||0,sourceHashes:{websiteDraft:checksum(website),websitePublication:checksum(site),quizzes:checksum(quizzes)},completedAt:stamp},true);
  return {migrated:true,alreadyMigrated:false};
 });
}

export async function readFunnels(db,uid,id){
 return db.runTransaction(async tx=>{
  const ctx=await context(tx,uid),manifest=await tx.get(ctx.path+'/publishing/current');
  const premiumTemplates=hasVacationFit(ctx.entitlements);
  if(!manifest){const legacy=await tx.get(ctx.path+'/state/website');return {migrationRequired:true,legacyPreviewAvailable:!!legacy?.data,items:[],limit:ctx.entitlements.funnels,draftLimit,premiumTemplates};}
  const active=effectiveFunnelIds(manifest,ctx.entitlements),arcadePublished=Math.min(await arcadeSlotsUsed(tx,ctx),Math.max(0,ctx.entitlements.funnels-active.length)),rows=await tx.list(ctx.path+'/funnels',{limit:draftLimit+1});
  if(rows.length>draftLimit)throw new HttpError(409,'funnel-migration-review-required');
  const items=rows.map(({id,data})=>{if(data.ownerUid!==uid||data.workspaceId!==ctx.workspaceId)throw new HttpError(409,'funnel-owner-mismatch');return {...data,id,active:active.includes(id),paused:manifest.publishedIds.includes(id)&&!active.includes(id),...publicIds(ctx,id)};});
  const selected=id?await owned(tx,ctx,id):null,draft=selected?await tx.get(base(ctx,id)+'/content/draft'):null;
  return {migrationRequired:false,items,selected,draft,limit:ctx.entitlements.funnels,draftLimit,premiumTemplates,published:active.length+arcadePublished,websitePublished:active.length,arcadePublished,manifestRevision:manifest.revision};
 });
}

export async function funnelAction(db,uid,input,{upload=publicationMedia()}={}){
 const fields={review:[],migrate:[],create:['name','slug','sourceId','operationId','template'],save:['id','revision','data'],publish:['id','revision','operationId'],unpublish:['id','revision','operationId'],swap:['id','outgoingId','revision','outgoingRevision','operationId'],rename:['id','revision','slug'],priority:['ids','manifestRevision']};
 if(!input||!Object.hasOwn(fields,input.operation)||Object.keys(input).some(k=>!['action','operation',...fields[input.operation]].includes(k)))throw new HttpError(400,'invalid-funnel-operation');
 if(['migrate','review'].includes(input.operation))return migrateFunnels(db,uid,{dryRun:input.operation==='review'});
 const newId=randomUUID(),stamp=now();
 return db.runTransaction(async tx=>{
  const ctx=await context(tx,uid),manifestPath=ctx.path+'/publishing/current',manifest=await tx.get(manifestPath);if(!manifest)throw new HttpError(409,'funnel-migration-required');
  const active=effectiveFunnelIds(manifest,ctx.entitlements),hasSlots=ctx.entitlements.funnels>0;
  if(!hasSlots)throw new HttpError(403,'membership-required');
  if(['create','publish','unpublish','swap'].includes(input.operation))idempotency(input);
  const receiptPath=input.operationId?ctx.path+'/funnelOperations/'+input.operationId:null,receipt=receiptPath?await tx.get(receiptPath):null;
  const fingerprint=JSON.stringify(input);if(receipt){if(receipt.fingerprint!==fingerprint)throw new HttpError(409,'operation-conflict');return receipt.result;}
  const finish=result=>{if(receiptPath)tx.set(receiptPath,{fingerprint,result,at:stamp},true);return result;};
  if(input.operation==='create'){
   if(manifest.draftCount>=draftLimit)throw new HttpError(409,'funnel-draft-limit');const slug=funnelSlug(input.slug),path=ctx.path+'/funnelPaths/'+slug,claimed=await tx.get(path);
   if(claimed)throw new HttpError(409,'funnel-path-unavailable');
   const title=name(input.name);
   let draft={website:null,quiz:null};
   if(input.template!==undefined){
    if(input.template!==vacationFitTemplate||input.sourceId)throw new HttpError(400,'invalid-funnel-template');
    draft=content(vacationFitDraft(title),newId,ctx.entitlements);
   }
   if(input.sourceId){await owned(tx,ctx,input.sourceId);const source=await tx.get(base(ctx,input.sourceId)+'/content/draft');draft=content(source?{website:source.website,quiz:source.quiz}:draft,newId,ctx.entitlements);}
   const meta={id:newId,name:title,slug,root:false,workspaceId:ctx.workspaceId,ownerUid:uid,status:'draft',revision:0,createdAt:stamp,updatedAt:stamp};
   tx.set(base(ctx,newId),meta,true);tx.set(base(ctx,newId)+'/content/draft',{...draft,revision:0,updatedAt:stamp},true);tx.set(path,{funnelId:newId,status:'current'},true);tx.set(manifestPath,{...manifest,draftCount:manifest.draftCount+1,revision:manifest.revision+1});return finish({id:newId});
  }
  if(input.operation==='priority'){
   revision(manifest.revision,input.manifestRevision);if(!Array.isArray(input.ids)||input.ids.length>ctx.entitlements.funnels||new Set(input.ids).size!==input.ids.length||input.ids.some(id=>!manifest.publishedIds.includes(id)||(!hasVacationFit(ctx.entitlements)&&manifest.premiumIds?.includes(id))))throw new HttpError(400,'invalid-funnel-selection');
   // A complete effective selection avoids silently activating an unselected paused funnel.
   if(input.ids.length!==active.length)throw new HttpError(400,'invalid-funnel-selection');
   tx.set(manifestPath,{...manifest,publishedIds:[...input.ids,...manifest.publishedIds.filter(id=>!input.ids.includes(id))],revision:manifest.revision+1});return {ok:true};
  }
  const meta=await owned(tx,ctx,input.id),draft=await tx.get(base(ctx,input.id)+'/content/draft');revision(meta.revision,input.revision);
  const next={...meta,revision:meta.revision+1,updatedAt:stamp};
  if(input.operation==='save'){
   const data=content(input.data,input.id,ctx.entitlements,{root:meta.root});const rewards=await rewardState(tx,ctx.path);
   if(data.website)award(rewards,'website',stamp);if(data.quiz)award(rewards,'quiz',stamp);
   tx.set(base(ctx,input.id)+'/content/draft',{...data,revision:next.revision,updatedAt:stamp});tx.set(base(ctx,input.id),next);tx.set(ctx.path+'/state/accomplishments',rewards);return {revision:next.revision};
  }
  if(input.operation==='rename'){
   if(meta.root)throw new HttpError(409,'primary-funnel-path-fixed');const slug=funnelSlug(input.slug),claim=await tx.get(ctx.path+'/funnelPaths/'+slug);
   if(slug===meta.slug)return {revision:meta.revision};if(claim)throw new HttpError(409,'funnel-path-unavailable');
   tx.set(ctx.path+'/funnelPaths/'+meta.slug,{funnelId:input.id,status:'retired'});tx.set(ctx.path+'/funnelPaths/'+slug,{funnelId:input.id,status:'current'},true);tx.set(base(ctx,input.id),{...next,slug});return {revision:next.revision};
  }
  if(input.operation==='unpublish'){
   tx.set(base(ctx,input.id),{...next,status:'draft'});tx.set(manifestPath,{...manifest,publishedIds:manifest.publishedIds.filter(id=>id!==input.id),...(manifest.premiumIds?{premiumIds:manifest.premiumIds.filter(id=>id!==input.id)}:{}),revision:manifest.revision+1});return finish({id:input.id,published:false});
  }
  const data=content(draft?{website:draft.website,quiz:draft.quiz}:null,input.id,ctx.entitlements,{publishing:true,root:meta.root});
  let publishedIds=[...manifest.publishedIds],outgoing=null;
  if(input.operation==='swap'){
   if(input.outgoingId===input.id||publishedIds.includes(input.id)||!active.includes(input.outgoingId))throw new HttpError(409,'invalid-funnel-swap');outgoing=await owned(tx,ctx,input.outgoingId);revision(outgoing.revision,input.outgoingRevision);
   publishedIds=publishedIds.map(id=>id===input.outgoingId?input.id:id);
  }else if(!publishedIds.includes(input.id)){
   const arcadeCount=await arcadeSlotsUsed(tx,ctx);if(active.length+arcadeCount>=ctx.entitlements.funnels)throw new HttpError(409,'funnel-publishing-limit');publishedIds.push(input.id);
  }
  const current=await tx.get(base(ctx,input.id)+'/publications/current'),rewards=await rewardState(tx,ctx.path),ids=publicIds(ctx,input.id);
  data.website=await publishWebsiteMedia(data.website,ctx.workspaceId,upload);
  award(rewards,'sitePublished',stamp);if(data.quiz)award(rewards,'quizPublished',stamp);
  tx.set(base(ctx,input.id)+'/publications/current',{...data,revision:(current?.revision||0)+1,publishedAt:stamp});tx.set(base(ctx,input.id),{...next,status:'published'});
  tx.set('published/'+ids.site,pointer(ctx,input.id,'site'));tx.set('published/'+ids.quiz,pointer(ctx,input.id,'quiz'));
  if(outgoing)tx.set(base(ctx,input.outgoingId),{...outgoing,status:'draft',revision:outgoing.revision+1,updatedAt:stamp});
  const premiumIds=(manifest.premiumIds||[]).filter(id=>id!==input.id&&id!==outgoing?.id);
  if(data.website?.template===vacationFitTemplate)premiumIds.push(input.id);
  tx.set(manifestPath,{...manifest,publishedIds,...(premiumIds.length||manifest.premiumIds?{premiumIds}:{}),revision:manifest.revision+1});tx.set(ctx.path+'/state/accomplishments',rewards);
  return finish({id:input.id,published:true,swappedOut:outgoing?.id||null,url:'/p/?id='+ids.site});
 });
}

export async function resolveFunnelPublication(tx,asset,ctx){
 const [manifest,meta]=await Promise.all([tx.get(ctx.path+'/publishing/current'),owned(tx,ctx,asset.funnelId)]);
 const snapshot=await tx.get(base(ctx,asset.funnelId)+'/publications/current');
 if(!snapshot||(snapshot.website?.template===vacationFitTemplate&&!hasVacationFit(ctx.entitlements))||meta.status!=='published'||!effectiveFunnelIds(manifest,ctx.entitlements).includes(asset.funnelId)||(asset.type==='quiz'&&!snapshot.quiz))throw new HttpError(404,'publication-unavailable');
 return {asset:{...asset,data:asset.type==='site'?snapshot.website:snapshot.quiz},funnelId:asset.funnelId,publicationRevision:snapshot.revision,entryPath:meta.root?'/':'/'+meta.slug,quizId:snapshot.quiz?publicIds(ctx,meta.id).quiz:null,funnelWhiteLabel:ctx.entitlements.whiteLabel&&snapshot.website?.whiteLabel===true,funnelColors:{primary:snapshot.website?.primary,accent:snapshot.website?.accent}};
}
export async function funnelPublicationForPath(tx,route,slug,quiz=false){
 slug=slug?funnelSlug(slug):'';
 const path='workspaces/'+route.workspaceId;
 const [manifest,claim]=await Promise.all([
  tx.get(path+'/publishing/current'),
  slug?tx.get(path+'/funnelPaths/'+slug):null
 ]);
 if(!manifest){if(!slug&&!quiz)return route.publicationId;throw new HttpError(404,'publication-unavailable');}
 const id=slug?(claim?.status==='current'?claim.funnelId:null):manifest.rootFunnelId;
 if(!id)throw new HttpError(404,'publication-unavailable');const meta=await tx.get(path+'/funnels/'+id);
 if(!meta||meta.workspaceId!==route.workspaceId||meta.ownerUid!==route.ownerUid||(slug&&meta.slug!==slug))throw new HttpError(404,'publication-unavailable');
 return publicIds({workspaceId:route.workspaceId},id)[quiz?'quiz':'site'];
}

// Automatic setup reuses the proven, transactional migration. Failed validation never writes.
export async function initializeFunnels(db,uid,id){
 const library=await readFunnels(db,uid,id);
 if(!library.migrationRequired||library.limit<1)return library;
 try{await migrateFunnels(db,uid);return readFunnels(db,uid,id);}
 catch(error){if(!['invalid-website','invalid-quiz','funnel-migration-review-required','funnel-owner-mismatch'].includes(error.message))throw error;return {...library,initializationFailed:true};}
}
