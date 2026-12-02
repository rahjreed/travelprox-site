// Test enrollment uses the existing verified Firebase identity. No Stripe keys run in the browser.
export async function renderBilling(user,isCurrent=()=>true){
  const host=document.getElementById('billing');host.replaceChildren();host.hidden=true;
  const call=async data=>{
    const response=await fetch('/api/billing',{method:data?'POST':'GET',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
    const result=await response.json();if(!response.ok)throw Error(result.error||'checkout-unavailable');return result;
  };
  try{
    const state=await call();if(!isCurrent())return;
    const add=(tag,text,parent=host)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el;};
    host.hidden=false;add('h2','Individual membership · Test checkout');
    add('p','Seven days free, then the selected monthly price. This preview uses Stripe test mode only.');
    const note=add('p','Test checkout does not activate dashboard access in this phase. Membership activation remains pending.');note.className='notice';
    const status=add('p');status.role='status';
    if(!state.eligible){status.textContent=state.checkout?.status==='complete'?'Your test checkout is complete. No live payment has been made. Membership activation remains pending.':'Your account already has a managed membership or a completed checkout. A second subscription cannot be started here.';return;}
    if(!state.configured){status.textContent='Test checkout is not available yet. No payment has been collected.';return;}
    const form=add('form'),label=add('label','Choose your individual membership',form),select=add('select','',label);select.name='plan';
    for(const plan of state.plans){const option=add('option',plan.label+' · $'+plan.monthlyCents/100+'/month · 7-day trial',select);option.value=plan.id;}
    const selected=new URLSearchParams(location.search).get('plan');if(state.plans.some(p=>p.id===selected))select.value=selected;
    if(state.checkout&&['preparing','open'].includes(state.checkout.status)){select.value=state.checkout.plan;select.disabled=true;status.textContent='An existing test checkout is ready to resume. A second subscription will not be created.';}
    const button=add('button',state.checkout?.status==='open'?'Resume test checkout':'Continue to Stripe test checkout',form);button.type='submit';
    form.onsubmit=async event=>{
      event.preventDefault();button.disabled=true;status.textContent='Preparing your secure test checkout…';
      try{const result=await call({plan:select.value});if(!isCurrent())return;const url=new URL(result.url);if(result.mode!=='test'||url.protocol!=='https:'||url.hostname!=='checkout.stripe.com'||url.username||url.password)throw Error('checkout-unavailable');location.assign(url.href);}
      catch(error){if(!isCurrent())return;status.textContent=({'lifetime-membership-protected':'Your lifetime complimentary membership is protected. No checkout was created.','membership-already-managed':'Your existing membership is protected. A new subscription cannot be started here.','checkout-already-open':'You already have an open checkout. Refresh to resume it.','subscription-already-exists':'A subscription already exists for this account. A second subscription has been blocked.','checkout-already-completed':'Your test checkout is already complete. Membership activation remains pending.','test-checkout-not-configured':'Test checkout is not available yet.','billing-record-requires-review':'Your previous checkout needs a support review before another can start.'})[error.message]||'Test checkout could not be opened. No new access has been granted. Please refresh before retrying.';button.disabled=false;}
    };
  }catch{if(isCurrent()){host.hidden=false;host.textContent='Test checkout is temporarily unavailable. Your account and membership have not changed.';}}
}
