const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;parent?.append(n);return n;};
const statuses=['New','Contacted','Interested','Follow-up','Converted','Not interested'];
const btn=(text,parent,action)=>{const b=el('button',text,parent);b.type='button';b.className='secondary';b.onclick=action;return b;};
const date=value=>value?new Date(value).toLocaleString():'—';

export async function renderCorporateLeads(main,{api,run,status}){
 main.replaceChildren();main.className='owner-command';
 const panel=el('section',undefined,main);panel.className='panel';
 el('h2','Corporate Lead Studio',panel);
 el('p','Prospects from the Travel Pro X corporate Flight Plan Quiz. These leads are separate from NTTS and subscriber workspaces. Follow up only with leads who have explicitly authorized email contact. No automatic emails are sent.',panel);
 const form=el('form',undefined,panel);form.className='owner-search';
 const label=el('label','Search corporate prospects',form);label.htmlFor='corporateLeadSearch';
 const controls=el('div',undefined,form);controls.className='owner-search-controls';
 const search=el('input',undefined,controls);search.id='corporateLeadSearch';search.type='search';search.maxLength=150;search.placeholder='Name, email, plan or status';
 const submit=el('button','Search',controls);submit.type='submit';
 const notice=el('p','Loading leads…',panel);notice.className='meta';notice.role='status';
 const wrap=el('div',undefined,panel);wrap.className='tablewrap';
 const table=el('table',undefined,wrap);const tr=el('tr',undefined,el('thead',undefined,table));
 for(const title of ['Name','Email','Recommended plan','Contact permission','Status','Received','Action']){const th=el('th',title,tr);th.scope='col';}
 const tbody=el('tbody',undefined,table);
 const actions=el('div',undefined,panel);actions.className='actions';
 const detail=el('section',undefined,main);detail.className='panel';detail.hidden=true;
 let cursor='',next=null,query='';
 const first=btn('First page',actions,()=>run(async()=>{cursor='';await load();}));
 const more=btn('Next page',actions,()=>run(async()=>{if(next){cursor=next;await load();}}));
 btn('Refresh',actions,()=>run(load));
 btn('Clear search',controls,()=>run(async()=>{search.value='';query='';cursor='';await load();}));
 form.onsubmit=e=>{e.preventDefault();run(async()=>{query=search.value.trim().toLowerCase();cursor='';await load();});};
 async function show(lead){
  detail.replaceChildren();detail.hidden=false;
  el('h2',lead.name,detail);el('p',lead.email,detail);
  el('p','Recommended: '+lead.planName+(lead.privateJet?' · Private Jet candidate':''),detail);
  el('p','Received: '+date(lead.createdAt),detail);
  el('p',lead.contactConsent?'Email follow-up authorized '+date(lead.consentAt):'No email follow-up permission. Do not contact this prospect.',detail);
  const answers=el('details',undefined,detail);el('summary','View quiz answers',answers);
  for(const answer of lead.answers||[]){el('h4',answer.question,answers);el('p',answer.answer,answers);}
  const f=el('form',undefined,detail);const sl=el('label','Lead status',f),select=el('select',undefined,sl);
  for(const value of statuses){const o=el('option',value,select);o.value=value;o.disabled=!lead.contactConsent&&['Contacted','Follow-up'].includes(value);}
  select.value=lead.status;const nl=el('label','Internal notes',f),notes=el('textarea',undefined,nl);notes.maxLength=2000;notes.value=lead.notes||'';
  el('button','Save lead',f).type='submit';btn('Close',f,()=>{detail.hidden=true;});
  f.onsubmit=e=>{e.preventDefault();run(async()=>{await api('?action=corporate-leads',{id:lead.id,status:select.value,notes:notes.value,revision:lead.revision});detail.hidden=true;await load();status('Corporate lead updated.');});};
  detail.scrollIntoView({behavior:'smooth',block:'start'});
 }
 async function load(){
  detail.hidden=true;notice.textContent='Loading leads…';
  let rows=[],scanned=0,page=cursor,remaining=null;
  for(let i=0;i<(query?2:1);i++){
   const result=await api('?action=corporate-leads'+(page?'&after='+encodeURIComponent(page):''));
   scanned+=result.leads.length;rows.push(...result.leads.filter(l=>!query||[l.name,l.email,l.planName,l.status,l.privateJet?'Private Jet':''].some(v=>String(v||'').toLowerCase().includes(query))));
   remaining=result.next;if(!remaining)break;page=remaining;
  }
  next=remaining;tbody.replaceChildren();
  rows.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  for(const lead of rows){
   const row=el('tr',undefined,tbody);
   for(const value of [lead.name,lead.email,lead.planName+(lead.privateJet?' · Private Jet':''),lead.contactConsent?'Authorized':'Not authorized',lead.status,date(lead.createdAt)])el('td',value,row);
   btn('Manage',el('td',undefined,row),()=>show(lead));
  }
  if(!rows.length){const td=el('td',query?'No matches in this batch.':'No corporate leads on this page yet.',el('tr',undefined,tbody));td.colSpan=7;}
  first.hidden=!cursor;more.hidden=!next;more.textContent=query?'Search next batch':'Next page';
  notice.textContent=(query?rows.length+' matches among '+scanned+' records checked':rows.length+' leads on this page')+'. '+(next?'More records available.':'End of directory.');
 }
 await load();
}
