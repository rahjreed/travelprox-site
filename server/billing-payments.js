import {randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {billingOrigin} from './billing.js';
import {lookup,managed} from './billing-sync.js';
import {verifiedSubscription} from './billing-native.js';
const id=v=>typeof v==='string'?v:v?.id;
const busy=record=>['executing','submitted'].includes(record.nativeOperation?.status);
function enabled(config){if(!config?.embeddedEnabled)throw new HttpError(503,'payment-elements-not-configured');}
function protectedContext(ctx){if(!managed(ctx.grant,ctx.record))throw new HttpError(409,'payment-membership-protected');}
function bound(intent,ctx,op){
  if(intent.livemode!==false||id(intent.customer)!==ctx.record.customerId||intent.id!==op.intentId||intent.usage!=='off_session'||intent.metadata?.tpx_app!=='travel-pro-x'||intent.metadata?.tpx_workspace!==ctx.workspaceId||intent.metadata?.tpx_operation!==op.id)throw new HttpError(409,'payment-setup-binding-mismatch');
}
async function method(stripe,value,customerId){
  if(!value)return null;const pm=await stripe.paymentMethods.retrieve(id(value));
  if(pm.livemode!==false||id(pm.customer)!==customerId)throw new HttpError(409,'payment-method-binding-mismatch');return pm;
}
function masked(pm){return pm?{type:pm.type,brand:pm.type==='card'?pm.card?.brand||'card':null,last4:pm.type==='card'&&/^\d{4}$/.test(pm.card?.last4||'')?pm.card.last4:null}:null;}
export async function paymentSummary(db,uid,{config,stripe}={}){
  enabled(config);const {ctx,sub,customer}=await verifiedSubscription(db,uid,config,stripe);
  return {mode:'test',available:true,paymentMethod:masked(await method(stripe,sub.default_payment_method||customer.invoice_settings?.default_payment_method,ctx.record.customerId)),pending:ctx.record.paymentSetup?.status==='applying'};
}
export async function startPaymentSetup(db,uid,input,{config,stripe,now=Date.now()}={}){
  if(!input||input.action!=='payment-setup'||Object.keys(input).length!==1)throw new HttpError(400,'invalid-payment-action');
  enabled(config);const {ctx}=await verifiedSubscription(db,uid,config,stripe);
  const op=await db.runTransaction(async tx=>{
    const current=await lookup(tx,uid);protectedContext(current);if(busy(current.record))throw new HttpError(409,'billing-operation-pending');
    const previous=current.record.paymentSetup;
    if(previous&&previous.status!=='applied'&&previous.status!=='canceled'){
      if(previous.customerId!==ctx.record.customerId||previous.subscriptionId!==ctx.record.subscriptionId)throw new HttpError(409,'payment-setup-binding-mismatch');
      if(!previous.intentId&&now-previous.createdAt>20*3600000)throw new HttpError(409,'payment-setup-needs-review');return previous;
    }
    const next={id:randomUUID(),createdAt:now,customerId:ctx.record.customerId,subscriptionId:ctx.record.subscriptionId,status:'preparing',intentId:null};
    tx.set(current.path+'/billing/test',{...current.record,paymentSetup:next});return next;
  });
  const intent=op.intentId?await stripe.setupIntents.retrieve(op.intentId):await stripe.setupIntents.create({customer:op.customerId,usage:'off_session',automatic_payment_methods:{enabled:true},metadata:{tpx_app:'travel-pro-x',tpx_workspace:ctx.workspaceId,tpx_operation:op.id}},{idempotencyKey:'tpx-test-payment-setup-'+op.id});
  const next={...op,intentId:intent.id};bound(intent,ctx,next);
  await db.runTransaction(async tx=>{const current=await lookup(tx,uid);protectedContext(current);if(current.record.paymentSetup?.id!==op.id)throw new HttpError(409,'payment-setup-conflict');tx.set(current.path+'/billing/test',{...current.record,paymentSetup:{...current.record.paymentSetup,intentId:intent.id,status:current.record.paymentSetup.status==='applying'?'applying':intent.status==='canceled'?'canceled':'ready'}});});
  if(intent.status==='canceled')throw new HttpError(409,'payment-setup-canceled');
  if(intent.status==='succeeded')return {mode:'test',readyToVerify:true};
  if(typeof intent.client_secret!=='string'||!intent.client_secret.startsWith(intent.id+'_secret_'))throw new HttpError(503,'payment-setup-unavailable');
  return {mode:'test',clientSecret:intent.client_secret,publishableKey:config.publishableKey,returnUrl:billingOrigin+'/dashboard/account/?payment_setup=return'};
}
export async function finishPaymentSetup(db,uid,input,{config,stripe,now=Date.now()}={}){
  if(!input||input.action!=='payment-default'||Object.keys(input).length!==1)throw new HttpError(400,'invalid-payment-action');
  enabled(config);const {ctx,sub}=await verifiedSubscription(db,uid,config,stripe),op=ctx.record.paymentSetup;
  if(!op?.intentId||op.status==='canceled'||op.subscriptionId!==sub.id||op.customerId!==ctx.record.customerId)throw new HttpError(409,'payment-setup-required');
  const intent=await stripe.setupIntents.retrieve(op.intentId);bound(intent,ctx,op);
  if(intent.status!=='succeeded')return {status:'pending',setupStatus:intent.status};
  const pm=await method(stripe,intent.payment_method,ctx.record.customerId);if(!pm)throw new HttpError(409,'payment-method-binding-mismatch');
  if(op.status==='applied'){
    if(id(sub.default_payment_method)!==pm.id)throw new HttpError(409,'payment-default-changed');return {status:'verified',paymentMethod:masked(pm)};
  }
  const token=randomUUID();
  const reserved=await db.runTransaction(async tx=>{
    const current=await lookup(tx,uid);protectedContext(current);if(busy(current.record))throw new HttpError(409,'billing-operation-pending');
    const currentOp=current.record.paymentSetup;if(currentOp?.id!==op.id||current.record.customerId!==op.customerId||current.record.subscriptionId!==op.subscriptionId)throw new HttpError(409,'payment-setup-conflict');
    if(currentOp.status==='applied')return false;
    if(currentOp.lease?.expiresAt>now)throw new HttpError(409,'payment-default-processing');
    tx.set(current.path+'/billing/test',{...current.record,paymentSetup:{...currentOp,status:'applying',lease:{token,expiresAt:now+90000}}});return true;
  });
  if(!reserved)return finishPaymentSetup(db,uid,input,{config,stripe,now});
  const key=suffix=>({idempotencyKey:'tpx-test-payment-default-'+op.id+'-'+suffix});
  try{
    const latest=await db.runTransaction(tx=>lookup(tx,uid));protectedContext(latest);
    // Keep the old method attached. A succeeded SetupIntent has established its replacement.
    // Schedule defaults must also follow the replacement at future retention/downgrade phases.
    const fresh=await stripe.subscriptions.retrieve(op.subscriptionId),scheduleId=id(fresh.schedule);
    if(fresh.livemode!==false||id(fresh.customer)!==op.customerId)throw new HttpError(409,'payment-setup-binding-mismatch');
    if(scheduleId){
      const schedule=await stripe.subscriptionSchedules.retrieve(scheduleId);
      if(schedule.livemode!==false||id(schedule.customer)!==op.customerId||id(schedule.subscription)!==op.subscriptionId||schedule.phases?.some(p=>p.default_payment_method))throw new HttpError(409,'payment-schedule-needs-portal');
      await stripe.subscriptionSchedules.update(scheduleId,{default_settings:{default_payment_method:pm.id}},key('schedule'));
    }
    const currentDefault=scheduleId?await stripe.subscriptions.retrieve(op.subscriptionId):fresh;
    if(id(currentDefault.default_payment_method)!==pm.id)await stripe.subscriptions.update(op.subscriptionId,{default_payment_method:pm.id},key('subscription'));
    const verified=await stripe.subscriptions.retrieve(op.subscriptionId);
    if(verified.livemode!==false||id(verified.customer)!==op.customerId||id(verified.default_payment_method)!==pm.id||id(verified.schedule)!==scheduleId)throw new HttpError(409,'payment-default-not-verified');
    if(scheduleId){const schedule=await stripe.subscriptionSchedules.retrieve(scheduleId);if(id(schedule.default_settings?.default_payment_method)!==pm.id)throw new HttpError(409,'payment-default-not-verified');}
    await db.runTransaction(async tx=>{const current=await lookup(tx,uid);protectedContext(current);if(current.record.paymentSetup?.id!==op.id||current.record.paymentSetup.lease?.token!==token)throw new HttpError(409,'payment-setup-conflict');tx.set(current.path+'/billing/test',{...current.record,paymentSetup:{...current.record.paymentSetup,status:'applied',lease:null,appliedAt:now}});});
    return {status:'verified',paymentMethod:masked(pm)};
  }catch(error){
    await db.runTransaction(async tx=>{const current=await lookup(tx,uid);if(current.record.paymentSetup?.id===op.id&&current.record.paymentSetup.lease?.token===token)tx.set(current.path+'/billing/test',{...current.record,paymentSetup:{...current.record.paymentSetup,lease:null,...(error.message==='payment-schedule-needs-portal'?{status:'canceled'}:{})}});});
    if(error.statusCode===403)throw new HttpError(503,'payment-permission-required');throw error;
  }
}
