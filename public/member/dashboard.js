import {ready,request,logout,signedIn} from './client.js';
import {mountDesktopShell} from './desktop-shell.js';
import {appendBusinessLinks,appendSignOut,decorateMemberPage,studioPalette} from './page-content.js';
document.documentElement.style.visibility='hidden';
const route=location.pathname.replace(/\/$/,'');
const studioRoute=route==='/dashboard/studio';
const studioQuery=new URLSearchParams(location.search);
const blogStudio=studioRoute&&studioQuery.get('workspace')==='blog';
const marketingRoute=['/dashboard/business','/dashboard/business/funnel-library','/dashboard/business/leads','/dashboard/business/analytics','/dashboard/business/links','/dashboard/business/website','/dashboard/business/funnels'].includes(route);
const mainRoute=marketingRoute||['/dashboard','/dashboard/missions','/dashboard/passport'].includes(route)||(studioRoute&&!blogStudio);
const journeyPage=mainRoute||route==='/dashboard/studio/academy';
const initialJourney=journeyPage?signedIn
  .then(()=>request('/api/member',{action:'journey',operation:'celebrate'}))
  .then(data=>({data}),error=>({error})):null;
let needsBackgroundJourney=false;
try {
  const account=await ready;window.tpxAccount=account;
  document.querySelectorAll('body>nav a[href="/dashboard/studio/"] svg path').forEach(p=>{p.setAttribute('d',studioPalette);p.setAttribute('stroke-width','2');});
  if(mainRoute){
    const {mountMemberNavigation}=await import('./member-navigation.js');
    await mountMemberNavigation(account,logout,initialJourney);
  }else{
  if(location.pathname==='/dashboard/studio/coconut-escape/'||location.pathname==='/dashboard/studio/coconut-escape'){
    // The arcade requires sign-in but no marketing workspace reads or chrome.
  }else if(location.pathname==='/dashboard/account/'){
    await import('./profile.js');
  }else if(location.pathname==='/dashboard/business/domains/'){
    await import('./domains.js');
  }else{
  const path=location.pathname;
  const usesDraftCache=path.includes('/business/website/preview/');
  const state=usesDraftCache?await request():null;
  const funnelEditor=usesDraftCache?await (await import('./funnels.js')).prepareFunnelEditor(state):null;
  if(state){
    const cache={'tpx-dashboard-demo-v2':{plan:account.entitlements.plan,missions:state.progress.data.missions||[false,false,false]},'tpx-brand-demo-v1':state.website.data,'tpx-quiz-drafts-v1':state.quizzes.data};
    const resources={'tpx-brand-demo-v1':'website','tpx-quiz-drafts-v1':'quizzes','tpx-dashboard-demo-v2':'progress'};
    window.tpxMemberStorage={getItem:key=>cache[key]===undefined?null:JSON.stringify(cache[key]),setItem:async(key,value)=>{const resource=resources[key];if(!resource)throw Error('Unsupported member state.');const data=JSON.parse(value);if(resource==='progress')delete data.plan;const saved=await request('/api/member',{action:'save',resource,data,revision:state[resource].revision});state[resource]=saved;cache[key]=JSON.parse(value);window.dispatchEvent(new CustomEvent('tpx:state-saved',{detail:resource}));return saved;}};
    if(funnelEditor){const original=window.tpxMemberStorage.setItem;window.tpxMemberStorage.setItem=(key,value)=>['tpx-brand-demo-v1','tpx-quiz-drafts-v1'].includes(key)?funnelEditor.save(key,value,cache):original(key,value);}
  }
  const header=decorateMemberPage(account);
  window.tpxGeneratePrompt=fields=>request('/api/member',{action:'activity',kind:'script',operation:'generate',fields});
  if(path.includes('/studio/prompts/'))await import('/dashboard/studio/prompts/prompt.js');
  if(path.includes('/business/website/preview/')){
    await import('/dashboard/business/website/preview/preview.js');
    const notice=document.getElementById('previewNotice');if(notice)notice.textContent='Private saved website preview · Nothing is published and preview quiz details are not saved.';
  }
  else if(path.includes('/business/')&&account.entitlements.funnels===0){
    const main=document.querySelector('main'),panel=document.createElement('section');
    panel.className='panel';
    const heading=document.createElement('h1'),description=document.createElement('p'),upgrade=document.createElement('a');
    heading.textContent='Business tools';
    description.textContent='Economy or above includes website and funnel editors, publishing, Smart Marketing Links, Lead Studio and Analytics. Your saved work is retained.';
    upgrade.href='/dashboard/account/';upgrade.className='textlink';upgrade.textContent='Review your membership';
    panel.append(heading,description,upgrade);
    for(const [label,href] of [['View saved funnels','/dashboard/business/funnel-library/'],['View domain reservations','/dashboard/business/domains/'],['Back to dashboard','/dashboard/']]){
      const row=document.createElement('p'),link=document.createElement('a');
      link.href=href;link.className='textlink';link.textContent=label;row.append(link);panel.append(row);
    }
    main.replaceChildren(...[header,panel].filter(Boolean));
  }
  else if(path.includes('/business/website/preview/'))await import('/dashboard/business/website/preview/preview.js');
  else if(path.includes('/account/'))await import('./profile.js');
  else if(path.includes('/business/organization/'))await import('./organization.js');
  const main=document.querySelector('main');
  if(main&&account.entitlements.funnels>0){
    appendBusinessLinks(main);

  }
  if(funnelEditor)funnelEditor.mount();
  if(main&&!path.includes('/website/preview/')){
    appendSignOut(main,logout,path.includes('/business/website/'));
  }
  const plan=document.getElementById('plan');if(plan){plan.value=account.entitlements.plan;plan.disabled=true;}
  if(journeyPage){
    const {missionExperience}=await import('./missions.js');
    await missionExperience({initialJourney});
  }else{
    needsBackgroundJourney=!path.includes('/website/preview/');
  }
  }
  // Blog Studio preview: separate full-screen workspace, no billing or database writes.
  if(blogStudio){
      const main=document.querySelector('main'),header=main.querySelector(':scope>header');
      const root=document.createElement('section');root.id='blog-studio';
      root.innerHTML='<a class="textlink" href="/dashboard/studio/">← Back to Create</a><h1>Blog Studio <span class="tag">PRO</span></h1><p>Your travel publishing headquarters.</p><section class="panel"><strong>30 days free · Blog Studio</strong><p>Activate your one-time blog trial, then choose whether to continue for $19.97/month. Complimentary testing access remains available; public publishing is not connected yet.</p></section><div class="grid" id="blog-tools"></div><section class="panel" id="blog-view" hidden></section>';
      main.replaceChildren(...[header,root].filter(Boolean));
      const tools=root.querySelector('#blog-tools'),view=root.querySelector('#blog-view');
      const {connectBlogStudio}=await import('./subscriber-blog.js');
      const screens=[
        ['New Article','Write your next story','M4 3h12l4 4v14H4z M8 12h8 M8 16h8','<label>Article title <input maxlength="140"></label><label>Category <input></label><label>Article <textarea rows="8"></textarea></label><label>Featured image <input type="file" accept="image/*"></label><label>SEO description <textarea maxlength="160"></textarea></label><label>Travel offer button text <input></label><label>Travel offer URL <input type="url"></label><button type="button" disabled>Save draft</button> <button type="button" disabled>Publish article</button>'],
        ['My Articles','Drafts and published posts','M4 4h13v17H4z M8 2h12v16 M7 9h7 M7 13h7','<p>No articles yet. Your drafts and published stories will appear here once storage is connected.</p>'],
        ['Blog Settings','Personalize your blog name',studioPalette,'<label>Blog name <input maxlength="100" value="My Travel Journal"></label><p>Every TPX blog uses the same professional magazine layout and color palette. For a custom design, explore Go Beyond.</p><button type="button" disabled>Save settings</button>'],
        ['Publishing Calendar','Schedule your content','M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18','<p>No scheduled articles yet.</p><label>Publication date <input type="datetime-local"></label><button type="button" disabled>Schedule article</button>'],
        ['Blog Analytics','Track readership','M3 3v18h18 M6 16l5-6 4 3 6-8','<p>Analytics are not connected in this preview.</p><p>Article views · — &nbsp; Leads · — &nbsp; Clicks · —</p>'],
        ['View My Blog','See your public website','M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20','<p>Sample public blog appearance — not published.</p><h2>My Travel Journal</h2><p>Travel inspiration, destination guides and vacation tips.</p><article><h3>Explore your next adventure</h3><p>Your published articles will appear here.</p></article>']
      ];
      const panels=new Map();
      for(const [name,desc,icon,html] of screens){
        const button=document.createElement('button');button.type='button';button.className='tile tool';button.style.textAlign='left';
        button.innerHTML='<span class="symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icon+'"/></svg></span><h3>'+name+'</h3><p>'+desc+'</p><span class="tag">Explore →</span>';
        const panel=document.createElement('div');panel.innerHTML='<h2 tabindex="-1">'+name+'</h2>'+html;panels.set(name,panel);
        button.setAttribute('aria-pressed','false');
        button.onclick=()=>{view.replaceChildren(panel);view.hidden=false;for(const b of tools.children)b.setAttribute('aria-pressed',String(b===button));panel.querySelector('h2').focus();view.scrollIntoView({block:'nearest'});};
        tools.append(button);
      }
      await connectBlogStudio({root,tools,view,panels,request});
  }
  if(blogStudio&&studioQuery.get('view')==='website'){
    const main=document.querySelector('body>main'),root=document.getElementById('blog-studio');
    if(main&&root){main.replaceChildren(root);main.style.cssText='width:100%;max-width:none;margin:0;padding:0;';}
    // Standalone visitor preview has no subscriber navigation, even when
    // dashboard CSS explicitly sets the bottom bar to display:grid.
    document.querySelectorAll('body>nav').forEach(nav=>nav.remove());
    document.body.style.padding='0';
  }else{
    mountDesktopShell(account,logout);
    const {mountWorkspace}=await import('./workspace.js');mountWorkspace();
  }
  }
}catch(error){document.querySelector('main')?.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Workspace unavailable: '+error.message}));}
finally{document.documentElement.style.visibility='visible';}
if(needsBackgroundJourney){
  void import('./missions.js').then(({missionExperience})=>missionExperience()).catch(error=>console.warn('Unable to refresh itinerary.',error));
}
