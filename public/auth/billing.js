import {stripeClient,billingStyles,money} from '/billing/stripe-ui.js';
export async function renderBilling(user,isCurrent=()=>true,onComplete=()=>location.reload(),interval=new URLSearchParams(location.search).get('interval')||undefined){
  const host=document.getElementById('billing');host.tpxCheckoutDestroy?.();host.replaceChildren();host.hidden=true;billingStyles();document.querySelector('main')?.classList.add('phase3c-enrollment');
  const call=async data=>{const response=await fetch('/api/billing'+(!data&&interval?'?interval='+encodeURIComponent(interval):''),{method:data?'POST':'GET',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},...(data?{body:JSON.stringify({...data,...(interval?{interval}:{})})}:{})});const result=await response.json();if(!response.ok)throw Error(result.error||'checkout-unavailable');return result;};
  const add=(tag,text,parent=host)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el;};
  let checkout,disposed=false;
  function clearCheckout(){
    const previous=checkout;
    checkout=null;
    // Continue rendering billing status if Stripe has already released the instance.
    try{previous?.destroy();}catch{}
  }
  function destroy(){
    if(disposed)return;
    disposed=true;
    window.removeEventListener('pagehide',destroy);
    clearCheckout();
  }
  host.tpxCheckoutDestroy=destroy;
  window.addEventListener('pagehide',destroy,{once:true});
  try{
    const state=await call();if(!isCurrent()||disposed)return;host.hidden=false;add('h2','Book your flight class');add('p','Callista Digital · Travel Pro X · Sandbox');
    const status=add('p','');status.role='status';status.className='billing-feedback';status.setAttribute('aria-live','polite');
    if(!state.eligible){
      const recovery={
        payment:'Open Account & billing to update your payment method and review any open invoice.',
        returning:'Your previous subscription ended. Open Account & billing for help returning with your saved work.',
        expired:'Your membership access has ended. Open Account & billing to review options for your existing workspace.'
      }[state.recovery];
      status.textContent=state.trialDenied?'A free trial has already been used for this account or payment method. Your trial was canceled without a charge.':recovery||(state.checkout?.status==='complete'?'Checkout is complete. Use Check membership status to retry verification.':'Your existing membership is protected. A second subscription cannot be started here.');
      return {canManageBilling:!!recovery||state.checkout?.status==='complete'};
    }
    if(!state.configured){status.textContent='Sandbox checkout is temporarily unavailable. No payment has been collected.';return;}
    if(state.trialDenied&&state.purpose==='reenroll')status.textContent='A free trial has already been used for this account or payment method. Your trial was canceled without a charge. Paid sandbox enrollment is available below.';
    if(state.availableIntervals?.length>1){const cadenceLabel=add('label','Billing interval'),cadence=add('select','',cadenceLabel);for(const id of state.availableIntervals){const option=add('option',id==='year'?'Annual':'Monthly',cadence);option.value=id;}cadence.value=state.interval||'month';cadence.onchange=()=>void renderBilling(user,isCurrent,onComplete,cadence.value);}
    if(!state.plans.length){status.textContent='No verified offers are available for this billing interval. Contact support or choose another interval.';return;}
    const form=add('form'),label=add('label','Choose your flight class',form),select=add('select','',label);select.name='plan';
    for(const p of state.plans){const option=add('option',p.label+' · '+money(p.monthlyCents)+'/'+(p.interval||'month'),select);option.value=p.id;}
    const preferred=new URLSearchParams(location.search).get('plan');if(state.plans.some(p=>p.id===preferred))select.value=preferred;
    if(state.checkout&&['preparing','open'].includes(state.checkout.status)){select.value=state.checkout.plan;select.disabled=true;}
    const card=add('article','',form);
    card.className='flight-booking-card';
    const paid=state.purpose==='reenroll';
    const terms=add('label','',form);
    terms.className='billing-consent';
    const consent=add('input','',terms);
    consent.type='checkbox';
    consent.required=true;
    add('span','I agree to the Terms and authorize the charges and automatic renewals shown above until I cancel.',terms);
    const policies=add('nav','',form);
    policies.className='billing-policy-links';
    policies.setAttribute('aria-label','Checkout policies');
    for(const [href,text] of [['/terms/','Terms'],['/privacy/','Privacy'],['/refunds/','Refund & Cancellation'],['/support/','Support']]){
      const link=add('a',text,policies);
      link.href=href;
      link.target='_blank';
      link.rel='noopener';
    }
    function summary(){
      consent.checked=false;
      card.replaceChildren();
      const p=state.plans.find(p=>p.id===select.value);
      const price=money(p.monthlyCents);
      const period=p.interval==='year'?'year':'month';
      add('h3',p.label,card);
      const fare=paid?price+' due today. Then '+price+' per '+period+'.':'7 days free. Then '+price+' per '+period+'.';
      add('p',fare,card).className='flight-fare';
      add('p',paid?'Your paid membership starts today.':'$0 due today. Your first charge is scheduled after seven full days. Your billing confirmation will show your exact trial end and first charge date.',card);
      add('p','Your membership renews automatically at '+price+' per '+period+' until you cancel. '+(paid?'You can cancel in Account & Billing.':'Cancel in Account & Billing before your trial ends to avoid the first charge.'),card);
      const list=add('ul','',card);
      for(const text of ['Marketing Brief, Prompt Studio and Mr. Prompterson',...(p.quizLimit?[p.quizLimit+' quiz funnels, website tools, Smart Links and private leads']:[]),...(p.advancedBranding?['Advanced branding']:[])])add('li',text,list);
    }
    summary();
    select.onchange=summary;
    const proceed=add('button',state.embeddedAvailable?'Continue to secure checkout':'Open secure checkout',form);proceed.type='submit';proceed.className='billing-primary';
    const mount=add('div');mount.className='stripe-mount';mount.hidden=true;mount.id='tpx-embedded-checkout';
    add('p','Payment information goes directly to our secure payment processor. TPX never receives card numbers or security codes. Membership activates only after server verification. Additional bank authentication may open a secure redirect.').className='billing-secure-note';
    const fallback=add('button','Use secure hosted checkout instead');fallback.type='button';fallback.className='billing-secondary';
    async function start(ui){
      if(!form.reportValidity())return;
      if(ui==='hosted'){clearCheckout();mount.hidden=true;}
      proceed.disabled=true;fallback.disabled=true;select.disabled=true;status.textContent='Preparing your secure booking…';
      try{
        const result=await call({plan:select.value,ui,...(state.purpose==='reenroll'?{purpose:'reenroll'}:{})});if(!isCurrent()||disposed)return;if(result.mode!=='test')throw Error('checkout-unavailable');
        if(result.ui==='hosted'){const url=new URL(result.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password)throw Error('checkout-unavailable');location.assign(url.href);return;}
        clearCheckout();mount.replaceChildren();mount.hidden=false;const stripe=await stripeClient(result.publishableKey);if(!isCurrent()||disposed)return;
        checkout=await stripe.initEmbeddedCheckout({clientSecret:result.clientSecret,onComplete:()=>{if(!isCurrent()||disposed)return;status.textContent='Booking received. Verifying your flight class…';clearCheckout();mount.hidden=true;void onComplete();}});
        if(!isCurrent()||disposed){clearCheckout();return;}checkout.mount('#tpx-embedded-checkout');status.textContent='Your secure checkout is ready. Complete the secure payment form below.';fallback.disabled=false;
      }catch(error){if(!isCurrent()||disposed)return;status.textContent=({'trial-already-used':'A free trial has already been used or reserved for this customer. Use your existing account or contact support for paid enrollment.','checkout-already-completed':'Checkout is already complete. Check membership status for verified activation.','checkout-already-open':'Resume your existing checkout before selecting another class.','subscription-already-exists':'A subscription already exists; a duplicate was blocked.','embedded-checkout-not-configured':'Embedded checkout needs sandbox configuration. Use secure hosted checkout.','checkout-fallback-pending':'Your previous checkout session is still being verified. Retry the hosted fallback after a moment.'})[error.message]||'Checkout could not finish. Your membership has not been activated. Retry or use the hosted fallback.';proceed.disabled=false;fallback.disabled=false;}
    }
    form.onsubmit=e=>{e.preventDefault();void start(state.embeddedAvailable?'embedded':'hosted');};fallback.onclick=()=>void start('hosted');
  }catch{if(isCurrent()&&!disposed){host.hidden=false;host.textContent='Sandbox checkout is temporarily unavailable. Your membership has not changed.';}}
}

export function appendEnrollmentActions(host,{onCheck,canManageBilling=false}){
  const check=document.createElement('button');check.type='button';check.textContent='Check membership status';check.onclick=onCheck;host.append(check);
  // This is an account-navigation link, not a placeholder booking CTA. Pending
  // enrollments do not yet have completed checkout to manage.
  if(canManageBilling){const manage=document.createElement('a');manage.href='/dashboard/account/';manage.textContent='Manage account & billing';manage.className='billing-secondary enrollment-manage-link';host.append(manage);}
}
