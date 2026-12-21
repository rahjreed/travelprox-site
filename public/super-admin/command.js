const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;parent?.append(n);return n;};
const money=cents=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(cents/100);
function field(form,title,{type='text',value='',options,required=true}={}){const label=el('label',title,form),input=el(options?'select':type==='textarea'?'textarea':'input',undefined,label);if(options)for(const [id,text]of options)el('option',text,input).value=id;else if(type!=='textarea')input.type=type;input.value=value;input.required=required;if(type==='number')input.min=1;return input;}
function button(parent,text,action){const b=el('button',text,parent);b.type='button';b.onclick=action;return b;}
function form(parent,title,submit,run){const box=el('section',undefined,parent);box.className='panel';el('h2',title,box);const f=el('form',undefined,box);f.onsubmit=e=>{e.preventDefault();if(f.reportValidity())run(()=>submit());};return f;}
export async function renderCommand(main,section,{api,run,status,openMembers}){
 if(section==='corporate-leads'){const {renderCorporateLeads}=await import('./corporate-leads.js');return renderCorporateLeads(main,{api,run,status});}
 main.replaceChildren();main.className='owner-command';
 const call=(operation,data)=>api('?action=command',{operation,data});
 const refresh=()=>renderCommand(main,section,{api,run,status,openMembers});

 if(section==='editorial'){
  el('h2','Blog Editor access',main);el('p','Invite any verified Firebase account. No paid membership is needed. Editors receive only the dedicated article workspace, never subscriber, billing or owner tools. Codes expire in seven days and are shared privately by the owner.',main);
  const access=await call('editorial',{operation:'read'});let email,reason;const f=form(main,'Invite an editor',async()=>{if(!confirm('Create a private, email-bound editorial invitation? No membership or admin role is granted.'))return;const result=await call('editorial',{operation:'invite',email:email.value,reason:reason.value});const code=el('textarea',result.invitation,main);code.readOnly=true;code.ariaLabel='Private editorial invitation code';el('p','Copy now and share privately. Redeem at /blog-editor/. No email is sent automatically.',main);},run);email=field(f,'Editor verified email',{type:'email'});reason=field(f,'Audit reason',{type:'textarea'});el('button','Create editorial invitation',f);
  for(const editor of access.editors){const row=el('section',undefined,main);row.className='panel';el('p',editor.email+' · '+(editor.active?'Active Blog Editor':'Revoked'),row);if(editor.active)button(row,'Revoke editorial access',()=>run(async()=>{const reason=prompt('Audit reason. This immediately revokes editorial access and invalidates earlier unused invitations for this email.');if(!reason)return;await call('editorial',{operation:'revoke',uid:editor.uid,revision:editor.revision,reason});await refresh();}));}
  for(const invite of access.invitations.filter(i=>i.status==='pending')){const row=el('p',invite.email+' · pending invitation',main);button(row,'Revoke unused editorial invitation',()=>run(async()=>{const reason=prompt('Audit reason for revoking this invitation.');if(!reason)return;await call('editorial',{operation:'revoke-invitation',id:invite.id,reason});await refresh();}));}if(access.truncated)el('p','Showing the first 100 records in each directory.',main);const a=el('a','Open Blog Editor workspace',main);a.href='/blog-editor/';return;
 }

 if(section==='operations'){
  const data=await call('operations',{operation:'read'});el('h2','Operational email alerts',main);el('p','Configure the owner’s notification email. Capture is opt-in. External email delivery stays disabled until the owner separately configures and enables a server email provider. No email is sent by saving these settings.',main);el('p','Email provider: '+(data.deliveryConfigured?'Configured; inbox delivery still requires verification':'Disabled or not configured'),main);let email,reason,capture;
  const f=form(main,'Notification settings',async()=>{if(!confirm('Save this notification recipient and capture setting? This does not enable external delivery.'))return;await call('operations',{operation:'configure',email:email.value.trim(),captureEnabled:capture.checked,revision:data.settings.revision,reason:reason.value});await refresh();},run);email=field(f,'Operational notification email',{type:'email',value:data.settings.email,required:false});const l=el('label','Capture sanitized operational alerts',f);capture=el('input',undefined,l);capture.type='checkbox';capture.checked=data.settings.captureEnabled;reason=field(f,'Audit reason',{type:'textarea'});el('button','Save notification settings',f);
  let kind;const test=form(main,'Prepare a benign alert',async()=>{const result=await call('operations',{operation:'prepare-test',kind:kind.value});status('Local handling result: '+result.outcome+'. No email was sent.');await refresh();},run);kind=field(test,'Alert category',{options:['critical-system','payment-failure','lead-failure','database-quota','service-outage'].map(k=>[k,k])});el('button','Queue benign test (no email)',test);
  el('p','Automatic application capture: '+(data.captureHookEnabled?'Server switch enabled':'Server switch disabled'),main);el('h3','Saved alert records',main);for(const alert of data.alerts){const box=el('section',undefined,main);box.className='panel';el('p',alert.kind+' · '+alert.code+' · '+alert.status+' · '+alert.createdAt,box);if(data.deliveryConfigured&&alert.status!=='accepted')button(box,'Send authorized email for this alert',()=>run(async()=>{if(!confirm('Send this operational alert email to '+data.settings.email+' now?'))return;const result=await call('operations',{operation:'deliver',id:alert.id,confirmed:true});status(result.outcome+'; verify the recipient inbox separately.');await refresh();}));}if(data.truncated)el('p','Showing the first 50 alert records.',main);el('p','An application cannot report an outage while it is offline. External uptime checks and provider quota policies require separate owner setup and delivered-email verification. Provider acceptance is not proof of inbox delivery.',main);return;
 }
 if(section==='overview'){
  const data=await api('?action=command&operation=overview'),metrics=el('div',undefined,main);metrics.className='owner-metrics';
  for(const [label,value]of [['Accounts in this view',data.subscribers.length],['Active memberships',data.subscribers.filter(s=>s.membership?.status==='active'&&(s.membership.lifetime||Date.parse(s.membership.validUntil)>Date.now())).length],['Organizations in this view',data.organizations.length]]){const card=el('section',undefined,metrics);card.className='panel';el('strong',value,card);el('p',label,card);}
  const revenue=el('section',undefined,main);revenue.className='panel';el('h2','Sandbox subscription revenue',revenue);el('strong',data.revenue.available?money(data.revenue.amountPaid):'Unavailable',revenue);el('p','Paid sandbox invoices from platform-bound customers in the first 100 subscriber records, within the most recent 100 paid invoices. This is test revenue, not live revenue or a lifetime total.',revenue);if(data.revenue.truncated||data.subscriberPageTruncated)el('p','This bounded report is truncated. Use Stripe sandbox reporting for a full reconciliation.',revenue);if(data.revenue.error)el('p',data.revenue.error,revenue);
  const health=el('section',undefined,main);health.className='panel';el('h2','Operational observations',health);for(const [name,value]of Object.entries(data.health))el('p',name+': '+value,health);el('p','Observed '+new Date(data.observedAt).toLocaleString()+'. These observations do not replace alert delivery, recovery or RC5 capacity acceptance.',health);
  const box=el('section',undefined,main);box.className='panel';el('h2','Members & accounts',box);
  el('p','Find a provisioned account by name or email, including accounts awaiting membership activation. This overview is a bounded snapshot; use the member directory to search beyond it.',box);
  const search=el('form',undefined,box);search.className='owner-member-shortcut';const query=el('input',undefined,search);query.type='search';query.maxLength=128;query.placeholder='Name or email address';query.setAttribute('aria-label','Find a member');el('button','Find member',search).type='submit';search.onsubmit=e=>{e.preventDefault();run(()=>openMembers(query.value));};button(box,'Open full member directory',()=>run(()=>openMembers('')));
  const wrap=el('div',undefined,box);wrap.className='tablewrap';const table=el('table',undefined,wrap),head=el('tr',undefined,el('thead',undefined,table));for(const t of ['Name','Email','Flight class','Status','Access until'])el('th',t,head).scope='col';const body=el('tbody',undefined,table);for(const u of data.subscribers){const row=el('tr',undefined,body);for(const value of [u.name||'(Name not set)',u.email||'(Email unavailable)',u.membership?.plan||'Pending',u.membership?.status||'Pending',u.membership?.lifetime?'Indefinite':u.membership?.validUntil||'Not active'])el('td',value,row);}
  return;
 }
 if(section==='ntts'){
  const state=(await api('?action=command&operation=overview')).ntts;
  el('h2','No Time to Share integration',main);
  const box=el('section',undefined,main);box.className='panel owner-ntts-status';
  el('h3',state?'NTTS workspace connected':'Connect your existing First Class dashboard',box);
  el('p','No new account or invitation is needed for the platform owner. Open your existing First Class dashboard to connect the saved NTTS quiz privately. This does not replace your website or change your membership. The live NoTimeToShare.com site and its Kit flow are unchanged.',box);
  const dashboard=el('a','Open your First Class dashboard',box);dashboard.href='/dashboard/';
  if(!state){el('p','Preview collection is disabled until you connect and explicitly enable it.',box);return;}
  el('p','Workspace: '+state.workspaceId,box);el('p','Preview collection: '+(state.previewEnabled?'Enabled':'Disabled'),box);
  const a=el('a','Open preserved NTTS Preview',box);a.href='/ntts-preview/';
  const enabled=!state.previewEnabled;
  const toggle=button(box,enabled?'Enable NTTS Preview collection':'Disable NTTS Preview collection',()=>{
   toggle.hidden=true;changeForm.hidden=false;reason.focus();
  });
  const changeForm=el('form',undefined,box);
  changeForm.hidden=true;
  el('h3',enabled?'Enable Preview collection':'Disable Preview collection',changeForm);
  el('p',enabled?'Publish the saved NTTS quiz for Preview lead testing.':'Stop new Preview submissions and keep existing leads.',changeForm);
  const reason=field(changeForm,'Audit reason',{type:'textarea'});
  reason.rows=3;reason.minLength=5;reason.maxLength=300;
  const confirmButton=el('button',enabled?'Confirm enable':'Confirm disable',changeForm);confirmButton.type='submit';
  const cancel=button(changeForm,'Cancel',()=>{
   changeForm.hidden=true;toggle.hidden=false;reason.value='';feedback.textContent='';toggle.focus();
  });
  const feedback=el('p','',changeForm);feedback.role='status';
  changeForm.onsubmit=event=>{
   event.preventDefault();
   if(reason.value.trim().length<5){feedback.textContent='Enter an audit reason of at least 5 characters.';reason.focus();return;}
   void run(async()=>{
    feedback.textContent='Saving Preview collection setting…';
    try{
     await call('ntts-preview',{revision:state.revision,enabled,reason:reason.value.trim()});
    }catch(error){
     feedback.textContent={
      'ntts-conflict':'This setting changed in another tab. Reopen NTTS integration and check its status.',
      'ntts-quiz-requires-review':'The saved NTTS quiz needs review before it can accept Preview leads.',
      'recent-sign-in-required':'Sign out and sign back in, then try again.'
     }[error.message]||error.message;
     return;
    }
    await refresh();
    status(enabled?'NTTS Preview collection is enabled.':'NTTS Preview collection is disabled.');
   });
  };
  return;
 }
 if(section==='invitations'){
  const ntts=false,setup=main;el('h2','Private membership invitations',main);
  el('p','Create a private, email-bound complimentary invitation. Codes are displayed once and expire; recipients must sign in and verify that exact email. No card, trial or automatic charge is created.',main);
  let email,plan,days,expires,reason;
  const f=form(setup,ntts?'Assign dedicated NTTS workspace':'Create invitation',async()=>{if(!confirm('Create this email-bound complimentary invitation? No card or charge is involved.'))return;const result=await call('invite',{purpose:ntts?'ntts':'membership',email:email.value,plan:ntts?'first_arcade':plan.value,days:ntts||days.value==='indefinite'?null:Number(days.value),expiresDays:Number(expires.value),reason:reason.value});const box=el('div',undefined,main);box.className='panel';el('h3','Private invitation code — copy now',box);const code=el('textarea',result.invitation,box);code.readOnly=true;code.ariaLabel='Private invitation code';el('p','Share this code privately yourself. The recipient can redeem it at the TPX account checkpoint. It is not emailed automatically.',box);status('Invitation created and audited.');},run);
  email=field(f,'Verified recipient email',{type:'email'});if(!ntts){plan=field(f,'Membership',{options:[['launch','Launch'],['economy','Economy'],['business','Business Class'],['first','First Class'],['first_arcade','First Class + Arcade']]});days=field(f,'Complimentary duration',{options:[7,14,30,60,90].map(n=>[String(n),n+' days']).concat([['indefinite','Indefinitely']])});}expires=field(f,'Code expires after days',{type:'number',value:'7'});expires.max=30;reason=field(f,'Audit reason',{type:'textarea'});reason.minLength=5;el('button','Create private invitation',f);
  const invitations=await api('?action=command&operation=invitations');const pending=el('section',undefined,main);pending.className='panel';el('h3','Invitation administration',pending);for(const item of invitations.items.filter(i=>i.purpose===(ntts?'ntts':'membership'))){const row=el('p',item.email+' · '+item.status+' · expires '+new Date(item.expiresAt).toLocaleString(),pending);if(item.status==='pending')button(row,'Revoke unused invitation',()=>run(async()=>{const reason=prompt('Audit reason for revoking this private invitation.');if(!reason)return;await call('revoke-invitation',{id:item.id,reason});await refresh();}));}if(invitations.truncated)el('p','Showing the first 100 invitations.',pending);

  return;
 }
 if(section==='offers'){
  const settings=await api('?action=command&operation=offers');el('h2','Membership offers · Stripe sandbox',main);el('p','Founding and standard amounts follow the approved catalog. Bind or create test Prices before activating offers. Existing subscriptions and historical Price bindings are retained; current offers apply to new enrollment and upgrades. Editing prices never changes an existing subscription.',main);
  const summary=el('p','Registry revision '+settings.revision+' · '+(settings.enabled?'Enabled':'Legacy founding enrollment retained'),main);summary.className='notice';
  let preset,priceId,reason;
  const f=form(main,'Bind an approved offer',async()=>{const offer={...settings.offers[preset.value],priceId:priceId.value.trim()||null};const operation=offer.priceId?'bind':'create-price';if(!confirm(operation==='create-price'?'Create new Stripe sandbox Product/Price objects only? No subscription or charge is created.':'Verify and bind this existing sandbox Price?'))return;await call('configure-offers',{operation,offer,revision:settings.revision,reason:reason.value});await refresh();},run);
  preset=field(f,'Approved offer',{options:Object.values(settings.offers).map(o=>[o.id,o.label+' · '+o.cohort+' · '+money(o.amount)+' / '+o.interval])});priceId=field(f,'Existing sandbox Price ID (leave blank to create test objects)',{required:false});reason=field(f,'Audit reason',{type:'textarea'});reason.minLength=5;preset.onchange=()=>{priceId.value=settings.offers[preset.value]?.priceId||settings.preparedPrices?.[preset.value]||'';};el('p','Selecting an approved offer prefills its existing verified sandbox Price when available. Verification and activation remain separate owner actions.',f);el('button','Verify sandbox offer',f);
  let cohort,enabled,selectionReason;const selections={};
  const selectionForm=form(main,'Current offers',async()=>{if(!confirm('Publish these current sandbox offers? Existing subscriber prices remain unchanged.'))return;await call('configure-offers',{operation:'select',revision:settings.revision,enabled:enabled.checked,cohort:cohort.value,selections:Object.fromEntries(Object.entries(selections).filter(([,input])=>input.value).map(([key,input])=>[key,input.value])),reason:selectionReason.value});await refresh();},run);
  cohort=field(selectionForm,'Default cohort',{value:settings.cohort,options:[['founding','Founding'],['standard','Standard']]});
  const label=el('label','Enable current offer registry',selectionForm);enabled=el('input',undefined,label);enabled.type='checkbox';enabled.checked=settings.enabled;
  for(const key of [...new Set(Object.values(settings.offers).map(o=>o.plan+'-'+o.interval))]){const choices=Object.values(settings.offers).filter(o=>o.plan+'-'+o.interval===key&&o.priceId);selections[key]=field(selectionForm,key,{required:false,value:settings.selections[key]||'',options:[['','Use bound offer for default cohort'],...choices.map(o=>[o.id,o.label+' · '+o.cohort+' · '+money(o.amount)])]});}
  selectionReason=field(selectionForm,'Audit reason',{type:'textarea'});selectionReason.minLength=5;el('button','Publish current sandbox offers',selectionForm);
  const extra=el('details',undefined,main);el('summary','Configure a promotional offer',extra);let fields={};const promo=form(extra,'New promotional Price',async()=>{const offer=Object.fromEntries(Object.entries(fields).map(([k,input])=>[k,input.value]));offer.amount=Math.round(Number(offer.amount)*100);offer.priceId=offer.priceId||null;offer.cohort='promotion';if(!confirm('Verify this promotion in sandbox? Existing subscriptions will not change.'))return;await call('configure-offers',{operation:offer.priceId?'bind':'create-price',offer,revision:settings.revision,reason:'Owner-configured promotional offer'});await refresh();},run);for(const [key,title,type]of [['id','Unique offer ID','text'],['label','Offer label','text'],['amount','Recurring amount in USD','number'],['priceId','Existing sandbox Price ID (optional)','text']])fields[key]=field(promo,title,{type,required:key!=='priceId'});fields.amount.step='0.01';fields.plan=field(promo,'Plan',{options:[['launch','Launch'],['economy','Economy'],['business','Business Class'],['first','First Class'],['first_arcade','First Class + Arcade']]});fields.interval=field(promo,'Billing interval',{options:[['month','Monthly'],['year','Annual (Business Class and above)']]});el('button','Verify promotional offer',promo);return;
 }
 if(section==='private-jet'){
  const overview=await api('?action=command&operation=overview');el('h2','Private Jet administration',main);el('p','Configure an owner-reviewed custom monthly contract. Seats activate only after server verification of a bound, paid Stripe sandbox subscription. This screen never creates or alters a subscription.',main);
  let select;const lookup=form(main,'Organization contract',async()=>{const result=await call('organization-read',{organizationId:select.value});await contractEditor(result,select.value);},run);select=field(lookup,'Organization',{options:overview.organizations.map(o=>[o.id,o.name])});el('button','Review organization',lookup);
  async function contractEditor(data,organizationId){main.querySelector('[data-contract]')?.remove();const container=el('div',undefined,main);container.dataset.contract='true';let fields={};const f=form(container,'Custom contract · '+data.organization.name,async()=>{if(!confirm('Save this custom contract? It does not activate seats or charge anyone.'))return;await call('organization-contract',{organizationId,revision:data.contract?.revision||0,seats:Number(fields.seats.value),monthlyCents:Math.round(Number(fields.monthly.value)*100),priceId:fields.price.value,reason:fields.reason.value});status('Contract saved. Verify a matching paid sandbox subscription before funding seats.');await contractEditor(await call('organization-read',{organizationId}),organizationId);},run);fields.seats=field(f,'Funded seat count',{type:'number',value:data.contract?.seats||data.organization.requestedSeats});fields.monthly=field(f,'Custom monthly amount in USD',{type:'number',value:data.contract?data.contract.monthlyCents/100:''});fields.monthly.step='.01';fields.price=field(f,'Sandbox contract Price ID',{value:data.contract?.priceId||''});fields.reason=field(f,'Audit reason',{type:'textarea'});el('button','Save contract (no charge)',f);let sub,reason;const verify=form(container,'Verify provider funding',async()=>{if(!confirm('Read and verify this sandbox subscription to update funded seat access?'))return;await call('organization-verify',{organizationId,subscriptionId:sub.value,reason:reason.value});status('Provider funding verified.');},run);sub=field(verify,'Bound sandbox subscription ID');reason=field(verify,'Audit reason',{type:'textarea'});el('button','Verify sandbox funding',verify);el('p','Organization ID: '+organizationId+' · Owner UID: '+data.organization.ownerUid,container);el('p','Use Product metadata tpx_organization and Customer/Subscription metadata tpx_organization + tpx_owner to bind the contract to this organization and its verified owner.',container);el('h3','Organization members',container);for(const member of data.members)el('p',member.uid+' · '+member.role+' · '+(member.seatId?'Seat '+member.seatId:'No seat'),container);}
 }
}
