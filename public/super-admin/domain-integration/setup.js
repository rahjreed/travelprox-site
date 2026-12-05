import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const auth=getAuth(initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
const status=document.getElementById('status'),install=document.getElementById('install');
const messages={'super-admin-required':'Super Admin access is required.','vercel-auth-not-configured':'Server credentials are not configured yet.','vercel-installation-start-limited':'Please wait 30 seconds before starting another installation.'};
async function api(start=false){
  if(location.origin!=='https://preview.travelprox.com')throw new Error('Use the stable TPX Preview domain for installation.');
  const token=await auth.currentUser.getIdToken();
  const response=await fetch('/api/admin?action=vercel-integration',{method:start?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(start?{body:JSON.stringify({operation:'start'})}:{})});
  const data=await response.json();if(!response.ok)throw new Error(messages[data.error]||'Installation could not continue. Check your sign-in and server configuration.');return data;
}
onAuthStateChanged(auth,async user=>{
  install.hidden=true;
  if(!user){status.textContent='Sign in with a verified Super Admin account, then return to this page.';return;}
  try{const result=await api();status.textContent=!result.configured?'Server credentials are not configured yet.':result.connected?'Installation verified. Domain automation remains disabled.':'Installation status: '+result.status+'. Domain automation remains disabled.';install.hidden=!result.configured;}
  catch(error){status.textContent=error.message;}
});
install.addEventListener('click',async()=>{
  install.disabled=true;status.textContent='Preparing a protected installation session…';
  try{const result=await api(true);const url=new URL(result.url);if(url.origin!=='https://vercel.com'||url.pathname!=='/integrations/tpx-domain-manager/new')throw new Error('Invalid installation destination.');location.assign(url.href);}
  catch(error){status.textContent=error.message;install.disabled=false;}
});
