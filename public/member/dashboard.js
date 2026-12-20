import {ready,request,logout,signedIn} from './client.js';
import {mountDesktopShell} from './desktop-shell.js';
document.documentElement.style.visibility='hidden';
const route=location.pathname.replace(/\/$/,'');
const journeyPage=['/dashboard','/dashboard/missions','/dashboard/passport','/dashboard/studio/academy'].includes(route);
const initialJourney=journeyPage?signedIn
  .then(()=>request('/api/member',{action:'journey',operation:'celebrate'}))
  .then(data=>({data}),error=>({error})):null;
let needsBackgroundJourney=false;
const label=plan=>({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'})[plan];
try {
  const account=await ready;window.tpxAccount=account;
  if(location.pathname==='/dashboard/studio/coconut-escape/'||location.pathname==='/dashboard/studio/coconut-escape'){
    // The arcade requires sign-in but no marketing workspace reads or chrome.
  }else if(location.pathname==='/dashboard/account/'){
    await import('./profile.js');
  }else if(location.pathname==='/dashboard/business/domains/'){
    await import('./domains.js');
  }else{
  const path=location.pathname;
  const usesDraftCache=path.includes('/business/website/')||path.includes('/business/funnels/');
  const state=usesDraftCache?await request():null;
  const funnelEditorPage=location.pathname.includes('/business/website/')||(location.pathname.includes('/business/funnels/')&&new URLSearchParams(location.search).has('funnel'));
  const funnelEditor=funnelEditorPage&&(account.entitlements.funnels>0||location.pathname.includes('/website/preview/'))?await (await import('./funnels.js')).prepareFunnelEditor(state):null;
  if(state){
    const cache={'tpx-dashboard-demo-v2':{plan:account.entitlements.plan,missions:state.progress.data.missions||[false,false,false]},'tpx-brand-demo-v1':state.website.data,'tpx-quiz-drafts-v1':state.quizzes.data};
    const resources={'tpx-brand-demo-v1':'website','tpx-quiz-drafts-v1':'quizzes','tpx-dashboard-demo-v2':'progress'};
    window.tpxMemberStorage={getItem:key=>cache[key]===undefined?null:JSON.stringify(cache[key]),setItem:async(key,value)=>{const resource=resources[key];if(!resource)throw Error('Unsupported member state.');const data=JSON.parse(value);if(resource==='progress')delete data.plan;const saved=await request('/api/member',{action:'save',resource,data,revision:state[resource].revision});state[resource]=saved;cache[key]=JSON.parse(value);window.dispatchEvent(new CustomEvent('tpx:state-saved',{detail:resource}));return saved;}};
    if(funnelEditor){const original=window.tpxMemberStorage.setItem;window.tpxMemberStorage.setItem=(key,value)=>['tpx-brand-demo-v1','tpx-quiz-drafts-v1'].includes(key)?funnelEditor.save(key,value,cache):original(key,value);}
  }
  document.querySelectorAll('[data-plan]').forEach(el=>el.textContent=label(account.entitlements.plan)+' · '+(account.entitlements.lifetime?'Lifetime complimentary':'Active'));
  document.querySelectorAll('[data-plan-heading]').forEach(el=>el.textContent=label(account.entitlements.plan)+' · Business Tools');
  // The public demo renderer is intentionally stripped from authenticated pages.
  // Resolve tile labels using the same entitlement gate as the member routes.
  const businessIncluded=account.entitlements.funnels>0;
  document.querySelectorAll('[data-business]').forEach(tile=>{
    tile.classList.toggle('locked',!businessIncluded);
    tile.querySelectorAll('.access').forEach(access=>{access.textContent=businessIncluded?'✓ Included in '+label(account.entitlements.plan):'Economy and above';});
  });
  document.querySelectorAll('.notice').forEach(el=>{if(el.textContent.trim()==='Your private Travel Pro X workspace'||/Design preview|Sample account|No live subscriber/.test(el.textContent))el.remove();});
  const header=document.querySelector('main>header');
  if(header&&account.superAdmin){const link=document.createElement('a');link.href='/super-admin/';link.className='textlink';link.textContent='Super Admin';header.append(link);}
  window.tpxGeneratePrompt=fields=>request('/api/member',{action:'activity',kind:'script',operation:'generate',fields});
  if(path.includes('/studio/prompts/'))await import('/dashboard/studio/prompts/prompt.js');
  if(path.includes('/business/funnel-library/'))await (await import('./funnels.js')).funnelLibrary();
  else if(path.includes('/business/website/preview/')){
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
      const destinations=document.createElement('a');destinations.href='/dashboard/business/domains/';destinations.className='textlink';destinations.textContent='Manage domains & your TPX address';main.prepend(destinations);
    }
    if(path.includes('/business/website/')&&!path.includes('/preview/')&&!funnelEditor){
      const quizNote=document.getElementById('websiteQuizPublicationNote');if(quizNote){quizNote.textContent='Save & connect your quiz, then publish it to make it available to website visitors.';const publishQuiz=document.createElement('button');publishQuiz.type='button';publishQuiz.textContent='Publish connected quiz';publishQuiz.onclick=async()=>{const id=document.getElementById('quiz')?.value;if(!state.quizzes.data.some(q=>q.id===id)){quizNote.textContent='Save and connect a quiz first.';return}publishQuiz.disabled=true;try{await request('/api/member',{action:'publish',type:'quiz',quizId:id,publish:true});state.publications[id]=true;quizNote.textContent='Connected quiz published. Publish your saved website to make the website available too.'}catch(error){quizNote.textContent=error.message}finally{publishQuiz.disabled=false}};quizNote.after(publishQuiz)}const panel=document.createElement('section');panel.className='panel website-publish-panel';const heading=document.createElement('h2');heading.textContent='Website actions';const actions=document.createElement('div');actions.className='website-publish-actions';const preview=document.createElement('button');preview.type='button';preview.textContent='Preview Website ↗';preview.className='website-action-secondary';const originalPreview=document.getElementById('openPreview');preview.disabled=!originalPreview||originalPreview.disabled;preview.onclick=()=>{if(originalPreview&&!originalPreview.disabled)originalPreview.click()};const publish=document.createElement('button');publish.type='button';publish.textContent='Publish saved website';const unpublish=document.createElement('button');unpublish.type='button';unpublish.className='website-action-secondary';unpublish.textContent='Unpublish website';const status=document.createElement('p');status.role='status';
      for(const [button,on]of[[publish,true],[unpublish,false]])button.onclick=async()=>{if(!confirm(on?'Publish your saved website configuration?':'Unpublish this website?'))return;try{const result=await request('/api/member',{action:'publish',type:'site',publish:on});status.replaceChildren();if(result.url){const link=document.createElement('a');link.href=result.url;link.className='textlink';link.textContent=location.origin+result.url;status.append(link);}else status.textContent='Website unpublished.';}catch(error){status.textContent=error.message;}};actions.append(preview,publish,unpublish);panel.append(heading,actions,status);main.append(panel);
    }
    if(path.includes('/business/funnels/')&&!funnelEditor){const {quizManagement}=await import('./quiz-management.js');quizManagement(state);}
  }
  if(funnelEditor)funnelEditor.mount();
  if(main&&!path.includes('/website/preview/')){
    // Keep funnel management discoverable on mobile under Business, not above every page.
    if(path.replace(/\/$/,'')==='/dashboard/business'&&account.entitlements.funnels>0){
      const grid=main.querySelector('.grid');if(grid){
        const tile=document.createElement('a');tile.className='tile tool';tile.href='/dashboard/business/funnel-library/';
        const title=document.createElement('h3');title.textContent='My Funnels';
        const description=document.createElement('p');description.textContent='Manage websites and publishing slots.';
        const tag=document.createElement('span');tag.className='tag';tag.textContent='Explore →';
        const symbol=document.createElement('span');symbol.className='symbol';
        symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5"/></svg>';
        tile.append(symbol,title,description,tag);grid.append(tile);
      }
    }
    const exit=document.createElement('button');exit.textContent='Sign out';exit.onclick=logout;if(path.includes('/business/website/'))exit.classList.add('website-sign-out');main.append(exit);
  }
  const plan=document.getElementById('plan');if(plan){plan.value=account.entitlements.plan;plan.disabled=true;}
  if(journeyPage){
    const {missionExperience}=await import('./missions.js');
    await missionExperience({initialJourney});
  }else{
    needsBackgroundJourney=!path.includes('/website/preview/');
  }
  }
  if(location.pathname.replace(/\/$/,'')==='/dashboard'){
    const main=document.querySelector('body > main'),header=main?.querySelector(':scope > header');
    if(header){
      const arcade=document.createElement('section');arcade.className='tpx-home-arcade';arcade.setAttribute('aria-label','TPX Arcade');
      arcade.innerHTML='<div class="tpx-arcade-copy"><span class="tpx-arcade-kicker">TPX ARCADE</span><h2>Take a tropical break.</h2><p>Coconut Escape · Play now</p><small>Coconut Escape · Included member arcade</small></div><a class="tpx-arcade-play" href="/dashboard/studio/coconut-escape/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8h12l4 9-3 3-5-4h-4l-5 4-3-3z M7 10v6 M4 13h6 M17 11h1 M19 14h1"/></svg><span>Play now</span></a>';
      header.after(arcade);
      if(account.superAdmin&&['first','first_arcade'].includes(account.entitlements.plan)){
        const ntts=document.createElement('section');ntts.className='panel tpx-owner-ntts';ntts.style.cssText='margin:16px 0;padding:22px;border:1px solid #b9914c;border-radius:18px;background:linear-gradient(120deg,#152c48,#243b57);color:#f4f7fb';
        ntts.setAttribute('aria-label','No Time to Share');
        const label=document.createElement('span');label.textContent='YOUR TRAVEL BUSINESS';label.style.cssText='font-size:11px;font-weight:800;letter-spacing:.13em;color:#f2cb77';
        const title=document.createElement('h2');title.textContent='No Time to Share';title.style.cssText='color:#fff;margin:8px 0';
        const message=document.createElement('p');message.role='status';message.style.color='#e2e9f3';message.textContent='Checking your private NTTS connection…';
        const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:10px;margin-top:12px';
        const addLink=(text,url)=>{const a=document.createElement('a');a.href=url;a.textContent=text;a.className='textlink';a.style.cssText='padding:10px 14px;border:1px solid #94a8c1;border-radius:9px;color:#fff;text-decoration:none';actions.append(a);};
        const endpoint='/api/admin?action=command';
        const describe=async()=>{actions.replaceChildren();try{
          const info=await request(endpoint+'&operation=ntts-self-status');
          if(info.state==='available'){
            message.textContent='Connect the preserved NTTS Flight Plan Quiz to this existing First Class workspace. Your membership, current website, funnels, leads and live NTTS domain will not be changed.';
            const connect=document.createElement('button');connect.type='button';connect.textContent='Connect No Time to Share';connect.style.cssText='background:#e9c373;color:#14243a;border:0;padding:12px 16px;border-radius:10px;font-weight:800';
            connect.onclick=async()=>{if(!confirm('Connect the NTTS quiz as a private draft in your existing workspace? This does not publish anything or change your membership.'))return;connect.disabled=true;try{await request(endpoint,{operation:'ntts-self-attach',data:{reason:'Owner approved NTTS integration into existing First Class workspace'}});await describe();}catch(error){message.textContent=error.message==='recent-sign-in-required'?'Sign out, sign in again, then retry within 15 minutes.':error.message==='ntts-quiz-conflict'?'An existing quiz or publication needs review. Nothing was overwritten.':error.message==='quiz-limit-exceeded'?'Your quiz slots are full. Nothing was overwritten.':error.message;connect.disabled=false;}};
            actions.append(connect);
          }else if(info.state==='connected'){
            message.textContent=(info.quizReady?'Your NTTS Flight Plan Quiz is in your private quiz library.':'The existing NTTS binding needs quiz review.')+' Preview collection: '+(info.previewEnabled?'enabled.':'disabled. Nothing is collecting through the NTTS Preview binding yet.');
            addLink('Manage NTTS quiz','/dashboard/business/funnels/');addLink('Lead Studio','/dashboard/business/leads/');addLink('Analytics','/dashboard/business/analytics/');addLink('NTTS integration settings','/super-admin/');
          }else{message.textContent='NTTS is already assigned to another workspace. No records were moved. Review the existing assignment in Super Admin.';addLink('Super Admin','/super-admin/');}
          addLink('View preserved NTTS Preview','/ntts-preview/');
        }catch(error){message.textContent='NTTS setup could not be loaded: '+error.message;}};
        ntts.append(label,title,message,actions);arcade.after(ntts);void describe();
      }

    }
  }
  // Blog Studio preview: separate full-screen workspace, no billing or database writes.
  const palette='M12 3a9 9 0 1 0 0 18h1.5a1.5 1.5 0 0 0 1-2.6 1.5 1.5 0 0 1 1-2.6H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3z M7.5 10h.01 M10 6.5h.01 M15 7h.01 M17.5 11h.01';
  document.querySelectorAll('body>nav a[href="/dashboard/studio/"] svg path').forEach(p=>{p.setAttribute('d',palette);p.setAttribute('stroke-width','2');});
  if(location.pathname.replace(/\/$/,'')==='/dashboard/studio'){
    const grid=document.querySelector('main .grid');
    const blog=new URLSearchParams(location.search).get('workspace')==='blog';
    if(grid&&!blog){
      const tile=document.createElement('a');tile.className='tile tool';tile.href='/dashboard/studio/?workspace=blog';
      tile.innerHTML='<span class="symbol" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 3h12l4 4v14H4z M8 11h8 M8 15h8"/></svg></span><h3>Blog Studio</h3><p>Publish travel stories and turn readers into leads.</p><span class="tag">30 days free</span>';
      grid.append(tile);
    }else if(blog){
      const main=document.querySelector('main'),header=main.querySelector(':scope>header');
      const root=document.createElement('section');root.id='blog-studio';
      root.innerHTML='<a class="textlink" href="/dashboard/studio/">← Back to Create</a><h1>Blog Studio <span class="tag">PRO</span></h1><p>Your travel publishing headquarters.</p><section class="panel"><strong>30 days free · Blog Studio</strong><p>Activate your one-time blog trial, then choose whether to continue for $19.97/month. Complimentary testing access remains available; public publishing is not connected yet.</p></section><div class="grid" id="blog-tools"></div><section class="panel" id="blog-view" hidden></section>';
      main.replaceChildren(...[header,root].filter(Boolean));
      const tools=root.querySelector('#blog-tools'),view=root.querySelector('#blog-view');
      const {connectBlogStudio}=await import('./subscriber-blog.js');
      const screens=[
        ['New Article','Write your next story','M4 3h12l4 4v14H4z M8 12h8 M8 16h8','<label>Article title <input maxlength="140"></label><label>Category <input></label><label>Article <textarea rows="8"></textarea></label><label>Featured image <input type="file" accept="image/*"></label><label>SEO description <textarea maxlength="160"></textarea></label><label>Travel offer button text <input></label><label>Travel offer URL <input type="url"></label><button type="button" disabled>Save draft</button> <button type="button" disabled>Publish article</button>'],
        ['My Articles','Drafts and published posts','M4 4h13v17H4z M8 2h12v16 M7 9h7 M7 13h7','<p>No articles yet. Your drafts and published stories will appear here once storage is connected.</p>'],
        ['Blog Settings','Personalize your blog name',palette,'<label>Blog name <input maxlength="100" value="My Travel Journal"></label><p>Every TPX blog uses the same professional magazine layout and color palette. For a custom design, explore Go Beyond.</p><button type="button" disabled>Save settings</button>'],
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
  }
  if(location.pathname.replace(/\/$/,'')==='/dashboard/studio'&&new URLSearchParams(location.search).get('workspace')==='blog'&&new URLSearchParams(location.search).get('view')==='website'){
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
}catch(error){document.querySelector('main')?.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Workspace unavailable: '+error.message}));}
finally{document.documentElement.style.visibility='visible';}
if(needsBackgroundJourney){
  void import('./missions.js').then(({missionExperience})=>missionExperience()).catch(error=>console.warn('Unable to refresh itinerary.',error));
}
