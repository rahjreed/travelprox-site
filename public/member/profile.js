import {request,ready,logout} from './client.js';
import {mountKit} from './kit.js';
let kitControls=null;
import {renderAccount} from './account-view.js';
import {createNativeBilling} from './native-billing.js';
import {showUpgrade} from './upgrade.js';
import {openPaymentManager} from './payment-methods.js';
import {stripSetupReturn} from '/billing/stripe-ui.js';

const paymentReturned=stripSetupReturn();
let account=await ready;
const main=document.querySelector('main');
if(!document.querySelector('link[href="/member/account.css"]')){const css=document.createElement('link');css.rel='stylesheet';css.href='/member/account.css';document.head.append(css);}
const waiting=operation=>['processing','pending-payment'].includes(operation?.status);
let displayedOperation=null, timer, refreshInProgress=false;
function accountBillingSnapshot(){
  const {plan,source,active,lifetime,validUntil}=account.entitlements;
  const label=({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'})[plan]||'Membership';
  return {membership:{plan,label,source,active,lifetime,accessUntil:validUntil},plans:[],portalAvailable:false};
}

async function loadAccount(operation,attempt=0){
  if(refreshInProgress)return;
  clearTimeout(timer);
  refreshInProgress=true;
  try{
    let billing;
    try{
      if(!operation&&waiting(displayedOperation))({operation}=await request('/api/billing?view=operation'));
      billing=await request('/api/billing?view=management');
      if(!operation&&billing.operationPending){
        ({operation}=await request('/api/billing?view=operation'));
        if(!waiting(operation)&&operation?.status!=='retry-required')billing=await request('/api/billing?view=management');
      }
      if(billing.verified&&account.entitlements.plan!==billing.membership.plan){
        account=window.tpxAccount=await request('/api/account');
      }
    }catch{
      billing??={...accountBillingSnapshot(),unavailable:'billing-confirmation-unavailable'};
    }
    displayedOperation=operation??displayedOperation;
    const native=billing.nativeAvailable?createNativeBilling({main,billing,call:request,refresh:loadAccount}):null;
    kitControls?.dispose();kitControls=null;
    renderAccount(main,{account,billing,native,refreshBilling:loadAccount,billingOperation:displayedOperation,saveProfile:fields=>request('/api/member',{action:'profile',...fields}),openPortal:async purpose=>{
      const result=await request('/api/billing',{action:'portal',purpose}),url=new URL(result.url);
      if(result.mode!=='test'||url.protocol!=='https:'||url.hostname!=='billing.stripe.com'||url.username||url.password)throw Error('Secure billing could not be opened.');
      location.assign(url.href);
    },logout});
    // Connection teardown must remain reachable after Economy access expires.
    const kitArea=document.createElement('section'),kitButton=document.createElement('button');
    kitArea.className='panel';kitButton.type='button';kitButton.textContent='Manage Kit connection';kitArea.append(kitButton);main.append(kitArea);
    kitButton.onclick=async()=>{kitButton.disabled=true;const control=await mountKit({container:kitArea,send:request});if(!kitArea.isConnected)control.dispose();else kitControls=control;};
    if(billing.verified&&billing.upgradePending){
      try{const result=await request('/api/billing',{action:'claim-upgrade'});showUpgrade(result.upgrade);}catch{/* The receipt remains available on the next refresh. */}
    }
    const delay=[1500,3000,5000,8000][attempt];
    if(waiting(displayedOperation)&&delay!==undefined)timer=setTimeout(()=>loadAccount(undefined,attempt+1),delay);
  }finally{
    refreshInProgress=false;
  }
}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'&&waiting(displayedOperation))void loadAccount();
});
renderAccount(main,{account,billing:{...accountBillingSnapshot(),loading:true}});
void loadAccount().then(()=>{
  if(paymentReturned)return openPaymentManager({main,call:request,refresh:loadAccount,returning:true});
}).catch(()=>{
  const status=main.querySelector('[data-billing-loading]');
  if(status)status.textContent='Billing details could not be loaded. Reload this page to try again.';
});
