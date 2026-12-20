import {request} from './client.js';
import {itineraryExperience} from './itinerary.js';
export async function missionExperience({initialJourney}={}){
  const journey=await itineraryExperience({initialJourney});
  if(location.pathname.includes('/studio/academy/'))await academy(journey);
}
async function academy(journey){
  const track=document.getElementById('track');let lessons=journey.lessons;const pending=new Map();let observer;
  document.querySelectorAll('[data-complete]').forEach(el=>el.closest('label').remove());
  function draw(){
    observer?.disconnect();
    const current=track.value;const sections=Array.from(document.querySelectorAll('[data-lesson]'));const checks=journey.checks||{};const available=sections.filter(section=>checks[section.dataset.lesson]);const total=sections.length;const updateProgress=()=>{const count=sections.filter(section=>lessons[current].includes(section.dataset.lesson)).length;document.getElementById('progressText').textContent=count+' of '+total+' knowledge checks passed · saved to your workspace';document.getElementById('academyProgress').style.width=(total?count/total*100:0)+'%';};
    document.querySelectorAll('[data-example]').forEach(el=>el.hidden=el.dataset.example!==current);
    document.querySelectorAll('[data-prompt]').forEach(el=>el.href='/dashboard/studio/prompts/?path='+current);
    updateProgress();
    for(const section of document.querySelectorAll('[data-lesson]')){
      section.querySelector('[data-check]')?.remove();const id=section.dataset.lesson,form=document.createElement('form');form.dataset.check='true';
      const status=document.createElement('p');status.role='status';
      if(lessons[current].includes(id)){status.textContent='Knowledge check passed · progress saved';form.append(status);section.append(form);continue;}
      if(!checks[id]){status.textContent='This lesson is available to read. Its knowledge check is temporarily unavailable; please refresh later.';form.append(status);section.append(form);continue;}
      const choices=document.createElement('fieldset');choices.className='knowledge-choices';
      const question=document.createElement('legend');question.textContent=checks[id].question;choices.append(question);
      checks[id].options.forEach((text,i)=>{
        const label=document.createElement('label');label.className='knowledge-choice';
        const radio=document.createElement('input');radio.type='radio';radio.name='answer';radio.value=String(i);radio.required=true;
        const letter=document.createElement('span');letter.className='knowledge-letter';letter.textContent=String.fromCharCode(65+i);
        const caption=document.createElement('span');caption.className='knowledge-answer';caption.textContent=text;
        label.append(radio,letter,caption);choices.append(label);
      });
      const heading=document.createElement('p');heading.className='eyebrow';heading.textContent='KNOWLEDGE CHECK '+(sections.indexOf(section)+1)+' OF '+total;
      form.append(heading,choices,status);section.append(form);
      status.textContent='Select an answer.';
      let busy=false,passed=false;
      form.onsubmit=event=>event.preventDefault();
      choices.addEventListener('change',async event=>{
        const radio=event.target;if(!radio.matches('input[type=radio]')||busy||passed)return;
        busy=true;choices.disabled=true;status.textContent='Checking your answer…';status.removeAttribute('data-result');
        choices.querySelectorAll('.knowledge-choice').forEach(el=>el.removeAttribute('data-result'));
        const label=radio.closest('.knowledge-choice');
        try{
          const session=await start(current,id);
          if(!session?.completed){
            if(!session?.token)throw Error('Unable to check your answer. Please try again.');
            await request('/api/member',{action:'activity',kind:'lesson',operation:'finish',lesson:id,track:current,token:session.token,answer:Number(radio.value)});
          }
          if(!lessons[current].includes(id))lessons[current].push(id);
          passed=true;
          if(session.completed){status.textContent='Knowledge check already passed · progress saved';}
          else{label.dataset.result='correct';status.textContent='✓ Correct! Knowledge check passed.';}
          status.dataset.result='correct';
          if(track.value===current){
            updateProgress();
          }
        }catch(error){
          if(error.message==='try-another-answer'){label.dataset.result='incorrect';status.dataset.result='incorrect';status.textContent='✕ Not quite. Try another answer.';}
          else{if(error.message==='activity-session-expired')pending.delete(current+'-'+id);status.textContent=error.message;}
          radio.checked=false;
        }finally{busy=false;choices.disabled=passed;}
      });
    }
    observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&document.visibilityState==='visible')start(current,entry.target.dataset.lesson).catch(()=>{});},{threshold:0.5});
    available.forEach(el=>observer.observe(el));
  }
  function start(current,id){const key=current+'-'+id;if(!pending.has(key))pending.set(key,request('/api/member',{action:'activity',kind:'lesson',operation:'begin',lesson:id,track:current}).catch(error=>{pending.delete(key);throw error;}));return pending.get(key);}
  track.onchange=draw;document.querySelectorAll('p').forEach(p=>{if(p.textContent.includes('Lesson progress is saved in this browser'))p.textContent='Knowledge checks are scored by the server and saved to your authenticated workspace.';});draw();
}
