import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,sendEmailVerification,signOut,reload} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {provisionAndRead} from './account-client.js';
import {renderBilling,appendEnrollmentActions} from './billing.js';
import {showActivation} from './activation.js';

const auth = getAuth(initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
const $ = id => document.getElementById(id);
let generation = 0;
async function render(user) {
  const current = ++generation;
  $('identity').textContent = user ? 'Welcome, ' + (user.displayName || user.email) : 'Not signed in.';
  $('verification').textContent = user ? (user.emailVerified ? 'Email verified.' : 'Email verification required.') : '';
  $('resend').disabled = !user || user.emailVerified;
  $('resend').hidden=user?.emailVerified===true;
  $('refresh').textContent='Refresh verification status';
  $('refresh').hidden=user?.emailVerified===true;
  $('refresh').disabled = !user;
  $('logout').disabled = !user;
  $('status').textContent = '';
  $('billing').hidden=true;$('billing').replaceChildren();
  if (!user?.emailVerified) return;
  $('status').textContent = 'Preparing your private workspace…';
  try {
    const account = await provisionAndRead(user);
    if (generation !== current) return;
    if (account.entitlements.active&&!account.activationPending) { location.replace(account.dashboardUrl); return; }
    try{
      for(let attempt=0;attempt<3;attempt++){
        const response=await fetch('/api/billing',{method:'POST',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({action:'reconcile'})});
        const result=await response.json();if(generation!==current)return;
        if(response.ok&&result.account.entitlements.active){if(result.activation)showActivation(result.activation);else location.replace(result.account.dashboardUrl);return;}
        if(result.error!=='billing-sync-busy'||attempt===2)break;
        await new Promise(resolve=>setTimeout(resolve,2000));
      }
    }catch{/* Keep the checkpoint available while verified billing confirmation retries. */}
    if(account.entitlements.active){location.replace(account.dashboardUrl);return;}
    $('status').textContent = 'Your private workspace is ready. Membership access is awaiting verified billing confirmation.';
    const billingView=await renderBilling(user,()=>generation===current,()=>render(user));
    if(generation===current)appendEnrollmentActions($('billing'),{onCheck:()=>render(user),canManageBilling:billingView?.canManageBilling===true});
  } catch (error) {
    if (generation !== current) return;
    const needsVerification=error.message==='email-verification-required';
    $('refresh').hidden=false;
    $('refresh').textContent=needsVerification?'Refresh verification status':'Retry loading workspace';
    $('status').textContent=needsVerification?'Verify your email, then refresh your verification status.':'Your workspace could not be loaded. Retry to continue.';
  }
}
onAuthStateChanged(auth,render);
$('resend').onclick = async () => {
  try { await sendEmailVerification(auth.currentUser); $('status').textContent = 'Verification email requested.'; }
  catch { $('status').textContent = 'Unable to send. Try again later.'; }
};
$('refresh').onclick = async () => {
  try { await reload(auth.currentUser); await render(auth.currentUser); }
  catch { $('status').textContent = 'Unable to refresh.'; }
};
$('logout').onclick = async () => { generation++; await signOut(auth); location.assign('/login/'); };
