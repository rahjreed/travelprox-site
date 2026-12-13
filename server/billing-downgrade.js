import {HttpError} from './http.js';
const id=value=>typeof value==='string'?value:value?.id;

// No clock or policy override: the timing fixture uses the same schedule writer.
export async function scheduleDowngrade(stripe,q,key){
  const schedule=await stripe.subscriptionSchedules.create({from_subscription:q.subscriptionId},key('schedule-create'));
  if(schedule.livemode!==false||id(schedule.subscription)!==q.subscriptionId||id(schedule.customer)!==q.customerId||!Number.isSafeInteger(schedule.current_phase?.start_date))throw new HttpError(409,'subscription-binding-mismatch');
  return stripe.subscriptionSchedules.update(schedule.id,{end_behavior:'release',proration_behavior:'none',phases:[{start_date:schedule.current_phase.start_date,end_date:q.effectiveAt,items:[{price:q.currentPrice,quantity:1}],proration_behavior:'none',...(q.trialEnd?{trial_end:q.trialEnd}:{})},{start_date:q.effectiveAt,duration:{interval:q.targetInterval||'month',interval_count:1},items:[{price:q.targetPrice,quantity:1}],proration_behavior:'none'}]},key('schedule-update'));
}
