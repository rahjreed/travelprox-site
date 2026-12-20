import {request} from './client.js';
import {missions,destination,currentTool,passport} from './itinerary-model.js';
import {celebrate} from './celebration.js';
import {renderPassport} from './passport-medals.js';

export async function itineraryExperience(options){
  return createItinerary(options).start();
}

export function createItinerary({container,initialJourney,onAccessDenied}={}){
  let main=container||document.querySelector('main')||document.body;
  let path,tool;
  let journey,busy=false,again=false,banner,panel,status;
  const node=(tag,text,parent)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent?.append(el);return el;};
  function resume(){try{sessionStorage.removeItem('tpx-itinerary-paused');}catch{}}
  function paused(){try{return sessionStorage.getItem('tpx-itinerary-paused')==='1';}catch{return false;}}
  function continueLink(parent,text='Continue My Itinerary →'){
    const link=node('a',text,parent);link.className='button';link.href=destination(journey);link.onclick=resume;return link;
  }
  function preparePage(){
    path=location.pathname.replace(/\/$/,'')+'/';
    tool=currentTool(path);
    banner=panel=status=null;
    if(path.includes('/missions/')){
      resume();panel=node('section');panel.className='panel journey-card';(main.querySelector(':scope > .dx2-mobile-utility')||main.querySelector('header'))?.after(panel);if(!panel.isConnected)main.prepend(panel);
      const daily=main.querySelector('.panel:not(.journey-card)');
      if(daily){const details=node('details'),summary=node('summary','Daily flight routine',details);summary.className='textlink';daily.before(details);details.append(daily);daily.replaceChildren();node('h2','Earned flight activity',daily);for(const [name,id,cap]of[['Marketing prompts','script',3],['30-second recordings','record',1],['Qualifying leads','lead',3]]){const p=node('p','',daily);p.dataset.dailyActivity=id;p.dataset.label=name;p.dataset.cap=cap;}node('p','XP is calculated by the server. Repeated content, self-submissions and unverified contacts do not earn points. Daily limits reset at midnight UTC.',daily);}
    }
    if(tool){banner=node('section');banner.className='itinerary-banner';banner.setAttribute('aria-label','Marketing Itinerary guidance');const dashboardReturn=main===document.body?main.querySelector(':scope > .tpx-prompterson-return'):null;if(dashboardReturn)dashboardReturn.after(banner);else main.prepend(banner);}
  }
  function render(){
    const done=journey.eligible.filter(id=>journey.completed[id]).length,rank=passport(journey.xp),next=journey.next;
    document.querySelectorAll('[data-xp]').forEach(el=>el.textContent=journey.xp+' XP');
    document.querySelectorAll('[data-count]').forEach(el=>el.textContent=done+' of '+journey.eligible.length+' itinerary steps');
    document.querySelectorAll('[data-progress]').forEach(el=>{el.style.width=rank.percent+'%';el.parentElement.setAttribute('role','progressbar');el.parentElement.setAttribute('aria-label','Marketing Passport rank progress');el.parentElement.setAttribute('aria-valuemin','0');el.parentElement.setAttribute('aria-valuemax','100');el.parentElement.setAttribute('aria-valuenow',String(Math.round(rank.percent)));});
    document.querySelectorAll('[data-next]').forEach(el=>el.textContent=next?missions[next].title:'Your itinerary is complete');
    document.querySelectorAll('[data-xp]').forEach(el=>{const section=el.closest('section');const heading=section?.querySelector('h2');if(heading)heading.textContent=rank.name;const p=el.parentElement;if(p?.childNodes[1]?.nodeType===3)p.childNodes[1].textContent=rank.next?' / '+rank.ceiling+' XP · ':' · ';const nextText=section?.querySelector('.bar + p');if(nextText)nextText.textContent=rank.next?'Next rank: '+rank.next:'Highest Passport rank reached';});
    if(path.replace(/\/$/,'')==='/dashboard/passport')renderPassport(main,journey);
    if(path==='/dashboard/'){
      const hero=main.querySelector('.hero');if(hero){hero.querySelector('h1').textContent='Your Marketing Itinerary';hero.querySelector('p').textContent=next?'Next: '+missions[next].title:'Your first marketing flight is complete.';const link=hero.querySelector('a');if(link){link.textContent=next?'Continue My Itinerary →':'Explore my Passport →';link.href=next?destination(journey):'/dashboard/passport/';link.onclick=resume;}}
    }
    document.querySelectorAll('[data-daily-activity]').forEach(el=>el.textContent=el.dataset.label+': '+(journey.today[el.dataset.dailyActivity]||0)+' of '+el.dataset.cap+' rewards today');
    if(panel){
      panel.replaceChildren();node('div','YOUR MARKETING JOURNEY',panel).className='eyebrow';node('h1','Your Marketing Itinerary',panel);
      node('p',done+' of '+journey.eligible.length+' tasks complete · '+journey.xp+' earned XP',panel);
      const progress=node('progress','',panel);progress.max=journey.eligible.length;progress.value=done;progress.setAttribute('aria-label','Itinerary task completion');
      if(next){node('h2',missions[next].title,panel);node('p',objective(),panel);continueLink(panel);}
      else{node('h2','Cleared for takeoff!',panel);node('p','Your qualifying marketing tasks are complete. Keep creating and earning Passport XP.',panel);continueLink(panel,'Explore my dashboard →');}
      if(journey.eligible.length<7)node('p','Your Launch itinerary includes Marketing Brief, Prompt Studio and Mr. Prompterson. Business tools join your itinerary with Economy or above.',panel);
      const route=node('ol','',panel);route.className='journey-route';
      for(const id of journey.eligible){const li=node('li','',route);if(id===next)li.setAttribute('aria-current','step');const link=node('a',(journey.completed[id]?'✓ ':id===next?'Current task · ':'')+missions[id].title,li);link.href=destination(journey,id);link.onclick=resume;}
      node('p','Tasks advance after confirmed workspace activity. You can use any available tool and return whenever you are ready.',panel);
      const exit=node('a','Exit itinerary — use my dashboard',panel);exit.href='/dashboard/';exit.className='textlink';
      status=node('p','',panel);status.role='status';
    }
    if(banner){
      banner.replaceChildren();
      if(paused()){const back=node('button','Resume Marketing Itinerary',banner);back.type='button';back.onclick=()=>{resume();render();};return;}
      node('div','MARKETING ITINERARY · '+done+'/'+journey.eligible.length,banner).className='eyebrow';
      node('h2',next?missions[next].title:'Your itinerary is complete',banner);
      const isHere=path===destination(journey).split('?')[0];
      node('p',next?(isHere?objective():'Current objective: '+objective()):'Keep using your tools to build on your achievements.',banner);
      if(journey.completed[tool])node('p',tool==='record'&&journey.recordingConfirmed&&!journey.recordingVerified?'✓ Recording confirmed for itinerary progress. Recording XP requires verification.':'✓ '+missions[tool].title+' task saved to your Passport.',banner);
      if(next&&isHere&&journey.destinationChecks?.[next]&&!journey.destinationPassed?.includes(next))renderKnowledgeCheck(banner,next);
      const actions=node('div','',banner);actions.className='journey-actions';
      if(next==='record'&&isHere&&journey.destinationPassed?.includes('record'))recordConfirmation(actions,banner);
      if(next&&!isHere)continueLink(actions);
      const overview=node('a','View itinerary',actions);overview.href='/dashboard/missions/';overview.className='textlink';
      const hide=node('button','Use tool without guide',actions);hide.type='button';hide.onclick=()=>{try{sessionStorage.setItem('tpx-itinerary-paused','1');}catch{}render();};
      status=node('p','',banner);status.role='status';
    }
  }
  function recordConfirmation(actions,parent){
    const confirmation=node('button','I have created my recording — continue →',actions);confirmation.type='button';confirmation.className='button';
    node('p','Already recorded your video? Confirm to continue. Verified recordings still earn XP; this confirmation does not.',parent);
    confirmation.onclick=async()=>{
      confirmation.disabled=true;
      try{
        journey=await request('/api/member',{action:'journey',operation:'confirm-recording'});
        location.assign(destination(journey));
      }catch(error){confirmation.disabled=false;if(status)status.textContent='Unable to save recording confirmation: '+error.message;}
    };
  }
  function renderKnowledgeCheck(parent,id){
    const check=journey.destinationChecks[id],box=node('section','',parent);box.dataset.check='true';
    node('p','BEFORE YOU BEGIN · KNOWLEDGE CHECK',box).className='eyebrow';
    node('p',check.tip,box);
    const choices=node('fieldset','',box);choices.className='knowledge-choices';
    node('legend',check.question,choices);
    const feedback=node('p','Select an answer.',box);feedback.role='status';
    let pending=false;
    check.options.forEach((text,i)=>{
      const button=node('button','',choices);button.type='button';button.className='knowledge-choice';
      node('span',String.fromCharCode(65+i),button).className='knowledge-letter';
      node('span',text,button).className='knowledge-answer';
      button.onclick=async()=>{
        if(pending)return;pending=true;choices.disabled=true;feedback.textContent='Checking your answer…';feedback.removeAttribute('data-result');
        choices.querySelectorAll('[data-result]').forEach(el=>el.removeAttribute('data-result'));
        try{
          journey=await request('/api/member',{action:'journey',operation:'check',lesson:id,answer:i});
          button.dataset.result='correct';feedback.dataset.result='correct';feedback.textContent='✓ Correct! You’re cleared to complete this task.';
          if(journey.completed[id]){await refresh();return;}
          const proceed=node('button','Continue to task ↓',box);proceed.type='button';proceed.onclick=()=>{render();const nextSection=banner.nextElementSibling;nextSection?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
        }catch(error){
          if(error.message==='try-another-answer'){button.dataset.result='incorrect';feedback.dataset.result='incorrect';feedback.textContent='✕ Not quite. Try another answer.';}else feedback.textContent=error.message;
          pending=false;choices.disabled=false;
        }
      };
    });
  }
  function objective(){
    if(journey.next==='publish')return !journey.publication.connected?'Select your saved quiz in Website Builder and save.':!journey.publication.quizLive?'Publish your connected quiz in Quiz Builder, then publish the saved website.':'Publish your saved website with the connected quiz selected.';
    return missions[journey.next]?.objective||'';
  }
  async function refresh(){
    if(busy){again=true;return;}
    // Keep unclaimed awards for after the current modal is closed.
    if(document.querySelector('.tpx-achievement[open]'))return;
    busy=true;
    try{
      if(initialJourney){
        const pending=initialJourney;
        initialJourney=null;
        const result=await pending;
        if(result.error)throw result.error;
        journey=result.data;
      }else{
        journey=await request('/api/member',{action:'journey',operation:'celebrate'});
      }
      render();celebrate(journey);
    }
    catch(error){if((error.status===401||error.status===403)&&onAccessDenied){onAccessDenied(error.status);return;}if(status)status.textContent='Progress could not refresh. Your tool remains available. '+error.message;else if(!journey)throw error;}
    finally{busy=false;if(again){again=false;void refresh();}}
  }
  async function start(){
    preparePage();
    await refresh();
    window.addEventListener('tpx:activity-confirmed',()=>void refresh());
    window.addEventListener('tpx:celebration-closed',()=>void refresh());
    window.addEventListener('focus',()=>void refresh());
    window.addEventListener('pageshow',event=>{if(event.persisted)void refresh();});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();});
    return journey;
  }
  function showPage(container){
    main=container;
    preparePage();
    if(journey)render();
    void refresh().catch(error=>console.warn('Unable to refresh itinerary.',error));
  }
  return {start,showPage};
}
