import {request} from './client.js';
const info={
  brief:['Marketing Brief','Complete the five lessons in the Marketing No-Crash Course. Already finished elsewhere? Confirm your previous completion.','studio/academy/'],
  quiz:['Quiz Builder','Create and save your first quiz. Any existing saved quiz counts automatically.','business/funnels/'],
  website:['Website Builder','Build your branded website, select your saved quiz, and save the website.','business/website/'],
  publish:['Publish','Publish your connected quiz and website. Both must be live with the quiz connected.','business/website/'],
  script:['Prompt Studio','Prepare your first marketing video script. Generate a prompt, review your AI-written script, then confirm it is ready.','studio/prompts/'],
  record:['Mr. Prompterson','Record your first marketing video. We cannot verify an external recording; confirm when yours is ready.','studio/prompterson/'],
  links:['Smart Marketing Links','Save a trackable campaign link for sharing alongside your video.','business/links/']
};
export async function missionExperience(state){
  let journey=await request('/api/member',{action:'journey'}),selected=journey.next||journey.eligible.at(-1);
  const main=document.querySelector('main'),path=location.pathname;
  const dailyXP=()=> (state.progress.data.missions||[]).reduce((sum,done,i)=>sum+(done&&!(journey.rewards[['script','record'][i]]>0)?([25,50,75][i]):0),0);
  const refreshPassport=()=>{document.querySelectorAll('[data-xp]').forEach(el=>el.textContent=(dailyXP()+journey.xp)+' XP');};refreshPassport();
  window.addEventListener('tpx:state-saved',event=>{if(event.detail==='progress')refreshPassport();});
  if(!path.includes('/missions/')){
    if(path==='/dashboard/'&&journey.next){const hero=main.querySelector('.hero');if(hero){hero.querySelector('h1').textContent='Prepare for Takeoff';hero.querySelector('p').textContent='Next: '+info[journey.next][0];const link=hero.querySelector('a');if(link){link.textContent='Continue Mission';link.href='/dashboard/missions/';}}}
    if(path.includes('/studio/academy/'))await academy(journey);
    return;
  }
  const daily=main.querySelector('.panel');const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Daily flight routine';details.append(summary,daily);main.append(details);daily.querySelector('p:last-child').textContent='Your self-reported daily routine is saved to your private workspace.';
  const panel=document.createElement('section');panel.className='panel journey-card';main.insertBefore(panel,details);
  function draw(message=''){
    panel.replaceChildren();const node=(tag,text,parent=panel)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.append(el);return el;};
    node('div','YOUR FIRST MISSION').className='eyebrow';node('h1','Prepare for Takeoff');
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
    if(['brief','script','record'].includes(selected)&&!journey.completed[selected])button(selected==='brief'?'I completed the course':selected==='script'?'My script is ready':'I recorded my video',async()=>{await update({step:selected});});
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
  const ids=['a','e','r','record','list'],track=document.getElementById('track');let lessons=journey.lessons;
  function draw(){const current=track.value;document.querySelectorAll('[data-example]').forEach(el=>el.hidden=el.dataset.example!==current);document.querySelectorAll('[data-complete]').forEach(el=>el.checked=lessons[current].includes(el.dataset.complete));document.querySelectorAll('[data-prompt]').forEach(el=>el.href='/dashboard/studio/prompts/?path='+current);document.getElementById('progressText').textContent=lessons[current].length+' of 5 lessons completed · saved to your workspace';document.getElementById('academyProgress').style.width=lessons[current].length*20+'%';document.getElementById('trackIntro').textContent=current==='business'?'Build your business development skills.':'Build your travel marketing skills.';}
  track.onchange=draw;document.querySelectorAll('[data-complete]').forEach(el=>el.onchange=async()=>{if(!el.checked){el.checked=true;return;}el.disabled=true;try{const result=await request('/api/member',{action:'journey',lesson:el.dataset.complete,track:track.value});lessons=result.lessons;draw();}catch(error){el.checked=false;document.getElementById('progressText').textContent=error.message;}finally{el.disabled=false;}});
  // Offer an explicit import, so a shared browser's local course is never silently attributed to this member.
  try{const legacy=JSON.parse(localStorage.getItem('tpx-academy-v1'));if(legacy&&['travel','business'].some(t=>legacy[t]?.length)){const b=document.createElement('button');b.textContent='Import my previous course progress';b.onclick=async()=>{b.disabled=true;try{for(const t of ['travel','business'])for(const lesson of ids.filter(id=>legacy[t]?.includes(id))){const result=await request('/api/member',{action:'journey',lesson,track:t});lessons=result.lessons;}draw();b.remove();}catch(error){b.disabled=false;document.getElementById('progressText').textContent=error.message;}};document.getElementById('progressText').after(b);}}catch{}
  document.querySelectorAll('p').forEach(p=>{if(p.textContent.includes('Lesson progress is saved in this browser'))p.textContent='Lesson progress is saved to your authenticated workspace.';});draw();
}
