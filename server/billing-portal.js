import {planForPrice,termsFor,plansFor} from './offer-runtime.js';
import {canReenroll} from './billing-reenrollment.js';
import {HttpError} from './http.js';
import {catalog} from './accounts.js';
import {billingPlans,billingOrigin,validatePrice} from './billing.js';
import {lookup,managed,reconcileMembership} from './billing-sync.js';
import {recoveryState,canResumeCancellation} from './billing-recovery.js';
import {retentionPath,retentionEligible} from './billing-retention.js';

const returnUrl=billingOrigin+'/dashboard/account/';
export const retentionPolicy=Object.freeze({promotionsEnabled:false,automaticDiscounts:false});
async function owner(db,uid){return db.runTransaction(tx=>lookup(tx,uid));}
function requireManaged(ctx){if(!managed(ctx.grant,ctx.record))throw new HttpError(409,'portal-membership-protected');}
export function validatePortalConfiguration(configuration,kind,prices){
  const f=configuration?.features,u=f?.subscription_update,c=f?.subscription_cancel;
  if(configuration?.active!==true||configuration.livemode!==false||configuration.default_return_url!==returnUrl||configuration.metadata?.tpx_app!=='travel-pro-x'||configuration.metadata?.tpx_purpose!==kind||!f?.payment_method_update?.enabled||!f.invoice_history?.enabled||f.customer_update?.enabled||f.subscription_pause?.enabled)throw new HttpError(503,'portal-configuration-mismatch');
  if(kind==='billing'){
    if(u?.enabled||c?.enabled)throw new HttpError(503,'portal-configuration-mismatch');return;
  }
  if(!u?.enabled||u.default_allowed_updates?.length!==1||u.default_allowed_updates[0]!=='price'||u.proration_behavior!=='always_invoice'||u.trial_update_behavior!=='continue_trial'||u.billing_cycle_anchor!=='unchanged'||u.schedule_at_period_end?.conditions?.length!==1||u.schedule_at_period_end.conditions[0].type!=='decreasing_item_amount'||!c?.enabled||c.mode!=='at_period_end'||c.proration_behavior!=='none'||c.retention_options?.coupons?.length)throw new HttpError(503,'portal-configuration-mismatch');
  const products=u.products;
  if(!Array.isArray(products)||products.length!==prices.length)throw new HttpError(503,'portal-price-mismatch');
  for(const price of prices){const match=products.filter(p=>p.product===price.product.id);if(match.length!==1||match[0].prices?.length!==1||match[0].prices[0]!==price.id||match[0].adjustable_quantity?.enabled!==false)throw new HttpError(503,'portal-price-mismatch');}
}
export async function managementSummary(db,uid,{config,stripe}={}){
  let ctx=await owner(db,uid),verified=false,unavailable=null;
  if(managed(ctx.grant,ctx.record)&&config?.syncEnabled&&stripe){
    try{await reconcileMembership(db,uid,{config,stripe});ctx=await owner(db,uid);verified=true;}
    catch(error){unavailable=error.message==='stripe-read-permission-required'?'stripe-read-permission-required':'billing-confirmation-unavailable';}
  }
  const {grant,record}=ctx,plan=Object.hasOwn(catalog,grant?.plan)?grant.plan:null,lifetime=grant?.source==='complimentary'&&grant.lifetime===true&&grant.validUntil===null;
  const redemption=await db.runTransaction(tx=>tx.get(retentionPath(uid)));
  const subscription=managed(grant,record),active=grant?.status==='active'&&(lifetime||Date.parse(grant.validUntil)>Date.now());
  let scheduledChange=null,scheduleUnavailable=false;
  if(subscription&&verified&&record.scheduleId){
    try{
      const schedule=await stripe.subscriptionSchedules.retrieve(record.scheduleId);
      if(schedule.livemode!==false||((typeof schedule.subscription==='string'?schedule.subscription:schedule.subscription?.id)!==record.subscriptionId))throw Error('schedule-binding');
      const future=schedule.phases?.filter(p=>p.start_date*1000>=Date.parse(record.currentPeriodEnd)).sort((a,b)=>a.start_date-b.start_date)[0];
      const target=future?.items?.length===1&&future.items[0].quantity===1?planForPrice(config,typeof future.items[0].price==='string'?future.items[0].price:future.items[0].price?.id):null;
      if(target&&target!==plan)scheduledChange={plan:target,effectiveAt:new Date(future.start_date*1000).toISOString()};
    }catch{scheduleUnavailable=true;}
  }
  const currentTerms=plan?termsFor(config,plan,record?.currentPriceId||record?.attempt?.priceId):null;
  const cancellationAt=subscription&&record.subscriptionStatus!=='canceled'?(record.cancelAt|| (record.cancelAtPeriodEnd?record.currentPeriodEnd:null)):null;
  let offerAvailable=false;
  if((currentTerms?.interval||'month')==='month'&&subscription&&verified&&config.nativeEnabled===true&&!redemption&&record.subscriptionStatus==='active'&&!record.scheduleId&&!record.cancelAtPeriodEnd&&!record.paymentPending){
    try{offerAvailable=await retentionEligible(stripe,config,{customerId:record.customerId,subscriptionId:record.subscriptionId,status:record.subscriptionStatus});}catch{/* Hide only the optional offer if billing evidence cannot be verified. */}
  }
  return {reenrollmentAvailable:canReenroll(grant,record),membership:{plan,label:plan?billingPlans[plan].label:'Membership',source:grant?.source||'none',active,lifetime,status:grant?.status||'pending',subscriptionStatus:subscription?record.subscriptionStatus:null,trialEndsAt:subscription?grant.trialEndsAt:null,graceEndsAt:subscription&&record.paymentGrace?.endsAt>Date.now()?new Date(record.paymentGrace.endsAt).toISOString():null,accessUntil:lifetime?null:grant?.validUntil||null,monthlyCents:subscription&&plan?currentTerms.monthlyCents:null,interval:currentTerms?.interval||'month',offerId:currentTerms?.offerId||null,cohort:currentTerms?.cohort||null,nextBillingAt:subscription&&!cancellationAt&&['trialing','active'].includes(record.subscriptionStatus)?record.currentPeriodEnd:null,cancellationAt,paymentPending:subscription&&record.paymentPending===true,scheduledChange,scheduleUnavailable},operationPending:subscription&&['executing','submitted'].includes(record.nativeOperation?.status),paymentElementsAvailable:subscription&&config?.embeddedEnabled===true,nativeAvailable:subscription&&config?.nativeEnabled===true,upgradePending:subscription&&record.upgradeReceipt?.to===plan&&record.upgradeReceipt.id!==record.upgradeCelebratedId,portalAvailable:subscription&&verified&&config.portalEnabled===true,recovery:recoveryState(grant,record),resumeCancellationAvailable:subscription&&verified&&config.portalEnabled===true&&canResumeCancellation(grant,record),verified,unavailable,plans:plansFor(config).map(p=>({...p,quizLimit:catalog[p.id].funnels,advancedBranding:catalog[p.id].whiteLabel})),retention:{...retentionPolicy,offerAvailable,redeemed:!!redemption,active:redemption?.status==='redeemed'&&redemption.subscriptionId===record.subscriptionId&&redemption.endsAt*1000>Date.now()?{startsAt:new Date(redemption.startsAt*1000).toISOString(),endsAt:new Date(redemption.endsAt*1000).toISOString(),percentOff:50,cycles:3}:null,alternatives:plan?plansFor(config).filter(p=>(p.interval||'month')===(currentTerms?.interval||'month')&&p.monthlyCents<currentTerms.monthlyCents):[]}};
}
export async function createPortalSession(db,uid,input,{config,stripe}={}){
  if(!input||Object.keys(input).some(k=>!['action','purpose'].includes(k))||input.action!=='portal'||!['payment','history','change','cancel','resume'].includes(input.purpose))throw new HttpError(400,'invalid-portal-action');
  let ctx=await owner(db,uid);requireManaged(ctx);
  const resume=input.purpose==='resume',membership=resume||['change','cancel'].includes(input.purpose);
  const checkResume=({grant,record})=>{
    if(resume&&!canResumeCancellation(grant,record))throw new HttpError(409,'scheduled-cancellation-unavailable');
  };
  const checkPending=record=>{
    if(input.purpose==='payment'&&record.paymentSetup?.status==='applying')throw new HttpError(409,'billing-operation-pending');
    if(membership&&(record.paymentSetup?.status==='applying'||record.paymentPending||['executing','submitted'].includes(record.nativeOperation?.status)))throw new HttpError(409,'billing-operation-pending');
  };
  checkPending(ctx.record);
  if(!config?.portalEnabled||!stripe)throw new HttpError(503,'test-portal-not-configured');
  await reconcileMembership(db,uid,{config,stripe});ctx=await owner(db,uid);requireManaged(ctx);
  checkPending(ctx.record);checkResume(ctx);
  if(membership&&!['trialing','active','past_due'].includes(ctx.record.subscriptionStatus))throw new HttpError(409,'subscription-management-unavailable');
  const kind=membership?'membership':'billing',id=membership?config.portalConfiguration:config.portalBillingConfiguration;
  const configuration=await stripe.billingPortal.configurations.retrieve(id,membership?{expand:['features.subscription_update.products']}:{});
  const prices=membership?await Promise.all(Object.keys(billingPlans).filter(plan=>Object.hasOwn(config.prices,plan)).map(async plan=>{const price=await stripe.prices.retrieve(config.prices[plan],{expand:['product']});validatePrice(price,plan,config.prices[plan],config);return price;})):[];
  validatePortalConfiguration(configuration,kind,prices);
  const latest=await owner(db,uid);requireManaged(latest);checkPending(latest.record);checkResume(latest);
  if(latest.record.customerId!==ctx.record.customerId||latest.record.subscriptionId!==ctx.record.subscriptionId)throw new HttpError(409,'portal-state-conflict');
  const flowType={payment:'payment_method_update',change:'subscription_update',cancel:'subscription_cancel'}[input.purpose];
  const flow_data=flowType?{type:flowType,after_completion:{type:'redirect',redirect:{return_url:returnUrl}},...(membership?{[flowType]:{subscription:ctx.record.subscriptionId}}:{})}:null;
  // No mutation or price from the browser reaches Stripe. Stripe owns the final confirmation.
  const session=await stripe.billingPortal.sessions.create({customer:ctx.record.customerId,configuration:id,return_url:returnUrl,...(flow_data?{flow_data}:{})});
  const url=new URL(session.url);
  if(session.livemode!==false||session.customer!==ctx.record.customerId||url.protocol!=='https:'||url.hostname!=='billing.stripe.com'||url.username||url.password)throw new HttpError(503,'portal-session-invalid');
  return {url:url.href,mode:'test'};
}
