/* Disposable preview renderer. No fetch, storage, identity or lead writes. */
(()=>{
 window.tpxQuizPlayer=(root,quiz,{primary='#082f63',accent='#ffc107',brand=quiz.brand}={})=>{
  const ui=window.tpxQuizUI;let step=0,answers=[],details={name:'',email:'',contact:false,marketing:false},complete=false;
  root.classList.add('universal-quiz');ui.colors(root,primary,accent);
  const add=(tag,text,parent,cls)=>ui.add(tag,text,parent,cls);
  function button(text,fn,parent,cls='quiz-back'){const b=add('button',text,parent,cls);b.type='button';b.onclick=fn;return b;}
  function draw(){
   root.replaceChildren();ui.header(root,brand,quiz.title);const body=add('div',undefined,root,'quiz-body');
   if(complete){
    const scores=quiz.results.map(()=>0),votes=answers.map((index,i)=>quiz.questions[i].options[index].result);votes.forEach(i=>scores[i]++);
    const winner=votes.find(i=>scores[i]===Math.max(...scores)),result=quiz.results[winner]||quiz.results[0];
    add('span','✓',body,'quiz-result-mark');add('p','YOUR PERSONALIZED RESULT',body,'quiz-kicker');add('h2',result.title,body,'quiz-question');add('p',result.description,body,'quiz-intro');add('p',quiz.cta||'',body);ui.resultExtras(body,result);
    add('p','Preview only. No information was sent or saved.',body,'quiz-note');button('Retake quiz',()=>{step=0;answers=[];complete=false;details={name:'',email:'',contact:false,marketing:false};draw();},body,'quiz-primary');return;
   }
   ui.progress(body,step,quiz.questions.length,step<quiz.questions.length?'Question '+(step+1)+' of '+quiz.questions.length:'All questions complete');
   if(step<quiz.questions.length){
    const question=quiz.questions[step];add('h2',question.text,body,'quiz-question');if(!step&&quiz.intro)add('p',quiz.intro,body,'quiz-intro');
    const choices=add('div',undefined,body,'quiz-choices');question.options.forEach((option,index)=>ui.option(choices,option.text,answers[step]===index,()=>{answers[step]=index;step++;draw();}));
    if(step)button('‹ Previous question',()=>{step--;draw();},body);
    add('p','Your name, email and quiz-related contact permission are required before results. Marketing emails are optional.',body,'quiz-note');return;
   }
   add('h2',quiz.type==='business'?'Unlock your business profile':'Unlock your travel profile',body,'quiz-question');add('p','Preview only — use sample details. Nothing is transmitted or stored.',body,'quiz-note');
   const form=add('form',undefined,body,'quiz-contact-form'),fields=add('div',undefined,form,'quiz-fields');
   const name=add('input',undefined,add('label','First & last name',fields));name.required=true;name.maxLength=150;name.autocomplete='off';name.value=details.name;
   const email=add('input',undefined,add('label','Email address',fields));email.required=true;email.type='email';email.maxLength=254;email.autocomplete='off';email.value=details.email;
   const consent=(text,checked,required)=>{const label=add('label',undefined,form,'quiz-consent'),input=add('input',undefined,label);input.type='checkbox';input.checked=checked;input.required=required;label.append(document.createTextNode(text));return input;};
   const contact=consent('I agree to quiz-related follow-up from '+(brand||'the quiz host')+' (required).',details.contact,true),marketing=consent('I separately agree to receive marketing emails (optional).',details.marketing,false);
   const remember=()=>details={name:name.value,email:email.value,contact:contact.checked,marketing:marketing.checked};
   const submit=add('button','Show my results ↗',form,'quiz-primary');submit.type='submit';
   form.onsubmit=event=>{event.preventDefault();if(!form.reportValidity()||!name.value.trim())return;remember();complete=true;draw();};
   button('‹ Back to last question',()=>{remember();step--;draw();},body);
  }
  draw();return ()=>{root.replaceChildren();details={name:'',email:'',contact:false,marketing:false};answers=[];};
 };
})();
