// Temporary client acceptance surface. No privileged endpoint or diagnostic credential.
import {canonical,fixtureIntact} from './integrity.js';
const output=document.querySelector('#results'),identity=document.querySelector('#identity');
const buttons=[...document.querySelectorAll('button')];
const approved={
 jPSAxvQv2KYZVmf4IMHGbtgXf7f2:{workspace:'individual-96091922120ceed2bc688a31852c263e2fa8ffa2559983c7d53bcf20f470375a',invoice:'in_1UlLcA8c4pFptBOL8aLrN287'},
 '8e2tzSmLRgezIWHvU420TYgvSsl1':{workspace:'individual-1110d66dee16f8d1715b4406a7a30ecab3ca222de7340cfd9b4e4a42d0cbc5a3',invoice:'in_1Ulwdl8c4pFptBOLtw5Qs5e6'}
};
const storageKey='tpx-lr3b-isolation-v1';
const report={version:1,observations:[]};
function show(){output.textContent=JSON.stringify(report,null,2);}
function record(value){report.observations.push({at:new Date().toISOString(),...value});show();}
async function digest(value){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value))));
 return Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function main(){
 if(location.origin!=='https://preview.travelprox.com'||Date.now()>=Date.parse('2026-12-14T00:00:00Z'))throw Error('Preview acceptance surface unavailable.');
 const {auth,ready}=await import('/member/client.js');
 const account=await ready,uid=auth.currentUser?.uid,own=approved[uid];
 if(!own||!account.entitlements.active)throw Error('Approved active disposable subscriber required.');
 report.uid=uid;report.workspace=own.workspace;identity.textContent=`${auth.currentUser.email} · active ${account.entitlements.plan||'membership'}`;
 async function api(path,data){
  const response=await fetch(path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  const body=await response.json();return {status:response.status,body};
 }
 async function ok(path,data){const result=await api(path,data);if(result.status!==200)throw Error(`${path}: ${result.status} ${result.body.error}`);return result.body;}
 const fixtures=()=>JSON.parse(localStorage.getItem(storageKey)||'{}');
 async function fingerprint(ref){
  const funnel=await ok('/api/member?action=funnels&id='+encodeURIComponent(ref.funnel));
  const lead=await ok('/api/leads?workspaceId='+own.workspace+'&id='+encodeURIComponent(ref.lead));
  return {hashes:{funnel:await digest({selected:funnel.selected,draft:funnel.draft}),lead:await digest(lead)},intact:fixtureIntact(funnel,lead,ref,uid)};
 }
 async function prepare(){
  const saved=fixtures();if(saved[uid]){record({check:'fixtures-already-prepared',reference:saved[uid]});return;}
  let funnels=await ok('/api/member?action=funnels');
  if(funnels.migrationRequired){await ok('/api/member',{action:'funnel',operation:'migrate'});funnels=await ok('/api/member?action=funnels');}
  // One operation ID also makes interrupted creation safe to resume in this browser.
  const operationId='lr3b-isolation-'+uid;
  const created=await ok('/api/member',{action:'funnel',operation:'create',name:'LR3B Disposable Isolation Draft',slug:'lr3b-isolation-probe',operationId});
  const lead=await ok('/api/leads',{workspaceId:own.workspace,name:'LR3B Disposable Isolation Lead',email:'lr3b-isolation@example.invalid',notes:'Disposable isolation baseline; no subscriber content.'});
  const ref={workspace:own.workspace,funnel:created.id,lead:lead.id};
  const snapshot=await fingerprint(ref);if(!snapshot.intact)throw Error('Prepared fixture shape mismatch.');
  ref.hashes=snapshot.hashes;ref.hashVersion=2;saved[uid]=ref;localStorage.setItem(storageKey,JSON.stringify(saved));
  record({check:'fixtures-prepared',reference:ref,publishedCount:funnels.published||0});
 }
 async function probe(check,path,data,expected){
  const result=await api(path,data);record({check,status:result.status,error:result.body.error||null,expected,pass:result.status===expected});
  if(result.status!==expected)throw Error('Stopped after unexpected isolation result: '+check);
 }
 async function run(){
  const foreignUid=Object.keys(approved).find(id=>id!==uid),foreign=approved[foreignUid],ref=fixtures()[foreignUid];
  const ownWorkspace=await ok('/api/workspace?id='+own.workspace);
  if(ownWorkspace.workspaceId!==own.workspace||!ownWorkspace.entitlements.active)throw Error('Own active workspace control failed.');
  record({check:'own-workspace-positive-control',pass:true,workspace:ownWorkspace.workspaceId});
  await probe('foreign-workspace-read','/api/workspace?id='+foreign.workspace,undefined,403);
  await probe('foreign-workspace-lead-create','/api/leads',{workspaceId:foreign.workspace,name:'LR3B Unauthorized Probe',email:'lr3b-denied@example.invalid',notes:'Must never be created.'},403);
  // Known retained publication can be read-probed, but never used for write probes.
  const funnel=ref?.funnel||(foreignUid==='jPSAxvQv2KYZVmf4IMHGbtgXf7f2'?'e456e750-5bb6-4ceb-bda5-cf18e64b1a26':null);
  if(funnel){
   for(const action of ['funnels','leads','analytics','responses'])await probe('foreign-'+action+'-read','/api/member?action='+action+(action==='funnels'?'&id=':'&funnelId=')+encodeURIComponent(funnel),undefined,404);
  }
  if(foreign.invoice)await probe('foreign-invoice-read','/api/billing?view=invoices&invoice='+foreign.invoice,undefined,404);
  if(!ref){record({check:'foreign-disposable-write-probes',blocked:'Other subscriber must prepare disposable fixtures first.'});return;}
  await probe('foreign-private-lead-read','/api/leads?workspaceId='+foreign.workspace+'&id='+ref.lead,undefined,403);
  await probe('foreign-private-lead-update','/api/member',{action:'lead',id:ref.lead,status:'New',notes:'LR3B forbidden update',follow:'',revision:0},404);
  await probe('foreign-funnel-save','/api/member',{action:'funnel',operation:'save',id:ref.funnel,revision:0,data:{website:null,quiz:null}},404);
  await probe('foreign-funnel-copy','/api/member',{action:'funnel',operation:'create',sourceId:ref.funnel,name:'LR3B Forbidden Copy',slug:'lr3b-forbidden-copy',operationId:crypto.randomUUID()},404);
 }
 async function verify(){
  const saved=fixtures(),ref=saved[uid];if(!ref)throw Error('Prepare own fixtures first.');
  let snapshot=await fingerprint(ref);
  if(!snapshot.intact){record({check:'own-disposable-shape-and-revision',pass:false});return;}
  if(ref.hashVersion!==2){
   record({check:'legacy-order-sensitive-hashes-discarded',reason:'Firestore map key order is not canonical; original digest is not an integrity comparison.',shapeAndRevisionIntact:true});
   ref.hashes=snapshot.hashes;ref.hashVersion=2;saved[uid]=ref;localStorage.setItem(storageKey,JSON.stringify(saved));
   record({check:'canonical-baseline-established',reference:ref});snapshot=await fingerprint(ref);
  }
  record({check:'own-fixtures-unchanged',reference:ref,hashes:snapshot.hashes,shapeAndRevisionIntact:snapshot.intact,pass:snapshot.intact&&snapshot.hashes.funnel===ref.hashes.funnel&&snapshot.hashes.lead===ref.hashes.lead});
 }
 for(const [id,action] of [['prepare',prepare],['run',run],['verify',verify]])document.getElementById(id).onclick=async()=>{buttons.forEach(b=>b.disabled=true);try{await action();}catch(error){record({error:error.message});}finally{buttons.forEach(b=>b.disabled=false);}};
 buttons.forEach(b=>b.disabled=false);show();
}
main().catch(error=>{identity.textContent=error.message;});
