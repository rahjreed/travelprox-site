import {request} from './client.js';
import {leadCsv} from './lead-export.js';
import {mountKit} from './kit.js';

export async function mountLeads(main,signal){
  const $=id=>main.querySelector('#'+id);let rows=[],next='',generation=0;
  const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const funnelFilter=el('select');funnelFilter.ariaLabel='Filter leads by funnel';const all=el('option','All lead sources');all.value='';funnelFilter.append(all);$('search').before(funnelFilter);
  const loadFunnelOptions=request('/api/member?action=funnels').then(({items})=>{
    for(const funnel of items){
      const option=el('option',funnel.name);
      option.value=funnel.id;
      funnelFilter.append(option);
    }
  });
  const statuses=['New','Contacted','Interested','Follow-up','Converted','Not interested'];
  main.querySelectorAll('.notice').forEach(n=>{if(/Fictional contacts/.test(n.textContent))n.textContent='Private leads and quiz responses are saved to your workspace.';});
  $('reset').hidden=true;$('export').textContent='Export consented leads CSV';
  for(const value of statuses)$('filter').append(el('option',value));
  function render(){
    $('stats').replaceChildren(...[['Loaded leads',rows.length],['With marketing consent',rows.filter(row=>row.marketingConsent).length],['New',rows.filter(row=>!row.status||row.status==='New').length]].map(([label,count])=>{const box=el('div');box.append(el('strong',count),el('span',label));return box;}));
    const search=$('search').value.toLowerCase();$('leads').replaceChildren();
    const filtered=rows.filter(row=>(!$('type').value||row.type===$('type').value)&&(!$('filter').value||(row.status||'New')===$('filter').value)&&[row.name,row.email,row.quiz,row.result].join(' ').toLowerCase().includes(search));
    for(const row of filtered){const card=el('details');card.className='leadCard';const summary=el('summary');const email=el('span',row.email),pill=el('span',row.status||'New');email.className='dx2-lead-email';pill.className='dx2-status-pill';summary.append(el('strong',row.name),email,pill);card.append(summary);const detail=el('div');detail.className='leadDetails';const context=el('section');context.className='dx2-contact-context';detail.append(context);context.append(el('p',row.email),el('p',(row.quiz||'Direct lead')+' · '+(row.result||'')),el('p',row.sourceType==='subscriber-journal'?'Blog inquiry':'Funnel: '+(row.entryPath||'Legacy / standalone quiz')),el('p','Source: '+(row.source||'direct')),el('p','Marketing email consent: '+(row.marketingConsent?'Yes':'No')));
      for(const [question,answer]of row.responses||[]){const p=el('p');p.append(el('strong',question),el('br'),document.createTextNode(answer));context.append(p);}
      const status=el('select');status.ariaLabel='Lead status';statuses.forEach(value=>status.append(el('option',value)));status.value=row.status||'New';const notes=el('textarea');notes.ariaLabel='Private notes';notes.maxLength=2000;notes.value=row.notes||'';const follow=el('input');follow.type='date';follow.ariaLabel='Follow-up date';follow.value=row.follow||'';const save=el('button','Save follow-up');
      save.onclick=async()=>{save.disabled=true;try{const result=await request('/api/member',{action:'lead',id:row.id,status:status.value,notes:notes.value,follow:follow.value,revision:row.revision||0});Object.assign(row,result.lead);pill.textContent=row.status||'New';$('message').textContent='Follow-up saved.';}catch(error){$('message').textContent=error.message;}finally{save.disabled=false;}};
      const followup=el('section');followup.className='dx2-followup';followup.append(el('h3','Follow-up'),el('p','Status'),status,el('p','Private notes'),notes,el('p','Follow-up date'),follow,save);detail.append(followup);card.append(detail);$('leads').append(card);
    }
    if(!filtered.length)$('leads').append(el('p','No matching leads. Publish a quiz to start collecting voluntary responses.'));
  }
  const more=el('button','Load more leads');
  $('leads').after(more);
  async function load({reset=false}={}){
   if(more.disabled&&!reset)return;
   if(reset){
    generation++;
    rows=[];
    next='';
    render();
   }
   const current=generation,funnelId=funnelFilter.value;
   more.disabled=true;
   $('export').disabled=!rows.length;
   $('message').textContent='Loading leads…';
   try{
    const query=new URLSearchParams({action:'leads'});
    if(funnelId)query.set('funnelId',funnelId);
    if(next)query.set('after',next);
    const data=await request('/api/member?'+query);
    if(current!==generation)return;
    rows.push(...data.leads);
    next=data.next;
    render();
    $('message').textContent='';
   }catch(error){
    if(current===generation)$('message').textContent=error.message;
   }finally{
    if(current===generation){
     more.hidden=!next;
     more.disabled=false;
     $('export').disabled=!rows.length;
    }
   }
  }
  more.onclick=()=>load();
  for(const id of['search','type','filter'])$(id).oninput=render;
  $('export').onclick=()=>{const data=leadCsv(rows);const url=URL.createObjectURL(new Blob([data],{type:'text/csv'})),link=el('a');link.href=url;link.download='travelprox-consented-leads.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  funnelFilter.onchange=()=>load({reset:true});
  await Promise.all([load(),loadFunnelOptions]);
  main.querySelectorAll('p').forEach(p=>{if(p.textContent.includes('No provider is connected here.'))p.textContent='Optional email marketing connections are managed below. CSV export preserves each lead’s separate marketing consent.';});
  await mountKit({container:main,signal});
}
