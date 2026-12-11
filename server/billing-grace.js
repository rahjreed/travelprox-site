const id=v=>typeof v==='string'?v:v?.id;
const binding=(invoice,sub)=>invoice?.livemode===false&&id(invoice.customer)===id(sub.customer)&&id(invoice.parent?.subscription_details?.subscription||invoice.subscription)===sub.id;
export const graceHours=72;

// Shared by reconciliation and the isolated provider-backed timing fixture.
// The caller must obtain evidence through renewalGraceEvidence first.
export function withRenewalGrace(access,subscription,evidence,now){
  return evidence&&evidence.endsAt>now&&!subscription.pending_update
    ? {...access,active:true,validUntil:new Date(evidence.endsAt).toISOString()}
    : access;
}

// The first provider failure event anchors the clock. Delivery and retry events
// never restart it. Unknown or truncated payment/risk evidence fails closed.
export async function renewalGraceEvidence(stripe,subscription,record,now){
  const invoice=subscription.latest_invoice;
  if(record.riskBlocked||!['past_due','unpaid'].includes(subscription.status)||subscription.pause_collection||subscription.pending_update||
    !binding(invoice,subscription)||invoice.status!=='open'||invoice.billing_reason!=='subscription_cycle'||
    invoice.attempted!==true||invoice.attempt_count<1||invoice.amount_remaining<=0||invoice.currency!=='usd'||
    !Number.isSafeInteger(invoice.period_start)||subscription.trial_end*1000>now)return null;
  const paid=await stripe.invoices.list({customer:record.customerId,subscription:subscription.id,status:'paid',limit:100});
  const prior=paid.data.find(i=>binding(i,subscription)&&i.status==='paid'&&i.amount_paid>0&&i.currency==='usd'&&i.period_end===invoice.period_start);
  if(!prior)return null; // Initial checkout and the first invoice after a trial are excluded.
  const payments=await stripe.invoicePayments.list({invoice:invoice.id,limit:100});
  if(payments.has_more||!payments.data.length)return null;
  const failed=[];
  for(const payment of payments.data){
    if(id(payment.invoice)!==invoice.id||payment.payment?.type!=='payment_intent')return null;
    const intent=id(payment.payment.payment_intent);if(!intent)return null;
    const charges=await stripe.charges.list({payment_intent:intent,limit:100});
    if(charges.has_more)return null;
    for(const charge of charges.data){
      if(charge.livemode!==false||id(charge.customer)!==record.customerId||id(charge.payment_intent)!==intent)return null;
      if(charge.disputed||['fraudulent','stolen_card','lost_card'].includes(charge.failure_code)||charge.outcome?.type==='blocked'||charge.outcome?.risk_level==='highest')return null;
      if(charge.status==='failed'&&Number.isSafeInteger(charge.created))failed.push(charge.created*1000);
    }
  }
  const risk=await stripe.charges.list({customer:record.customerId,limit:100});
  if(risk.has_more||risk.data.some(c=>c.disputed||c.fraud_details?.stripe_report==='fraudulent'||c.fraud_details?.user_report==='fraudulent'||c.outcome?.risk_level==='highest'))return null;
  if(!failed.length)return null;
  // A Charge can predate an asynchronous failure by days. Use the earliest
  // provider failure event, not charge creation, delivery time or retry time.
  if(!Number.isSafeInteger(invoice.created))return null;
  const events=await stripe.events.list({type:'invoice.payment_failed',created:{gte:invoice.created},limit:100});
  if(events.has_more)return null;
  const failures=events.data.filter(e=>e.livemode===false&&e.type==='invoice.payment_failed'&&e.data?.object?.id===invoice.id&&binding(e.data.object,subscription)&&Number.isSafeInteger(e.created)).map(e=>e.created*1000);
  if(!failures.length)return null;
  const startsAt=Math.min(...failures);
  if(startsAt<invoice.period_start*1000||startsAt>now)return null;
  return {invoiceId:invoice.id,subscriptionId:subscription.id,startsAt,endsAt:startsAt+graceHours*3600000,priorPaidInvoiceId:prior.id};
}
