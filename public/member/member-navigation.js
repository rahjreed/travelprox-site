import {auth} from './client.js';
import {mountDashboardHome} from './dashboard-home.js';
import {mountDesktopShell} from './desktop-shell.js';
import {createItinerary} from './itinerary.js';
import {appendBusinessLinks,appendSignOut,decorateMemberPage,mountStudioLanding} from './page-content.js';
import {mountWorkspace,updateWorkspacePage} from './workspace.js';

const pages=new Map([
  ['/dashboard/','Dashboard'],
  ['/dashboard/missions/','Missions'],
  ['/dashboard/passport/','Marketing Passport'],
  ['/dashboard/studio/','Travel Studio']
]);
const pagePath=path=>path.replace(/\/$/,'')+'/';

function supported(url){
  return url.origin===location.origin&&!url.search&&!url.hash&&pages.has(pagePath(url.pathname));
}

export async function mountMemberNavigation(account,logout,initialJourney){
  const main=document.querySelector('body > main');
  const header=main.querySelector(':scope > header');
  const templates=new Map();
  let current=pagePath(location.pathname);
  let navigation=0;

  function mountContent(path){
    decorateMemberPage(account,main);
    if(account.entitlements.funnels>0)appendBusinessLinks(main);
    appendSignOut(main,logout);
    if(path==='/dashboard/')mountDashboardHome(main,account);
    if(path==='/dashboard/studio/')mountStudioLanding(main);
  }

  mountContent(current);
  const itinerary=createItinerary({
    container:main,
    initialJourney,
    onAccessDenied:status=>location.replace(status===401?'/login/':'/auth/account/')
  });
  const progress=itinerary.start();
  if(current==='/dashboard/studio/')void progress.catch(error=>console.warn('Unable to refresh itinerary.',error));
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
        pageHeader.remove();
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
    if(path===current)return;
    try{
      const {title,content}=await template(path);
      if(path!=='/dashboard/studio/')await progress;
      if(id!==navigation)return;
      if(auth.currentUser?.uid!==account.profile.uid){
        location.replace(url.href);
        return;
      }
      if(push)history.pushState(null,'',url.href);
      main.replaceChildren(...[header,utility].filter(Boolean),...Array.from(content.childNodes,node=>document.importNode(node,true)));
      mountContent(path);
      main.querySelector(':scope > button:last-child')?.classList.add('dx1-duplicate-exit');
      itinerary.showPage();
      current=path;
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
