import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const auth=getAuth(initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
let section='users',after='',next=null,busy=false,generation=0,draft=null,loadedGrant=null,memberQuery='';
const labels={users:'Members & accounts',organizations:'Organizations',posts:'Corporate Blog',audit:'Audit log'};
const messages={'recent-sign-in-required':'For this sensitive change, sign out and sign in again, then retry within 15 minutes.','super-admin-required':'Your account does not have Super Admin access. Organization ownership does not grant this role.','post-conflict':'This article changed in another session. Reopen it before saving.','grant-conflict':'This membership changed. Load it again before making changes.','billing-managed-membership':'This membership is controlled by its subscription or organization billing workflow.','invalid-post':'Check the required article fields and URL slug.','invalid-grant':'Check the grant reason, plan and future expiry (up to one year).','workspace-not-found':'No individual workspace was found with that ID.'};
function status(text,error=false){$('adminStatus').textContent=text;$('adminStatus').dataset.error=String(error);}
async function api(query='',data) {
  if(!auth.currentUser)throw new Error('Sign in to continue.');
  const token=await auth.currentUser.getIdToken();
  const response=await fetch('/api/admin'+query,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});
  const result=await response.json();
  if(!response.ok){if(result.error==='super-admin-required'){$('adminApp').hidden=true;$('gateMessage').textContent=messages[result.error];$('accessGate').hidden=false;}throw new Error(messages[result.error]||'The request could not complete: '+result.error);}
  return result;
}
async function run(action) {
  if(busy)return;busy=true;
  const controls=[...document.querySelectorAll('#adminApp button')].map(button=>({button,disabled:button.disabled})); controls.forEach(({button})=>button.disabled=true);
  try{await action();}catch(error){status(error.message,true);}finally{controls.forEach(({button,disabled})=>button.disabled=disabled);busy=false;updatePostControls();}
}
function updatePostControls(){
  $('publishPost').disabled=!draft||busy||$('postForm').dataset.dirty==='true';
  $('unpublishPost').disabled=!draft?.isPublic||busy||$('postForm').dataset.dirty==='true';
}
function setDraft(post) {
  draft=post;
  for(const [id,key] of [['postSlug','slug'],['postTitle','title'],['postExcerpt','excerpt'],['postBody','body'],['postAuthor','author'],['postCategory','category']])$(id).value=post?.[key]||({author:'Travel Pro X',category:'Company news'}[key]||'');
  $('postSlug').disabled=!!post;$('postForm').dataset.dirty='false';$('draftPreview').hidden=true;
  $('postState').textContent=post?'Revision '+post.revision+' · '+(post.isPublic?'Public version available; edits require publishing.':'Private draft.'):'New private draft';
  $('postEditor').hidden=false;updatePostControls();
}
function table(entries) {
  const columns=section==='users'?['Name','Email','Workspace','Membership']:section==='organizations'?['Organization','Seats','Subscription','ID']:section==='posts'?['Article','Category','Visibility','Action']:['Time','Action','Target','Actor / Details'];
  const head=node('tr');columns.forEach(title=>{const th=node('th',title);th.scope='col';head.append(th);});$('tableHead').replaceChildren(head);$('tableBody').replaceChildren();
  if(!entries.length){const row=node('tr'),cell=node('td',section==='users'&&memberQuery?'No matching accounts in this search batch.':'No records in this section.');cell.colSpan=4;row.append(cell);$('tableBody').append(row);return;}
  for(const entry of entries) {
    const row=node('tr');let values;
    if(section==='users')values=[entry.name||'(Name not set)',entry.email||'(Email unavailable)',entry.personalWorkspaceId||'Not provisioned'];
    if(section==='organizations')values=[entry.name,(entry.assignedSeats||0)+' assigned / '+(entry.subscription?.seatCapacity||0)+' funded',entry.subscription?.status||'pending',entry.id];
    if(section==='posts')values=[entry.title,entry.category,entry.isPublic?(entry.status==='draft'?'Public + unpublished edits':'Published'):'Private draft'];
    if(section==='audit')values=[new Date(entry.createdAt).toLocaleString(),entry.action,entry.target,entry.actorUid+' · '+JSON.stringify(entry.details)];
    for(const value of values)row.append(node('td',value||'—'));
    if(section==='users'||section==='posts'){
      const cell=node('td'),button=node('button',section==='users'?'View membership':'Edit');button.className='secondary';if(section==='users'&&!entry.personalWorkspaceId)button.disabled=true;
      button.onclick=()=>run(async()=>{if(section==='users'){await showSection('grants');$('workspaceId').value=entry.personalWorkspaceId;await lookupGrant();}else{const data=await api('?action=draft&slug='+encodeURIComponent(entry.slug));setDraft(data.post);status('Article loaded.');}});
      cell.append(button);row.append(cell);
    }
    $('tableBody').append(row);
  }
}
async function loadDirectory(){
  const getPage=cursor=>api('?action=directory&section='+section+(cursor?'&after='+encodeURIComponent(cursor):''));
  const searching=section==='users'&&!!memberQuery;
  let entries=[],scanned=0,cursor=after,remaining=null;
  // Explicit searches scan at most four existing 25-record authorized pages per batch.
  // No new API, unbounded fetch, background indexing or cross-role access.
  for(let i=0;i<(searching?4:1);i++){
    const page=await getPage(cursor);scanned+=page.entries.length;
    entries.push(...(searching?page.entries.filter(e=>[e.name,e.email,e.uid,e.personalWorkspaceId].some(v=>String(v||'').toLowerCase().includes(memberQuery))):page.entries));
    remaining=page.next;if(!remaining)break;cursor=remaining;
  }
  table(entries);next=remaining;$('nextPage').hidden=!next;$('firstPage').hidden=!after;
  $('nextPage').textContent=searching?'Search next 100 accounts':'Next page';$('firstPage').textContent=searching?'Restart search':'First page';
  $('directoryNotice').textContent=section==='audit'?'Append-only audit records. Pages follow record ID order.':section==='users'?(searching?entries.length+' matches in '+scanned+' accounts checked in this batch. '+(next?'More accounts remain. Use Search next 100 accounts.':'End of directory.'):'Provisioned accounts, including pending memberships. Search by name, email, account ID or workspace ID. '+entries.length+' records on this page.'):'Records are paginated by ID.';
  status('');
}
async function showSection(value,query=''){
  section=value;after='';next=null;memberQuery=value==='users'?String(query).trim().toLowerCase():'';$('memberSearch').hidden=value!=='users';$('memberQuery').value=query;$('postEditor').hidden=true;$('directory').hidden=value==='grants';$('grantPanel').hidden=value!=='grants';
  document.querySelectorAll('[data-section]').forEach(button=>{if(button.dataset.section===value)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
  const command=['corporate-leads','overview','offers','invitations','ntts','private-jet','editorial','operations'].includes(value);$('ownerTools').hidden=!command;
  if(command){$('directory').hidden=true;$('grantPanel').hidden=true;const {renderCommand}=await import('./command.js');await renderCommand($('ownerTools'),value,{api,run,status,openMembers:query=>showSection('users',query)});return;}
  if(value==='grants'){status('Load a workspace membership to review it.');return;}
  $('directoryTitle').textContent=labels[value];$('newPost').hidden=value!=='posts';await loadDirectory();
}
onAuthStateChanged(auth,async user=>{
  const current=++generation;$('adminApp').hidden=true;$('accessGate').hidden=true;$('logout').hidden=!user;draft=null;loadedGrant=null;
  if(!user){$('adminIdentity').textContent='Sign in to manage the platform.';$('gateMessage').textContent='Sign in with an authorized Super Admin account.';$('accessGate').hidden=false;status('');return;}
  try{const session=await api();if(current!==generation)return;$('adminIdentity').textContent='Welcome, '+session.name+'.';$('adminApp').hidden=false;await showSection('overview');}
  catch(error){if(current!==generation)return;$('adminIdentity').textContent='Administrator access is restricted.';$('gateMessage').textContent=error.message;$('accessGate').hidden=false;status('');}
});
$('sections').addEventListener('click',event=>{const button=event.target.closest('[data-section]');if(button)run(()=>showSection(button.dataset.section));});
$('logout').onclick=()=>{generation++;signOut(auth);};
$('memberSearch').onsubmit=event=>{event.preventDefault();run(async()=>{memberQuery=$('memberQuery').value.trim().toLowerCase();after='';await loadDirectory();});};
$('clearMemberSearch').onclick=()=>run(async()=>{$('memberQuery').value='';memberQuery='';after='';await loadDirectory();});
$('refreshList').onclick=()=>run(loadDirectory);
$('nextPage').onclick=()=>run(async()=>{after=next;await loadDirectory();});
$('firstPage').onclick=()=>run(async()=>{after='';await loadDirectory();});
$('newPost').onclick=()=>setDraft(null);
$('postForm').addEventListener('input',()=>{$('postForm').dataset.dirty='true';updatePostControls();});
$('postForm').onsubmit=event=>{event.preventDefault();run(async()=>{const data=await api('',{action:'save-post',slug:$('postSlug').value,title:$('postTitle').value,excerpt:$('postExcerpt').value,body:$('postBody').value,author:$('postAuthor').value,category:$('postCategory').value,revision:draft?.revision||0});setDraft(data.post);status('Draft saved. The public version has not changed.');});};
async function publish(publish){
  if(!draft)return;
  if(!confirm(publish?'Publish this saved article on the corporate blog?':'Remove this article from the public blog? The draft will be kept.'))return;
  await run(async()=>{const data=await api('',{action:'publish-post',slug:draft.slug,revision:draft.revision,publish});setDraft(data.post);await loadDirectory();status(publish?'Article published.':'Article unpublished; draft retained.');});
}
$('publishPost').onclick=()=>publish(true);$('unpublishPost').onclick=()=>publish(false);
$('closeEditor').onclick=()=>{if($('postForm').dataset.dirty==='true'&&!confirm('Discard unsaved article changes?'))return;$('postEditor').hidden=true;draft=null;};
$('previewPost').onclick=()=>{const preview=$('draftPreview');preview.replaceChildren(node('p','Private draft preview'),node('h1',$('postTitle').value),node('p',$('postExcerpt').value));for(const paragraph of $('postBody').value.split(/\n\s*\n/))preview.append(paragraph.startsWith('## ')?node('h2',paragraph.slice(3)):node('p',paragraph));preview.hidden=false;};
async function lookupGrant(){
  loadedGrant=null;$('grantForm').hidden=true;$('currentGrant').hidden=true;
  loadedGrant=await api('?action=grant&workspaceId='+encodeURIComponent($('workspaceId').value.trim()));$('currentGrant').textContent=JSON.stringify(loadedGrant.grant,null,2);$('currentGrant').hidden=false;
  $('grantForm').hidden=['subscription','organization'].includes(loadedGrant.grant.source);$('grantReason').value='';
  if($('grantForm').hidden)status('This membership is managed by billing; manual replacement is blocked.');else status('Membership loaded. Changes require an audit reason.');
}
$('grantLookup').onsubmit=event=>{event.preventDefault();run(lookupGrant);};
async function changeGrant(operation){
  if(!loadedGrant||loadedGrant.workspaceId!==$('workspaceId').value.trim()||!$('grantReason').reportValidity())return;
  const lifetime=$('grantLifetime').checked&&$('grantSource').value==='complimentary';
  if(operation==='grant'&&!lifetime&&!$('grantExpiry').reportValidity())return;
  if(!confirm(operation==='grant'?(lifetime?'Grant this complimentary membership for life, with no expiry?':'Grant this membership until the specified expiry?'):'Revoke this manual membership grant?'))return;
  await run(async()=>{const input={action:'membership',workspaceId:loadedGrant.workspaceId,expectedRevision:loadedGrant.grant.revision,operation,reason:$('grantReason').value};if(operation==='grant')Object.assign(input,{plan:$('grantPlan').value,source:$('grantSource').value,lifetime,validUntil:lifetime?null:new Date($('grantExpiry').value).toISOString()});await api('',input);await lookupGrant();status('Membership change saved and audited.');});
}
$('grantLifetime').onchange=$('grantSource').onchange=()=>{const eligible=$('grantSource').value==='complimentary';if(!eligible)$('grantLifetime').checked=false;$('grantLifetime').disabled=!eligible;$('grantExpiry').disabled=$('grantLifetime').checked;$('grantExpiry').required=!$('grantLifetime').checked;};
$('grantForm').onsubmit=event=>{event.preventDefault();changeGrant('grant');};$('revokeGrant').onclick=()=>changeGrant('revoke');

$('grantDuration').onchange=()=>{const value=$('grantDuration').value;if(!value)return;const indefinite=value==='indefinite';$('grantSource').value='complimentary';$('grantLifetime').checked=indefinite;$('grantExpiry').required=!indefinite;$('grantExpiry').disabled=indefinite;if(!indefinite){const until=new Date(Date.now()+Number(value)*86400000);$('grantExpiry').value=new Date(until.getTime()-until.getTimezoneOffset()*60000).toISOString().slice(0,16);}};
