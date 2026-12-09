import {request} from './client.js';
document.title='Domains & publishing | Travel Pro X';
const main=document.querySelector('main'),css=document.createElement('link');css.rel='stylesheet';css.href='/member/domains.css';document.head.append(css);main.classList.add('domains-page');
let settings,proof=null,busy=false,polls=0,activationTimer;
const messages={'invalid-domain':'Enter a hostname only, such as trips.example.com. Leave out https:// and paths.','reserved-domain':'That hostname is reserved for the platform.','invalid-subdomain':'Use 3–40 letters, numbers or hyphens, beginning with a letter. Choose a name that is not reserved.','subdomain-unavailable':'That name is unavailable. Choose another.','workspace-subdomain-already-reserved':'Your workspace already has a reserved name. Contact support for a name change.','domain-already-claimed':'This hostname is unavailable. Contact support if you own it.','workspace-domain-already-claimed':'Your workspace already has a custom domain on file. Contact support to change it safely.','domain-claim-changed':'The domain changed in another session. Refresh its status before continuing.','domain-verification-rate-limited':'Please wait 30 seconds before checking again.','domain-verification-in-progress':'A check is already in progress. Refresh shortly.','published-website-required':'Publish your saved website in Brand Studio before setting up a domain.','custom-domain-membership-required':'Custom domains require active Business Class or First Class access.','website-membership-required':'A published website requires Economy or above.','domain-verifier-not-configured':'Platform verification is awaiting operator configuration. Your reservation is saved.','domain-challenge-expired':'The ownership record expired. Generate a new TXT record and replace only the old TPX verification value.'};
const el=(tag,text,parent,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;parent?.append(node);return node;};
function button(text,parent,fn,disabled=false){const b=el('button',text,parent);b.type='button';b.disabled=busy||disabled;b.onclick=fn;return b;}
function link(text,url,parent){const a=el('a',text,parent,'textlink');a.href=url;return a;}
function field(label,value,parent,suffix){
 const l=el('label','',parent,'domain-field');el('span',label,l,'domain-field-label');
 const group=el('span','',l,'domain-input-group');const input=el('input','',group);input.value=value||'';input.autocomplete='off';input.spellcheck=false;
 if(suffix){const end=el('span',suffix,group,'domain-input-suffix');end.id='subscriberSuffix';input.setAttribute('aria-describedby',end.id);}
 return input;
}
function visitWebsite(parent,url,text='Visit Website'){
 const a=el('a',text,parent,'domain-primary domain-action');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function websiteActions(parent,path){
 const url=new URL(path,location.origin).href,actions=el('div','',parent,'domain-actions');
 visitWebsite(actions,url);
 const copy=button('Copy Link',actions,async()=>{
  try{await navigator.clipboard.writeText(url);announce('Website link copied.');}
  catch{fallback.hidden=false;manual.focus();manual.select();announce('Copy the selected website link.');}
 });copy.className='domain-secondary domain-action';
 const fallback=el('div','',parent,'domain-copy-fallback');fallback.hidden=true;
 const label=el('label','Website link',fallback,'domain-field');const manual=el('input','',label);manual.type='text';manual.readOnly=true;manual.value=url;
}
function record(parent,type,name,value){const box=el('div','',parent,'domain-record');el('strong',type,box);el('span',name,box);el('code',value||'Value is shown when you generate a TXT record.',box);if(value)button('Copy '+type+' value',box,async()=>{try{await navigator.clipboard.writeText(value);announce('DNS value copied.');}catch{announce('Select and copy the value shown above.');}});}
function announce(text){document.getElementById('domainFeedback').textContent=text;}
async function load(){settings=await request('/api/member?action=domain-settings');render();scheduleActivationPoll();}
async function perform(payload,success){if(busy)return;busy=true;document.querySelectorAll('main button').forEach(b=>b.disabled=true);announce('Checking your flight destination…');try{const result=await request('/api/member',payload);if(result.verification)proof=result.verification;if(['claim','ownership','verify'].includes(payload.operation))polls=0;await load();announce(success||'Status updated from the server.');}catch(error){announce(messages[error.message]||'Unable to complete this request. '+error.message);}finally{busy=false;renderControls();}}
function renderControls(){for(const b of document.querySelectorAll('main button'))b.disabled=b.dataset.locked==='true';}
function status(parent,domain){
 const managed=domain?.kind==='subscriber';
 const label=!domain?'Available':managed?(domain.effectiveConnected?'Active and secure':domain.status==='disconnected'?'Disconnected':!domain.eligible||domain.failure&&domain.failure!=='platform-activation-pending'?'Action required':domain.integration?.status==='checking'?'Activating':'Reserved'):domain.status==='connected'&&!domain.effectiveConnected?'Revalidation required':({pending:'Connection pending',verification_required:'Verification required',connected:'Active and secure',failed:'Action required',disconnected:'Disconnected'})[domain.status]||'Not connected';
 const state=el('p',label,parent,'domain-status');state.dataset.state=domain?.effectiveConnected?'connected':domain?.status==='failed'?'failed':'pending';if(!domain)return;
 el('p',domain.hostname,parent,'domain-hostname');
 if(managed){el('p',domain.effectiveConnected?'Your address is ready to share.':domain.status==='disconnected'?'Your address is disconnected. Your saved website remains intact.':'Travel Pro X handles activation for you. No technical setup is needed.',parent,'domain-note');if(domain.effectiveConnected)visitWebsite(el('div','',parent,'domain-actions'),'https://'+domain.hostname+(domain.landingPath||'/'),'Visit Website');return;}
 const facts=el('ul','',parent,'domain-checks');for(const [label,passed] of [['Ownership',domain.kind==='subscriber'||domain.verification?.ownershipVerified||(!domain.verification&&domain.status==='connected')],['DNS configuration',domain.integration?.dnsConfigured],['SSL / HTTPS',domain.integration?.tlsReady&&domain.effectiveConnected]]){const item=el('li','',facts);el('span',label,item);const result=el('strong',passed?'Verified':'Pending',item);result.dataset.verified=String(Boolean(passed));}
 if(domain.effectiveConnected)visitWebsite(el('div','',parent,'domain-actions'),'https://'+domain.hostname+(domain.landingPath||'/'),'Visit Website');
 if(domain.integration?.checkedAt)el('p','Last checked: '+new Date(domain.integration.checkedAt).toLocaleString(),parent,'domain-note');
 if(domain.failure)el('p',({'txt-not-found':'The exact TXT record is not visible yet. Check the name and value, then allow DNS time to update.','dns-lookup-failed':'DNS could not be checked. Try again shortly.','vercel-domain-missing':'Ownership can be verified now. Platform connection activation is still pending.','platform-activation-pending':'Your name is reserved. Platform routing activation is pending.','platform-domain-not-ready':'DNS or SSL is not ready. Your website will not be served until verification succeeds.'})[domain.failure]||'Verification needs attention. Refresh status or contact support.',parent,'domain-note');
}
function panel(title,subtitle,kind,parent=main){
 const p=el('section','',parent,'panel domain-card');p.dataset.kind=kind;
 const heading=el('div','',p,'domain-card-heading');
 const mark=el('span','',heading,'domain-card-icon');mark.setAttribute('aria-hidden','true');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');mark.append(svg);
 const shape=document.createElementNS('http://www.w3.org/2000/svg','path');shape.setAttribute('d',({publication:'M3 4h18v16H3z M3 8h18 M7 6h.01 M10 6h.01 M8 14l3 3 5-6',subscriber:'M22 2 9 15 M22 2l-7 20-6-7-7-6z',custom:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M9 12l2 2 4-4'})[kind]);svg.append(shape);
 const copy=el('div','',heading);el('h2',title,copy);el('p',subtitle,copy,'domain-card-subtitle');return p;
}
function locked(b,value){b.dataset.locked=String(value);b.disabled=busy||value;return b;}
function render(){
 const focused=document.activeElement?.id;
 main.replaceChildren();const header=el('header','',main,'domain-page-header');const heading=el('div','',header);el('p','BRAND STUDIO · YOUR WEBSITE',heading,'eyebrow');el('h1','Domains & Publishing',heading);el('p','Manage the addresses people use to find your website.',heading,'domain-page-subtitle');
 const feedback=el('p','',main,'notice');feedback.id='domainFeedback';feedback.role='status';feedback.setAttribute('aria-live','polite');
 const subscriber=settings.subscriber,custom=settings.custom;
 link(subscriber.eligible?'← Back to Brand Studio':'← Back to Account',subscriber.eligible?'/dashboard/business/website/':'/dashboard/account/',header).className='domain-back';
 const publication=panel('Your Published Website',subscriber.publishedUrl?'Your original TPX website link is always available, even while you set up another address.':subscriber.eligible?'Publish your website in Brand Studio to get started.':'Website and funnel publishing requires Economy or above. Saved work and address reservations are retained.','publication');
 const published=el('p',subscriber.publishedUrl?'Published':subscriber.eligible?'Not yet published':'Publishing unavailable',publication,'domain-status');published.dataset.state=subscriber.publishedUrl?'connected':'pending';
 if(subscriber.publishedUrl){websiteActions(publication,subscriber.publishedUrl);
  el('p',subscriber.whiteLabel?'White-label enabled · Powered by Travel Pro X credit hidden.':'Powered by Travel Pro X branding is visible. Business Class and First Class can enable white labeling in Brand Studio and republish.',publication,'domain-note domain-branding');
 }else{link(subscriber.eligible?'Open Brand Studio':'Review your membership',subscriber.eligible?'/dashboard/business/website/':'/dashboard/account/',publication).className='domain-primary domain-action';}
 const options=el('div','',main,'domain-options');
 const personal=panel('Your TPX Flight Address','Choose your own travelprox.com address. No DNS changes are needed from you.','subscriber',options);
 el('p','Included with Economy and above',personal,'domain-plan');status(personal,subscriber.domain?{...subscriber.domain,kind:'subscriber'}:null);
 if(!subscriber.domain||subscriber.domain.status==='disconnected'){
  const input=field('Choose your address',subscriber.domain?.hostname.split('.')[0],personal,'.travelprox.com');input.id='subscriberName';input.maxLength=40;input.placeholder='your-agency';el('p','One name per workspace. Your name stays reserved after disconnect to protect your visitors. Contact support to change it.',personal,'domain-note');
  locked(button('Check availability',personal,async()=>{try{const result=await request('/api/member',{action:'subdomain',operation:'availability',label:input.value});announce(result.available?'Available — claim this address to make it yours.':'This name is unavailable. Choose another.');}catch(error){announce(messages[error.message]||'Unable to check this name.');}}),!subscriber.eligible);
  locked(button(subscriber.domain?'Reconnect TPX Address':'Claim Your TPX Address',personal,()=>perform({action:'subdomain',operation:'claim',label:input.value},'Your TPX address is claimed. Publish a website or funnel and TPX will prepare your secure address automatically.')), !subscriber.eligible);
 }else{
   const actions=el('div','',personal,'card-actions');button('Refresh activation status',actions,async()=>{try{await load();announce('Address status refreshed.');}catch{announce('Unable to refresh right now. Try again shortly.');}});
   if(!subscriber.publishedUrl)el('p',subscriber.eligible?'Your name is reserved. Publish a website or independent funnel to activate it.':'Your name is still reserved. Upgrade to Economy or above to use it with a published website or funnel.',personal,'domain-note');
  button('Disconnect TPX address',actions,()=>{if(confirm('Stop serving your published website at this TPX address? Your saved data and original published URL remain.'))perform({action:'subdomain',operation:'disconnect',label:subscriber.domain.hostname.split('.')[0],revision:subscriber.domain.revision},'TPX address disconnected.');}).className='domain-secondary domain-disconnect';
 }
 el('p','Travel Pro X sets up and secures your TPX address for you. We will show Active and secure when activation is complete.',personal,'domain-note');
 const own=panel('Connect Your Custom Domain','Already own a domain? Connect it to your Travel Pro X website and marketing funnels. Keep your nameservers and unrelated DNS records unchanged.','custom',options);
 el('p','Business Class & First Class',own,'domain-plan');status(own,custom.domain);
 if(!custom.eligible)el('p','Connecting a custom domain requires Business Class or First Class. You can still disconnect a saved domain.',own,'notice');
 if(!custom.automationEnabled)el('p','Domain connection is currently paused. You can add your domain and verify ownership, but your website will not go live on that address until connection is enabled.',own,'domain-note');
 if(!custom.domain||custom.domain.status==='disconnected'){
  const input=field('Enter your domain',custom.domain?.hostname||'',own);input.id='customHostname';input.placeholder='trips.example.com';input.maxLength=253;
  locked(button(custom.domain?'Reconnect Domain':'Connect Domain',own,()=>perform({action:'domain',operation:'claim',hostname:input.value},'Domain added to your workspace. Verify ownership below to continue connecting it.')),!custom.eligible);
 }
 const domain=custom.domain;
 if(domain&&domain.status!=='disconnected'){
  if(domain.verification){el('h3','1. Verify domain ownership',own);el('p','Add this TXT record at your DNS provider. Copy the full record name; providers that append your domain may require just the relative name. Keep this record while connected so TPX can revalidate ownership.',own);record(own,'TXT',domain.verification.recordName,proof?.recordName===domain.verification.recordName?proof.recordValue:null);el('p',domain.status==='connected'?'Keep the existing verification value in DNS. It remains valid for ongoing ownership checks while connected.':'Setup proof expires: '+new Date(domain.verification.expiresAt).toLocaleString()+'. If you reopened this page, generate a fresh value and replace only the previous TPX TXT value.',own,'domain-note');}
  if(domain.status!=='connected'){
   locked(button(domain.verification?'Generate replacement TXT record':'Generate TXT record',own,()=>{if(domain.verification&&!confirm('Generate a new ownership record? Replace the old TPX TXT value in DNS with the new value.'))return;perform({action:'domain',operation:'challenge',hostname:domain.hostname,revision:domain.revision},'New TXT record generated. Add it at your DNS provider.');}),!custom.eligible);
   if(domain.verification)locked(button('Verify Ownership',own,()=>perform({action:'domain',operation:'ownership',hostname:domain.hostname,revision:domain.revision},'Ownership check completed. Review the status above.')),!custom.eligible);
   if(domain.verification?.ownershipVerified)locked(button('Check DNS & SSL readiness',own,()=>perform({action:'domain',operation:'verify',hostname:domain.hostname,revision:domain.revision},'DNS and SSL check completed. Review the verified status above.')),!custom.eligible);
  }
  el('h3','2. Connect DNS and secure HTTPS',own);
  const records=domain.integration?.dnsRecords||[],cname=records.find(r=>r.type==='CNAME');
  if(cname){el('p','Use the exact provider-recommended CNAME below. Do not add alternative A records alongside a CNAME at the same hostname.',own);record(own,'CNAME',cname.name,cname.value);}else if(records.length){for(const r of records.filter(r=>r.type==='A'&&r.rank===records[0].rank))record(own,r.type,r.name,r.value);}else el('p','Exact website DNS targets will appear after approved platform activation. Do not guess an A record or CNAME target. Ownership verification alone does not enable hosting.',own);
  for(const r of domain.integration?.ownershipRecords||[])record(own,r.type,r.name,r.value);
  el('p','A domain becomes Connected only after ownership, project assignment, DNS and SSL verification pass. Checks may take time while DNS or certificates update. Expired verification stops serving content safely.',own,'domain-note');
  button('Disconnect Domain',own,()=>{if(confirm('Stop TPX serving on this domain? Your existing TPX published URL and saved data remain. DNS and provider attachment cleanup may also be required.'))perform({action:'domain',operation:'disconnect',hostname:domain.hostname,revision:domain.revision},'Disconnected. TPX serving has stopped. Remove only DNS records added for TPX; contact support for provider attachment cleanup.');}).className='domain-secondary domain-disconnect';
 }
 button('Refresh domain status',main,async()=>{if(busy)return;busy=true;try{await load();announce('Domain status refreshed.');}catch(e){announce('Unable to refresh. '+e.message);}finally{busy=false;renderControls();}}).className='domain-secondary domain-refresh';
 if(focused)document.getElementById(focused)?.focus();renderControls();
}
// Arm the bounded poll after loading a pending claim, including claims made on this page.
function scheduleActivationPoll(){
 clearTimeout(activationTimer);
 const {subscriber,custom}=settings;
 const pending=domain=>domain?.eligible&&domain.publishedUrl&&domain.status!=='disconnected'&&!domain.effectiveConnected;
 if(polls>=8||!(pending(subscriber.domain)||custom.automationEnabled&&custom.domain?.verification?.ownershipVerified&&pending(custom.domain)))return;
 activationTimer=setTimeout(async()=>{
  if(document.hidden||busy){scheduleActivationPoll();return;}
  polls++;busy=true;
  try{await load();}catch{scheduleActivationPoll();}
  finally{busy=false;renderControls();}
 },15000);
}
await load();
