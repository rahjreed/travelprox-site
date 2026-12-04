import {stripeClient,paymentAppearance,billingStyles} from '/billing/stripe-ui.js';
export async function openPaymentManager({main,call,refresh,returning=false}){
  if(main.querySelector('[data-payment-manager]'))return;billingStyles();
  const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text)n.textContent=text;parent?.append(n);return n;};
  const d=el('dialog','',main);d.dataset.paymentManager='true';d.className='native-billing-dialog stripe-payment-dialog';d.setAttribute('aria-label','Renewal payment method');
  el('h2','Your renewal payment method',d);const close=el('button','Close',d);close.type='button';close.className='native-close account-secondary';
  const current=el('p','Checking your current payment method…',d);current.className='payment-method-summary';
  const intro=el('p','Securely prepare your next departure. Your working method stays attached until its replacement is verified. No charge is created by saving a method.',d);
  const status=el('p','',d);status.role='status';status.className='billing-feedback';status.setAttribute('aria-live','polite');
  const mount=el('div','',d);mount.className='stripe-mount';const mountId='tpx-payment-element';mount.id=mountId;mount.hidden=true;
  const consent=el('label','',d);consent.className='native-consent';consent.hidden=true;const check=el('input','',consent);check.type='checkbox';check.setAttribute('aria-label','Save as my renewal payment method');el('span','Save this replacement as the default for my future membership renewals.',consent);
  const save=el('button','Save renewal payment method',d);save.type='button';save.className='account-primary';save.hidden=true;save.disabled=true;
  const retry=el('button','Add or replace payment method',d);retry.type='button';retry.className='account-secondary';
  const note=el('p','Payment details are collected and authenticated securely. Additional authentication may briefly redirect you to your bank. TPX receives only verification results and masked details. Sandbox only.',d);note.className='billing-secure-note';
  let element,elements,stripe,result,busy=false,changed=false,disposed=false,ready=false;
  const active=()=>!disposed&&!changed;
  const destroy=()=>{disposed=true;element?.destroy();window.removeEventListener('pagehide',destroy);};close.onclick=()=>d.close();d.addEventListener('close',()=>{destroy();d.remove();if(changed)void refresh();},{once:true});window.addEventListener('pagehide',destroy,{once:true});
  d.showModal();close.focus();
  const label=pm=>pm?.last4?(pm.brand||'Card').toUpperCase()+' •••• '+pm.last4:pm?'Saved '+pm.type+' payment method':'No default renewal payment method is currently saved.';
  const message=e=>({'payment-permission-required':'Payment management is temporarily unavailable. Your existing payment method has not been removed. Contact support or use hosted billing.','billing-operation-pending':'A membership change is processing. Wait for verification before replacing your payment method.','payment-elements-not-configured':'Payment management is being prepared. The secure hosted option remains available.','payment-default-processing':'Payment verification is in progress. Use Verify replacement to check the same request.','payment-schedule-needs-portal':'Use secure hosted billing to update this subscription’s scheduled payment settings.'})[e.message]||'This replacement could not be verified yet. Your existing method has not been removed. Retry verification or use secure hosted billing.';
  async function verify(){
    if(!active())return;
    status.textContent='Verifying your replacement and renewal payment method…';
    const verified=await call('/api/billing',{action:'payment-default'});if(!active())return;
    if(verified.status!=='verified'){status.textContent='Payment-method authentication is not complete. Complete the secure form or retry after authentication.';return;}
    // Success is terminal before destroying the adapter: queued callbacks and
    // retained button handlers must never submit or overwrite this confirmation.
    changed=true;ready=false;save.disabled=true;retry.disabled=true;check.disabled=true;
    current.textContent=label(verified.paymentMethod);status.textContent='✓ Payment method successfully updated.';status.classList.add('payment-method-success');
    try{element?.destroy();}catch{/* The server has already verified the replacement. */}element=null;elements=null;result=null;
    for(const control of [mount,consent,save,retry,intro,note])control.remove();
    close.textContent='Done';close.className='account-primary';close.focus();
  }
  async function run(work,verificationRetry=false){
    if(!active()||busy)return;busy=true;save.disabled=true;retry.disabled=true;check.disabled=true;
    try{await work();}catch(error){if(active()){status.textContent=message(error);if(verificationRetry)setVerifyRetry();}}
    finally{busy=false;if(active()){check.disabled=false;save.disabled=!ready||!check.checked;retry.disabled=false;}}
  }
  function setVerifyRetry(){retry.textContent='Verify replacement';retry.onclick=()=>run(verify);}
  async function begin(){
    status.textContent='Loading your secure payment form…';
    result=await call('/api/billing',{action:'payment-setup'});if(!active())return;if(result.readyToVerify){setVerifyRetry();await verify();return;}
    stripe=await stripeClient(result.publishableKey);if(!active())return;element?.destroy();mount.replaceChildren();ready=false;check.checked=false;
    elements=stripe.elements({clientSecret:result.clientSecret,appearance:paymentAppearance});element=elements.create('payment');
    element.on('ready',()=>{if(!active())return;ready=true;save.disabled=busy||!check.checked;status.textContent='Your secure payment form is ready.';});
    element.on('loaderror',()=>{if(active())status.textContent='The secure payment form could not load. Retry or use secure hosted billing.';});
    mount.hidden=false;consent.hidden=false;save.hidden=false;element.mount('#'+mountId);retry.textContent='Reload secure form';
  }
  check.onchange=()=>{if(active())save.disabled=!ready||!check.checked||busy;};retry.onclick=()=>run(begin);
  save.onclick=()=>run(async()=>{
    if(!ready||!check.checked)return;status.textContent='Authenticating your replacement payment method…';
    const confirmed=await stripe.confirmSetup({elements,confirmParams:{return_url:result.returnUrl},redirect:'if_required'});if(!active())return;
    if(confirmed.error){status.textContent=confirmed.error.message||'This payment method could not be authenticated. Check the secure form and try again.';return;}
    ready=false;setVerifyRetry();await verify();
  },true);
  await run(async()=>{const summary=await call('/api/billing?view=payment-method');if(!active())return;current.textContent=label(summary.paymentMethod);if(returning||summary.pending){setVerifyRetry();await verify();}});
}
