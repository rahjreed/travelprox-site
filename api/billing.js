import {scheduleOperationalAlert} from '../server/operation-report.js';
import {cancelBlogRenewal,createBlogCheckout,processBlogEvent} from '../server/blog-billing.js';
import {loadOfferConfig} from '../server/offer-runtime.js';
import {organizationWebhook} from '../server/private-jet.js';
import {endpoint,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {billingConfig,billingSummary,createCheckout,billingOrigin} from '../server/billing.js';
import {stripeClient} from '../server/stripe.js';
import {processStripeEvent,reconcileMembership,claimActivation} from '../server/billing-sync.js';
import {rawRequest,verifiedStripeEvent} from '../server/stripe-webhook.js';
import {accountSummary} from '../server/accounts.js';
import {managementSummary,createPortalSession} from '../server/billing-portal.js';
import {previewNativeChange,confirmNativeChange,nativeInvoices,nativeOperationStatus,claimUpgrade} from '../server/billing-native.js';
import {paymentSummary,startPaymentSetup,finishPaymentSetup} from '../server/billing-payments.js';
import {authorizeTiming,runTiming} from '../server/billing-timing.js';

export const config={api:{bodyParser:false}};

export const createHandler=({identity=authenticate,connect=database,configuration=billingConfig,client=stripeClient}={})=>endpoint(['GET','POST'],async req=>{
  let config=configuration();
  if(req.query?.timing==='lr3b'){
    authorizeTiming(req);
    if(req.method!=='POST')throw new HttpError(405,'method-not-allowed');
    const input=body({body:(await rawRequest(req,4096)).toString('utf8')},['action']);
    try{return await runTiming(await connect(),client(config),config,input);}
    catch(error){if(error.statusCode===403)throw new HttpError(503,'timing-stripe-permission-required');throw error;}
  }
  if(req.query?.webhook==='1'){
    if(req.method!=='POST')throw new HttpError(405,'method-not-allowed');
    const stripe=client(config),event=verifiedStripeEvent(await rawRequest(req),req.headers['stripe-signature'],config,stripe);
    const db=await connect();
    const blog=await processBlogEvent(db,event,stripe);
    if(blog)return {received:true,...blog};
    config=await loadOfferConfig(db,config);const organization=await organizationWebhook(db,event,{config,stripe});
    const result=organization||await processStripeEvent(db,event,{config,stripe});
    if(event.type==='invoice.payment_failed'&&!['ignored','duplicate','protected'].includes(result.outcome))scheduleOperationalAlert({kind:'payment-failure',code:'sandbox-invoice-payment-failed'},async()=>db);
    console.info('TPX sandbox webhook',event.id,result.outcome);return {received:true,...result};
  }
  const user=await identity(req);
  if(req.method==='POST'&&req.headers.origin!==billingOrigin)throw new HttpError(403,'billing-origin-denied');
  const payload=req.method==='POST'&&typeof req[Symbol.asyncIterator]==='function'?{body:(await rawRequest(req,4096)).toString('utf8')}:req;
  const input=req.method==='POST'?body(payload,['plan','ui','action','purpose','kind','quoteId','confirmed','interval']):null;
  const db=await connect();
  if(input?.action==='blog-checkout'||input?.action==='blog-cancel'){
    if(Object.keys(input).length!==1)throw new HttpError(400,'unexpected-field');
    const operation=input.action==='blog-checkout'?createBlogCheckout:cancelBlogRenewal;
    return operation(db,user.uid,{config,stripe:client(config)});
  }
  if(input?.interval!==undefined&&input.action)throw new HttpError(400,'unexpected-field');
  config=await loadOfferConfig(db,config,{uid:user.uid,interval:input?.interval??req.query?.interval});
  if(input)delete input.interval;
  const stripe=client(config);
  if(req.method==='GET'&&req.query?.view==='payment-method')return paymentSummary(db,user.uid,{config,stripe});
  if(input?.action==='payment-setup')return startPaymentSetup(db,user.uid,input,{config,stripe});
  if(input?.action==='payment-default')return finishPaymentSetup(db,user.uid,input,{config,stripe});
  if(req.method==='GET'&&req.query?.view==='invoices')return nativeInvoices(db,user.uid,{config,stripe,invoiceId:req.query.invoice,after:req.query.after});
  if(req.method==='GET'&&req.query?.view==='operation')return nativeOperationStatus(db,user.uid,{config,stripe});
  if(input?.action==='native-preview')return previewNativeChange(db,user.uid,input,{config,stripe});
  if(input?.action==='native-confirm')return confirmNativeChange(db,user.uid,input,{config,stripe});
  if(input?.action==='claim-upgrade'){if(Object.keys(input).length!==1)throw new HttpError(400,'unexpected-field');return claimUpgrade(db,user.uid,{config,stripe});}
  if(req.method==='GET'&&req.query?.view==='management')return managementSummary(db,user.uid,{config,stripe});
  if(input?.action==='portal')return createPortalSession(db,user.uid,input,{config,stripe});
  if(input?.action==='reconcile'){
    if(Object.keys(input).length!==1)throw new HttpError(400,'unexpected-field');
    const sync=await reconcileMembership(db,user.uid,{config,stripe}),account=await accountSummary(db,user.uid),activation=await claimActivation(db,user.uid);
    return {sync:sync.outcome,account,activation};
  }
  return req.method==='GET'?billingSummary(db,user.uid,{config,stripe}):createCheckout(db,user.uid,input,{config,stripe,identity:user});
});
export default createHandler();
