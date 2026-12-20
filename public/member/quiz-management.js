import {request} from './client.js';
export function quizManagement(state,{main,account,signal,renderLibrary}){
  const library=main.querySelector('#library');
  main.querySelectorAll('p').forEach(p=>{if(p.textContent==='Local design preview only. No public publishing or real lead collection yet.')p.textContent='Manage your saved quizzes and their public availability. Saved edits stay private until you publish them.';});
  const eyebrow=main.querySelector('.hero .eyebrow');if(eyebrow)eyebrow.textContent='QUIZ MANAGEMENT · A.E.R. RECOMMEND';
  const draw=()=>{
    // Retain the existing builder's editor/delete handlers, replacing only its library presentation.
    for(const row of [...library.children]){
      if(!row.classList.contains('saved-row'))continue;
      const title=row.querySelector('strong'),edit=row.querySelector('button');
      const q=state.quizzes.data.find(q=>q.id===row.dataset.quizId);
      if(!q)continue;
      const on=state.publications[q.id]===true,url='/q/?id='+account.workspaceId+'_'+q.id;
      row.className='quiz-card';const head=document.createElement('header'),heading=document.createElement('h3'),badge=document.createElement('span');heading.textContent=q.title;badge.className='publication-status';badge.textContent=on?'Published':'Draft';head.append(heading,badge);
      const actions=document.createElement('div');actions.className='card-actions';const status=document.createElement('p');status.role='status';
      const button=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;actions.append(b);return b;};
      button(on?'Unpublish':'Publish',async()=>{
        if(on&&!confirm('Unpublish “'+q.title+'”? Its existing link will stop accepting visitors until you publish again.'))return;
        actions.querySelectorAll('button').forEach(b=>b.disabled=true);
        try{const result=await request('/api/member',{action:'publish',type:'quiz',quizId:q.id,publish:!on});state.publications[q.id]=result.published;render();}
        catch(error){status.textContent=error.message;actions.querySelectorAll('button').forEach(b=>b.disabled=false);}
      });
      if(on)button('Publish saved changes',async()=>{
        actions.querySelectorAll('button').forEach(b=>b.disabled=true);
        try{await request('/api/member',{action:'publish',type:'quiz',quizId:q.id,publish:true});render();}
        catch(error){status.textContent=error.message;actions.querySelectorAll('button').forEach(b=>b.disabled=false);}
      }).className='secondary';
      if(on){button('Copy Quiz Link',async()=>{try{await navigator.clipboard.writeText(location.origin+url);status.textContent='Quiz link copied.';}catch{status.textContent='Clipboard unavailable. Open the published quiz and copy its address.';}}).className='secondary';const a=document.createElement('a');a.textContent='Open Published Quiz';a.href=url;a.target='_blank';a.rel='noopener';a.className='button secondary';actions.append(a);}
      edit.textContent='Edit Quiz';edit.className='secondary';actions.append(edit);
      // The original delete control remains available in a quiet secondary menu.
      const deletion=[...row.querySelectorAll('button')].find(b=>b.textContent==='Delete');
      row.replaceChildren(head,actions,status);if(deletion){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='More options';details.append(summary,deletion);row.append(details);}
    }
  };
  let rendering=false;
  const render=()=>{if(rendering||signal.aborted)return;rendering=true;renderLibrary();draw();rendering=false;};
  main.addEventListener('tpx:state-saved',event=>{if(event.detail==='quizzes')queueMicrotask(render);},{signal});
  const observer=new MutationObserver(()=>{if(library.querySelector('.saved-row'))draw();});observer.observe(library,{childList:true});
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  // Reuse builder closures for editing by letting its existing library function regenerate rows.
  const originals=()=>{for(const card of [...library.querySelectorAll('.quiz-card')])card.className='saved-row';draw();};
  main.addEventListener('tpx:publication-changed',originals,{signal});
  draw();
}
