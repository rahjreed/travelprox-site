// DX1: presentation only. Existing routes and server-side entitlement checks remain authoritative.
const ROOT='/dashboard/';
const groups=[
 ['Workspace',[['Dashboard','','home'],['Blog Studio','studio/?workspace=blog','book'],['Travel Studio','studio/','studio'],['Missions','missions/','compass'],['Marketing Passport','passport/','award']]],
 ['Marketing',[['Business Tools','business/','briefcase'],['My Funnels','business/funnel-library/','layers'],['Brand Studio','business/website/','globe'],['Quiz Funnels','business/funnels/','filter'],['Arcade Campaign Studio','studio/arcade/','game'],['Lead Studio','business/leads/','users'],['My Performance','business/analytics/','chart'],['Smart Marketing Links','business/links/','link']]],
 ['Creator tools',[['Prompt Studio','studio/prompts/','spark'],['Mr. Prompterson','studio/prompterson/','video'],['Crash Course','studio/academy/course/','book'],['Coconut Escape','studio/coconut-escape/','game']]]
];
const paths={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',studio:'M12 3a9 9 0 1 0 0 18h1.5a1.5 1.5 0 0 0 1-2.6 1.5 1.5 0 0 1 1-2.6H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3z M7.5 10h.01 M10 6.5h.01 M15 7h.01 M17.5 11h.01',compass:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M16 8l-2 6-6 2 2-6z',award:'M12 2a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M8 15l-2 7 6-3 6 3-2-7',briefcase:'M3 7h18v14H3z M8 7V3h8v4 M3 12h18',layers:'M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5',globe:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c-6 6-6 14 0 20 6-6 6-14 0-20',filter:'M3 3h18l-7 9v7l-4 2v-9z',users:'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M2 21v-2a7 7 0 0 1 14 0v2 M17 4a4 4 0 0 1 0 8 M18 15a5 5 0 0 1 4 6',chart:'M3 3v18h18 M6 16l5-6 4 3 6-8',link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2 M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',spark:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',video:'M3 5h12v14H3z M15 10l6-4v12l-6-4',book:'M3 4h8v16H3z M13 4h8v16h-8z',game:'M6 8h12l4 9-3 3-5-4h-4l-5 4-3-3z M7 10v6 M4 13h6 M17 11h1 M19 14h1',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',user:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21v-2a8 8 0 0 1 16 0v2',plane:'M22 2 9 15 M22 2l-7 20-6-7-7-6z',shield:'M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6'};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
function icon(name){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.7');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',paths[name]);s.append(p);return s;}
function link(text,url,symbol){const a=el('a','dx1-link');a.href=url;if(symbol)a.append(icon(symbol));a.append(el('span','',text));return a;}
export function mountDesktopShell(account,logout){
 const path=location.pathname.endsWith('/')?location.pathname:location.pathname+'/';
 const main=document.querySelector('body > main'),mobile=document.querySelector('body > nav');
 if(!main||!mobile||!path.startsWith(ROOT)||path.includes('/website/preview/')||path.includes('/coconut-escape/')||document.querySelector('.dx1-shell'))return;
 // The member build includes desktop-shell.css in the head before workspace initialization.
 const shell=el('div','dx1-shell'),aside=el('aside','dx1-sidebar'),nav=el('nav','dx1-navigation');nav.setAttribute('aria-label','Desktop workspace navigation');
 const brandRow=el('div','dx1-brand-row'),brand=el('button','dx1-brand dx1-brand-expand'),toggle=el('button','dx1-sidebar-toggle');brand.type=toggle.type='button';brand.append(icon('plane'),el('span','','TRAVELPRO X'));toggle.append(icon('home'));toggle.querySelector('path').setAttribute('d','M15 5l-7 7 7 7');brandRow.append(brand,toggle);aside.append(brandRow,el('div','dx1-subtitle','YOUR MARKETING FLIGHT DECK'));
 const blogWorkspace=path===ROOT+'studio/'&&new URLSearchParams(location.search).get('workspace')==='blog';
 let activeTitle='Workspace';
 for(const [title,items] of groups){const section=el('div','dx1-group');section.append(el('div','dx1-group-title',title));for(const [name,route,symbol]of items){const a=link(name,ROOT+route,symbol);if(a.pathname===path&&(blogWorkspace?a.search==='?workspace=blog':!a.search)){a.setAttribute('aria-current','page');activeTitle=name;}section.append(a);}nav.append(section);}
 aside.id='dx1-sidebar';aside.append(nav);
 const header=el('header','dx1-topbar'),heading=el('div','dx1-page-title');heading.append(el('span','dx1-kicker','TRAVEL PRO X / WORKSPACE'),el('strong','',path===ROOT+'account/'?'Account & membership':path===ROOT+'business/domains/'?'Domains & Publishing':path===ROOT+'business/organization/'?'Private Jet organization':activeTitle));header.append(heading);
 for(const control of [brand,toggle])control.setAttribute('aria-controls','dx1-sidebar');
 function setCollapsed(value,moveFocus=false){document.body.classList.toggle('dx1-collapsed',value);for(const control of [brand,toggle])control.setAttribute('aria-expanded',String(!value));brand.setAttribute('aria-label',value?'Expand sidebar':'Travel Pro X dashboard');brand.title=value?'Expand sidebar':'Travel Pro X dashboard';toggle.setAttribute('aria-label','Collapse sidebar');toggle.title='Collapse sidebar';if(moveFocus)(value?brand:toggle).focus();}
 let collapsed=false;try{collapsed=sessionStorage.getItem('tpx-dx1-sidebar')==='collapsed';}catch{}setCollapsed(collapsed);
 function changeSidebar(value){setCollapsed(value,true);try{sessionStorage.setItem('tpx-dx1-sidebar',value?'collapsed':'expanded');}catch{}}
 brand.addEventListener('click',()=>{if(document.body.classList.contains('dx1-collapsed'))changeSidebar(false);else nav.querySelector('a[href="'+ROOT+'"]').click();});
 toggle.addEventListener('click',()=>changeSidebar(true));
 nav.querySelectorAll('a').forEach(a=>{a.title=a.textContent;a.setAttribute('aria-label',a.textContent);});
 const actions=el('div','dx1-top-actions');const membership=({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'})[account.entitlements?.plan]||'Membership';
 const settings=el('div','dx1-menu'),settingSummary=el('button','dx1-trigger');settingSummary.type='button';settingSummary.append(icon('settings'),el('span','','Settings'));settings.append(settingSummary);const sm=el('div','dx1-popover');sm.append(link('Account & profile',ROOT+'account/','user'),link('Domains & Publishing',ROOT+'business/domains/','globe'));if(account.entitlements?.funnels>0)sm.append(link('Private Jet organization',ROOT+'business/organization/','briefcase'));const appearance=el('div','dx1-appearance');appearance.append(el('div','dx1-appearance-label','Appearance'));const themeButtons=el('div','dx1-theme-buttons');const light=el('button','dx1-theme-choice','Light'),dark=el('button','dx1-theme-choice','Dark');light.type=dark.type='button';themeButtons.append(light,dark);appearance.append(themeButtons);sm.append(appearance);settings.append(sm);
 function setTheme(theme){const value=theme==='light'?'light':'dark';document.body.dataset.dx1Theme=value;document.documentElement.dataset.dx1Theme=value;window.tpxWorkspaceTheme?.set(value);light.setAttribute('aria-pressed',String(value==='light'));dark.setAttribute('aria-pressed',String(value==='dark'));}
 let theme='dark';try{theme=localStorage.getItem('tpx-desktop-theme')||'dark';}catch{}setTheme(theme);
 for(const [button,value]of [[light,'light'],[dark,'dark']])button.addEventListener('click',()=>{setTheme(value);try{localStorage.setItem('tpx-desktop-theme',value);}catch{}});
 const profile=el('div','dx1-menu'),profileSummary=el('button','dx1-trigger dx1-profile');profileSummary.type='button';const name=account.profile?.name||'Account';const initials=name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();profileSummary.append(el('span','dx1-avatar',initials||'TP'));const info=el('span','dx1-profile-info');info.append(el('strong','',name),el('small','',membership));profileSummary.append(info,el('span','dx1-chevron','⌄'));profile.append(profileSummary);const pm=el('div','dx1-popover');pm.append(link('My Account',ROOT+'account/','user'),link('Membership & Billing',ROOT+'account/','briefcase'));if(account.superAdmin)pm.append(link('Super Admin','/super-admin/','shield'));const signout=el('button','dx1-signout','Sign out');signout.type='button';signout.addEventListener('click',()=>logout());pm.append(signout);profile.append(pm);actions.append(settings,profile);header.append(actions);
 const menus=[[settings,settingSummary,sm],[profile,profileSummary,pm]];
 function setMenu(menu,open,restoreFocus=false){
  const entry=menus.find(item=>item[0]===menu);if(!entry)return;
  const [,trigger,panel]=entry;
  if(!open&&restoreFocus)trigger.focus();
  menu.classList.toggle('is-open',open);trigger.setAttribute('aria-expanded',String(open));
  panel.inert=!open;panel.setAttribute('aria-hidden',String(!open));
 }
 for(const [menu,trigger,panel] of menus){
  panel.id=menu===settings?'dx1-settings-panel':'dx1-account-panel';trigger.setAttribute('aria-controls',panel.id);setMenu(menu,false);
  trigger.addEventListener('click',()=>{const open=!menu.classList.contains('is-open');for(const [other]of menus)if(other!==menu)setMenu(other,false);setMenu(menu,open);});
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'&&menu.classList.contains('is-open')){setMenu(menu,false,true);event.stopPropagation();}});
  menu.addEventListener('focusout',event=>{if(event.relatedTarget&&!menu.contains(event.relatedTarget))setMenu(menu,false);});
 }
 document.addEventListener('pointerdown',event=>{for(const [menu]of menus)if(menu.classList.contains('is-open')&&!menu.contains(event.target))setMenu(menu,false,menu.contains(document.activeElement));});
 shell.append(aside,header);document.body.prepend(shell);main.classList.add('dx1-main');if(path===ROOT){main.classList.add('dx1-home');for(const notice of main.querySelectorAll('.notice'))if(notice.textContent.trim()==='Your private Travel Pro X workspace')notice.classList.add('dx1-legacy-workspace');}mobile.classList.add('dx1-mobile-nav');document.body.classList.add('dx1-member');requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.add('dx1-motion-ready')));
 // Hide only the exact redundant controls created by the existing member bootstrap.
 main.querySelectorAll(':scope > button').forEach(button=>{if(button.textContent.trim()==='Sign out')button.classList.add('dx1-duplicate-exit');});
}

