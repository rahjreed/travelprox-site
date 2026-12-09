export async function mountManagedDomainAdmin(auth){
 const section=document.createElement('section');section.className='panel';section.hidden=true;document.querySelector('main').append(section);
 const el=(tag,text,parent=section)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;};
 const request=async(input,query='',action='managed-domains')=>{const r=await fetch('/api/admin?action='+action+query,{...(input?{method:'POST',body:JSON.stringify(input)}:{}),headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken(),'Content-Type':'application/json'}});const value=await r.json();if(!r.ok)throw Error(value.error||'Unable to manage domains');return value;};
 let cursor='',control;
 const button=(text,parent,fn)=>{const b=el('button',text,parent);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){feedback.textContent=e.message;}finally{b.disabled=false;}};return b;};
 el('h2','Managed activation controls');el('p','Preview only. Activation is limited to an exact-host allowlist and an expiring window. Pausing stops new activation writes; existing secure addresses keep their normal authorization checks.');
 const feedback=el('p','');feedback.role='status';const actions=el('div','');
 button('Refresh domains',actions,async()=>{cursor='';await load();});
 button('Pause activation immediately',actions,()=>setPause(true));button('Resume approved activation scope',actions,()=>setPause(false));
 const list=el('div',''),history=el('pre','');history.style.whiteSpace='pre-wrap';history.style.overflowWrap='anywhere';
 const fixture=el('section','');el('h3','Approved CD4 disposable validation',fixture);el('p','Only tpx-cd4-audit.travelprox.com. New marked workspaces; completed audit fixtures remain closed. Disconnect before removing the exact provider attachment, then clean the fixtures.',fixture);const output=el('pre','',fixture);output.style.whiteSpace='pre-wrap';output.style.overflowWrap='anywhere';
 for(const [operation,title]of [['business','Resume unfinished CD4 fixture'],['prepare','Prepare CD4 disposable workspace'],['seed-core','Seed CD4 root and Greece'],['seed-destinations','Seed CD4 Africa and China'],['inspect','Inspect CD4 address'],['evidence','Read CD4 evidence'],['revalidate','Revalidate CD4 provider'],['disconnect','Disconnect CD4 address'],['cleanup','Clean CD4 fixtures']])button(title,fixture,async()=>{output.textContent='Running '+operation+'…';try{output.textContent=JSON.stringify(await request({operation},'','managed-domain-audit'),null,2);}catch(e){output.textContent=e.message;}});
 async function setPause(paused){await request({operation:paused?'pause':'resume',revision:control.controlRevision});cursor='';await load();}
 async function load(){control=await request(null,cursor?'&after='+encodeURIComponent(cursor):'');section.hidden=false;feedback.textContent=(control.paused?'Automation paused. ':'Bounded activation enabled. ')+(control.scope?'Approved hosts: '+control.scope.hosts.join(', '):'No open Preview activation window.');list.replaceChildren();
  for(const d of control.domains){const card=el('article','',list);card.className='panel';el('h3',d.hostname,card);el('p','Subscriber: '+d.ownerUid+' · Workspace: '+d.workspaceId,card);el('p','State: '+d.status+(d.failure?' · Failure: '+d.failure:''),card);el('pre',JSON.stringify({provider:d.provider,integration:d.integration,retryAt:d.retryAt},null,2),card).style.whiteSpace='pre-wrap';
   button('Retry activation safely',card,async()=>{await request({operation:'retry',hostname:d.hostname,revision:d.revision});await load();});
   button('Disconnect address',card,async()=>{if(!confirm('Immediately stop serving '+d.hostname+'? Content and leads will remain. Provider attachment is retained for controlled cleanup.'))return;await request({operation:'disconnect',hostname:d.hostname,revision:d.revision});await load();});
   let historyCursor='';
   const showHistory=async after=>{
    const result=await request(null,'&hostname='+encodeURIComponent(d.hostname)+(after?'&after='+encodeURIComponent(after):''));
    history.textContent=JSON.stringify(result.events,null,2);
    historyCursor=result.next||'';
    nextHistory.hidden=!historyCursor;
   };
   button('Read activation audit history',card,()=>showHistory(''));
   const nextHistory=button('Next audit page',card,()=>showHistory(historyCursor));
   nextHistory.hidden=true;
  }
  if(control.next)button('Next domain page',list,async()=>{cursor=control.next;await load();});
 }
 try{await load();}catch{section.remove();}
}
