import {captureCorporateLead} from '../server/corporate-leads.js';
import {trustedPreviewOrigin} from '../server/admin.js';
import {waitUntil} from '@vercel/functions';
import {kitConfigured,syncKitPublication} from '../server/kit.js';
import {createMarketingCoalescer} from '../server/public-coalesce.js';
import {readSnapshot} from '../server/firestore.js';
import {publicOffers} from '../server/offer-runtime.js';
import {nttsPublication} from '../server/ntts.js';
import {endpoint,body,HttpError} from '../server/http.js';
import {database} from '../server/firestore.js';
import {readPublication,recordMarketing,resolveSmartLink} from '../server/public-marketing.js';
import {authenticate} from '../server/identity.js';
import {hostPublicationStore} from '../server/domain-routing.js';
import {customerCacheHeaders} from '../server/domain-hosts.js';
import {readBlog} from '../server/blog.js';
import {funnelPublicationForPath} from '../server/funnels.js';
import {createPublicAttemptLimiter,publicClientNetwork} from '../server/public-rate-limit.js';
import {authorizePublicWorkload,publicWorkload} from '../server/public-workload.js';
import {observePublicStore,publicObservation} from '../server/public-observation.js';
import {authorizeVisitorLoad,visitorLoad} from '../server/public-visitor-load.js';
export const createHandler=({connect=database,identity=authenticate,now=Date.now,observe=value=>console.info(JSON.stringify(value))}={})=>{
 const limitAttempts=createPublicAttemptLimiter(),coalesce=createMarketingCoalescer();
 const handler=endpoint(['GET','POST'],async req=>{
  if(req.query?.workload!==undefined){
    if(req.query.workload==='rc4'){
      authorizeVisitorLoad(req);
      return visitorLoad(await req.connect(),req);
    }
    if(req.query.workload!=='rc3')throw new HttpError(404,'not-found');
    authorizePublicWorkload(req);
    return publicWorkload(await req.connect(),req,limitAttempts,now());
  }
  if(req.query?.resource==='corporate-flight'){
    if(req.method!=='POST')throw new HttpError(405,'method-not-allowed');
    const host=req.headers?.host;
    if(!trustedPreviewOrigin(req.headers?.origin)||req.headers.origin!=='https://'+host)throw new HttpError(403,'corporate-flight-origin-denied');
    const input=body(req,['eventId','name','email','answers','contactConsent'],12000);
    const budget={network:publicClientNetwork(req),now:now()};limitAttempts('submit',budget.network,budget.now);
    const scoped=hostPublicationStore(await req.connect(),req);
    if(scoped.custom)throw new HttpError(404,'not-found');
    return captureCorporateLead(scoped.db,input,budget);
  }
  if(req.query?.resource==='subscriber-journal'){
    const host=(req.headers?.host||'').split(':')[0];
    if(!['preview.travelprox.com',process.env.VERCEL_URL,'127.0.0.1','localhost'].includes(host))throw new HttpError(404,'not-found');
    const {readSubscriberJournal,recordSubscriberJournalEvent,captureJournalInquiry}=await import('../server/subscriber-journal.js');
    if(req.method==='GET')return readSubscriberJournal(await req.connect(),req.query.journal,req.query.article,now());
    if(!trustedPreviewOrigin(req.headers?.origin)||req.headers.origin!=='https://'+host)throw new HttpError(403,'journal-origin-denied');
    const network=publicClientNetwork(req),time=now();
    const inquiry=req.query?.action==='inquiry';
    const input=inquiry?body(req,['id','articleId','eventId','name','email','message','contactConsent'],12000):body(req,['id','articleId','event'],2048);
    limitAttempts(inquiry?'submit':'view',network,time);
    const db=await req.connect();
    return (inquiry?captureJournalInquiry:recordSubscriberJournalEvent)(db,input,{network,now:time});
  }
  if(req.query?.resource==='arcade'){
    if(!['preview.travelprox.com',process.env.VERCEL_URL,'127.0.0.1','localhost'].includes((req.headers?.host||'').split(':')[0]))throw new HttpError(404,'not-found');
    const {arcadePublic,arcadeWrite,arcadeManifest}=await import('../server/arcade.js');
    const db=await req.connect();
    if(req.method==='GET'){
      const publication=await arcadePublic(db,req.query.campaign,req.query.period||'week',now());
      return req.query.manifest==='1'?arcadeManifest(req.query.campaign,req.query.hub==='1'):publication;
    }
    if(!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'arcade-origin-denied');
    const input=body(req,['operation','campaign','requestId','visitorId','traveler','runId','token','ticks','inputs','score','level','nickname','name','email','interest','contactConsent','marketingConsent','revision'],260000);
    const network=publicClientNetwork(req);limitAttempts(input.operation==='lead'?'submit':'view',network,now());
    return arcadeWrite(db,input,{network,now:now()});
  }
  let budget,input;
  if(req.method==='POST'&&req.query?.resource!=='blog'){
    input=body(req,['action','id','eventId','source','answers','name','email','contactConsent','marketingConsent','publicationRevision'],16000);
    if(!['view','submit'].includes(input.action))throw new HttpError(400,'invalid-action');
    budget={network:publicClientNetwork(req),now:now()};
    limitAttempts(input.action,budget.network,budget.now);
  }
  const scoped=hostPublicationStore(await req.connect(),req),db=scoped.db;
  if(req.query?.resource==='offers'){if(scoped.custom||req.method!=='GET')throw new HttpError(404,'not-found');return publicOffers(db,req.query.interval||'month');}
  if(req.query?.resource==='blog'){
    if(scoped.custom)throw new HttpError(404,'publication-unavailable');
    if(req.method!=='GET')throw new HttpError(405,'method-not-allowed');
    return readBlog(db,req.query.slug,req.query.after);
  }
  if(req.method==='GET'){
    if(req.query?.ntts==='1'){if(scoped.custom)throw new HttpError(404,'publication-unavailable');return nttsPublication(db);}
    if(req.query?.linkId)return resolveSmartLink(db,req.query.id,req.query.linkId);
    if(scoped.custom&&!req.query?.id){
      return readSnapshot(db,async(tx,route)=>{
        const publicationId=await funnelPublicationForPath(tx,route,req.query?.slug||'',req.query?.funnelQuiz==='true');
        const result=await readPublication({runTransaction:fn=>fn(tx)},publicationId);
        return {...result,publicationId};
      });
    }
    return readPublication(db,req.query?.id);
  }
  const visitor=req.headers?.authorization?await identity(req):null;
  const result=await coalesce(JSON.stringify([scoped.scopeKey||'platform',visitor?.uid||null]),input,()=>recordMarketing(db,input,visitor,budget));
  if(input.action==='submit'&&kitConfigured())waitUntil(syncKitPublication(db,input.id).catch(()=>console.warn('TPX Kit sync deferred')));
  return result;
 });
 return async (req,res)=>{
   for(const [key,value] of Object.entries(customerCacheHeaders))res.setHeader(key,value);
   const started=performance.now(),metrics={transactions:0,retries:0,reads:0,queries:0,writeAttempts:0,trustedIngress:publicClientNetwork(req)!==null};
   if(req.query?.workload==='rc3'&&req.headers?.['x-rc3-ingress-probe']==='1')metrics.ingressProbeOverridden=metrics.trustedIngress&&publicClientNetwork(req)!=='192.0.2.123';
   let status=503,data;
   const output={setHeader:(...args)=>res.setHeader(...args),status(code){status=code;res.status(code);return output;},json(value){data=value;return res.json(value);}};
   // IncomingMessage headers can be inherited accessors, not enumerable fields.
   // Copy the actual values explicitly so authentication/host scope survive.
   const observedReq={method:req.method,headers:req.headers,query:req.query,body:req.body,url:req.url,connect:async()=>observePublicStore(await connect(),metrics)};
   try{return await handler(observedReq,output);}
   finally{if((req.method==='POST'&&req.query?.resource!=='blog')||['rc3','rc4'].includes(req.query?.workload)){try{observe(publicObservation(req,status,data,performance.now()-started,metrics));}catch{/* Monitoring must never change a public response. */}}}
 };
};
export default createHandler();
