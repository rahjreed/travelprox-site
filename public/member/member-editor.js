import {request} from './client.js';

export async function mountMemberEditor(main,url,account,{signal,navigate}){
  const website=url.pathname.includes('/website/');
  const byId=id=>main.querySelector('#'+id);
  const state=await request();
  signal.throwIfAborted();
  const editor=website||url.searchParams.has('funnel')
    ?await (await import('./funnels.js')).prepareFunnelEditor(state,{main,url,signal,navigate})
    :null;
  signal.throwIfAborted();

  const funnel=editor?.context;
  const cache={'tpx-brand-demo-v1':state.website.data,'tpx-quiz-drafts-v1':state.quizzes.data};
  const resources={'tpx-brand-demo-v1':'website','tpx-quiz-drafts-v1':'quizzes'};
  let saving=false;
  const storage={
    getItem:key=>cache[key]===undefined?null:JSON.stringify(cache[key]),
    async setItem(key,value){
      signal.throwIfAborted();
      if(saving)throw Error('A save is in progress. Try again in a moment.');
      const resource=resources[key];
      if(!resource)throw Error('Unsupported editor state.');
      saving=true;
      try{
        if(editor)return await editor.save(key,value,cache);
        const data=JSON.parse(value);
        const saved=await request('/api/member',{action:'save',resource,data,revision:state[resource].revision});
        state[resource]=saved;
        cache[key]=data;
        main.dispatchEvent(new CustomEvent('tpx:state-saved',{detail:resource}));
        return saved;
      }finally{saving=false;}
    }
  };

  const options={main,account,funnel,storage};
  let controls;
  if(website){
    controls=(await import('/dashboard/business/website/brand.js')).mountBrand(options);
    const destinations=document.createElement('a');
    destinations.href='/dashboard/business/domains/';
    destinations.className='textlink';
    destinations.textContent='Manage domains & your TPX address';
    main.prepend(destinations);
    if(!editor)mountLegacyWebsiteActions(main,state,byId);
  }else{
    controls=(await import('/dashboard/business/funnels/builder.js')).mountQuizBuilder(options);
    if(!editor){
      const {quizManagement}=await import('./quiz-management.js');
      signal.throwIfAborted();
      quizManagement(state,{main,account,signal,renderLibrary:controls.library});
    }
  }

  signal.throwIfAborted();
  editor?.mount(storage);
  return ()=>({busy:saving||!!controls.busy?.(),dirty:controls.dirty()});
}

function mountLegacyWebsiteActions(main,state,byId){
      const quizNote=byId('websiteQuizPublicationNote');if(quizNote){quizNote.textContent='Save & connect your quiz, then publish it to make it available to website visitors.';const publishQuiz=document.createElement('button');publishQuiz.type='button';publishQuiz.textContent='Publish connected quiz';publishQuiz.onclick=async()=>{const id=byId('quiz')?.value;if(!state.quizzes.data.some(q=>q.id===id)){quizNote.textContent='Save and connect a quiz first.';return}publishQuiz.disabled=true;try{await request('/api/member',{action:'publish',type:'quiz',quizId:id,publish:true});state.publications[id]=true;quizNote.textContent='Connected quiz published. Publish your saved website to make the website available too.'}catch(error){quizNote.textContent=error.message}finally{publishQuiz.disabled=false}};quizNote.after(publishQuiz)}const panel=document.createElement('section');panel.className='panel website-publish-panel';const heading=document.createElement('h2');heading.textContent='Website actions';const actions=document.createElement('div');actions.className='website-publish-actions';const preview=document.createElement('button');preview.type='button';preview.textContent='Preview Website ↗';preview.className='website-action-secondary';const originalPreview=byId('openPreview');preview.disabled=!originalPreview||originalPreview.disabled;preview.onclick=()=>{if(originalPreview&&!originalPreview.disabled)originalPreview.click()};const publish=document.createElement('button');publish.type='button';publish.textContent='Publish saved website';const unpublish=document.createElement('button');unpublish.type='button';unpublish.className='website-action-secondary';unpublish.textContent='Unpublish website';const status=document.createElement('p');status.role='status';
      for(const [button,on]of[[publish,true],[unpublish,false]])button.onclick=async()=>{if(!confirm(on?'Publish your saved website configuration?':'Unpublish this website?'))return;try{const result=await request('/api/member',{action:'publish',type:'site',publish:on});status.replaceChildren();if(result.url){const link=document.createElement('a');link.href=result.url;link.className='textlink';link.textContent=location.origin+result.url;status.append(link);}else status.textContent='Website unpublished.';}catch(error){status.textContent=error.message;}};actions.append(preview,publish,unpublish);panel.append(heading,actions,status);main.append(panel);
}
