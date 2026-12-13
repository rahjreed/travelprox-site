import {planForPrice,termsFor,plansFor} from './offer-runtime.js';
import {HttpError} from './http.js';
import {billingPlans,validatePrice} from './billing.js';
export const retentionCoupon='tpx_retention_50_3_cycles_test_v1';
export const retentionPath=uid=>'billingRetention/'+uid;
const id=v=>typeof v==='string'?v:v?.id;
// Eligibility is evidence from Stripe, never subscription age, a local grant,
// or an invoice's paid label alone (which can include credits/out-of-band marks).
export async function retentionEligible(stripe,config,{customerId,subscriptionId,status},now=Date.now()){
  if(status!=='active'||!stripe?.invoices?.list||!stripe?.invoicePayments?.list)return false;
  const timestamp=Math.floor(now/1000),prices=new Map();let after;
  for(let page=0;page<10;page++){
    const list=await stripe.invoices.list({customer:customerId,subscription:subscriptionId,status:'paid',limit:100,...(after?{starting_after:after}:{})});
    for(const invoice of list.data){
      if(invoice.livemode!==false||id(invoice.customer)!==customerId||id(invoice.parent?.subscription_details?.subscription||invoice.subscription)!==subscriptionId||invoice.status!=='paid'||invoice.currency!=='usd'||!['subscription_create','subscription_cycle'].includes(invoice.billing_reason))continue;
      if(invoice.lines?.has_more!==false||invoice.lines.data.length!==1||invoice.discounts?.length||invoice.total_discount_amounts?.some(d=>d.amount>0)||invoice.starting_balance||invoice.pre_payment_credit_notes_amount||invoice.post_payment_credit_notes_amount||invoice.amount_paid_off_stripe||invoice.paid_out_of_band)continue;
      const line=invoice.lines.data[0],details=line.parent?.subscription_item_details,period=line.period;
      const seconds=period?.end-period?.start;
      if(!Number.isSafeInteger(period?.start)||!Number.isSafeInteger(period?.end)||period.end>timestamp||seconds<28*86400||seconds>31*86400||details?.proration!==false||id(details.subscription)!==subscriptionId||line.proration===true||line.quantity!==1||line.discounts?.length||line.discount_amounts?.some(d=>d.amount>0)||line.pretax_credit_amounts?.length)continue;
      const priceId=id(line.pricing?.price_details?.price||line.price),plan=planForPrice(config,priceId);
      if(!plan||line.amount!==termsFor(config,plan,priceId).monthlyCents||(termsFor(config,plan,priceId).interval||'month')!=='month'||invoice.subtotal!==line.amount||!Number.isSafeInteger(invoice.total)||invoice.total<line.amount||invoice.amount_paid!==invoice.total||invoice.amount_due!==invoice.total||invoice.amount_remaining!==0||!Number.isSafeInteger(invoice.status_transitions?.paid_at)||invoice.status_transitions.paid_at>timestamp)continue;
      if(!prices.has(priceId)){const price=await stripe.prices.retrieve(priceId,{expand:['product']});validatePrice(price,plan,priceId,config);prices.set(priceId,price);}
      const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:100,expand:['data.payment.payment_intent.latest_charge']});
      // Unusual multi-page payment histories require review, not assumed payment.
      if(payments.has_more)continue;
      let paid=0;const seen=new Set();
      for(const payment of payments.data){
        const intent=payment.payment?.payment_intent,charge=intent?.latest_charge;
        if(payment.status!=='paid'||payment.livemode!==false||payment.currency!=='usd'||id(payment.invoice)!==invoice.id||payment.payment?.type!=='payment_intent'||!Number.isSafeInteger(payment.amount_paid)||payment.amount_paid<=0||typeof intent!=='object'||!intent?.id||seen.has(intent.id))continue;
        if(intent.status!=='succeeded'||intent.livemode!==false||id(intent.customer)!==customerId||intent.currency!=='usd'||!Number.isSafeInteger(intent.amount_received)||intent.amount_received<payment.amount_paid||typeof charge!=='object'||!charge||charge.livemode!==false||id(charge.customer)!==customerId||id(charge.payment_intent)!==intent.id||charge.currency!=='usd'||charge.status!=='succeeded'||charge.paid!==true||charge.captured!==true||!Number.isSafeInteger(charge.amount_captured)||charge.amount_captured<payment.amount_paid||charge.refunded||charge.amount_refunded!==0||charge.disputed)continue;
        seen.add(intent.id);paid+=payment.amount_paid;
      }
      if(paid===invoice.total)return true;
    }
    if(!list.has_more||!list.data.length)return false;
    const last=list.data.at(-1).id;if(!last||last===after)return false;after=last;
  }
  return false;
}
export async function validateRetentionCoupon(stripe){
  const c=await stripe.coupons.retrieve(retentionCoupon);
  if(c.id!==retentionCoupon||c.livemode!==false||c.valid!==true||c.percent_off!==50||c.amount_off||c.duration!=='repeating'||c.duration_in_months!==3||c.metadata?.tpx_app!=='travel-pro-x'||c.metadata?.tpx_purpose!=='retention-50-three-paid-cycles-v1')throw new HttpError(503,'retention-not-configured');
}
export function retentionWindow(sub){
  const start=sub.items.data[0].current_period_end||sub.current_period_end;
  const d=new Date(start*1000),anchor=new Date((sub.billing_cycle_anchor||start)*1000).getUTCDate();
  // Match monthly billing anchors, including Jan 31 -> Feb 28 -> May 31.
  const end=new Date(d);end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()+3);const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();end.setUTCDate(Math.min(anchor,last));
  return {startsAt:start,endsAt:Math.floor(end.getTime()/1000)};
}
export function ownedRetention(ledger,sub,now){
  if(ledger?.status!=='redeemed'||ledger.subscriptionId!==sub.id||ledger.endsAt<=now)return null;
  if(sub.schedule&&id(sub.schedule)!==ledger.scheduleId)throw new HttpError(409,'retention-schedule-needs-review');
  const discounts=sub.discounts||[];
  if(discounts.some(d=>typeof d!=='object'||id(d.source?.coupon||d.coupon)!==retentionCoupon))throw new HttpError(409,'subscription-change-requires-portal');
  return {startsAt:ledger.startsAt,endsAt:ledger.endsAt,activeDiscountId:discounts[0]?.id||null};
}
export function retentionPhases(q,start){
  const r=q.retention,change=q.kind==='downgrade'?q.effectiveAt:start;
  const boundaries=[...new Set([start,r.startsAt,r.endsAt,change].filter(t=>t>=start))].sort((a,b)=>a-b);
  const phases=[];
  for(let i=0;i<boundaries.length;i++){
    const at=boundaries[i],end=boundaries[i+1],discounted=at>=r.startsAt&&at<r.endsAt;
    const price=q.kind==='downgrade'&&at<change?q.currentPrice:q.targetPrice||q.currentPrice;
    phases.push({start_date:at,...(end?{end_date:end}:{duration:{interval:'month',interval_count:1}}),items:[{price,quantity:1}],discounts:discounted?[r.activeDiscountId?{discount:r.activeDiscountId}:{coupon:retentionCoupon}]:[],proration_behavior:'none',...(q.trialEnd&&at<q.trialEnd&&end===q.trialEnd?{trial_end:q.trialEnd}:{})});
  }
  return phases;
}
export async function applyRetentionSchedule(stripe,q,key){
  const schedule=await stripe.subscriptionSchedules.create({from_subscription:q.subscriptionId},key('retention-create'));
  if(schedule.livemode!==false||id(schedule.subscription)!==q.subscriptionId||id(schedule.customer)!==q.customerId||!Number.isSafeInteger(schedule.current_phase?.start_date))throw new HttpError(409,'subscription-binding-mismatch');
  const phases=retentionPhases(q,schedule.current_phase.start_date);
  await stripe.subscriptionSchedules.update(schedule.id,{end_behavior:'release',proration_behavior:'none',phases},key('retention-update'));
  // A fresh read, not a successful update response, confirms the actual discount.
  const actual=await stripe.subscriptionSchedules.retrieve(schedule.id);
  const match=actual.phases?.length===phases.length&&phases.every((p,i)=>{
    const a=actual.phases[i],discount=a.discounts?.[0];
    return a.start_date===p.start_date&&(!p.end_date||a.end_date===p.end_date)&&a.items?.length===1&&id(a.items[0].price)===p.items[0].price&&a.items[0].quantity===1&&(a.discounts?.length||0)===p.discounts.length&&(p.discounts.length?(id(discount?.coupon)===retentionCoupon||id(discount?.discount)===q.retention.activeDiscountId&&!!q.retention.activeDiscountId):!a.discounts?.length);
  });
  if(actual.livemode!==false||id(actual.customer)!==q.customerId||id(actual.subscription)!==q.subscriptionId||actual.end_behavior!=='release'||!match)throw new HttpError(409,'retention-verification-pending');
  const sub=await stripe.subscriptions.retrieve(q.subscriptionId);
  if(sub.livemode!==false||id(sub.customer)!==q.customerId||id(sub.schedule)!==schedule.id||sub.pending_update||sub.cancel_at_period_end||q.trialEnd&&sub.trial_end!==q.trialEnd||q.kind!=='downgrade'&&sub.items?.data?.[0]?.price?.id!==q.targetPrice)throw new HttpError(409,'retention-verification-pending');
  return {...actual,retentionScheduleId:schedule.id};
}
