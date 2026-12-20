import {auth} from './client.js';
import {mountDashboardHome} from './dashboard-home.js';
import {mountDesktopShell} from './desktop-shell.js';
import {createItinerary} from './itinerary.js';
import {appendBusinessLinks,appendSignOut,decorateMemberPage,mountStudioLanding} from './page-content.js';
import {mountWorkspace,mountPageLayout,updateWorkspacePage} from './workspace.js';

const pages=new Map([
  ['/dashboard/','Dashboard'],
  ['/dashboard/missions/','Missions'],
  ['/dashboard/passport/','Marketing Passport'],
  ['/dashboard/studio/','Travel Studio'],
  ['/dashboard/business/','Business Tools'],
  ['/dashboard/business/funnel-library/','My Funnels'],
  ['/dashboard/business/leads/','Lead Studio'],
  ['/dashboard/business/analytics/','My Performance'],
  ['/dashboard/business/links/','Smart Marketing Links']
]);
const pagePath=path=>path.replace(/\/$/,'')+'/';

function supported(url){
  return url.origin===location.origin&&!url.hash&&pages.has(pagePath(url.pathname))&&(!url.search||pagePath(url.pathname)==='/dashboard/business/analytics/');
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

  async function mountContent(container,url,signal){
    const path=pagePath(url.pathname);
    decorateMemberPage(account,container);
    if(path.startsWith('/dashboard/business/')){
      const {mountMarketingPage}=await import('./marketing-pages.js');
      await mountMarketingPage(container,url,account,{signal,navigate:target=>void navigate(new URL(target,location.origin),true)});
    }
    if(account.entitlements.funnels>0)appendBusinessLinks(container);
    appendSignOut(container,logout,path==='/dashboard/business/website/');
    if(path==='/dashboard/')mountDashboardHome(container,account);
    if(path==='/dashboard/studio/')mountStudioLanding(container);
  }

  await mountContent(main,new URL(location.href),view.signal);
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
        return {title:page.title,content};
      }).catch(error=>{
        templates.delete(path);
        throw error;
      });
      templates.set(path,pending);
    }
    return templates.get(path);
  }

  async function navigate(url,push){
    const id=++navigation;
    const path=pagePath(url.pathname);
    pending?.abort();
    if(url.href===currentUrl)return;
    const target=new AbortController();
    pending=target;
    try{
      const {title,content}=await template(path);
      if(id!==navigation)return;
      const next=document.importNode(content,true);
      await mountContent(next,url,target.signal);
      if(path!=='/dashboard/studio/'&&!path.startsWith('/dashboard/business/'))await progress;
      if(id!==navigation)return;
      if(auth.currentUser?.uid!==account.profile.uid){
        location.replace(url.href);
        return;
      }
      if(push)history.pushState(null,'',url.href);
      next.querySelector(':scope > header')?.replaceWith(header);
      if(utility)header.after(utility);
      next.classList.add('dx1-main');
      next.querySelector(':scope > button:last-child')?.classList.add('dx1-duplicate-exit');
      view.abort();
      view=target;
      pending=null;
      main.replaceWith(next);
      main=next;
      mountPageLayout(main,path);
      itinerary.showPage(main);
      current=path;
      currentUrl=url.href;
      document.title=title;
      if(topbarTitle)topbarTitle.textContent=pages.get(path);
      main.classList.toggle('dx1-home',path==='/dashboard/');
      updateWorkspacePage(path);
      for(const link of links){
        if(link.pathname===path)link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
      const heading=main.querySelector('h1')||main;
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
      window.scrollTo(0,0);
    }catch(error){
      target.abort();
      if(id!==navigation)return;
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
  window.addEventListener('popstate',()=>{
    const url=new URL(location.href);
    if(supported(url))void navigate(url,false);
    else if(pagePath(url.pathname)!==current)location.reload();
  });

  // The layouts are static. Preload them once while leaving private data in the authenticated API.
  const preload=()=>{for(const path of pages.keys())if(path!==current)void template(path).catch(()=>{});};
  if(window.requestIdleCallback)window.requestIdleCallback(preload);
  else setTimeout(preload,0);
}
