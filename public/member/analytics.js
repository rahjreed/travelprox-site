import {request} from './client.js';
const data=await request('/api/member?action=analytics'),section=document.createElement('section');section.className='panel';
const heading=document.createElement('h2');heading.textContent='Marketing activity';section.append(heading);
for(const [label,value]of[['Recorded page views',data.views],['Quiz submissions',data.submissions],['Consented leads',data.leads]]){const p=document.createElement('p');p.textContent=label+': '+value;section.append(p);}
for(const source of Object.values(data.sources)){const p=document.createElement('p');p.textContent=source.name+' · '+source.views+' views · '+source.submissions+' submissions · '+source.leads+' leads';section.append(p);}
const note=document.createElement('p');note.className='notice';note.textContent='These are recorded events, not unique visitors or revenue. Bots, blocking and repeated visits can affect counts.';section.append(note);
const main=document.querySelector('main');main.replaceChildren(main.querySelector('header'),section);
const heading2=document.createElement('h2');heading2.textContent='Quiz response reporting';section.append(heading2);let cursor='';
const more=document.createElement('button');more.textContent='Load more responses';
async function loadResponses(){const page=await request('/api/member?action=responses'+(cursor?'&after='+encodeURIComponent(cursor):''));for(const row of page.responses){const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent=(row.quiz||'Quiz')+' · '+row.result.title+' · '+new Date(row.createdAt).toLocaleString();detail.append(summary);for(const [question,answer]of row.answers){const p=document.createElement('p');p.textContent=question+' — '+answer;detail.append(p);}section.insertBefore(detail,more);}cursor=page.next;more.hidden=!cursor;}
more.onclick=()=>loadResponses().catch(error=>{note.textContent=error.message;});section.append(more);await loadResponses();
