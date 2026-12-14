import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,updateProfile} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const config={apiKey:"AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U",authDomain:"travel-pro-x-dev.firebaseapp.com",projectId:"travel-pro-x-dev",storageBucket:"travel-pro-x-dev.firebasestorage.app",messagingSenderId:"52799505075",appId:"1:52799505075:web:fb93763f6399285bcfe6c6"};
const $=id=>document.getElementById(id),status=$('authStatus'),page=location.pathname.split('/')[1],auth=getAuth(initializeApp(config)),section=document.querySelector('main section'),google=section.querySelector('.google-signin'),form=$('authForm'),submit=form.querySelector('button[type=submit]');let busy=false;
const planInput=$('plan'),query=new URLSearchParams(location.search);
const validPlan=plan=>['launch','economy','business','first','first_arcade'].includes(plan);
if(planInput&&validPlan(query.get('plan')))planInput.value=query.get('plan');
const selectedPlan=()=>planInput?.value||query.get('plan');
for(const link of section.querySelectorAll('a[data-carry-plan]')){
 const target=new URL(link.href);
 const refreshLink=()=>{
  const plan=selectedPlan();
  if(['super-admin','blog-editor'].includes(query.get('next')))target.searchParams.set('next',query.get('next'));
  if(validPlan(plan))target.searchParams.set('plan',plan);
  if(['month','year'].includes(query.get('interval')))target.searchParams.set('interval',query.get('interval'));
  link.href=target.href;
 };
 refreshLink();
 planInput?.addEventListener('change',refreshLink);
}
// Password visibility is local UI state only; keep the original input and autofill attributes.
for(const input of form.querySelectorAll('input[type="password"]')){
 const wrapper=document.createElement('div');wrapper.style.position='relative';
 input.before(wrapper);wrapper.append(input);input.style.paddingRight='52px';
 const toggle=document.createElement('button');toggle.type='button';toggle.disabled=input.disabled;
 toggle.setAttribute('aria-controls',input.id);toggle.setAttribute('aria-label','Show password');
 toggle.style.cssText='position:absolute;right:3px;top:50%;transform:translateY(-50%);width:44px;height:44px;margin:0;padding:0;display:grid;place-items:center;background:transparent;color:#475569;border:0;border-radius:8px;cursor:pointer;outline-color:#92400e';
 const eye='<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>';
 function renderVisibility(visible){
  input.type=visible?'text':'password';
  toggle.setAttribute('aria-label',visible?'Hide password':'Show password');
  toggle.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+eye+(visible?'<path d="m3 3 18 18" stroke="#f8fafc" stroke-width="4"/><path d="m3 3 18 18"/>':'')+'</svg>';
 }
 renderVisibility(false);
 toggle.addEventListener('click',()=>renderVisibility(input.type==='password'));
 wrapper.append(toggle);
}
const controls=[...section.querySelectorAll('input:disabled,select:disabled,button:disabled')];submit.after(status);const say=(s,error=false)=>{status.textContent=s;status.dataset.tone=error?'error':'status';status.setAttribute('role',error?'alert':'status');};
const errors={'auth/unauthorized-domain':'This preview domain must be added to Firebase authorized domains.','auth/invalid-credential':'Email or password is incorrect.','auth/email-already-in-use':'An account already exists. Sign in or reset your password.','auth/weak-password':'Choose a stronger password of at least six characters.','auth/popup-closed-by-user':'Google sign-in was closed. Try again.','auth/too-many-requests':'Too many attempts. Try again later.'};
async function run(fn){if(busy)return;busy=true;const original=submit.textContent;controls.forEach(c=>c.disabled=true);submit.textContent=page==='login'?'Signing in…':'Please wait…';submit.dataset.loading='true';submit.setAttribute('aria-busy','true');say(page==='login'?'Signing in…':'Please wait…');try{await fn()}catch(e){say(errors[e.code]||'Authentication could not complete. Please try again.',true)}finally{busy=false;controls.forEach(c=>c.disabled=false);submit.textContent=original;delete submit.dataset.loading;submit.setAttribute('aria-busy','false');}}
const email=()=>$('email').value.trim();
function password(){const p=$('password');if(!p.value)throw {code:'auth/invalid-credential'};return p.value}
async function done(user){
 const plan=selectedPlan();
 if(query.get('next')==='blog-editor'){location.assign('/blog-editor/');return;}
 if(query.get('next')==='super-admin'){location.assign('/super-admin/');return;}
 const checkpoint='/auth/account/'+(validPlan(plan)?'?plan='+plan:'')+(['month','year'].includes(query.get('interval'))?(validPlan(plan)?'&':'?')+'interval='+query.get('interval'):'');
 // Returning verified members can skip provisioning/checkpoint UI, but only
 // after the existing authenticated account endpoint confirms active access.
 if(page==='login'&&user?.emailVerified){
  try{
   const response=await fetch('/api/account',{headers:{Authorization:'Bearer '+await user.getIdToken()}});
   if(response.ok){const account=await response.json();if(account.entitlements?.active&&!account.activationPending&&account.dashboardUrl==='/dashboard/'){location.replace('/dashboard/');return;}}
  }catch{/* Fall back to the existing account checkpoint. */}
 }
 location.assign(checkpoint);
}
controls.forEach(c=>c.disabled=false);
if(google)google.onclick=()=>run(async()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await done((await signInWithPopup(auth,provider)).user)});
form.addEventListener('submit',event=>{event.preventDefault();void run(async()=>{if(page==='reset-password'){await sendPasswordResetEmail(auth,email());say('If an eligible account exists, a password reset email has been requested.');return}if(page==='register'){const n=$('name').value.trim();if(!n){say('Enter your name.');return}const u=(await createUserWithEmailAndPassword(auth,email(),password())).user;await updateProfile(u,{displayName:n});try{await sendEmailVerification(u)}catch{say('Account created. You can resend verification from your account.')}await done(u)}else{await done((await signInWithEmailAndPassword(auth,email(),password())).user)}});});
