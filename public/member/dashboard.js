import {ready,request,logout} from './client.js';
document.documentElement.style.visibility='hidden';
const label=plan=>({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class'})[plan];
try {
  const account=await ready;window.tpxAccount=account;
  const state=await request();
  const cache={'tpx-dashboard-demo-v2':{plan:account.entitlements.plan,missions:state.progress.data.missions||[false,false,false]},'tpx-brand-demo-v1':state.website.data,'tpx-quiz-drafts-v1':state.quizzes.data,'tpx-kit-preferences-demo-v1':state.kit.data};
  const resources={'tpx-brand-demo-v1':'website','tpx-quiz-drafts-v1':'quizzes','tpx-kit-preferences-demo-v1':'kit','tpx-dashboard-demo-v2':'progress'};
  window.tpxMemberStorage={getItem:key=>cache[key]===undefined?null:JSON.stringify(cache[key]),setItem:async(key,value)=>{const resource=resources[key];if(!resource)throw Error('Unsupported member state.');const data=JSON.parse(value);if(resource==='progress')delete data.plan;const saved=await request('/api/member',{action:'save',resource,data,revision:state[resource].revision});state[resource]=saved;cache[key]=JSON.parse(value);return saved;}};
  document.querySelectorAll('[data-plan]').forEach(el=>el.textContent=label(account.entitlements.plan)+' · '+(account.entitlements.lifetime?'Lifetime complimentary':'Active'));
  document.querySelectorAll('[data-plan-heading]').forEach(el=>el.textContent=label(account.entitlements.plan)+' · Business Tools');
  document.querySelectorAll('.notice').forEach(el=>{if(/Design preview|Sample account|No live subscriber/.test(el.textContent))el.textContent='Your private Travel Pro X workspace';});
  const header=document.querySelector('main>header');
  if(header&&account.superAdmin){const link=document.createElement('a');link.href='/super-admin/';link.className='textlink';link.textContent='Super Admin';header.append(link);}
  const path=location.pathname;
  if(path.includes('/studio/prompts/'))window.tpxRenderPromptQuizPlan?.(account.entitlements);
  if(/\/business\//.test(path)&&account.entitlements.funnels===0){document.querySelector('main').replaceChildren(Object.assign(document.createElement('p'),{textContent:'This tool requires Economy or above. Your Launch creator tools remain available.'}));}
  else if(path.includes('/business/website/preview/'))await import('/dashboard/business/website/preview/preview.js');
  else if(path.includes('/business/website/'))await import('/dashboard/business/website/brand.js');
  else if(path.includes('/business/funnels/'))await import('/dashboard/business/funnels/builder.js');
  else if(path.includes('/business/leads/'))await import('./leads.js');
  else if(path.includes('/business/analytics/'))await import('./analytics.js');
  else if(path.includes('/account/'))await import('./profile.js');
  else if(path.includes('/business/links/'))await import('./links.js');
  else if(path.includes('/business/organization/'))await import('./organization.js');
  const main=document.querySelector('main');
  if(main&&account.entitlements.funnels>0){
    const links=document.createElement('p');links.className='notice';for(const [text,url]of[['Smart Marketing Links','links'],['Private Jet organization','organization']]){const a=document.createElement('a');a.href='/dashboard/business/'+url+'/';a.className='textlink';a.textContent=text;links.append(a,document.createTextNode(' · '));}main.append(links);
    if(path.includes('/business/website/')&&!path.includes('/preview/')){
      const panel=document.createElement('section');panel.className='panel';const publish=document.createElement('button');publish.textContent='Publish saved website';const unpublish=document.createElement('button');unpublish.textContent='Unpublish website';const status=document.createElement('p');status.role='status';
      for(const [button,on]of[[publish,true],[unpublish,false]])button.onclick=async()=>{if(!confirm(on?'Publish your saved website configuration?':'Unpublish this website?'))return;try{const result=await request('/api/member',{action:'publish',type:'site',publish:on});status.replaceChildren();if(result.url){const link=document.createElement('a');link.href=result.url;link.className='textlink';link.textContent=location.origin+result.url;status.append(link);}else status.textContent='Website unpublished.';}catch(error){status.textContent=error.message;}};panel.append(publish,unpublish,status);main.append(panel);
    }
    if(path.includes('/business/funnels/')){
      const panel=document.createElement('section');panel.className='panel';const heading=document.createElement('h2');heading.textContent='Publish saved quizzes';panel.append(heading);const draw=()=>{panel.querySelectorAll('p').forEach(n=>n.remove());for(const q of JSON.parse(window.tpxMemberStorage.getItem('tpx-quiz-drafts-v1')||'[]')){const row=document.createElement('p');row.append(document.createTextNode(q.title+' '));for(const on of[true,false]){const button=document.createElement('button');button.textContent=on?'Publish':'Unpublish';button.onclick=async()=>{try{const result=await request('/api/member',{action:'publish',type:'quiz',quizId:q.id,publish:on});if(result.url){const link=document.createElement('a');link.className='textlink';link.href=result.url;link.textContent=location.origin+result.url;row.append(link);}else row.append(document.createTextNode('Unpublished'));}catch(error){row.append(document.createTextNode(error.message));}};row.append(button);}panel.append(row);}};
      const refresh=document.createElement('button');refresh.textContent='Refresh saved quizzes';refresh.onclick=draw;panel.append(refresh);draw();main.append(panel);
    }
  }
  if(main&&!path.includes('/website/preview/')){
    const note=document.createElement('p');note.className='notice';note.textContent=account.profile.name+' · '+account.profile.email;main.prepend(note);
    const exit=document.createElement('button');exit.textContent='Sign out';exit.onclick=logout;main.append(exit);
  }
  const plan=document.getElementById('plan');if(plan){plan.value=account.entitlements.plan;plan.disabled=true;}
  const missions=[...document.querySelectorAll('[data-mission]')];missions.forEach((box,i)=>{box.checked=!!cache['tpx-dashboard-demo-v2'].missions[i];box.onchange=async()=>{try{const progress={missions:missions.map(el=>el.checked)};await window.tpxMemberStorage.setItem('tpx-dashboard-demo-v2',JSON.stringify(progress));}catch(error){box.checked=!box.checked;alert(error.message);}};});
  const completed=(state.progress.data.missions||[]).filter(Boolean).length;document.querySelectorAll('[data-count]').forEach(n=>n.textContent=completed+' of 3 missions');document.querySelectorAll('[data-xp]').forEach(n=>n.textContent=(state.progress.data.missions||[]).reduce((sum,done,i)=>sum+(done?[25,50,75][i]:0),0)+' XP');
}catch(error){document.querySelector('main')?.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Workspace unavailable: '+error.message}));}
finally{document.documentElement.style.visibility='visible';}
