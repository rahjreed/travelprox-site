import {dateLabel} from './account-view.js';
import {openPaymentManager} from './payment-methods.js';
export const exactMoney=(value,currency='usd')=>{const format=new Intl.NumberFormat(undefined,{style:'currency',currency:currency.toUpperCase()});return format.format(value/10**format.resolvedOptions().maximumFractionDigits);};
export function createNativeBilling({main,billing,call,refresh}){
  const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text)n.textContent=text;parent?.append(n);return n;};
  const messages={'billing-quote-changed':'Your billing details changed. Close this review and request a new quote.','billing-quote-expired':'This quote expired. Close this review and request a fresh Stripe quote.','billing-operation-pending':'An earlier confirmed change is still processing. Use Resume billing change below.','native-billing-permission-required':'Native billing needs a Stripe permission update. The hosted Stripe fallback remains available.','subscription-change-requires-portal':'This subscription needs the hosted Stripe fallback for this change.','invoice-preview-requires-portal':'Stripe needs its hosted fallback to review this invoice.','native-billing-not-configured':'Native billing is being prepared. The hosted fallback remains available.', 'billing-confirmation-unavailable':'Stripe could not verify this subscription right now. Refresh your membership status and try again.'};
  Object.assign(messages,{'retention-not-eligible':'The preferred fare is available after at least one full-price monthly invoice has been paid and its billing period has ended. Trials, prorations and discounted invoices do not qualify. You can still downgrade or cancel.','retention-already-redeemed':'This subscriber has already used or accepted the preferred-fare offer. Cancellation and lower-priced classes remain available.','retention-not-configured':'The preferred fare needs a Stripe configuration or Coupons Read permission update. You can still cancel.','retention-unavailable':'A membership change is already scheduled. You can keep that change or continue to cancellation.','retention-verification-pending':'Stripe has not verified the complete offer yet. Resume the same accepted request to check it safely.'});
  const say=error=>messages[error.message]||'Billing could not finish. Retry the same confirmation to avoid creating another operation, or use the hosted fallback after it is resolved.';
  let sequence=0;
  function modal(title){const d=el('dialog','',main);d.className='native-billing-dialog';const h=el('h2',title,d);h.id='native-billing-title-'+(++sequence);d.setAttribute('aria-labelledby',h.id);const close=el('button','Close',d);close.className='native-close account-secondary';close.type='button';close.onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return d;}
  function button(label,fn,parent,style='account-primary'){const b=el('button',label,parent);b.type='button';b.className=style;b.onclick=()=>fn(b);return b;}
  async function loadQuote(kind,plan,b){b.disabled=true;let status=b.parentElement.querySelector('[data-quote-status]');if(!status){status=el('p','',b.parentElement);status.dataset.quoteStatus='true';status.role='status';}status.textContent='Calculating your exact Stripe quote…';try{const result=await call('/api/billing',{action:'native-preview',kind,...(plan?{plan}:{})});b.closest('dialog')?.close();showQuote(result.quote);}catch(error){status.textContent=say(error);}finally{b.disabled=false;}}
  function showQuote(q,resume=false){
    if(q.kind==='retention'){showRetention(q,resume);return;}
    const d=modal(resume?'Resume your confirmed membership change':'Review membership change');
    el('p',q.current.label+' → '+(q.proposed?.label||'Cancel at period end'),d).className='native-change-title';
    const facts=el('dl','',d);facts.className='native-quote-facts';
    const fact=(label,value)=>{const wrap=el('div','',facts);el('dt',label,wrap);el('dd',value,wrap);};
    fact('Current monthly price',exactMoney(q.current.monthlyCents)+' / month');fact('Effective date',dateLabel(q.effectiveAt));fact('Prorated charges',exactMoney(q.prorationCharge));fact('Prorated credits',exactMoney(q.prorationCredit));fact('Due now',exactMoney(q.dueNow));fact(q.retentionOffer?'New regular monthly price':'New monthly price',q.proposed?exactMoney(q.proposed.monthlyCents)+' / month':'No renewals after cancellation');
    if(q.nextInvoiceAmount!==null)fact('Stripe preview of next invoice',exactMoney(q.nextInvoiceAmount));
    if(q.trialEndsAt)fact('Existing trial ends',dateLabel(q.trialEndsAt));
    if(q.retentionOffer){fact('Preferred monthly fare',exactMoney(q.retentionOffer.discountedMonthlyCents));el('p','Your existing 50% offer runs from '+dateLabel(q.retentionOffer.startsAt)+' until '+dateLabel(q.retentionOffer.endsAt)+'. Regular pricing then resumes. Changing class does not restart the offer.',d).className='account-notice';}
    const current=q.features.current,next=q.features.proposed;
    el('h3','Features and limits',d);
    el('p',next?'Quiz capacity: '+current.funnels+' → '+next.funnels+'. '+(next.funnels?'Website, Smart Marketing Links and private leads are included.':'Launch includes Marketing Brief, Prompt Studio and Mr. Prompterson; business tools are unavailable.')+' '+(next.whiteLabel?'Advanced branding is included.':'Advanced branding is not included.'):'Paid tools become unavailable after your access period ends.',d);
    el('p','Your websites, quizzes and leads are retained. Limits apply to the new membership. Your existing trial is not restarted or extended.',d).className='account-notice';
    if(q.replacesScheduledChange)el('p','This replaces the membership change currently scheduled in Stripe.',d).className='account-notice';
    if(q.lines?.length){const details=el('details','',d);el('summary','Stripe invoice calculation',details);for(const line of q.lines)el('p',line.description+' · '+exactMoney(line.amount,q.currency),details);}
    if(!resume)el('p','Quote valid until '+new Date(q.expiresAt).toLocaleTimeString()+'. No change is made until you confirm.',d).className='account-small';
    else el('p','This resumes the same previously confirmed operation. It does not create a second purchase.',d).className='account-notice';
    const consent=el('label','',d);consent.className='native-consent';const check=el('input','',consent);check.type='checkbox';check.setAttribute('aria-label','I confirm the membership change and Stripe-calculated amounts');el('span','I confirm this membership change and the Stripe-calculated amounts shown above.',consent);
    const status=el('p','',d);status.role='status';status.setAttribute('aria-live','polite');
    const confirm=button(resume?'Resume confirmed change':'Confirm membership change',async b=>{
      if(!check.checked)return;b.disabled=true;check.disabled=true;status.textContent='Submitting your confirmed change securely…';
      try{const result=await call('/api/billing',{action:'native-confirm',quoteId:q.id,confirmed:true});d.close();await refresh(result.operation);}
      catch(error){
        const stale=['billing-quote-changed','billing-quote-expired'].includes(error.message);
        status.textContent=stale?'This quote needs to be refreshed. Review the updated terms and confirm again.':say(error);
        if(stale){check.checked=false;check.disabled=true;b.disabled=true;
          const update=button('Refresh quote',async fresh=>{fresh.disabled=true;status.textContent='Refreshing your Stripe quote…';try{const result=await call('/api/billing',{action:'native-preview',kind:q.kind==='cancel'?'cancel':'change',...(q.proposed?{plan:q.proposed.id}:{})});d.close();showQuote(result.quote);}catch(error){status.textContent=say(error);fresh.disabled=false;}},d,'account-secondary');update.focus();
        }else{b.disabled=false;check.disabled=false;}
      }
    },d);confirm.disabled=true;check.onchange=()=>confirm.disabled=!check.checked;
  }
  function showRetention(q,resume){
    const d=modal('Keep your seat · preferred fare');
    el('h3','50% off '+q.current.label+' for three paid monthly cycles',d);
    el('p',exactMoney(q.retention.discountedCents)+' / month instead of '+exactMoney(q.current.monthlyCents)+' / month. Your flight class, features and quiz limits stay the same.',d);
    el('p','Starts '+dateLabel(q.retention.startsAt)+'. Regular '+exactMoney(q.current.monthlyCents)+' / month resumes '+dateLabel(q.retention.endsAt)+'. No charge or credit is created today. One offer per subscriber, including future plan changes or reactivation.',d).className='account-notice';
    if(q.trialEndsAt)el('p','Your free trial still ends '+dateLabel(q.trialEndsAt)+'. Trial days do not use any discounted billing cycles.',d);
    el('p','If you change class, the remaining offer stays 50% off that class’s regular monthly price without restarting the three-cycle window. Cancellation remains available.',d);
    const label=el('label','',d);label.className='native-consent';const check=el('input','',label);check.type='checkbox';check.setAttribute('aria-label','I accept the three-cycle retention offer');el('span','I accept this preferred fare and the return to regular monthly pricing shown above.',label);
    const status=el('p','',d);status.role='status';
    const accept=button(resume?'Resume accepted offer':'Accept preferred fare',async b=>{if(!check.checked)return;b.disabled=true;check.disabled=true;status.textContent='Verifying your preferred fare with Stripe…';try{const result=await call('/api/billing',{action:'native-confirm',quoteId:q.id,confirmed:true});d.close();await refresh(result.operation);}catch(error){status.textContent=say(error);check.disabled=false;b.disabled=false;if(['billing-quote-changed','billing-quote-expired'].includes(error.message)){check.checked=false;check.disabled=true;b.disabled=true;button('Refresh offer',fresh=>loadQuote('retention',null,fresh),d,'account-secondary');}}},d);accept.disabled=true;check.onchange=()=>accept.disabled=!check.checked;
    button('Continue to cancellation',()=>{d.close();openCancel();},d,'account-secondary');
  }
  function openPlans(){
    const d=modal('Choose your flight class');el('p','Select a class to calculate a Stripe quote. Upgrades apply after verification; lower-priced plans start at period end.',d);
    const grid=el('div','',d);grid.className='account-plan-grid';
    for(const p of billing.plans){const item=el('article','',grid);el('h3',p.label,item);el('strong',exactMoney(p.monthlyCents)+'/month',item);el('p',p.quizLimit?p.quizLimit+' quizzes · Website, Smart Links and private leads':'Marketing Brief, Prompt Studio and Mr. Prompterson',item);if(p.advancedBranding)el('p','Advanced branding',item);if(p.id===billing.membership.plan)el('p','Current flight class',item);else button('Review '+p.label,b=>loadQuote('change',p.id,b),item);}
  }
  const openCancel=()=>{const d=modal('Review period-end cancellation');el('p','Cancellation remains available without accepting a retention offer. Review Stripe’s calculation before confirming.',d);button('Calculate cancellation quote',b=>loadQuote('cancel',null,b),d);};
  async function openHistory(){
    const d=modal('Billing history & invoices'),list=el('div','',d),status=el('p','Loading your invoices…',d);status.role='status';let cursor;
    async function page(b){if(b)b.disabled=true;try{const result=await call('/api/billing?view=invoices'+(cursor?'&after='+encodeURIComponent(cursor):''));status.textContent=result.invoices.length?'':'No invoices yet.';for(const invoice of result.invoices){const row=el('article','',list);row.className='native-invoice-row';el('h3',invoice.number,row);el('p',dateLabel(invoice.createdAt)+' · '+invoice.status+' · '+exactMoney(invoice.total,invoice.currency),row);button('View invoice details',async b=>{b.disabled=true;try{const result=await call('/api/billing?view=invoices&invoice='+encodeURIComponent(invoice.id));const item=result.invoice,detail=modal(item.number);el('p',dateLabel(item.createdAt)+' · '+item.status,detail);for(const [label,value]of[['Subtotal',item.subtotal],['Total',item.total],['Paid',item.paid],['Amount due',item.due]])el('p',label+': '+exactMoney(value,item.currency),detail);for(const line of item.lines)el('p',line.description+' · '+exactMoney(line.amount,item.currency),detail);if(item.moreLines)el('p','The complete line-item list is available in the downloadable invoice.',detail);links(item,detail);}catch(error){status.textContent=say(error);}finally{b.disabled=false;}},row,'account-secondary');links(invoice,row);}cursor=result.next;if(cursor)button('Load more invoices',async more=>{await page(more);more.remove();},d,'account-secondary');}
      catch(error){status.textContent=say(error);}finally{if(b)b.disabled=false;}}
    function links(invoice,parent){for(const [label,url]of[['Download invoice PDF',invoice.pdf],['Open Stripe invoice',invoice.hosted]])if(url){const a=el('a',label,parent);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.className='native-invoice-link';}}
    await page();
  }
  async function resume(){try{const result=await call('/api/billing?view=operation');if(result.quote)showQuote(result.quote,true);else await refresh(result.operation);}catch(error){const d=modal('Billing change status');el('p',say(error),d);}}
  const openRetention=()=>{const d=modal('Review your preferred fare');el('p','Keep your flight class at 50% off for your next three paid monthly renewals. Review the exact dates and pricing before accepting.',d);button('Review preferred fare',b=>loadQuote('retention',null,b),d);button('Continue to cancellation',()=>{d.close();openCancel();},d,'account-secondary');};
  return {openPlans,openCancel,openHistory,openRetention,openPayment:()=>openPaymentManager({main,call,refresh}),resume,refresh:()=>refresh()};
}
