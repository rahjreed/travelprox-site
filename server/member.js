import {arcadeSlotsUsed} from './arcade-quota.js';
import {answerPairs} from './answer-rows.js';
import {readSnapshot} from './firestore.js';
import {HttpError} from './http.js';
import {publicationMedia,publishWebsiteMedia} from './publication-media.js';
import {vacationFitTemplate,hasVacationFit} from '../public/member/premium-funnel-template.js';
import {effectiveEntitlements,requireWorkspace} from './accounts.js';
import {validId} from './admin.js';
import {rewardState,award} from './rewards.js';
import {normalizeCustomDomain} from './domain-names.js';

export async function memberContext(tx,uid,business=false) {
  const profile=await tx.get('users/'+uid);
  if(!profile)throw new HttpError(404,'account-not-provisioned');
  const workspaceId=profile.personalWorkspaceId,entitlements=await effectiveEntitlements(tx,uid,workspaceId);
  if(!entitlements.active || (business&&entitlements.funnels<1))throw new HttpError(403,'membership-required');
  return {profile,workspaceId,entitlements,path:'workspaces/'+workspaceId};
}
const string=(v,max)=>typeof v==='string'&&v.length<=max;
function resultLink(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function resultVideo(raw){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)return '';let id;if(['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname))id=u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1];else if(u.hostname==='youtu.be')id=u.pathname.slice(1);if(id&&/^[\w-]{11}$/.test(id))return 'https://www.youtube-nocookie.com/embed/'+id;if(['vimeo.com','player.vimeo.com'].includes(u.hostname)&&/^\/(?:video\/)?\d+$/.test(u.pathname))return 'https://player.vimeo.com/video/'+u.pathname.split('/').pop();if(u.hostname==='player.mediadelivery.net'&&/^\/embed\/\d+\/[\w-]+$/.test(u.pathname))return u.origin+u.pathname;return ''}catch{return ''}}
function validResultExtras(r){return (r.videoUrl===undefined||typeof r.videoUrl==='string'&&r.videoUrl.length<=2048&&(!r.videoUrl.trim()||!!resultVideo(r.videoUrl.trim())))&&(r.buttonUrl===undefined||typeof r.buttonUrl==='string'&&r.buttonUrl.length<=2048&&(!r.buttonUrl.trim()||!!resultLink(r.buttonUrl.trim())))&&(r.buttonText===undefined||typeof r.buttonText==='string'&&r.buttonText.length<=80)&&(!(r.buttonText||'').trim()||!!(r.buttonUrl||'').trim())}
export function validateQuizzes(items,limit) {
  if(!Array.isArray(items)||items.length>limit||new Set(items.map(q=>q.id)).size!==items.length)throw new HttpError(400,'quiz-limit-exceeded');
  for(const q of items) {
    if(!validId(q.id)||!['travel','business'].includes(q.type)||!string(q.title,140)||!q.title.trim()||!string(q.brand,100)||!string(q.intro,1000)||!string(q.cta,500)||!Array.isArray(q.results)||q.results.length<1||q.results.length>10||q.results.some(r=>!r||!string(r.title,100)||!string(r.description,500)||!validResultExtras(r))||!Array.isArray(q.questions)||q.questions.length<1||q.questions.length>10||q.questions.some(question=>!string(question.text,200)||!Array.isArray(question.options)||question.options.length<2||question.options.length>6||question.options.some(o=>!string(o.text,160)||!Number.isInteger(o.result)||o.result<0||o.result>=q.results.length)))throw new HttpError(400,'invalid-quiz');
  }
}
export function validateWebsite(value,entitlements) {
  if(!value||typeof value!=='object'||Array.isArray(value)||Buffer.byteLength(JSON.stringify(value))>700000)throw new HttpError(400,'invalid-website');
  const fields=['template','brandName','tagline','bio','primary','accent','email','quiz','domain','backgroundSource','overlayColor','overlayOpacity','backgroundPosition','backgroundApply','photo','backgroundPhoto','whiteLabel','sections','layoutOrder'];
  if(Object.keys(value).some(key=>!fields.includes(key)))throw new HttpError(400,'invalid-website');
  if(!['travel-education','luxury-escape','personal-brand','travel-entrepreneur','metropolitan-escape','vegas-nights','african-horizons','china-discovery','aqua-adventure','mediterranean-escape','dubai-royale','thai-paradise','pacific-mexico','grand-resort-escape','travelpreneur','travel-collective',vacationFitTemplate].includes(value.template)||!string(value.brandName,100)||!value.brandName.trim()||!/^#[0-9a-f]{6}$/i.test(value.primary)||!/^#[0-9a-f]{6}$/i.test(value.accent))throw new HttpError(400,'invalid-website');
  if(value.template===vacationFitTemplate&&!hasVacationFit(entitlements))throw new HttpError(403,'premium-template-required');
  if(!entitlements.whiteLabel&&value.whiteLabel||!entitlements.customDomain&&value.domain)throw new HttpError(403,'plan-feature-required');
  for(const key of fields.filter(k=>!['sections','layoutOrder','whiteLabel'].includes(k)))if(value[key]!==undefined&&!string(value[key],['photo','backgroundPhoto'].includes(key)?600000:4000))throw new HttpError(400,'invalid-website');
  if(value.sections&&(typeof value.sections!=='object'||Array.isArray(value.sections)||Object.values(value.sections).some(v=>typeof v!=='boolean'&&!string(v,600000))))throw new HttpError(400,'invalid-website');
  return value.domain?{...value,domain:normalizeCustomDomain(value.domain)}:value;
}
export async function readMemberState(db,uid) {
  return readSnapshot(db,async tx=>{
    const context=await memberContext(tx,uid);
    const [website,quizzes,links,kit,progress]=await Promise.all(['website','quizzes','links','kit','progress'].map(key=>tx.get(context.path+'/state/'+key)));
    const ids=['site',...(quizzes?.data||[]).map(q=>q.id)];
    const publications=Object.fromEntries(await Promise.all(ids.map(async id=>[id,!!await tx.get('published/'+context.workspaceId+'_'+id)])));
    return {publications,website:website||{data:null,revision:0},quizzes:quizzes||{data:[],revision:0},links:links||{data:[],revision:0},kit:kit||{data:{scope:'off',quizIds:[],tags:false},revision:0},progress:progress||{data:{},revision:0}};
  });
}
export async function saveMemberState(db,uid,{resource,data,revision}) {
  if(!['website','quizzes','links','kit','progress'].includes(resource)||!Number.isSafeInteger(revision)||revision<0)throw new HttpError(400,'invalid-resource');
  return db.runTransaction(async tx=>{
    const context=await memberContext(tx,uid,resource!=='progress'),path=context.path+'/state/'+resource;
    if(resource==='website'&&await tx.get(context.path+'/publishing/current'))throw new HttpError(409,'funnel-editor-required');
    const current=await tx.get(path);
    const rewards=await rewardState(tx,context.path);
    if((current?.revision||0)!==revision)throw new HttpError(409,'save-conflict');
    if(resource==='quizzes')validateQuizzes(data,context.entitlements.funnels);
    if(resource==='website')data=validateWebsite(data,context.entitlements);
    if(resource==='links'&&(!Array.isArray(data)||data.length>50||data.some(link=>!validId(link.id)||typeof link.name!=='string'||!/^[A-Za-z0-9 _.-]{1,80}$/.test(link.name)||!['site','quiz','funnel'].includes(link.type)||(link.type==='quiz'&&!validId(link.quizId))||(link.type==='funnel'&&!validId(link.publicationId)))))throw new HttpError(400,'invalid-link');
    if(resource==='kit'&&(!data||!['off','travel','selected'].includes(data.scope)||!Array.isArray(data.quizIds)||data.quizIds.length>10||data.quizIds.some(id=>!validId(id))||typeof data.tags!=='boolean'||Object.keys(data).some(k=>!['scope','quizIds','tags'].includes(k))))throw new HttpError(400,'invalid-integration-preferences');
    if(resource==='progress'&&(!data||Buffer.byteLength(JSON.stringify(data))>12000))throw new HttpError(400,'invalid-progress');
    const now=new Date().toISOString();
    if(resource==='quizzes'&&data.length)award(rewards,'quiz',now);
    if(resource==='website')award(rewards,'website',now);
    if(resource==='links'&&data.length){
      const targets=await Promise.all(data.map(link=>tx.get('published/'+(link.type==='funnel'?link.publicationId:context.workspaceId+'_'+(link.type==='site'?'site':link.quizId)))));
      if(targets.some(target=>target&&(target.workspaceId!==context.workspaceId||target.ownerUid!==uid)))throw new HttpError(403,'workspace-access-denied');
      if(targets.some(Boolean))award(rewards,'links',now);
    }
    if(resource==='quizzes')for(const old of current?.data||[])if(!data.some(q=>q.id===old.id))tx.delete('published/'+context.workspaceId+'_'+old.id);
    const result={data,revision:revision+1,updatedAt:now};tx.set(path,result);tx.set(context.path+'/state/accomplishments',rewards);return result;
  });
}
export async function updateProfile(db,uid,input) {
  if(!string(input.name,100)||!input.name.trim()||!string(input.company,120)||!string(input.objective,200))throw new HttpError(400,'invalid-profile');
  return db.runTransaction(async tx=>{const profile=await tx.get('users/'+uid);if(!profile)throw new HttpError(404,'account-not-provisioned');await requireWorkspace(tx,uid,profile.personalWorkspaceId);const result={...profile,name:input.name.trim(),company:input.company.trim(),objective:input.objective.trim()};tx.set('users/'+uid,result);return {profile:result};});
}
async function reportingFunnel(tx,path,uid,id){if(!id)return;if(!validId(id))throw new HttpError(400,'invalid-funnel');const funnel=await tx.get(path+'/funnels/'+id);if(!funnel||funnel.ownerUid!==uid)throw new HttpError(404,'funnel-not-found');}
export async function listLeads(db,uid,after='',funnelId='') {
  if(after&&!validId(after))throw new HttpError(400,'invalid-cursor');
  return db.runTransaction(async tx=>{
    const {path}=await memberContext(tx,uid,true);
    await reportingFunnel(tx,path,uid,funnelId);
    const rows=await tx.list(path+'/members/'+uid+'/leads',{limit:51,after});
    return {leads:rows.slice(0,50).filter(row=>!funnelId||row.data.funnelId===funnelId).map(({id,data:{inquiryFingerprint,...lead}})=>({...lead,...(lead.responses?{responses:answerPairs(lead.responses)}:{}),id})),next:rows.length>50?rows[49].id:null};
  });
}
export async function updateLead(db,uid,input) {
  if(!validId(input.id)||!['New','Contacted','Interested','Follow-up','Converted','Not interested'].includes(input.status)||!string(input.notes,2000)||!string(input.follow,10)||!Number.isSafeInteger(input.revision))throw new HttpError(400,'invalid-lead');
  return db.runTransaction(async tx=>{
    const {path}=await memberContext(tx,uid,true),target=path+'/members/'+uid+'/leads/'+input.id,current=await tx.get(target);
    if(!current)throw new HttpError(404,'lead-not-found');
    if((current.revision||0)!==input.revision)throw new HttpError(409,'save-conflict');
    const lead={...current,...(current.responses?{responses:current.responses.map(row=>Array.isArray(row)?{question:row[0],answer:row[1]}:row)}:{}),status:input.status,notes:input.notes,follow:input.follow,revision:input.revision+1,updatedAt:new Date().toISOString()};tx.set(target,lead);const {inquiryFingerprint,...visible}=lead;return {lead:{...visible,...(lead.responses?{responses:answerPairs(lead.responses)}:{}),id:input.id}};
  });
}
export async function publishAsset(db,uid,{type,quizId,publish},{upload=publicationMedia()}={}) {
  if(!['site','quiz'].includes(type)||typeof publish!=='boolean'||(type==='quiz'&&!validId(quizId)))throw new HttpError(400,'invalid-publication');
  return db.runTransaction(async tx=>{
    const context=await memberContext(tx,uid,true),[website,quizzes]=await Promise.all([tx.get(context.path+'/state/website'),tx.get(context.path+'/state/quizzes')]);
    if(type==='site'&&await tx.get(context.path+'/publishing/current'))throw new HttpError(409,'funnel-editor-required');
    const id=context.workspaceId+(type==='site'?'_site':'_'+quizId);
    let data=type==='site'?website?.data:quizzes?.data?.find(q=>q.id===quizId);
    if(publish&&!data)throw new HttpError(404,'draft-required');
    if(publish&&type==='quiz')validateQuizzes(quizzes.data,context.entitlements.funnels);
    const rewards=await rewardState(tx,context.path);
    if(publish&&type==='site')data=await publishWebsiteMedia(validateWebsite(data,context.entitlements),context.workspaceId,upload);
    if(publish)award(rewards,type==='site'?'sitePublished':'quizPublished',new Date().toISOString());
    if(publish)tx.set('published/'+id,{type,workspaceId:context.workspaceId,ownerUid:uid,data,revision:type==='site'?website.revision:quizzes.revision,updatedAt:new Date().toISOString()});else tx.delete('published/'+id);
    tx.set(context.path+'/state/accomplishments',rewards);
    return {id,published:publish,url:publish?(type==='site'?'/p/?id=':'/q/?id=')+id:null};
  });
}
export async function marketingAnalytics(db,uid,funnelId='') {
  return readSnapshot(db,async tx=>{const {path}=await memberContext(tx,uid,true);await reportingFunnel(tx,path,uid,funnelId);const stats=await tx.get(funnelId?path+'/funnelStats/'+funnelId:path+'/state/analytics');return (funnelId?stats:stats?.data)||{views:0,submissions:0,leads:0,sources:{}};});
}
export async function listResponses(db,uid,after='',funnelId='') {
  if(after&&!validId(after))throw new HttpError(400,'invalid-cursor');
  return db.runTransaction(async tx=>{const {path}=await memberContext(tx,uid,true);await reportingFunnel(tx,path,uid,funnelId);const rows=await tx.list(path+'/marketingEvents',{limit:51,after});return {responses:rows.slice(0,50).filter(row=>row.data.type==='submit'&&(!funnelId||row.data.funnelId===funnelId)).map(({id,data})=>({id,quiz:data.quiz,answers:answerPairs(data.answers),result:data.result.result,source:data.source,createdAt:data.createdAt,funnelId:data.funnelId||null,entryPath:data.entryPath||null})),next:rows.length>50?rows[49].id:null};});
}
