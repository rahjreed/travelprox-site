import {HttpError} from './http.js';
export const retentionCoupon='tpx_retention_50_3_cycles_test_v1';
export const retentionPath=uid=>'billingRetention/'+uid;
const id=v=>typeof v==='string'?v:v?.id;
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
