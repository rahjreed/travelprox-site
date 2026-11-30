import {request,ready} from './client.js';
const $=id=>document.getElementById(id),account=await ready;let rows=[],next='';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const statuses=['New','Contacted','Interested','Follow-up','Converted','Not interested'];
document.querySelectorAll('.notice').forEach(n=>{if(/Fictional contacts/.test(n.textContent))n.textContent='Private leads and quiz responses are saved to your workspace.';});
$('reset').hidden=true;$('export').textContent='Export consented leads CSV';
for(const value of statuses)$('filter').append(el('option',value));
function render(){
  $('stats').replaceChildren(...[['Loaded leads',rows.length],['With marketing consent',rows.filter(row=>row.marketingConsent).length],['New',rows.filter(row=>!row.status||row.status==='New').length]].map(([label,count])=>{const box=el('div');box.append(el('strong',count),el('span',label));return box;}));
  const search=$('search').value.toLowerCase();$('leads').replaceChildren();
  const filtered=rows.filter(row=>(!$('type').value||row.type===$('type').value)&&(!$('filter').value||(row.status||'New')===$('filter').value)&&[row.name,row.email,row.quiz,row.result].join(' ').toLowerCase().includes(search));
  for(const row of filtered){const card=el('details');card.className='leadCard';const summary=el('summary');summary.append(el('strong',row.name),el('span',(row.type||'Contact')+' · '+(row.status||'New')));card.append(summary);const detail=el('div');detail.className='leadDetails';detail.append(el('p',row.email),el('p',(row.quiz||'Direct lead')+' · '+(row.result||'')),el('p','Source: '+(row.source||'direct')),el('p','Marketing email consent: '+(row.marketingConsent?'Yes':'No')));
    for(const [question,answer]of row.responses||[]){const p=el('p');p.append(el('strong',question),el('br'),document.createTextNode(answer));detail.append(p);}
    const status=el('select');status.ariaLabel='Lead status';statuses.forEach(value=>status.append(el('option',value)));status.value=row.status||'New';const notes=el('textarea');notes.ariaLabel='Private notes';notes.maxLength=2000;notes.value=row.notes||'';const follow=el('input');follow.type='date';follow.ariaLabel='Follow-up date';follow.value=row.follow||'';const save=el('button','Save follow-up');
    save.onclick=async()=>{save.disabled=true;try{const result=await request('/api/member',{action:'lead',id:row.id,status:status.value,notes:notes.value,follow:follow.value,revision:row.revision||0});Object.assign(row,result.lead);$('message').textContent='Follow-up saved.';}catch(error){$('message').textContent=error.message;}finally{save.disabled=false;}};
    detail.append(el('p','Status'),status,el('p','Private notes'),notes,el('p','Follow-up date'),follow,save);card.append(detail);$('leads').append(card);
  }
  if(!filtered.length)$('leads').append(el('p','No matching leads. Publish a quiz to start collecting voluntary responses.'));
}
async function load(){const data=await request('/api/member?action=leads'+(next?'&after='+encodeURIComponent(next):''));rows.push(...data.leads);next=data.next;render();more.hidden=!next;}
const more=el('button','Load more leads');$('leads').after(more);more.onclick=()=>load().catch(error=>$('message').textContent=error.message);
for(const id of['search','type','filter'])$(id).oninput=render;
$('export').onclick=()=>{const keys=['name','email','quiz','result','source','marketingConsent','consentAt','createdAt'],cell=value=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"';const data=[keys.join(','),...rows.filter(row=>row.contactConsent||row.consent?.includes('Email')).map(row=>keys.map(key=>cell(row[key])).join(','))].join('\r\n');const url=URL.createObjectURL(new Blob([data],{type:'text/csv'})),link=el('a');link.href=url;link.download='travelprox-consented-leads.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
await load();
const kit=window.tpxMemberStorage.getItem('tpx-kit-preferences-demo-v1');if(kit){const data=JSON.parse(kit);$('kitScope').value=data.scope;$('kitTags').checked=data.tags;}
$('kitQuizzes').replaceChildren();for(const quiz of JSON.parse(window.tpxMemberStorage.getItem('tpx-quiz-drafts-v1')||'[]')){const option=el('option',quiz.title);option.value=quiz.id;$('kitQuizzes').append(option);}
$('kitSave').onclick=async()=>{try{const scope=$('kitScope').value;await window.tpxMemberStorage.setItem('tpx-kit-preferences-demo-v1',JSON.stringify({scope,quizIds:scope==='selected'?[...$('kitQuizzes').selectedOptions].map(o=>o.value):[],tags:$('kitTags').checked}));$('kitStatus').textContent='Preferences saved securely. No contacts have been sent to Kit.';}catch(error){$('kitStatus').textContent=error.message;}};
$('kitStatus').textContent='Kit is optional and separately priced. Account authorization is disabled until the Travel Pro X OAuth app is approved and configured. No contacts are transferred.';
const connection=await request('/api/kit');
const connectButton=document.querySelector('#kitSettings button[disabled]');
if(connectButton){connectButton.disabled=!connection.configured;connectButton.textContent=connection.connected?'Disconnect Kit':connection.configured?'Connect your Kit account':'Kit authorization awaits app configuration';connectButton.onclick=async()=>{try{const result=await request('/api/kit',{action:connection.connected?'disconnect':'connect'});if(result.url){const url=new URL(result.url);if(url.origin!=='https://api.kit.com')throw Error('Invalid authorization destination.');location.assign(result.url);}else location.reload();}catch(error){$('kitStatus').textContent=error.message;}};}
if(connection.connected)$('kitStatus').textContent='Kit account connected securely. Synchronization remains disabled; no contacts have been transferred.';
