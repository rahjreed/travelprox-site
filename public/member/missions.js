import {request} from './client.js';
import {itineraryExperience} from './itinerary.js';
export async function missionExperience(){
  const journey=await itineraryExperience();
  if(location.pathname.includes('/studio/academy/'))await academy(journey);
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
