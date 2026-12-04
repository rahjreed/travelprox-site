import {stripeClient,paymentAppearance,billingStyles} from '/billing/stripe-ui.js';
export async function openPaymentManager({main,call,refresh,returning=false}){
  if(main.querySelector('[data-payment-manager]'))return;billingStyles();
  const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text)n.textContent=text;parent?.append(n);return n;};
  const d=el('dialog','',main);d.dataset.paymentManager='true';d.className='native-billing-dialog stripe-payment-dialog';d.setAttribute('aria-label','Renewal payment method');
  el('h2','Your renewal payment method',d);const close=el('button','Close',d);close.type='button';close.className='native-close account-secondary';
  const current=el('p','Checking your current payment method…',d);current.className='payment-method-summary';
  el('p','Securely prepare your next departure. Your working method stays attached while Stripe establishes its replacement. No charge is created by saving a method.',d);
  const status=el('p','',d);status.role='status';status.className='billing-feedback';status.setAttribute('aria-live','polite');
  const mount=el('div','',d);mount.className='stripe-mount';const mountId='tpx-payment-element';mount.id=mountId;mount.hidden=true;
  const consent=el('label','',d);consent.className='native-consent';consent.hidden=true;const check=el('input','',consent);check.type='checkbox';check.setAttribute('aria-label','Save as my renewal payment method');el('span','Save this replacement as the default for my future membership renewals.',consent);
  const save=el('button','Save renewal payment method',d);save.type='button';save.className='account-primary';save.hidden=true;save.disabled=true;
  const retry=el('button','Add or replace payment method',d);retry.type='button';retry.className='account-secondary';
  el('p','Stripe securely collects and authenticates payment details. Additional authentication may briefly redirect you to your bank. TPX receives only verification results and masked details. Sandbox only.',d).className='billing-secure-note';
  let element,elements,stripe,result,busy=false,changed=false,disposed=false,ready=false;
  const destroy=()=>{disposed=true;element?.destroy();window.removeEventListener('pagehide',destroy);};close.onclick=()=>d.close();d.addEventListener('close',()=>{destroy();d.remove();if(changed)void refresh();},{once:true});window.addEventListener('pagehide',destroy,{once:true});
  d.showModal();close.focus();
  const label=pm=>pm?.last4?(pm.brand||'Card').toUpperCase()+' •••• '+pm.last4:pm?'Saved '+pm.type+' payment method':'No default renewal payment method is currently saved.';
  const message=e=>({'payment-permission-required':'Native payment management needs a Stripe permission update. Your existing payment method has not been removed.','billing-operation-pending':'A membership change is processing. Wait for verification before replacing your payment method.','payment-elements-not-configured':'Native payment management needs sandbox configuration. The hosted Stripe fallback remains available.','payment-default-processing':'Stripe verification is in progress. Use Verify replacement to check the same request.','payment-schedule-needs-portal':'This subscription needs the hosted Stripe fallback to update its scheduled payment settings.'})[e.message]||'Stripe could not verify this replacement yet. Your existing method has not been removed. Retry verification or use the hosted fallback.';
  async function verify(){
    status.textContent='Verifying your replacement and renewal default with Stripe…';
    const verified=await call('/api/billing',{action:'payment-default'});if(disposed)return false;
    if(verified.status!=='verified'){status.textContent='Stripe has not completed payment-method authentication. Complete the secure form or retry after authentication.';return false;}
    changed=true;current.textContent=label(verified.paymentMethod);status.textContent='Stripe verified your replacement. It is now the default for subscription renewals.';element?.destroy();element=null;mount.hidden=true;consent.hidden=true;save.hidden=true;retry.hidden=true;close.textContent='Done';return true;
  }
  async function begin(){
    if(busy)return;busy=true;retry.disabled=true;status.textContent='Loading Stripe’s secure payment form…';
    try{result=await call('/api/billing',{action:'payment-setup'});if(disposed)return;if(result.readyToVerify){await verify();return;}
      stripe=await stripeClient(result.publishableKey);if(disposed)return;element?.destroy();mount.replaceChildren();ready=false;check.checked=false;save.disabled=true;
      elements=stripe.elements({clientSecret:result.clientSecret,appearance:paymentAppearance});element=elements.create('payment');element.on('ready',()=>{if(disposed)return;ready=true;save.disabled=!check.checked;status.textContent='Your secure payment form is ready.';});element.on('loaderror',()=>{if(!disposed)status.textContent='Stripe could not load its payment form. Retry or use the hosted fallback.';});mount.hidden=false;consent.hidden=false;save.hidden=false;element.mount('#'+mountId);retry.textContent='Reload secure form';
    }catch(error){if(!disposed)status.textContent=message(error);}finally{busy=false;if(!disposed)retry.disabled=false;}
  }
  check.onchange=()=>save.disabled=!ready||!check.checked||busy;retry.onclick=begin;
  save.onclick=async()=>{if(!ready||!check.checked||busy)return;busy=true;save.disabled=true;retry.disabled=true;status.textContent='Authenticating your replacement with Stripe…';
    try{const confirmed=await stripe.confirmSetup({elements,confirmParams:{return_url:result.returnUrl},redirect:'if_required'});if(disposed)return;if(confirmed.error){status.textContent=confirmed.error.message||'Stripe could not authenticate this payment method. Check the secure form and try again.';return;}await verify();}
    catch(error){if(!disposed){status.textContent=message(error);retry.textContent='Verify replacement';retry.onclick=async()=>{try{await verify();}catch(error){status.textContent=message(error);}};}}
    finally{busy=false;if(!disposed){save.disabled=!check.checked;retry.disabled=false;}}
  };
  try{const summary=await call('/api/billing?view=payment-method');if(disposed)return;current.textContent=label(summary.paymentMethod);if(returning||summary.pending){await verify();}}
  catch(error){if(!disposed)status.textContent=message(error);}
}
