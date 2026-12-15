import {corporateLeadDirectory,updateCorporateLead} from '../server/corporate-leads.js';
import {editorialSession,editorialPosts,redeemEditorial} from '../server/blog-access.js';
import {ownerCommand} from '../server/owner-command.js';
import {billingConfig} from '../server/billing.js';
import {stripeClient} from '../server/stripe.js';
import {endpoint,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {trustedPreviewOrigin,adminDirectory,adminSession,manageGrant,inspectGrant} from '../server/admin.js';
import {readDraft,saveDraft,publishDraft} from '../server/blog.js';
import {createVercelAuthHandler,isVercelCallback} from '../server/vercel-integration-http.js';
import {createDomainTestHandler} from '../server/domain-test.js';
import {createSubscriberDomainTestHandler} from '../server/subscriber-domain-test.js';
import {createFunnelValidationHandler} from '../server/funnel-validation.js';
import {managedDomainAdmin} from '../server/managed-domain-admin.js';

export const createHandler = ({identity = authenticate, connect = database, ...vercelOptions} = {}) => {
 const vercelHandler=createVercelAuthHandler({identity,connect,...vercelOptions});
 const domainTestHandler=createDomainTestHandler({identity,connect});
 const subscriberDomainTestHandler=createSubscriberDomainTestHandler({identity,connect});
 const liveFunnelAuditHandler=createSubscriberDomainTestHandler({identity,connect,multi:true});
 const managedAuditHandler=createSubscriberDomainTestHandler({identity,connect,multi:true,managed:true});
 const funnelValidationHandler=createFunnelValidationHandler({identity,connect});
 const adminHandler=endpoint(['GET','POST'],async req => {
  const user = await identity(req), db = await connect();
  if(req.query?.action==='corporate-leads'){
    if(req.method==='GET')return corporateLeadDirectory(db,user.uid,req.query.after);
    if(!trustedPreviewOrigin(req.headers?.origin)||req.headers.origin!=='https://'+req.headers.host)throw new HttpError(403,'admin-origin-denied');
    return updateCorporateLead(db,user.uid,body(req,['id','status','notes','revision'],12000));
  }
  if(req.query?.action==='editor'){
    if(req.method==='GET'){const op=req.query.operation||'session';if(op==='session')return editorialSession(db,user);if(op==='posts')return editorialPosts(db,user.uid,req.query.after);if(op==='draft')return readDraft(db,user.uid,req.query.slug);throw new HttpError(400,'invalid-editor-operation');}
    if(!trustedPreviewOrigin(req.headers.origin))throw new HttpError(403,'editor-origin-denied');
    const input=body(req,['operation','invitation','slug','title','excerpt','body','author','category','revision','publish'],24000);
    const fields={redeem:['operation','invitation'],save:['operation','slug','title','excerpt','body','author','category','revision'],publish:['operation','slug','revision','publish']};if(!Object.hasOwn(fields,input.operation)||Object.keys(input).some(k=>!fields[input.operation].includes(k)))throw new HttpError(400,'invalid-editor-operation');
    if(input.operation==='redeem')return redeemEditorial(db,user,input.invitation);if(input.operation==='save')return saveDraft(db,user.uid,input);return publishDraft(db,user.uid,input);
  }
  if(req.query?.action==='command'){

    if(req.method==='POST'&&!trustedPreviewOrigin(req.headers.origin))throw new HttpError(403,'admin-origin-denied');
    const input=req.method==='GET'?{operation:req.query.operation||'overview'}:body(req,['operation','data'],24000);
    const config=billingConfig();return ownerCommand(db,user,input,{config,stripe:stripeClient(config)});
  }
  if(req.query?.action==='managed-domains'){
    if(req.method==='GET')return managedDomainAdmin(db,user.uid,{operation:req.query.hostname?'history':'list',...(req.query.hostname?{hostname:req.query.hostname}:{}),...(req.query.after?{after:req.query.after}:{})});
    if(req.headers.origin!=='https://preview.travelprox.com')throw new HttpError(403,'domain-origin-denied');
    return managedDomainAdmin(db,user.uid,body(req,['operation','hostname','revision','after']));
  }
  if (req.method === 'GET') {
    const action = req.query?.action || 'session';
    if (action === 'session') return adminSession(db,user);
    if (action === 'directory') return adminDirectory(db,user.uid,req.query.section,req.query.after);
    if (action === 'draft') return readDraft(db,user.uid,req.query.slug);
    if (action === 'grant') return inspectGrant(db,user.uid,req.query.workspaceId);
    throw new HttpError(400,'invalid-action');
  }
  const input = body(req,['action','slug','title','excerpt','body','author','category','revision','publish','workspaceId','operation','reason','expectedRevision','source','plan','validUntil','lifetime'],24000);
  const allowed = {
    'save-post':['action','slug','title','excerpt','body','author','category','revision'],
    'publish-post':['action','slug','revision','publish'],
    'membership':['action','workspaceId','operation','reason','expectedRevision','source','plan','validUntil','lifetime']
  };
  if (!Object.hasOwn(allowed,input.action) || Object.keys(input).some(key => !allowed[input.action].includes(key))) throw new HttpError(400,'invalid-action');
  if (input.action === 'save-post') return saveDraft(db,user.uid,input);
  if (input.action === 'publish-post') return publishDraft(db,user.uid,input);
  return manageGrant(db,user.uid,input);
 });
 const malformedCallback=endpoint(['GET'],async()=>{throw new HttpError(400,'vercel-callback-url-misconfigured');});
 return (req,res)=>{
   if(req.query?.action==='domain-test')return domainTestHandler(req,res);
   if(req.query?.action==='subscriber-domain-test')return subscriberDomainTestHandler(req,res);
   if(req.query?.action==='live-funnel-audit')return liveFunnelAuditHandler(req,res);
   if(req.query?.action==='managed-domain-audit')return managedAuditHandler(req,res);
   if(req.query?.action==='funnel-validation')return funnelValidationHandler(req,res);
   if(typeof req.query?.action==='string'&&req.query.action.startsWith('vercel-callback?'))return malformedCallback(req,res);
   return req.query?.action==='vercel-integration'||isVercelCallback(req)?vercelHandler(req,res):adminHandler(req,res);
 };
};
export default createHandler();
