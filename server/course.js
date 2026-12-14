import {randomUUID,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {memberContext} from './member.js';
import {readSnapshot} from './firestore.js';
import {chapters} from '../public/member/course-v2/course-content.js';
import {exerciseDefinitions} from '../public/member/course-v2/exercises.js';
import {examKeys} from './course-key.js';
export const COURSE_VERSION='tpx-no-crash-2026-12-v1';
const lessons=new Set(chapters.flatMap(c=>c.lessons.map(l=>l.id)));
const sectionIds=chapters.map(c=>c.id);
const empty=()=>({lessons:[],passed:{},best:{},active:{},attempts:{},certificate:null});
const own=(obj,key)=>Object.hasOwn(obj,key);
const fingerprint=answers=>createHash('sha256').update(JSON.stringify(Object.keys(answers).sort().map(k=>[k,answers[k]]))).digest('hex');
async function context(tx,uid){const ctx=await memberContext(tx,uid);return {...ctx,course:ctx.path+'/members/'+uid+'/courses/'+COURSE_VERSION};}
const stateView=s=>({version:COURSE_VERSION,lessons:s.lessons,passed:s.passed,best:s.best,certificate:s.certificate});
function examId(id){if(typeof id!=='string'||!own(examKeys,id))throw new HttpError(400,'invalid-course-assessment');}
function answerMap(id,answers,complete=false){examId(id);const questions=examKeys[id];if(!answers||typeof answers!=='object'||Array.isArray(answers)||Object.keys(answers).some(k=>!questions.some(q=>q.id===k&&Number.isInteger(answers[k])&&answers[k]>=0&&answers[k]<q.choices.length))||complete&&Object.keys(answers).length!==questions.length)throw new HttpError(400,'course-answers-required');return answers;}
function exerciseData(id,data){
 if(!own(exerciseDefinitions,id)||!data||typeof data!=='object'||Array.isArray(data)||Buffer.byteLength(JSON.stringify(data))>40000)throw new HttpError(400,'invalid-course-exercise');
 const def=exerciseDefinitions[id];
 if(def.items){if(Object.keys(data).some(k=>k!=='selected')||!Array.isArray(data.selected)||new Set(data.selected).size!==data.selected.length||data.selected.some(i=>!Number.isInteger(i)||i<0||i>=def.items.length))throw new HttpError(400,'invalid-course-exercise');return;}
 if(Object.keys(data).some(k=>!def.fields.some(f=>f.name===k)))throw new HttpError(400,'invalid-course-exercise');
 for(const [key,value]of Object.entries(data)){const f=def.fields.find(f=>f.name===key);if(f.type==='number'){if(!Number.isFinite(value)||value<f.min||value>f.max||Math.abs((value-f.min)/f.step-Math.round((value-f.min)/f.step))>0.00001)throw new HttpError(400,'invalid-course-exercise');}else if(typeof value!=='string'||value.length>(f.type==='textarea'?2500:500)||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)||f.type==='select'&&!f.options.includes(value))throw new HttpError(400,'invalid-course-exercise');else if(/[^\s@]+@[^\s@]+\.[^\s@]+|\+?\d[\d ()-]{7,}\d/.test(value))throw new HttpError(400,'course-use-fictional-examples');}
}
export async function courseState(db,uid,version){
 if(version!==COURSE_VERSION)throw new HttpError(409,'course-version-changed');
 return readSnapshot(db,async tx=>{const ctx=await context(tx,uid),s=await tx.get(ctx.course)||empty(),rows=await tx.list(ctx.course+'/exercises',{limit:100});return {...stateView(s),exercises:Object.fromEntries(rows.map(r=>[r.id,{data:r.data.data,revision:r.data.revision}]))};});
}
export async function courseAction(db,uid,input){
 const {operation,version}=input;if(version!==COURSE_VERSION)throw new HttpError(409,'course-version-changed');
 const fields={lesson:['lessonId'],exam:['sectionId','reset','requestId'],draft:['sectionId','attemptId','answers','revision'],submit:['sectionId','attemptId','answers'],exercise:['exerciseId','data','revision']};
 if(!own(fields,operation)||Object.keys(input).some(k=>!['operation','version',...fields[operation]].includes(k)))throw new HttpError(400,'invalid-course-action');
 if(['exam','draft','submit'].includes(operation))examId(input.sectionId);
 if(operation==='lesson'&&!lessons.has(input.lessonId))throw new HttpError(400,'invalid-course-lesson');
 if(['draft','submit'].includes(operation)){if(typeof input.attemptId!=='string'||!/^[-a-f0-9]{36}$/.test(input.attemptId))throw new HttpError(400,'invalid-course-attempt');answerMap(input.sectionId,input.answers,operation==='submit');}
 if(['draft','exercise'].includes(operation)&&(!Number.isSafeInteger(input.revision)||input.revision<0))throw new HttpError(400,'invalid-course-revision');
 if(operation==='exercise')exerciseData(input.exerciseId,input.data);
 if(operation==='exam'&&(typeof input.reset!=='boolean'||typeof input.requestId!=='string'||!/^[-a-f0-9]{36}$/.test(input.requestId)))throw new HttpError(400,'invalid-course-attempt');
 return db.runTransaction(async tx=>{
  const ctx=await context(tx,uid),s=await tx.get(ctx.course)||empty();
  if(operation==='lesson'){if(!s.lessons.includes(input.lessonId)){s.lessons.push(input.lessonId);tx.set(ctx.course,s);}return stateView(s);}
  if(operation==='exercise'){const path=ctx.course+'/exercises/'+input.exerciseId,old=await tx.get(path);if((old?.revision||0)!==input.revision)throw new HttpError(409,'course-save-conflict');const next={data:input.data,revision:input.revision+1};tx.set(path,next);return next;}
  const id=input.sectionId;
  if(id==='final'&&!sectionIds.every(id=>s.passed[id]===true))throw new HttpError(403,'course-final-locked');
  if(operation==='exam'){
   const activeId=s.active[id],active=activeId?await tx.get(ctx.course+'/attempts/'+activeId):null;
   // Idempotent start/retake after a lost response, without replacing another request's new active attempt.
   const receiptPath=ctx.course+'/starts/'+input.requestId,receipt=await tx.get(receiptPath),prior=receipt?await tx.get(ctx.course+'/attempts/'+receipt.attemptId):null;
   let attempt=active;
   if(prior){if(receipt.sectionId!==id)throw new HttpError(409,'course-attempt-conflict');attempt=prior;}
   else if(!active||input.reset){attempt={id:randomUUID(),sectionId:id,answers:{},revision:0,submitted:false,createdAt:new Date().toISOString()};s.active[id]=attempt.id;s.attempts[id]=(s.attempts[id]||0)+1;tx.set(ctx.course+'/attempts/'+attempt.id,attempt,true);tx.set(ctx.course,s);}
   if(!receipt)tx.set(receiptPath,{attemptId:attempt.id,sectionId:id},true);
   return {attemptId:attempt.id,revision:attempt.revision,questions:examKeys[id].map(({id,question,choices})=>({id,question,choices})),answers:attempt.answers,...(attempt.submitted?{result:attempt.result}:{})};
  }
  const path=ctx.course+'/attempts/'+input.attemptId,attempt=await tx.get(path);
  if(!attempt||attempt.sectionId!==id)throw new HttpError(404,'course-attempt-unavailable');
  if(attempt.submitted){if(operation==='submit'&&attempt.fingerprint===fingerprint(input.answers))return attempt.result;throw new HttpError(409,'course-attempt-submitted');}
  if(s.active[id]!==attempt.id)throw new HttpError(409,'course-attempt-replaced');
  if(operation==='draft'){if(attempt.revision!==input.revision)throw new HttpError(409,'course-save-conflict');const revision=attempt.revision+1;tx.set(path,{...attempt,answers:input.answers,revision});return {revision};}
  const questions=examKeys[id],score=questions.reduce((sum,q)=>sum+(input.answers[q.id]===q.correctIndex?1:0),0),passed=score>=(id==='final'?20:8);
  const result={score,passed,feedback:questions.map(({id,correctIndex,explanation})=>({id,correctIndex,explanation}))},at=new Date().toISOString();
  s.best[id]=Math.max(s.best[id]||0,score);if(passed)s.passed[id]=true;
  if(id==='final'&&passed&&!s.certificate&&!ctx.profile.name?.trim())throw new HttpError(409,'course-profile-name-required');
  if(id==='final'&&passed&&!s.certificate)s.certificate={name:ctx.profile.name?.trim()||'TPX Learner',date:at.slice(0,10),id:'TPX-'+randomUUID().toUpperCase(),version:COURSE_VERSION,issuedAt:at};
  tx.set(path,{...attempt,answers:input.answers,submitted:true,revision:attempt.revision+1,fingerprint:fingerprint(input.answers),result,submittedAt:at});tx.set(ctx.course,s);return result;
 });
}
