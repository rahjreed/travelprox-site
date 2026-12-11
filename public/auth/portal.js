import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,updateProfile} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const config={apiKey:"AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U",authDomain:"travel-pro-x-dev.firebaseapp.com",projectId:"travel-pro-x-dev",storageBucket:"travel-pro-x-dev.firebasestorage.app",messagingSenderId:"52799505075",appId:"1:52799505075:web:fb93763f6399285bcfe6c6"};
const $=id=>document.getElementById(id),status=$('authStatus'),page=location.pathname.split('/')[1],auth=getAuth(initializeApp(config)),section=document.querySelector('main section'),google=section.querySelector('.google-signin'),form=$('authForm'),submit=form.querySelector('button[type=submit]');let busy=false;
const planInput=$('plan'),query=new URLSearchParams(location.search);
const validPlan=plan=>['launch','economy','business','first'].includes(plan);
if(planInput&&validPlan(query.get('plan')))planInput.value=query.get('plan');
const selectedPlan=()=>planInput?.value||query.get('plan');
for(const link of section.querySelectorAll('a[data-carry-plan]')){
 const target=new URL(link.href);
 const refreshLink=()=>{
  const plan=selectedPlan();
  if(validPlan(plan))target.searchParams.set('plan',plan);
  link.href=target.href;
 };
 refreshLink();
 planInput?.addEventListener('change',refreshLink);
}
const controls=[...section.querySelectorAll('input:disabled,select:disabled,button:disabled')];submit.after(status);const say=(s,error=false)=>{status.textContent=s;status.dataset.tone=error?'error':'status';status.setAttribute('role',error?'alert':'status');};
const errors={'auth/unauthorized-domain':'This preview domain must be added to Firebase authorized domains.','auth/invalid-credential':'Email or password is incorrect.','auth/email-already-in-use':'An account already exists. Sign in or reset your password.','auth/weak-password':'Choose a stronger password of at least six characters.','auth/popup-closed-by-user':'Google sign-in was closed. Try again.','auth/too-many-requests':'Too many attempts. Try again later.'};
async function run(fn){if(busy)return;busy=true;const original=submit.textContent;controls.forEach(c=>c.disabled=true);submit.textContent=page==='login'?'Signing in…':'Please wait…';submit.dataset.loading='true';submit.setAttribute('aria-busy','true');say(page==='login'?'Signing in…':'Please wait…');try{await fn()}catch(e){say(errors[e.code]||'Authentication could not complete. Please try again.',true)}finally{busy=false;controls.forEach(c=>c.disabled=false);submit.textContent=original;delete submit.dataset.loading;submit.setAttribute('aria-busy','false');}}
const email=()=>$('email').value.trim();
function password(){const p=$('password');if(!p.value)throw {code:'auth/invalid-credential'};return p.value}
function done(){
 const plan=selectedPlan();
 location.assign(query.get('next')==='super-admin'?'/super-admin/':'/auth/account/'+(validPlan(plan)?'?plan='+plan:''));
}
controls.forEach(c=>c.disabled=false);
if(google)google.onclick=()=>run(async()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);done()});
form.addEventListener('submit',event=>{event.preventDefault();void run(async()=>{if(page==='reset-password'){await sendPasswordResetEmail(auth,email());say('If an eligible account exists, a password reset email has been requested.');return}if(page==='register'){const n=$('name').value.trim();if(!n){say('Enter your name.');return}const u=(await createUserWithEmailAndPassword(auth,email(),password())).user;await updateProfile(u,{displayName:n});try{await sendEmailVerification(u)}catch{say('Account created. You can resend verification from your account.')}done()}else{await signInWithEmailAndPassword(auth,email(),password());done()}});});
