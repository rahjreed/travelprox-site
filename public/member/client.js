import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
export const auth=getAuth(initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
export async function request(path='/api/member',data) {
  const user=auth.currentUser;if(!user)throw Error('Sign in to continue.');
  const response=await fetch(path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+await user.getIdToken(),'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  const result=await response.json();if(!response.ok)throw Object.assign(Error(({ 'save-conflict':'This record changed in another session. Reload before saving.','membership-required':'Your current membership does not include this feature.','quiz-limit-exceeded':'Your membership quiz limit was reached.','invalid-website':'Check your website fields and keep combined images below 700 KB.'})[result.error]||result.error||'Unable to complete this request.'),{status:response.status});
  if(path==='/api/member'&&data&&(['save','publish'].includes(data.action)||(data.action==='funnel'&&['save','publish','swap'].includes(data.operation))||(data.action==='activity'&&data.operation!=='begin')))window.dispatchEvent(new CustomEvent('tpx:activity-confirmed'));
  return result;
}
let resolveSignedIn;
export const signedIn=new Promise(resolve=>{resolveSignedIn=resolve;});
export const ready=new Promise((resolve,reject)=>onAuthStateChanged(auth,async user=>{
  if(!user){location.replace('/login/');return;}
  resolveSignedIn();
  try{const account=await request('/api/account');if(!account.entitlements.active&&!['/dashboard/account/','/dashboard/business/domains/'].includes(location.pathname)){location.replace('/auth/account/');return;}window.tpxAccount=account;resolve(account);}catch(error){reject(error);}
}));
export async function logout(){await signOut(auth);location.assign('/login/');}
