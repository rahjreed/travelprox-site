import {request,ready,logout} from './client.js';
import {renderAccount} from './account-view.js';
import {createNativeBilling} from './native-billing.js';
import {showUpgrade} from './upgrade.js';
const account=await ready,main=document.querySelector('main');
const css=document.createElement('link');css.rel='stylesheet';css.href='/member/account.css';document.head.append(css);
async function loadAccount(operation){let billing;
try{billing=await request('/api/billing?view=management');}
catch{billing={membership:{plan:account.entitlements.plan,label:({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class'})[account.entitlements.plan]||'Membership',source:account.entitlements.source,active:account.entitlements.active,lifetime:account.entitlements.lifetime,accessUntil:account.entitlements.validUntil},portalAvailable:false,unavailable:'billing-confirmation-unavailable',plans:[],retention:{alternatives:[]}};}
const native=billing.nativeAvailable?createNativeBilling({main,billing,call:request,refresh:loadAccount}):null;
renderAccount(main,{account,billing,native,saveProfile:fields=>request('/api/member',{action:'profile',...fields}),openPortal:async purpose=>{
  const result=await request('/api/billing',{action:'portal',purpose}),url=new URL(result.url);
  if(result.mode!=='test'||url.protocol!=='https:'||url.hostname!=='billing.stripe.com'||url.username||url.password)throw Error('Secure billing could not be opened.');location.assign(url.href);
},logout});
if(operation){const note=document.createElement('p');note.className='account-notice';note.role='status';note.textContent=operation.kind==='downgrade'?'Your lower-priced flight class is scheduled.':operation.kind==='cancel'?'Your cancellation is scheduled.':'Your membership change was submitted. Higher limits apply only after verified billing confirmation.';main.querySelector('.membership-card').append(note);}
if(billing.nativeAvailable&&billing.upgradePending){try{const result=await request('/api/billing',{action:'claim-upgrade'});showUpgrade(result.upgrade);}catch{/* The server receipt remains available for a later Account refresh. */}}
}await loadAccount();
