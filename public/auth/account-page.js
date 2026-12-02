import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,sendEmailVerification,signOut,reload} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {provisionAndRead} from './account-client.js';
import {renderBilling} from './billing.js';

const auth = getAuth(initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
const $ = id => document.getElementById(id);
let generation = 0;
async function render(user) {
  const current = ++generation;
  $('identity').textContent = user ? 'Welcome, ' + (user.displayName || user.email) : 'Not signed in.';
  $('verification').textContent = user ? (user.emailVerified ? 'Email verified.' : 'Email verification required.') : '';
  $('resend').disabled = !user || user.emailVerified;
  $('refresh').disabled = !user;
  $('logout').disabled = !user;
  $('status').textContent = '';
  $('billing').hidden=true;$('billing').replaceChildren();
  if (!user?.emailVerified) return;
  $('status').textContent = 'Preparing your private workspace…';
  try {
    const account = await provisionAndRead(user);
    if (generation !== current) return;
    if (account.entitlements.active) { location.replace(account.dashboardUrl); return; }
    $('status').textContent = account.entitlements.active ? 'Your private workspace is ready. Membership: ' + account.entitlements.plan + '.' : 'Your private workspace is ready. Membership activation is pending; no payment has been collected.';
    await renderBilling(user,()=>generation===current);
  } catch (error) {
    if (generation !== current) return;
    $('status').textContent = error.message === 'email-verification-required' ? 'Verify your email, then refresh your verification status.' : 'Your workspace could not be loaded. Please try refreshing your verification status.';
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
