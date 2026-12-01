import {request} from './client.js';
const info={
  brief:['Marketing Brief','Complete the five Marketing Brief knowledge checks. Progress is recognized automatically.','studio/academy/'],
  quiz:['Quiz Builder','Create and save your first quiz. Any existing saved quiz counts automatically.','business/funnels/'],
  website:['Website Builder','Build your branded website, select your saved quiz, and save the website.','business/website/'],
  publish:['Publish','Publish your connected quiz and website. Both must be live with the quiz connected.','business/website/'],
  script:['Prompt Studio','Generate a marketing prompt in Prompt Studio with a specific topic. Your account activity updates automatically.','studio/prompts/'],
  record:['Mr. Prompterson','Record and successfully save a verified video of at least 30 seconds in the member recording studio.','studio/prompterson/'],
  links:['Smart Marketing Links','Save a trackable campaign link for sharing alongside your video.','business/links/']
};
export async function missionExperience(state){
  let journey=await request('/api/member',{action:'journey'}),selected=journey.next||journey.eligible.at(-1);
  const main=document.querySelector('main'),path=location.pathname;
  const refreshPassport=()=>{document.querySelectorAll('[data-xp]').forEach(el=>el.textContent=journey.xp+' XP');document.querySelectorAll('[data-count]').forEach(el=>el.textContent=journey.eligible.filter(id=>journey.completed[id]).length+' of '+journey.eligible.length+' itinerary steps');};refreshPassport();
  if(!path.includes('/missions/')){
    if(path==='/dashboard/'&&journey.next){const hero=main.querySelector('.hero');if(hero){hero.querySelector('h1').textContent='Your Marketing Itinerary';hero.querySelector('p').textContent='Next: '+info[journey.next][0];const link=hero.querySelector('a');if(link){link.textContent='Continue Mission';link.href='/dashboard/missions/';}}}
    if(path.includes('/studio/academy/'))await academy(journey);
    return;
  }
  const daily=main.querySelector('.panel');const panel=document.createElement('section');panel.className='panel journey-card';main.insertBefore(panel,daily);
  const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Daily flight routine';daily.after(details);details.append(summary,daily);daily.replaceChildren();const dailyTitle=document.createElement('h2');dailyTitle.textContent='Earned flight activity';daily.append(dailyTitle);for(const [label,id,cap]of [['Marketing prompts','script',3],['30-second recordings','record',1],['Qualifying leads','lead',3]]){const p=document.createElement('p');p.dataset.dailyActivity=id;p.dataset.label=label;p.dataset.cap=cap;p.textContent=label+': '+(journey.today[id]||0)+' of '+cap+' rewards today';daily.append(p);}const rule=document.createElement('p');rule.textContent='XP is calculated by the server. Repeated content, self-submissions and unverified contacts do not earn points. Daily limits reset at midnight UTC.';daily.append(rule);
  function draw(message=''){
    daily.querySelectorAll('[data-daily-activity]').forEach(el=>el.textContent=el.dataset.label+': '+(journey.today[el.dataset.dailyActivity]||0)+' of '+el.dataset.cap+' rewards today');
    panel.replaceChildren();const node=(tag,text,parent=panel)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el;};
    node('div','YOUR MARKETING JOURNEY').className='eyebrow';node('h1','Your Marketing Itinerary');node('h2','Prepare for Takeoff');
    const done=journey.eligible.filter(id=>journey.completed[id]).length;node('p',done+' of '+journey.eligible.length+' steps completed · '+journey.xp+' mission XP');
    const progress=node('progress');progress.max=journey.eligible.length;progress.value=done;progress.setAttribute('aria-label','Prepare for Takeoff progress');
    if(journey.eligible.length<7)node('p','Launch flight path: focus on your course, script, and recording. Website, quiz, publishing, and Smart Link steps are reserved for Economy and above.');
    if(!journey.next){node('h2','Cleared for takeoff!');node('p','Your first mission is complete. Your Marketing Passport is ready for the next flight.');details.open=true;}
    const index=journey.eligible.indexOf(selected),section=node('div');section.className='journey-step';node('div','STEP '+(index+1)+' OF '+journey.eligible.length,section).className='eyebrow';node('h2',info[selected][0],section);node('p',journey.completed[selected]?'Completed · saved to your workspace':info[selected][1],section);
    const actions=node('div');actions.className='journey-actions';
    const tool=node('a','Open '+info[selected][0],actions);tool.href='/dashboard/'+info[selected][2];tool.className='button';
    if(selected==='publish'){const quiz=node('a','Open Quiz Publishing',actions);quiz.href='/dashboard/business/funnels/';quiz.className='button secondary';}
    const status=node('p',message);status.role='status';
    const button=(text,fn)=>{const b=node('button',text,actions);b.type='button';b.onclick=fn;return b;};
    button('Back',()=>{selected=journey.eligible[index-1];draw();}).disabled=index===0;
    button('Next',()=>{selected=journey.eligible[index+1];draw();}).disabled=index===journey.eligible.length-1;
    button('Continue Mission',async()=>{await update({});});
    const route=node('ol');route.className='journey-route';for(const id of journey.eligible){const item=node('li',(journey.completed[id]?'✓ ':'')+info[id][0],route);if(id===selected)item.setAttribute('aria-current','step');}
  }
  async function update(input){panel.querySelectorAll('button').forEach(b=>b.disabled=true);try{journey=await request('/api/member',{action:'journey',...input});selected=journey.next||selected;refreshPassport();draw(journey.next?'Your flight progress is saved.':'Mission complete. XP recorded once.');}catch(error){draw(error.message);}}
  draw();
  // Re-check actual activity when returning from another tool tab.
  window.addEventListener('focus',()=>update({}));
}
async function academy(journey){
  const track=document.getElementById('track');let lessons=journey.lessons;const pending=new Map();let observer;
  document.querySelectorAll('[data-complete]').forEach(el=>el.closest('label').remove());
  function draw(){
    observer?.disconnect();
    const current=track.value;
    document.querySelectorAll('[data-example]').forEach(el=>el.hidden=el.dataset.example!==current);
    document.querySelectorAll('[data-prompt]').forEach(el=>el.href='/dashboard/studio/prompts/?path='+current);
    document.getElementById('progressText').textContent=lessons[current].length+' of 5 knowledge checks passed · saved to your workspace';
    document.getElementById('academyProgress').style.width=lessons[current].length*20+'%';
    for(const section of document.querySelectorAll('[data-lesson]')){
      section.querySelector('[data-check]')?.remove();const id=section.dataset.lesson,form=document.createElement('form');form.dataset.check='true';
      const status=document.createElement('p');status.role='status';
      if(lessons[current].includes(id)){status.textContent='Knowledge check passed · progress saved';form.append(status);section.append(form);continue;}
      const question=document.createElement('h3');question.textContent=journey.checks[id].question;const answers=document.createElement('select');answers.ariaLabel=question.textContent;
      const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Choose your answer';answers.append(placeholder);answers.required=true;
      journey.checks[id].options.forEach((text,i)=>{const option=document.createElement('option');option.value=i;option.textContent=text;answers.append(option);});
      const submit=document.createElement('button');submit.textContent='Check answer';form.append(question,answers,submit,status);section.append(form);
      form.onsubmit=async event=>{event.preventDefault();submit.disabled=true;try{
        const session=await start(current,id);if(!session?.token)throw Error('Read the lesson before answering.');
        await request('/api/member',{action:'activity',kind:'lesson',operation:'finish',lesson:id,track:current,token:session.token,answer:Number(answers.value)});
        lessons[current].push(id);draw();
      }catch(error){status.textContent=error.message==='activity-too-early'?'Keep reading this lesson for a few moments, then try again.':error.message==='try-another-answer'?'Review the lesson and try another answer.':error.message;submit.disabled=false;}};
    }
    observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&document.visibilityState==='visible')start(current,entry.target.dataset.lesson).catch(()=>{});},{threshold:0.5});
    document.querySelectorAll('[data-lesson]').forEach(el=>observer.observe(el));
  }
  function start(current,id){const key=current+'-'+id;if(!pending.has(key))pending.set(key,request('/api/member',{action:'activity',kind:'lesson',operation:'begin',lesson:id,track:current}).catch(error=>{pending.delete(key);throw error;}));return pending.get(key);}
  track.onchange=draw;document.querySelectorAll('p').forEach(p=>{if(p.textContent.includes('Lesson progress is saved in this browser'))p.textContent='Knowledge checks are scored by the server and saved to your authenticated workspace.';});draw();
}
