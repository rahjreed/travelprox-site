let loading;
export async function stripeClient(publicKey){
  if(!/^pk_test_[A-Za-z0-9]+$/.test(publicKey||''))throw Error('Sandbox payment configuration is unavailable.');
  if(!window.Stripe){loading??=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://js.stripe.com/v3/';s.async=true;s.onload=resolve;s.onerror=()=>{loading=null;s.remove();reject(Error('Secure payment could not load. Check your connection or use secure hosted billing.'));};document.head.append(s);});await loading;}
  if(!window.Stripe)throw Error('Secure payment could not load.');return window.Stripe(publicKey);
}
export const paymentAppearance={theme:'night',variables:{colorPrimary:'#e4be6a',colorBackground:'#101e35',colorText:'#f3f6fc',colorDanger:'#ffaaaa',fontFamily:'system-ui, sans-serif',borderRadius:'12px'}};
export function billingStyles(){if(document.querySelector('[data-stripe-billing-css]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href='/billing/embedded.css';l.dataset.stripeBillingCss='true';document.head.append(l);}
export const money=cents=>new Intl.NumberFormat(undefined,{style:'currency',currency:'USD'}).format(cents/100);
export const date=value=>new Intl.DateTimeFormat(undefined,{dateStyle:'long'}).format(new Date(value));
export function stripSetupReturn(){const u=new URL(location.href);const returning=u.searchParams.get('payment_setup')==='return';for(const key of ['setup_intent','setup_intent_client_secret','redirect_status','payment_setup'])u.searchParams.delete(key);if(u.href!==location.href)history.replaceState(null,'',u.pathname+u.search+u.hash);return returning;}
