import {request} from './client.js';
const main=document.querySelector('main'),css=document.createElement('link');css.rel='stylesheet';css.href='/member/domains.css';document.head.append(css);
let settings,proof=null,busy=false;
const messages={'invalid-domain':'Enter a hostname only, such as trips.example.com. Leave out https:// and paths.','reserved-domain':'That hostname is reserved for the platform.','invalid-subdomain':'Use 3–40 letters, numbers or hyphens, beginning with a letter. Choose a name that is not reserved.','subdomain-unavailable':'That name is unavailable. Choose another.','workspace-subdomain-already-reserved':'Your workspace already has a reserved name. Contact support for a name change.','domain-already-claimed':'This hostname is unavailable. Contact support if you own it.','workspace-domain-already-claimed':'Your workspace already has a domain reservation. Contact support to change it safely.','domain-claim-changed':'The domain changed in another session. Refresh its status before continuing.','domain-verification-rate-limited':'Please wait 30 seconds before checking again.','domain-verification-in-progress':'A check is already in progress. Refresh shortly.','published-website-required':'Publish your saved website in Brand Studio before reserving a domain.','custom-domain-membership-required':'Custom domains require active Business Class or First Class access.','website-membership-required':'A published website requires Economy or above.','domain-verifier-not-configured':'Platform verification is awaiting operator configuration. Your reservation is saved.','domain-challenge-expired':'The ownership record expired. Generate a new TXT record and replace only the old TPX verification value.'};
const el=(tag,text,parent,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;parent?.append(node);return node;};
function button(text,parent,fn,disabled=false){const b=el('button',text,parent);b.type='button';b.disabled=busy||disabled;b.onclick=fn;return b;}
function link(text,url,parent){const a=el('a',text,parent,'textlink');a.href=url;return a;}
function field(label,value,parent){const l=el('label',label,parent);const input=el('input','',l);input.value=value||'';input.autocomplete='off';input.spellcheck=false;return input;}
function record(parent,type,name,value){const box=el('div','',parent,'domain-record');el('strong',type,box);el('span',name,box);el('code',value||'Value is shown when you generate a TXT record.',box);if(value)button('Copy '+type+' value',box,async()=>{try{await navigator.clipboard.writeText(value);announce('DNS value copied.');}catch{announce('Select and copy the value shown above.');}});}
function announce(text){document.getElementById('domainFeedback').textContent=text;}
async function load(){settings=await request('/api/member?action=domain-settings');render();}
async function perform(payload,success){if(busy)return;busy=true;document.querySelectorAll('main button').forEach(b=>b.disabled=true);announce('Checking your flight destination…');try{const result=await request('/api/member',payload);if(result.verification)proof=result.verification;await load();announce(success||'Status updated from the server.');}catch(error){announce(messages[error.message]||'Unable to complete this request. '+error.message);}finally{busy=false;renderControls();}}
function renderControls(){for(const b of document.querySelectorAll('main button'))b.disabled=b.dataset.locked==='true';}
function status(parent,domain){
 const label=!domain?'Not reserved':domain.status==='connected'&&!domain.effectiveConnected?'Revalidation required':({pending:'Reserved · awaiting platform activation',verification_required:'Verification required',connected:'Connected',failed:'Action needed',disconnected:'Disconnected'})[domain.status]||'Not connected';
 el('p',label,parent,'domain-status');if(!domain)return;
 el('p',domain.hostname,parent,'domain-hostname');
 const facts=el('ul','',parent,'domain-checks');for(const [label,passed] of [['Ownership',domain.kind==='subscriber'||domain.verification?.ownershipVerified||(!domain.verification&&domain.status==='connected')],['DNS configuration',domain.integration?.dnsConfigured],['SSL / HTTPS',domain.integration?.tlsReady&&domain.effectiveConnected]])el('li',label+': '+(passed?'Verified':'Pending'),facts);
 if(domain.effectiveConnected)link('Open published website','https://'+domain.hostname+'/',parent);
 if(domain.integration?.checkedAt)el('p','Last checked: '+new Date(domain.integration.checkedAt).toLocaleString(),parent,'domain-note');
 if(domain.failure)el('p',({'txt-not-found':'The exact TXT record is not visible yet. Check the name and value, then allow DNS time to update.','dns-lookup-failed':'DNS could not be checked. Try again shortly.','vercel-domain-missing':'Ownership can be verified now. Platform connection activation is still pending.','platform-activation-pending':'Your name is reserved. Platform routing activation is pending.','platform-domain-not-ready':'DNS or SSL is not ready. Your website will not be served until verification succeeds.'})[domain.failure]||'Verification needs attention. Refresh status or contact support.',parent,'domain-note');
}
function panel(title,subtitle){const p=el('section','',main,'panel domain-card');el('h2',title,p);el('p',subtitle,p);return p;}
function locked(b,value){b.dataset.locked=String(value);b.disabled=busy||value;return b;}
function render(){
 const focused=document.activeElement?.id;
 main.replaceChildren();const header=el('header','',main);const heading=el('div','',header);el('p','YOUR WEBSITE · FLIGHT DESTINATIONS',heading,'eyebrow');el('h1','Domains & publishing',heading);link('Back to Brand Studio','/dashboard/business/website/',header);
 const feedback=el('p','',main,'notice');feedback.id='domainFeedback';feedback.role='status';feedback.setAttribute('aria-live','polite');
 const subscriber=settings.subscriber,custom=settings.custom;
 const publication=panel('Your published website','Your existing TPX website address stays available independently of domain setup.');
 if(subscriber.publishedUrl)link(location.origin+subscriber.publishedUrl,subscriber.publishedUrl,publication);else{el('p','Publish your saved website to begin. No domain changes publish a draft automatically.',publication);link('Open Brand Studio','/dashboard/business/website/',publication);}
 el('p',subscriber.whiteLabel?'White-label enabled on your published website. The Powered by Travel Pro X credit is hidden.':'Your published website retains Powered by Travel Pro X branding. Business Class and First Class can enable white labeling in Brand Studio and republish.',publication,'domain-note');
 const personal=panel('Your TPX flight address','Reserve a personalized name under travelprox.com. Included with Economy and above; no DNS changes are needed from you.');status(personal,subscriber.domain?{...subscriber.domain,kind:'subscriber'}:null);
 if(!subscriber.domain||subscriber.domain.status==='disconnected'){
  const input=field('Your name',subscriber.domain?.hostname.split('.')[0],personal);input.id='subscriberName';input.maxLength=40;input.placeholder='your-agency';el('p','.travelprox.com · One name per workspace. Names stay reserved after disconnect to protect your visitors. Contact support for a name change.',personal,'domain-note');
  locked(button(subscriber.domain?'Reconnect reserved name':'Reserve my TPX address',personal,()=>perform({action:'subdomain',operation:'claim',label:input.value},'Your TPX address is reserved. It will stay pending until platform DNS and SSL routing are verified.')), !subscriber.eligible||!subscriber.publishedUrl);
 }else{
  const actions=el('div','',personal,'card-actions');button('Check TPX address readiness',actions,()=>perform({action:'subdomain',operation:'verify',label:subscriber.domain.hostname.split('.')[0],revision:subscriber.domain.revision}));
  button('Disconnect TPX address',actions,()=>{if(confirm('Stop serving your published website at this TPX address? Your saved data and original published URL remain.'))perform({action:'subdomain',operation:'disconnect',label:subscriber.domain.hostname.split('.')[0],revision:subscriber.domain.revision},'TPX address disconnected.');});
 }
 el('p','Preview: reservation and readiness checks are available. Platform hostname activation requires operator approval; a reservation alone does not make an address live.',personal,'domain-note');
 const own=panel('Bring your own domain','Business Class and First Class can connect a domain they own. Never change your nameservers or unrelated DNS records.');status(own,custom.domain);
 if(!custom.eligible)el('p','Your current membership does not include custom domains. Existing domains can still be disconnected safely.',own,'notice');
 if(!custom.automationEnabled)el('p','Connection activation is paused. You can reserve a domain, verify ownership and disconnect. Provider checks are read-only; TPX will not attach a domain while automation is disabled.',own,'domain-note');
 if(!custom.domain||custom.domain.status==='disconnected'){
  const input=field('Custom hostname',custom.domain?.hostname||'',own);input.id='customHostname';input.placeholder='trips.example.com';input.maxLength=253;
  locked(button(custom.domain?'Reconnect domain reservation':'Reserve custom domain',own,()=>perform({action:'domain',operation:'claim',hostname:input.value},'Domain reserved. Generate your TXT ownership record below.')),!custom.eligible||!subscriber.publishedUrl);
 }
 const domain=custom.domain;
 if(domain&&domain.status!=='disconnected'){
  if(domain.verification){el('h3','1. Verify domain ownership',own);el('p','Add this TXT record at your DNS provider. Copy the full record name; providers that append your domain may require just the relative name. Keep this record while connected so TPX can revalidate ownership.',own);record(own,'TXT',domain.verification.recordName,proof?.recordName===domain.verification.recordName?proof.recordValue:null);el('p',domain.status==='connected'?'Keep the existing verification value in DNS. It remains valid for ongoing ownership checks while connected.':'Setup proof expires: '+new Date(domain.verification.expiresAt).toLocaleString()+'. If you reopened this page, generate a fresh value and replace only the previous TPX TXT value.',own,'domain-note');}
  if(domain.status!=='connected'){
   locked(button(domain.verification?'Generate replacement TXT record':'Generate TXT record',own,()=>{if(domain.verification&&!confirm('Generate a new ownership record? Replace the old TPX TXT value in DNS with the new value.'))return;perform({action:'domain',operation:'challenge',hostname:domain.hostname,revision:domain.revision},'New TXT record generated. Add it at your DNS provider.');}),!custom.eligible);
   if(domain.verification)locked(button('Verify ownership',own,()=>perform({action:'domain',operation:'ownership',hostname:domain.hostname,revision:domain.revision},'Ownership check completed. Review the status above.')),!custom.eligible);
   if(domain.verification?.ownershipVerified)locked(button('Check DNS & SSL readiness',own,()=>perform({action:'domain',operation:'verify',hostname:domain.hostname,revision:domain.revision},'DNS and SSL check completed. Review the verified status above.')),!custom.eligible);
  }
  el('h3','2. Connect DNS and secure HTTPS',own);
  const records=domain.integration?.dnsRecords||[],cname=records.find(r=>r.type==='CNAME');
  if(cname){el('p','Use the exact provider-recommended CNAME below. Do not add alternative A records alongside a CNAME at the same hostname.',own);record(own,'CNAME',cname.name,cname.value);}else if(records.length){for(const r of records.filter(r=>r.type==='A'&&r.rank===records[0].rank))record(own,r.type,r.name,r.value);}else el('p','Exact website DNS targets will appear after approved platform activation. Do not guess an A record or CNAME target. Ownership verification alone does not enable hosting.',own);
  for(const r of domain.integration?.ownershipRecords||[])record(own,r.type,r.name,r.value);
  el('p','A domain becomes Connected only after ownership, project assignment, DNS and SSL verification pass. Checks may take time while DNS or certificates update. Expired verification stops serving content safely.',own,'domain-note');
  button('Disconnect custom domain',own,()=>{if(confirm('Stop TPX serving on this domain? Your existing TPX published URL and saved data remain. DNS and provider attachment cleanup may also be required.'))perform({action:'domain',operation:'disconnect',hostname:domain.hostname,revision:domain.revision},'Disconnected. TPX serving has stopped. Remove only DNS records added for TPX; contact support for provider attachment cleanup.');});
 }
 button('Refresh domain status',main,async()=>{if(busy)return;busy=true;try{await load();announce('Domain status refreshed.');}catch(e){announce('Unable to refresh. '+e.message);}finally{busy=false;renderControls();}});
 if(focused)document.getElementById(focused)?.focus();renderControls();
}
await load();
