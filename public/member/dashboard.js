import {ready,request,logout,signedIn} from './client.js';
import {mountDesktopShell} from './desktop-shell.js';
import {appendBusinessLinks,appendSignOut,decorateMemberPage,studioPalette} from './page-content.js';
document.documentElement.style.visibility='hidden';
const route=location.pathname.replace(/\/$/,'');
const studioRoute=route==='/dashboard/studio';
const studioQuery=new URLSearchParams(location.search);
const blogPreview=studioRoute&&studioQuery.get('workspace')==='blog'&&studioQuery.get('view')==='website';
const marketingRoute=['/dashboard/business','/dashboard/business/funnel-library','/dashboard/business/leads','/dashboard/business/analytics','/dashboard/business/links','/dashboard/business/website','/dashboard/business/funnels'].includes(route);
const mainRoute=marketingRoute||['/dashboard','/dashboard/missions','/dashboard/passport','/dashboard/studio/prompts','/dashboard/studio/prompterson'].includes(route)||(studioRoute&&!blogPreview);
const initialJourney=mainRoute?signedIn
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
  needsBackgroundJourney=!path.includes('/website/preview/');
  }
  if(blogPreview){
    const {mountBlogWorkspace}=await import('./blog-workspace.js');
    await mountBlogWorkspace(document.querySelector('body > main'),new URL(location.href));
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
