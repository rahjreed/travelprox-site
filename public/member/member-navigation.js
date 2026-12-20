import {auth} from './client.js';
import {mountDashboardHome} from './dashboard-home.js';
import {mountDesktopShell} from './desktop-shell.js';
import {createItinerary} from './itinerary.js';
import {loadPageScripts,stagePageStyles} from './member-page-assets.js';
import {appendBusinessLinks,appendSignOut,decorateMemberPage,mountStudioLanding} from './page-content.js';
import {mountWorkspace,mountPageLayout,updateWorkspacePage} from './workspace.js';

const pages=new Map([
  ['/dashboard/','Dashboard'],
  ['/dashboard/missions/','Missions'],
  ['/dashboard/passport/','Marketing Passport'],
  ['/dashboard/studio/','Travel Studio'],
  ['/dashboard/studio/prompts/','Prompt Studio'],
  ['/dashboard/studio/prompterson/','Mr. Prompterson'],
  ['/dashboard/business/','Business Tools'],
  ['/dashboard/business/funnel-library/','My Funnels'],
  ['/dashboard/business/leads/','Lead Studio'],
  ['/dashboard/business/analytics/','My Performance'],
  ['/dashboard/business/links/','Smart Marketing Links'],
  ['/dashboard/business/website/','Brand Studio'],
  ['/dashboard/business/funnels/','Quiz Funnels']
]);
const pagePath=path=>path.replace(/\/$/,'')+'/';
const blogPage=url=>pagePath(url.pathname)==='/dashboard/studio/'&&url.searchParams.get('workspace')==='blog'&&url.searchParams.get('view')!=='website';

function supported(url){
  const path=pagePath(url.pathname);
  if(url.origin!==location.origin||url.hash||!pages.has(path))return false;
  const option=path==='/dashboard/business/analytics/'?'funnelId':'funnel';
  const hasFilter=['/dashboard/business/analytics/','/dashboard/business/website/','/dashboard/business/funnels/'].includes(path);
  if(blogPage(url))return [...url.searchParams.keys()].every(key=>key==='workspace'||key==='offer');
  if(path==='/dashboard/studio/prompts/')return [...url.searchParams.keys()].every(key=>key==='path');
  return !url.search||(hasFilter&&[...url.searchParams.keys()].every(key=>key===option));
}

export async function mountMemberNavigation(account,logout,initialJourney){
  let main=document.querySelector('body > main');
  const header=main.querySelector(':scope > header');
  const templates=new Map();
  let current=pagePath(location.pathname);
  let navigation=0;
  let view=new AbortController();
  let pending=null;
  let currentUrl=location.href;
  let entry=history.state?.memberEntry??0;
  history.replaceState({...history.state,memberEntry:entry},'');
  let activeStyles=[...document.head.querySelectorAll('[data-member-route-style]')];
  let draftStatus;

  async function mountContent(container,url,signal){
    let editor;
    const path=pagePath(url.pathname);
    decorateMemberPage(account,container);
    if(path.startsWith('/dashboard/business/')){
      const {mountMarketingPage}=await import('./marketing-pages.js');
      editor=await mountMarketingPage(container,url,account,{signal,navigate:(target,{refresh=false}={})=>{
        if(signal.aborted)return;
        void navigate(new URL(target,location.origin),!refresh,undefined,refresh);
      }});
    }
    if(['/dashboard/studio/prompts/','/dashboard/studio/prompterson/'].includes(path)){
      const {mountCreatorPage}=await import('./creator-pages.js');
      editor=await mountCreatorPage(container,url,signal);
    }
    if(account.entitlements.funnels>0)appendBusinessLinks(container);
    appendSignOut(container,logout,path==='/dashboard/business/website/');
    if(path==='/dashboard/')mountDashboardHome(container,account);
    if(path==='/dashboard/studio/'){
      if(blogPage(url)){
        const {mountBlogWorkspace}=await import('./blog-workspace.js');
        editor=await mountBlogWorkspace(container,url);
      }else mountStudioLanding(container);
    }
    return editor;
  }

  function warnBeforeUnload(event){
    const state=draftStatus?.();
    if(state?.dirty||state?.busy){event.preventDefault();event.returnValue='';}
  }

  function trackDraft(status){
    draftStatus=status;
    if(status)window.addEventListener('beforeunload',warnBeforeUnload);
    else window.removeEventListener('beforeunload',warnBeforeUnload);
  }

  const startUrl=new URL(location.href);
  trackDraft(await mountContent(main,startUrl,view.signal));
  if(blogPage(startUrl))document.title='Blog Studio | Travel Pro X';
  const itinerary=createItinerary({
    container:main,
    initialJourney,
    onAccessDenied:status=>location.replace(status===401?'/login/':'/auth/account/')
  });
  const progress=itinerary.start();
  if(current==='/dashboard/studio/'||current.startsWith('/dashboard/business/'))void progress.catch(error=>console.warn('Unable to refresh itinerary.',error));
  else await progress;
  mountDesktopShell(account,logout);
  mountWorkspace();

  const utility=main.querySelector(':scope > .dx2-mobile-utility');
  const topbarTitle=document.querySelector('.dx1-page-title strong');
  const links=[...document.querySelectorAll('.dx1-navigation a, body > nav a')];

  function template(path){
    if(!templates.has(path)){
      const pending=fetch(path).then(async response=>{
        if(!response.ok||response.redirected)throw new Error('Dashboard page unavailable');
        const page=new DOMParser().parseFromString(await response.text(),'text/html');
        const content=page.querySelector('body > main');
        const pageHeader=content?.querySelector(':scope > header');
        if(!pageHeader)throw new Error('Dashboard page content unavailable');
        return {title:page.title,content,head:page.head};
      }).catch(error=>{
        templates.delete(path);
        throw error;
      });
      templates.set(path,pending);
    }
    return templates.get(path);
  }

  function canLeave(){
    const state=draftStatus?.();
    if(state?.busy){
      alert('Wait for the current save or upload to finish before leaving this editor.');
      return false;
    }
    return !state?.dirty||confirm('Leave this page and discard unsaved edits?');
  }

  async function navigate(url,push,nextEntry,refresh=false){
    const id=++navigation;
    const path=pagePath(url.pathname);
    pending?.abort();
    if(url.href===currentUrl&&!refresh)return;
    const target=new AbortController();
    pending=target;
    try{
      const {title,content,head}=await template(path);
      if(id!==navigation)return;
      const next=document.importNode(content,true);
      const styles=stagePageStyles(head,target.signal);
      const scripts=loadPageScripts(head);
      const [activate,editor]=await Promise.all([
        styles,
        scripts.then(()=>{target.signal.throwIfAborted();return mountContent(next,url,target.signal);})
      ]);
      if(path!=='/dashboard/studio/'&&!path.startsWith('/dashboard/business/'))await progress;
      if(id!==navigation)return;
      if(auth.currentUser?.uid!==account.profile.uid){
        location.replace(url.href);
        return;
      }
      if(!canLeave()){
        target.abort();
        if(!push&&!refresh&&Number.isSafeInteger(nextEntry)&&nextEntry!==entry)history.go(entry-nextEntry);
        return;
      }
      if(push){
        entry++;
        history.pushState({memberEntry:entry},'',url.href);
      }else if(Number.isSafeInteger(nextEntry))entry=nextEntry;
      activeStyles.forEach(style=>style.remove());
      activeStyles=activate();
      next.querySelector(':scope > header')?.replaceWith(header);
      if(utility)header.after(utility);
      next.classList.add('dx1-main');
      next.querySelector(':scope > button:last-child')?.classList.add('dx1-duplicate-exit');
      view.abort();
      view=target;
      pending=null;
      trackDraft(editor);
      main.replaceWith(next);
      main=next;
      mountPageLayout(main,path);
      itinerary.showPage(main);
      current=path;
      currentUrl=url.href;
      const blog=blogPage(url);
      document.title=blog?'Blog Studio | Travel Pro X':title;
      if(topbarTitle)topbarTitle.textContent=blog?'Blog Studio':pages.get(path);
      main.classList.toggle('dx1-home',path==='/dashboard/');
      updateWorkspacePage(path);
      for(const link of links){
        if(link.pathname===path&&(blog?link.search==='?workspace=blog':!link.search))link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
      const heading=main.querySelector('h1')||main;
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
      window.scrollTo(0,0);
    }catch(error){
      target.abort();
      if(id!==navigation)return;
      if(!canLeave()){
        if(!push&&!refresh&&Number.isSafeInteger(nextEntry)&&nextEntry!==entry)history.go(entry-nextEntry);
        return;
      }
      if(push&&location.href!==url.href)location.assign(url.href);
      else location.reload();
    }
  }

  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const link=event.target.closest('a[href]');
    if(!link||(link.target&&link.target!=='_self')||link.hasAttribute('download'))return;
    const url=new URL(link.href);
    if(!supported(url))return;
    event.preventDefault();
    void navigate(url,true);
  });
  window.addEventListener('popstate',event=>{
    const url=new URL(location.href);
    if(supported(url))void navigate(url,false,event.state?.memberEntry);
    else if(pagePath(url.pathname)!==current)location.reload();
  });

  // The layouts are static. Preload them once while leaving private data in the authenticated API.
  const preload=()=>{for(const path of pages.keys())if(path!==current)void template(path).catch(()=>{});};
  if(window.requestIdleCallback)window.requestIdleCallback(preload);
  else setTimeout(preload,0);
}
