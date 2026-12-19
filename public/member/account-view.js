export const money=cents=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD',minimumFractionDigits:cents%100?2:0,maximumFractionDigits:2}).format(cents/100);
export const dateLabel=value=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat(undefined,{dateStyle:'long'}).format(new Date(value)):'Not scheduled';
export function membershipPresentation(m){
  if(m.lifetime&&m.source==='complimentary')return {status:'Complimentary lifetime',description:'Lifetime access · No payment or renewal required',tone:'gold'};
  if(m.source==='subscription'){
    if(m.subscriptionStatus==='trialing'&&m.active)return {status:'Free trial',description:'Your seven-day trial is active.',tone:'gold'};
    if(m.subscriptionStatus==='active'&&m.active)return {status:'Paid active',description:'Your membership is active and billing is managed by Callista Digital.',tone:'green'};
    return {status:({past_due:'Payment overdue',unpaid:'Payment required',canceled:'Cancelled',paused:'Paused',incomplete:'Payment incomplete',incomplete_expired:'Checkout expired'})[m.subscriptionStatus]||'Membership inactive',description:'Review your billing details below. Your saved work is retained.',tone:'muted'};
  }
  const status=({complimentary:'Complimentary membership',promotion:'Promotional membership',affiliate:'Partner membership',organization:'Organization membership'})[m.source];
  return {status:status|| (m.active?'Active membership':'Membership pending'),description:m.source==='organization'?'Your organization manages this membership.':m.active?'Your membership access is confirmed.':'Your membership is awaiting confirmation.',tone:m.active?'green':'muted'};
}
export function renderAccount(main,{account,billing,saveProfile,openPortal,refreshBilling,logout,native,billingOperation}){
  const m=billing.membership,presentation=billing.loading?{status:m.active?'Access confirmed':'Checking membership',description:'Checking your current billing details.',tone:m.active?'green':'muted'}:membershipPresentation(m),header=main.querySelector('header');main.replaceChildren();if(header)main.append(header);main.classList.add('account-page');
  const el=(tag,text,parent)=>{const node=document.createElement(tag);if(text)node.textContent=text;parent?.append(node);return node;};
  if(header){header.querySelectorAll('[data-plan]').forEach(n=>n.textContent=m.label);if(account.superAdmin&&!header.querySelector('[data-account-admin]')){const admin=el('a','Super Admin',header);admin.href='/super-admin/';admin.className='textlink';admin.dataset.accountAdmin='true';}}
  const heading=el('div','',main);heading.className='account-heading';el('p','YOUR PERSONAL FLIGHT DECK',heading).className='eyebrow';el('h1','Account & membership',heading);el('p','Your profile, flight class and billing — all in one place.',heading);
  const card=el('section','',main);card.className='membership-card';card.setAttribute('aria-label','Your flight class membership');
  const top=el('div','',card);top.className='membership-card-top';el('span','TRAVEL PRO X · FLIGHT CLASS',top).className='eyebrow';const badge=el('span',presentation.status,top);badge.className='membership-badge '+presentation.tone;
  el('h2',m.label,card);el('p',presentation.description,card).className='membership-description';
  if(m.monthlyCents!==null&&m.monthlyCents!==undefined)el('p',money(m.monthlyCents)+' / '+(m.interval||'month')+(m.subscriptionStatus==='trialing'?' after your trial':''),card).className='membership-price';
  if(billing.retention?.active){const r=billing.retention.active;el('p','Preferred fare: '+money(m.monthlyCents/2)+'/month from '+dateLabel(r.startsAt)+' through '+dateLabel(r.endsAt)+', then '+money(m.monthlyCents)+'/month. Three discounted paid monthly cycles; all flight class features retained.',card).className='account-notice';}
  const scheduled=m.scheduledChange||(billingOperation?.kind==='downgrade'&&billingOperation.status==='scheduled'?{plan:billingOperation.plan,effectiveAt:billingOperation.effectiveAt}:null);
  const lower=scheduled&&billing.plans.find(p=>p.id===scheduled.plan);
  if(m.active&&!m.lifetime&&lower&&lower.monthlyCents<m.monthlyCents&&Number.isFinite(Date.parse(scheduled.effectiveAt))){
    const notice=el('section','',card);notice.className='account-scheduled-downgrade';notice.setAttribute('aria-label','Scheduled downgrade');
    el('h3','Scheduled downgrade · '+lower.label,notice);
    el('p','Enjoy all your current '+m.label+' benefits until '+dateLabel(scheduled.effectiveAt)+'. Your '+lower.label+' membership price and feature limits take effect on that date.',notice);
    el('p',money(lower.monthlyCents)+' / '+(lower.interval||'month')+((lower.interval||'month')===(m.interval||'month')?' · Save '+money(m.monthlyCents-lower.monthlyCents)+' / '+(m.interval||'month'):' · Billing interval changes at the scheduled date'),notice);
    el('p','Your websites, quiz funnels and leads are retained, subject to the lower flight class’s feature restrictions once the downgrade takes effect.',notice);
  }
  const dates=el('dl','',card);dates.className='membership-dates';
  const fact=(label,value)=>{const group=el('div','',dates);el('dt',label,group);el('dd',value,group);};
  if(m.lifetime)fact('Membership duration','Lifetime');
  if(m.subscriptionStatus==='trialing'&&m.trialEndsAt)fact('Trial ends',dateLabel(m.trialEndsAt));
  if(m.nextBillingAt)fact('Next billing date',dateLabel(m.nextBillingAt));
  if(m.cancellationAt)fact('Cancellation effective',dateLabel(m.cancellationAt));
  if(m.graceEndsAt)fact('Renewal payment grace ends',dateLabel(m.graceEndsAt));
  if(!m.lifetime&&m.accessUntil)fact(m.active?'Access confirmed through':'Last access period ended',dateLabel(m.accessUntil));
  if(m.scheduledChange)fact('Scheduled flight class',((billing.plans.find(p=>p.id===m.scheduledChange.plan)?.label)||m.scheduledChange.plan)+' · '+dateLabel(m.scheduledChange.effectiveAt));
  if(m.paymentPending)el('p','A change is awaiting payment confirmation. Higher class limits unlock only after payment is confirmed.',card).className='account-notice';
  if(m.cancellationAt)el('p','Your cancellation is scheduled. No further renewal is planned after the effective date.',card).className='account-notice';
  const columns=el('div','',main);columns.className='account-columns';
  const personal=el('section','',columns);personal.className='account-panel';el('h2','Personal profile',personal);el('p','Keep your details ready for your next destination.',personal);
  const verified=el('div','',personal);verified.className='verified-email';el('span','✓ Email verified',verified);el('strong',account.profile.email,verified);
  const form=el('form','',personal);form.className='account-profile-form';const fields={};
  for(const [name,label,max]of[['name','Full name',100],['company','Travel company or agency',120],['objective','Marketing objective',200]]){const wrap=el('label',label,form),input=el(name==='objective'?'textarea':'input','',wrap);input.name=name;input.value=account.profile[name]||'';input.maxLength=max;input.required=name==='name';if(name==='name')input.autocomplete='name';if(name==='company')input.autocomplete='organization';if(name==='objective')input.rows=3;fields[name]=input;}
  const save=el('button','Save profile',form);save.type='submit';save.className='account-primary';const feedback=el('p','',form);feedback.className='profile-feedback';feedback.role='status';feedback.setAttribute('aria-live','polite');
  form.onsubmit=async event=>{event.preventDefault();save.disabled=true;save.textContent='Saving…';feedback.textContent='Saving your profile…';try{const result=await saveProfile(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])));if(result?.profile)account.profile=result.profile;feedback.textContent='Profile saved successfully.';feedback.dataset.tone='success';}catch(error){feedback.textContent=error.message;feedback.dataset.tone='error';}finally{save.disabled=false;save.textContent='Save profile';}};
  const controls=el('section','',columns);controls.className='account-panel';el('h2','Membership & billing',controls);el('p','Billing identity: Callista Digital',controls).className='billing-identity';
  const status=el('p','',controls);status.role='status';status.setAttribute('aria-live','polite');
  if(billing.loading){
    for(const input of Object.values(fields))input.disabled=true;
    save.disabled=true;
    status.dataset.billingLoading='';
    status.textContent='Loading billing details…';
    return;
  }
  async function portal(purpose,button){button.disabled=true;status.textContent='Opening secure billing…';try{await openPortal(purpose);}catch(error){status.textContent=({'stripe-read-permission-required':'Secure billing needs an account permission update. Contact support.','billing-operation-pending':'A membership change is still in progress. Refresh its status before making another change.','test-portal-not-configured':'Billing management is being prepared. Please try again later.','scheduled-cancellation-unavailable':'This scheduled cancellation can no longer be reversed online. Refresh your membership status or contact support.'})[error.message]||'Secure billing could not be opened. Please try again.';}finally{button.disabled=false;}}
  const button=(label,fn,parent=controls,style='account-secondary')=>{const b=el('button',label,parent);b.type='button';b.className=style;b.onclick=()=>fn(b);return b;};
  if(billing.recovery||m.cancellationAt||billing.unavailable){
    if(billing.recovery==='payment')el('p','Update your payment method and review Billing history & invoices for an open invoice. Once payment is confirmed, refresh your membership status. Your saved work is retained.',controls);
    if(billing.reenrollmentAvailable){el('p','Return to your saved workspace at current membership pricing, with payment due now and no additional trial.',controls);const enroll=el('a','Paid re-enrollment',controls);enroll.href='/auth/account/';enroll.className='textlink';}
    if(billing.recovery==='returning'&&!billing.reenrollmentAvailable)el('p','Your previous subscription has ended. Contact support from your existing account for help returning. Your saved work and billing history are retained.',controls);
    if(billing.recovery==='expired')el('p','Your access period has ended. Refresh to check for a verified renewal, or contact support for help with your existing membership.',controls);
    if(billing.resumeCancellationAvailable){
      el('p','To keep your membership, choose Renew subscription in secure billing before the cancellation date. Review the renewal terms there, then return here to verify the change.',controls);
      button('Review renewal in secure billing',b=>portal('resume',b),controls,'account-primary');
    }else if(m.cancellationAt)el('p','Contact support for help reversing your scheduled cancellation.',controls);
    const support=el('a','Contact Callista Digital support',controls);
    support.href='mailto:hello@callistadigital.com?subject=Travel%20Pro%20X%20membership%20help';
    if(!native&&refreshBilling)button('Refresh membership status',()=>refreshBilling());
  }
  function retention(){
    const dialog=document.createElement('dialog');dialog.className='retention-dialog';dialog.setAttribute('aria-labelledby','retention-title');const close=el('button','Close',dialog);close.className='retention-close';close.type='button';close.onclick=()=>dialog.close();el('h2','Choose your next flight path',dialog).id='retention-title';
    const alternative=billing.retention.alternatives.at(-1);
    if(native&&billing.retention.offerAvailable){el('h3','Keep your seat at 50% off',dialog);el('p',money(m.monthlyCents/2)+'/month for your next three paid monthly billing cycles, then '+money(m.monthlyCents)+'/month. Keep every current feature. Your free trial stays unchanged. One offer per subscriber.',dialog);button('Review my preferred fare',()=>{dialog.close();native.openRetention();},dialog,'account-primary');}
    if(alternative&&native&&(m.interval||'month')==='month'&&(alternative.interval||'month')==='month'){el('p','Prefer a lighter monthly commitment?',dialog);el('h3',alternative.label+' · '+money(alternative.monthlyCents)+'/month',dialog);el('p','Save '+money(m.monthlyCents-alternative.monthlyCents)+' per month. A lower-priced plan starts at the end of your current period. Review its tool and quiz funnel limits before choosing.',dialog);button('Explore lower-priced memberships',()=>{dialog.close();native.openPlans();},dialog,'account-primary');}
    else if(!alternative)el('p','You are already on our lowest-priced individual membership. You can continue to cancellation below.',dialog);
    el('p','Cancellation takes effect at the end of your applicable subscription period'+(m.nextBillingAt?' — '+dateLabel(m.nextBillingAt):'')+'. Your billing review shows the effective date before final confirmation.',dialog);
    button(native?'Review cancellation':'Continue to cancellation',b=>{if(native){dialog.close();native.openCancel();}else portal('cancel',b);},dialog,'account-secondary');dialog.addEventListener('close',()=>dialog.remove(),{once:true});main.append(dialog);dialog.showModal();
  }
  if(native||billing.portalAvailable){
    const actions=el('div','',controls);actions.className='account-billing-actions';
    const changeable=['trialing','active','past_due'].includes(m.subscriptionStatus);
    if(native&&billing.paymentElementsAvailable)button('Manage payment method',()=>native.openPayment(),actions);
    else if(billing.portalAvailable)button('Update payment method',b=>portal('payment',b),actions);
    if(native){
      button('Billing history & invoices',()=>native.openHistory(),actions);
      if(changeable&&!billing.operationPending&&!m.paymentPending){
        button('Change flight class',()=>native.openPlans(),actions,'account-primary');
        if(!m.cancellationAt)button('Cancel membership',retention,actions,'account-cancel');
      }
      button('Refresh membership status',()=>native.refresh(),actions);
      if(billing.operationPending&&(!billingOperation||billingOperation.status==='retry-required'))button('Resume billing change',()=>native.resume(),actions);
    }else el('p','Native billing is currently unavailable. You can choose a secure hosted billing option below.',controls);
    if(billing.portalAvailable){
      const fallback=el('details','',controls);el('summary','Secure hosted billing',fallback);
      el('p','These options open secure hosted billing. Return to Account to check your verified membership.',fallback);
      button('Billing history & invoices',b=>portal('history',b),fallback);
      button('Update payment method',b=>portal('payment',b),fallback);
      if(changeable&&!billing.operationPending&&!m.paymentPending){
        button('Manage membership',b=>portal('change',b),fallback);
        if(!m.cancellationAt)button('Cancel membership',b=>portal('cancel',b),fallback);
      }
    }
    if(billingOperation){
      const {status:state,failure,paymentUrl}=billingOperation;
      const statusText={
        processing:'Checking your billing confirmation. This may take a moment.',
        'pending-payment':'Payment is still pending. Your current flight class stays in effect until payment is verified.',
        'retry-required':'The confirmed change needs to be resumed. Use the Resume billing change button to retry the same request.',
        failed:failure==='native-billing-permission-required'?'This change could not be processed because billing management needs a configuration update. You can use the hosted fallback.':'The requested flight class could not be confirmed. Check your current membership before requesting another change.',
        confirmed:billing.verified&&m.active&&m.plan===billingOperation.plan?'Your verified membership is now '+m.label+'.':'Refresh to check your current verified membership.',
        scheduled:'Your lower-priced flight class is scheduled.',
        'cancellation-scheduled':'Your cancellation is scheduled.'
        ,'retention-confirmed':'Your preferred fare is confirmed: 50% off your next three paid monthly renewals, then regular pricing. Your flight class stays the same.'
      }[state];
      if(statusText){
        const note=el('p',statusText,controls);note.className='account-notice';note.role='status';
        if(state==='pending-payment'&&paymentUrl){
          const link=el('a','Complete secure payment',controls);link.href=paymentUrl;link.target='_blank';link.rel='noopener noreferrer';link.className='native-invoice-link';
        }
      }
    }
  }else el('p',m.lifetime?'No billing account is required for your complimentary lifetime membership.':billing.unavailable?'Billing confirmation is temporarily unavailable. Your saved work has not been changed.':'This membership is managed outside individual subscription billing.',controls);
  const footer=el('div','',main);footer.className='account-footer';const home=el('a','← Return to dashboard',footer);home.href='/dashboard/';button('Sign out',()=>logout(),footer);
}
