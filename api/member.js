import {endpoint,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {trustedPreviewOrigin} from '../server/admin.js';
import {journey} from '../server/journey.js';
import {activity} from '../server/activity.js';
import {readMemberState,saveMemberState,updateProfile,listLeads,updateLead,publishAsset,marketingAnalytics,listResponses} from '../server/member.js';
import {readCustomDomain,customDomainAction,customDomainOrigin,registryHostname} from '../server/custom-domains.js';
import {domainAutomationConfig,domainVerificationAdapters,readOnlyDomainAdapters} from '../server/domain-verification.js';
import {readSubscriberDomain,subscriberDomainAction} from '../server/subscriber-domains.js';
import {verifyCustomDomainOwnership} from '../server/custom-domains.js';
import {trustedTxtResolver} from '../server/domain-verification.js';
import {ensureDomainFresh} from '../server/domain-maintenance.js';
import {readFunnels,initializeFunnels,funnelAction} from '../server/funnels.js';
import {managedAdapters,activateReservedDomains,managedEnabled,managedStatus} from '../server/managed-domains.js';
export const createHandler=({identity=authenticate,connect=database,domainConfig=domainAutomationConfig,domainAdapters=domainVerificationAdapters}={})=>endpoint(['GET','POST'],async req=>{
  const measured=process.env.VERCEL_GIT_COMMIT_REF==='preview/multi-tenant-foundation'&&req.method==='POST';
  const start=performance.now();
  const user=await identity(req);
  const authenticated=performance.now();
  const db=await connect();
  const connected=performance.now();
  if(req.query?.action==='subscriber-blog'){
    const {readBlog,readBlogImage,changeBlog}=await import('../server/subscriber-blog.js');
    if(req.method==='GET'){
      if(req.query.inquiries==='1'){
        const {readJournalInquiries}=await import('../server/subscriber-journal.js');
        return readJournalInquiries(db,user.uid,req.query.after);
      }
      if(req.query.articleImage)return readBlogImage(db,user.uid,req.query.articleImage);
      const {billingConfig}=await import('../server/billing.js');
      const {blogCheckoutAvailable}=await import('../server/blog-billing.js');
      return {...await readBlog(db,user.uid,{includeImages:req.query.preview==='1'}),checkoutAvailable:!!blogCheckoutAvailable(billingConfig())};
    }
    if(!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'blog-origin-denied');
    return changeBlog(db,user.uid,body(req,['operation','revision','data'],300000));
  }
  if(req.query?.action==='arcade'){
    const {arcadeStudio,arcadeCampaignAction,arcadeMetrics,arcadeModerate}=await import('../server/arcade.js');
    if(req.method==='GET')return req.query.id?arcadeMetrics(db,user.uid,req.query.id):arcadeStudio(db,user.uid);
    if(!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'arcade-origin-denied');
    const input=body(req,['operation','id','revision','data','requestId','runId'],12000);return input.operation==='moderate'?arcadeModerate(db,user.uid,input):arcadeCampaignAction(db,user.uid,input);
  }
  if(req.query?.action==='course'){
    const {courseState,courseAction}=await import('../server/course.js');
    if(req.method==='GET'){if(Object.keys(req.query).some(k=>!['action','version'].includes(k)))throw new HttpError(400,'invalid-course-action');return courseState(db,user.uid,req.query.version);}
    if(!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'course-origin-denied');
    return courseAction(db,user.uid,body(req,['version','operation','lessonId','sectionId','reset','requestId','attemptId','answers','revision','exerciseId','data'],65000));
  }
  if(req.method==='GET') {
    if(req.query?.action==='funnels')return initializeFunnels(db,user.uid,req.query.id);
    if(req.query?.action==='domains')return readCustomDomain(db,user.uid,{automationEnabled:!!domainConfig()});
    if(req.query?.action==='domain-settings'){
      await activateReservedDomains(db,user.uid);
      const custom=await readCustomDomain(db,user.uid),subscriber=await readSubscriberDomain(db,user.uid);
      for(const state of [custom,subscriber])if(state.domain?.status==='connected')await ensureDomainFresh(db,state.domain.hostname);
      const customState=custom.domain?.status==='connected'?await readCustomDomain(db,user.uid):custom;
      const subscriberState=subscriber.domain?.status==='connected'?await readSubscriberDomain(db,user.uid):subscriber;
      return {custom:{...customState,automationEnabled:!!domainConfig()||!!customState.domain&&await managedEnabled(db,customState.domain.hostname)},subscriber:{...subscriberState,status:managedStatus(subscriberState.domain)}};
    }
    if(req.query?.action==='leads')return listLeads(db,user.uid,req.query.after,req.query.funnelId);
    if(req.query?.action==='analytics')return marketingAnalytics(db,user.uid,req.query.funnelId);
    if(req.query?.action==='responses')return listResponses(db,user.uid,req.query.after,req.query.funnelId);
    if(!req.query?.action||req.query.action==='state')return readMemberState(db,user.uid);
    throw new HttpError(400,'invalid-action');
  }
  const input=body(req,['action','resource','data','revision','name','company','objective','id','status','notes','follow','type','quizId','publish','operation','kind','lesson','track','token','answer','recording','fields','hostname','label','slug','sourceId','template','operationId','outgoingId','outgoingRevision','ids','manifestRevision'],750000);
  if(input.action==='funnel'){if(req.headers.origin!=='https://preview.travelprox.com')throw new HttpError(403,'funnel-origin-denied');const result=await funnelAction(db,user.uid,input);if(['publish','swap','priority'].includes(input.operation))await activateReservedDomains(db,user.uid);return result;}
  const actions={domain:['action','operation','hostname','revision'],activity:['action','operation','kind','lesson','track','token','answer','recording','fields'],journey:['action','operation','lesson','answer'],save:['action','resource','data','revision'],profile:['action','name','company','objective'],lead:['action','id','status','notes','follow','revision'],publish:['action','type','quizId','publish']};
  actions.subdomain=['action','operation','label','revision'];
  if(!Object.hasOwn(actions,input.action)||Object.keys(input).some(key=>!actions[input.action].includes(key)))throw new HttpError(400,'invalid-action');
  if(['domain','subdomain'].includes(input.action)&&req.headers.origin!==customDomainOrigin)throw new HttpError(403,'domain-origin-denied');
  if(input.action==='subdomain'){
    const result=await subscriberDomainAction(db,user.uid,input,{adapters:await managedEnabled(db,typeof input.label==='string'?input.label.trim().toLowerCase()+'.travelprox.com':'')?managedAdapters(db):readOnlyDomainAdapters(db,process.env,registryHostname)});
    if(input.operation==='claim')await activateReservedDomains(db,user.uid);
    return input.operation==='claim'?readSubscriberDomain(db,user.uid):result;
  }
  if(input.action==='domain'){
    if(input.operation==='ownership'){const result=await verifyCustomDomainOwnership(db,user.uid,{hostname:input.hostname,revision:input.revision},{resolveTxt:trustedTxtResolver()});await activateReservedDomains(db,user.uid);return result;}
    return customDomainAction(db,user.uid,input,input.operation==='verify'?{automation:await managedEnabled(db,input.hostname)?managedAdapters(db):domainAdapters(domainConfig(),db)||readOnlyDomainAdapters(db)}:{});
  }
  const result=await ({activity,journey,save:saveMemberState,profile:updateProfile,lead:updateLead,publish:publishAsset})[input.action](db,user.uid,input);
  if(measured&&input.action==='journey'&&input.operation==='celebrate')console.info('member-navigation journey',JSON.stringify({authMs:Math.round(authenticated-start),connectMs:Math.round(connected-authenticated),dbMs:Math.round(performance.now()-connected)}));
  if(input.action==='publish'&&input.publish)await activateReservedDomains(db,user.uid);return result;
});
export default createHandler();
