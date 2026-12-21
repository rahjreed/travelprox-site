import './universal-quiz.js';
export async function mountPublicQuiz(app,{quizId,embedded=false}={}){
const ui=window.tpxQuizUI,params=new URLSearchParams(location.search),source=(params.get('utm_source')||'direct').slice(0,80),eventId=crypto.randomUUID();
let id=quizId||params.get('id'),publicationRevision;
const pageTitle=embedded?'h2':'h1',sectionTitle=embedded?'h3':'h2';
const el=(tag,text,parent=app,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;};
let quiz,step=0,answers=[],draft={name:'',email:'',contact:false,marketing:false},busy=false,pending=null;
function button(text,fn,parent=app,cls='quiz-primary'){const b=el('button',text,parent,cls);b.type='button';b.onclick=fn;return b;}
function focusHeading(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});if(embedded)heading.scrollIntoView({block:'center'});else window.scrollTo(0,0);}
function progress(parent,done,label){
 const top=el('div',undefined,parent,'quiz-progress-label');el('span',label,top);el('span',Math.round(done/quiz.questions.length*100)+'%',top);
 const bar=el('div',undefined,parent,'quiz-progress');bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Quiz progress');bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax',String(quiz.questions.length));bar.setAttribute('aria-valuenow',String(done));el('span',undefined,bar).style.width=(done/quiz.questions.length*100)+'%';
}
function draw(){
 app.replaceChildren();
 const title=el('div',undefined,app,'quiz-title-block');el('p',quiz.brand||'Travel quiz',title,'quiz-kicker');el(pageTitle,quiz.title,title);if(!step&&quiz.intro)el('p',quiz.intro,title,'quiz-intro');
 const body=el('div',undefined,app,'quiz-body');
 if(step<quiz.questions.length){
  progress(body,step,'Question '+(step+1)+' of '+quiz.questions.length);
  const q=quiz.questions[step],heading=el(sectionTitle,q.text,body,'quiz-question'),choices=el('div',undefined,body,'quiz-choices');
  q.options.forEach((option,index)=>{
   ui.option(choices,option,answers[step]===index,()=>{answers=answers.slice(0,step);answers[step]=index;step++;draw();});
  });
  if(step)button('← Previous question',()=>{step--;draw();},body,'quiz-back');
  el('p','Your name, email and permission for quiz-related follow-up are required to view your result. Promotional emails are optional.',body,'quiz-note');
  focusHeading(heading);return;
 }
 progress(body,quiz.questions.length,'Questions complete');
 el('span','✓',body,'quiz-result-mark');const heading=el(sectionTitle,quiz.type==='business'?'Unlock your business profile':'Unlock your travel profile',body,'quiz-question');
 el('p','Enter your name and email to view your personalized result and allow the quiz host to follow up about your answers.',body,'quiz-intro');
 const form=el('form',undefined,body,'quiz-contact-form'),fields=el('div',undefined,form,'quiz-fields');
 const name=el('input',undefined,el('label','Your name (required)',fields));name.name='name';name.autocomplete='name';name.maxLength=150;name.required=true;name.value=draft.name;name.placeholder='Full name';
 const email=el('input',undefined,el('label','Email address (required)',fields));email.name='email';email.type='email';email.autocomplete='email';email.maxLength=254;email.required=true;email.value=draft.email;email.placeholder='you@example.com';
 const contactLabel=el('label',undefined,form,'quiz-consent'),contact=el('input',undefined,contactLabel);contact.type='checkbox';contact.required=true;contact.checked=draft.contact;contactLabel.append(document.createTextNode(' I agree to be contacted by '+(quiz.brand||'the quiz host')+' about my quiz and travel or business interests (required).'));
 const marketingLabel=el('label',undefined,form,'quiz-consent'),marketing=el('input',undefined,marketingLabel);marketing.type='checkbox';marketing.checked=draft.marketing;marketingLabel.append(document.createTextNode(' I separately agree to receive marketing emails (optional).'));
 function remember(){draft={name:name.value,email:email.value,contact:contact.checked,marketing:marketing.checked};}
 const submit=el('button','Show my results ↗',form,'quiz-primary');submit.type='submit';
 const status=el('p','',form,'quiz-feedback');status.role='status';status.setAttribute('aria-live','polite');
 const back=button('← Previous question',()=>{remember();step--;draw();},body,'quiz-back');
 form.onsubmit=async event=>{
  event.preventDefault();if(busy)return;remember();
  if(!name.value.trim()||!email.value.trim()||!contact.checked){status.textContent='Enter your name and email and confirm contact permission.';return;}
  if(!form.reportValidity())return;
  const payload={action:'submit',id,eventId,source,answers:[...answers],name:name.value.trim(),email:email.value.trim(),contactConsent:contact.checked,marketingConsent:marketing.checked,...(publicationRevision?{publicationRevision}:{})};
  if(pending&&JSON.stringify(pending)!==JSON.stringify(payload)){status.textContent='Please retry with the same submitted answers and contact details, or reload to start a new response.';return;}
  pending=payload;busy=true;submit.disabled=true;back.disabled=true;for(const input of form.querySelectorAll('input'))input.disabled=true;status.textContent='Preparing your result…';
  try{
   let identityHeaders={};try{const {visitorHeaders}=await import('./visitor.js');identityHeaders=await visitorHeaders();}catch{}
   const response=await fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json',...identityHeaders},body:JSON.stringify(pending)});
   if(response.status===429){
    const delay=Number(response.headers.get('Retry-After'));
    throw Error(Number.isInteger(delay)&&delay>0&&delay<=60?'Please wait '+delay+' seconds before trying again. Your answers are still here.':'Too many requests. Please wait a minute and try again. Your answers are still here.');
   }
   const data=await response.json();
   if(!response.ok){if(response.status===400)pending=null;throw Error(data.error==='funnel-publication-changed'?'This quiz was updated. Reload to start the current version.':data.error==='invalid-contact'?'Enter a valid name and email address.':data.error==='contact-consent-required'?'Please confirm contact permission.':'Your result could not be saved. Please try again.');}
   app.replaceChildren();const result=el('div',undefined,app,'quiz-result');const check=el('span','✓',result,'quiz-result-mark');check.setAttribute('aria-hidden','true');el('p','YOUR PERSONALIZED RESULT',result,'quiz-kicker');const resultHeading=el(pageTitle,data.result.title,result);el('p',data.result.description,result,'quiz-result-description');
   if(data.result.cta){const next=el('div',undefined,app,'quiz-next');el('h2','Your next step',next);el('p',data.result.cta,next);}
   ui.resultExtras(result,data.result);el('p','Thank you! Your answers and contact permission were recorded.',app,'quiz-success');focusHeading(resultHeading);
  }catch(error){status.textContent=error.message;submit.disabled=false;back.disabled=false;for(const input of form.querySelectorAll('input'))input.disabled=false;}
  finally{busy=false;}
 };
 focusHeading(heading);
}
try{
 const segments=location.pathname.split('/').filter(Boolean),slug=segments.length>1&&segments[0]!=='q'?segments[0]:'';
 const response=await fetch(id?'/api/public?id='+encodeURIComponent(id):'/api/public?funnelQuiz=true&slug='+encodeURIComponent(slug),{cache:'no-store'});if(!response.ok)throw Error('This quiz is not currently available.');
 const data=await response.json();if(data.type!=='quiz')throw Error('Quiz unavailable.');id=data.publicationId||id;publicationRevision=data.publicationRevision;quiz=data.data;app.classList.add('universal-quiz');ui.colors(app,quiz.primary,quiz.accent);
 if(!embedded){
  document.getElementById('quizBrand').textContent=quiz.brand||'Travel quiz';document.getElementById('quizCredit').hidden=quiz.whiteLabel===true;
  document.title=quiz.title+(quiz.brand?' | '+quiz.brand:'');
 }
 draw();
 fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'view',id,eventId:crypto.randomUUID(),source})}).catch(()=>{});
}catch(error){app.replaceChildren();el(pageTitle,'Quiz unavailable');el('p',error.message);}
}
const quizPage=document.getElementById('quiz');
if(quizPage)await mountPublicQuiz(quizPage);
