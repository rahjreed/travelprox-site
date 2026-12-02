import {request,ready,logout} from './client.js';
import {renderAccount} from './account-view.js';
const account=await ready,main=document.querySelector('main');
const css=document.createElement('link');css.rel='stylesheet';css.href='/member/account.css';document.head.append(css);
let billing;
try{billing=await request('/api/billing?view=management');}
catch{billing={membership:{plan:account.entitlements.plan,label:({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class'})[account.entitlements.plan]||'Membership',source:account.entitlements.source,active:account.entitlements.active,lifetime:account.entitlements.lifetime,accessUntil:account.entitlements.validUntil},portalAvailable:false,unavailable:'billing-confirmation-unavailable',plans:[],retention:{alternatives:[]}};}
renderAccount(main,{account,billing,saveProfile:fields=>request('/api/member',{action:'profile',...fields}),openPortal:async purpose=>{
  const result=await request('/api/billing',{action:'portal',purpose}),url=new URL(result.url);
  if(result.mode!=='test'||url.protocol!=='https:'||url.hostname!=='billing.stripe.com'||url.username||url.password)throw Error('Secure billing could not be opened.');location.assign(url.href);
},logout});
