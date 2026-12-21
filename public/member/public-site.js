try {
  let id=new URLSearchParams(location.search).get('id');const path=location.pathname.split('/').filter(Boolean),slug=!['p','domain-site'].includes(path[0])?(path[0]||''):'';const response=await fetch(id?'/api/public?id='+encodeURIComponent(id):'/api/public?slug='+encodeURIComponent(slug),{cache:'no-store'});if(!response.ok)throw Error('This website is not currently available.');const asset=await response.json();if(asset.type!=='site')throw Error('Website unavailable.');id=asset.publicationId||id;
  const campaign=new URLSearchParams([...new URLSearchParams(location.search)].filter(([key])=>key.startsWith('utm_'))).toString();
  if(asset.quizId)window.tpxPublicQuizUrl=asset.funnelId&&!['p','domain-site'].includes(path[0])?(asset.entryPath==='/'?'':asset.entryPath)+'/quiz'+(campaign?'?'+campaign:''):'/q/?id='+encodeURIComponent(asset.quizId)+(campaign?'&'+campaign:'');
  window.tpxPublicQuiz=asset.quizId;window.tpxMemberStorage={getItem:key=>JSON.stringify(key==='tpx-brand-demo-v1'?asset.data:key==='tpx-dashboard-demo-v2'?{plan:asset.data.whiteLabel?'business':'economy'}:[])};
  await import('./render-published.js');document.title=asset.data.brandName||'Travel website';document.getElementById('previewNotice')?.remove();
  if(asset.data.template==='vacation-fit'&&asset.quizId){
   const trigger=document.getElementById('previewCTA');
   const quizSection=document.createElement('section');quizSection.className='vacation-fit-quiz';quizSection.hidden=true;
   quizSection.setAttribute('aria-label','Travel quiz');
   document.querySelector('.site-hero').after(quizSection);
   const fallback=trigger.onclick;
   trigger.onclick=async()=>{
    if(!quizSection.hidden){quizSection.scrollIntoView({block:'start'});return;}
    trigger.disabled=true;
    try{
     const {mountPublicQuiz}=await import('./public-quiz.js');
     quizSection.hidden=false;
     await mountPublicQuiz(quizSection,{quizId:asset.quizId,embedded:true});
    }catch{fallback?.();}
    finally{trigger.disabled=false;}
   };
  }
  fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'view',id,eventId:crypto.randomUUID(),source:(new URLSearchParams(location.search).get('utm_source')||'direct').slice(0,80)})}).catch(()=>{});
}catch(error){document.querySelector('main').replaceChildren(Object.assign(document.createElement('p'),{textContent:error.message}));}
finally{document.documentElement.style.visibility='visible';}
