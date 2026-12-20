import {ready,request,logout} from '../client.js';
import {mountCourse} from './course.js';
import {createCourseAdapter} from './adapter.js';
const embedded=new URLSearchParams(location.search).get('embedded')==='1'&&window.parent!==window;
if(embedded)document.documentElement.setAttribute('data-embedded','');
const root=document.getElementById('tpx-course'),status=document.getElementById('course-save-status');
const messages={'course-profile-name-required':'Set your display name in Account, then submit again to issue your personalized certificate.','course-save-conflict':'This draft changed in another tab. Reload before saving.','course-attempt-replaced':'Another tab started a new attempt. Reload this assessment.','course-final-locked':'Pass all twelve chapter assessments first.','course-use-fictional-examples':'Use fictional examples without email addresses or phone numbers.','course-answers-required':'Answer every question before submitting.','course-version-changed':'The course version changed. Reload this page.'};
const call=async(...args)=>{try{return await request(...args);}catch(error){throw Error(messages[error.message]||error.message);}};
try{
 await ready;
 const adapter=createCourseAdapter({call,themeApi:window.tpxWorkspaceTheme,onStatus:(text,error)=>{status.textContent=text;status.dataset.error=error?'true':'false';}});
 document.getElementById('retry-course-save').onclick=async()=>{try{await adapter.retryExercises();status.textContent='Practice drafts saved.';}catch(error){status.textContent=error.message;}};
 document.getElementById('course-logout').onclick=logout;
 const course=await mountCourse(root,{demo:false,theme:window.tpxWorkspaceTheme?.current()||'dark',api:adapter.api,exerciseStore:adapter.exerciseStore});
 const draftStatus=()=>({busy:course.isBusy()||adapter.isSaving(),dirty:status.dataset.error==='true'});
 if(embedded){
   window.tpxWorkspaceStatus=draftStatus;
   window.addEventListener('message',event=>{
     if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='tpx-shell-theme'&&['light','dark'].includes(event.data.value))course.setTheme(event.data.value);
   });
   course.setTheme(window.parent.document.documentElement.dataset.dx1Theme||'dark');
 }
 window.addEventListener('beforeunload',e=>{const state=draftStatus();if(state.busy||state.dirty){e.preventDefault();e.returnValue='';}});
}catch(error){root.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Course unavailable: '+error.message}));}
finally{document.documentElement.style.visibility='visible';}
