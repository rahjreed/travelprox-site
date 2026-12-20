import {request} from './client.js';

function attachWorkspace(host,{path,title,media=false,onLoad,signal}){
  const frame=document.createElement('iframe');
  frame.title=title;
  frame.src=path;
  frame.style.cssText='display:block;width:100%;height:75dvh;min-height:440px;border:0;border-radius:12px';
  if(media)frame.allow="camera 'self'; microphone 'self'; fullscreen 'self'";
  frame.allowFullscreen=media;
  host.append(frame);

  function theme(){
    const value=document.documentElement.dataset.dx1Theme||'dark';
    frame.contentWindow?.postMessage({type:'tpx-shell-theme',value},location.origin);
  }
  frame.addEventListener('load',()=>{theme();onLoad?.(frame);},{signal});
  window.addEventListener('tpx:themechange',theme,{signal});
  return ()=>frame.contentWindow?.tpxWorkspaceStatus?.()||{};
}

export async function mountCreatorPage(main,url,signal){
  const path=url.pathname.replace(/\/$/,'');
  if(path.endsWith('/prompts')){
    const {mountPromptStudio}=await import('/dashboard/studio/prompts/prompt.js');
    return mountPromptStudio({main,url,generate:fields=>request('/api/member',{action:'activity',kind:'script',operation:'generate',fields})});
  }
  if(path.endsWith('/academy')){
    return attachWorkspace(main.querySelector('[data-course-workspace]'),{
      path:'/dashboard/studio/academy/course/?embedded=1',title:'Marketing No-Crash Course',signal
    });
  }
  const launch=main.querySelector('.launch-button');
  const workspace=document.createElement('section');
  workspace.className='panel';
  workspace.hidden=true;
  main.querySelector('.launch-card').after(workspace);
  let status=()=>({});
  launch.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    if(workspace.hidden){
      workspace.hidden=false;
      status=attachWorkspace(workspace,{
        path:'/prompterson/?itinerary=1&embedded=1',title:'Mr. Prompterson recording workspace',media:true,signal
      });
    }
    workspace.scrollIntoView({block:'start'});
  },{signal});
  return ()=>status();
}
