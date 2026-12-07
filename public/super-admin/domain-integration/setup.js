import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {authorizationDestination} from './destination.js';
import {mountManagedDomainAdmin} from './managed.js';
const auth=getAuth(initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
onAuthStateChanged(auth,user=>{if(user)mountManagedDomainAdmin(auth);});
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
  document.getElementById('domainTest').hidden=true;document.getElementById('subscriberAudit').hidden=true;document.getElementById('funnelValidation').hidden=true;document.getElementById('liveFunnelAudit').hidden=true;
  if(!user){status.textContent='Sign in with a verified Super Admin account, then return to this page.';return;}
  try{const result=await api();const mode=result.automationEnabled?'Temporary controlled domain automation is enabled.':'Domain automation remains disabled.';status.textContent=!result.configured?'Server credentials are not configured yet.':(result.connected?'Installation verified. ':'Installation status: '+result.status+'. ')+mode;install.hidden=!result.configured;document.getElementById('liveFunnelAudit').hidden=!result.connected;document.querySelectorAll('#liveFunnelActions [data-window]').forEach(b=>{b.disabled=!result.liveFunnelAuditEnabled;b.dataset.locked=String(!result.liveFunnelAuditEnabled);});document.getElementById('funnelValidation').hidden=!result.connected;document.getElementById('runFunnelValidation').disabled=!result.funnelValidationEnabled;document.getElementById('resumeFunnelValidation').disabled=!result.funnelValidationEnabled;document.getElementById('subscriberAudit').hidden=!result.connected;document.getElementById('subscriberAuditMode').textContent=result.subscriberAuditEnabled?'Exact-host fixture preparation window is open. General domain automation remains disabled.':'Fixture preparation is disabled. Existing test inspection, disconnection and cleanup remain available.';document.querySelectorAll('#subscriberAuditActions [data-window]').forEach(b=>{b.disabled=!result.subscriberAuditEnabled;b.dataset.locked=String(!result.subscriberAuditEnabled);});}
  catch(error){status.textContent=error.message;}
  document.getElementById('domainTest').hidden=install.hidden;
});
document.getElementById('testActions').addEventListener('click',async event=>{
  const operation=event.target.dataset.operation;if(!operation||!auth.currentUser)return;
  const output=document.getElementById('testResult'),buttons=[...document.querySelectorAll('#testActions button')];buttons.forEach(b=>b.disabled=true);output.textContent='Running '+operation+'…';
  try{
    if(location.origin!=='https://preview.travelprox.com')throw new Error('Use the stable Preview origin.');
    const response=await fetch('/api/admin?action=domain-test',{method:'POST',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({operation})});
    const data=await response.json();output.textContent=JSON.stringify(data,null,2);
  }catch{output.textContent='The test operation could not finish. No automatic mutation retry was sent.';}
  finally{buttons.forEach(b=>b.disabled=false);}
});
install.addEventListener('click',async()=>{
  install.disabled=true;status.textContent='Preparing a protected installation session…';
  try{const result=await api(true);location.assign(authorizationDestination(result.url));}
  catch(error){status.textContent=error.message;install.disabled=false;}
});

document.getElementById('subscriberAuditActions').addEventListener('click',async event=>{
 const operation=event.target.dataset.operation;if(!operation||!auth.currentUser)return;
 const output=document.getElementById('subscriberAuditResult'),buttons=[...document.querySelectorAll('#subscriberAuditActions button')];buttons.forEach(b=>b.disabled=true);output.textContent='Running '+operation+'…';
 try{if(location.origin!=='https://preview.travelprox.com')throw Error('Preview only');const response=await fetch('/api/admin?action=subscriber-domain-test',{method:'POST',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({operation})});const result=await response.json();output.textContent=JSON.stringify(result,null,2);}catch{output.textContent='Audit operation unavailable. No automatic retry was sent.';}finally{buttons.forEach(b=>b.disabled=b.dataset.locked==='true');}
});

async function funnelTest(operations){const output=document.getElementById('funnelValidationResult'),run=document.getElementById('runFunnelValidation'),cleanup=document.getElementById('cleanFunnelValidation');const resume=document.getElementById('resumeFunnelValidation'),wasResumeDisabled=resume.disabled;const wasDisabled=run.disabled;run.disabled=resume.disabled=cleanup.disabled=true;try{for(const operation of operations){output.textContent='Running '+operation+'…';const response=await fetch('/api/admin?action=funnel-validation',{method:'POST',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({operation})});const result=await response.json();if(!response.ok)throw Error(result.error||'Validation failed');output.textContent=JSON.stringify(result,null,2);}}catch(error){output.textContent=error.message;}finally{run.disabled=wasDisabled;resume.disabled=wasResumeDisabled;cleanup.disabled=false;}}
document.getElementById('runFunnelValidation').onclick=()=>funnelTest(['prepare','migrate','drafts','quota','swap','submit','evidence','cleanup']);
document.getElementById('cleanFunnelValidation').onclick=()=>funnelTest(['cleanup']);

document.getElementById('resumeFunnelValidation').onclick=()=>funnelTest(['resume','swap','submit','evidence','cleanup']);
document.getElementById('inspectFunnelValidation').onclick=()=>funnelTest(['evidence']);

document.getElementById('liveFunnelActions').addEventListener('click',async event=>{const operation=event.target.dataset.liveOperation;if(!operation||!auth.currentUser)return;const buttons=[...document.querySelectorAll('#liveFunnelActions button')],output=document.getElementById('liveFunnelAuditResult');buttons.forEach(b=>b.disabled=true);output.textContent='Running '+operation+'…';try{const response=await fetch('/api/admin?action=live-funnel-audit',{method:'POST',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'},body:JSON.stringify({operation})});const result=await response.json();output.textContent=JSON.stringify(result,null,2);}catch{output.textContent='Live audit unavailable. No automatic mutation retry was sent.';}finally{buttons.forEach(b=>b.disabled=b.dataset.locked==='true');}});
