export const VERSION='tpx-no-crash-2026-12-v1';
const copy=x=>JSON.parse(JSON.stringify(x));
export function createCourseAdapter({call,onStatus=()=>{},themeApi}={}){
 const attempts=new Map(),queues=new Map(),exercises=new Map();let loaded=null,pendingCount=0;
 const post=data=>call('/api/member?action=course',{version:VERSION,...data});
 const serial=(key,work)=>{const previous=queues.get(key)||Promise.resolve();pendingCount++;const pending=previous.catch(()=>{}).then(work).finally(()=>pendingCount--);queues.set(key,pending);return pending;};
 const getState=async()=>{const next=await call('/api/member?action=course&version='+VERSION);loaded=next;for(const [id,row]of Object.entries(next.exercises||{}))if(!exercises.has(id))exercises.set(id,copy(row));return next;};
 const api={getState,completeLesson:lessonId=>post({operation:'lesson',lessonId}),
  async getExam(sectionId,{reset=false}={}){
   const key='exam:'+sectionId;if(queues.has(key))await queues.get(key).catch(()=>{});
   const requestId=crypto.randomUUID(),value=await post({operation:'exam',sectionId,reset,requestId});attempts.set(sectionId,{attemptId:value.attemptId,revision:value.revision});return value;
  },
  saveDraft(sectionId,answers){const context=attempts.get(sectionId);if(!context)return Promise.reject(Error('Reload the assessment before saving.'));const payload=copy(answers);
   return serial('exam:'+sectionId,async()=>{
    onStatus('Saving assessment answers…');try{const value=await post({operation:'draft',sectionId,attemptId:context.attemptId,revision:context.revision,answers:payload});context.revision=value.revision;onStatus('Assessment answers saved.');return value;}
    catch(error){
     // A lost acknowledgement may still have committed. Recover its revision, never blindly overwrite another tab.
     const current=await post({operation:'exam',sectionId,reset:false,requestId:crypto.randomUUID()}).catch(()=>null);
     if(current?.attemptId===context.attemptId&&JSON.stringify(Object.entries(current.answers).sort())===JSON.stringify(Object.entries(payload).sort())){context.revision=current.revision;onStatus('Assessment answers saved.');return {revision:current.revision};}
     onStatus('Answers could not be confirmed. Reload the assessment before continuing.',true);throw error;
    }
   });
  },
  async submitExam(sectionId,answers){const pending=queues.get('exam:'+sectionId);if(pending)await pending;const context=attempts.get(sectionId);if(!context)throw Error('Reload the assessment before submitting.');const result=await post({operation:'submit',sectionId,attemptId:context.attemptId,answers:copy(answers)});onStatus('Assessment result saved.');return result;},
  setTheme:theme=>themeApi?.set(theme)
 };
 const exerciseStore={get:key=>copy(exercises.get(key)?.data||{}),set(key,data){const current=exercises.get(key)||{data:{},revision:0},payload=copy(data);if(JSON.stringify(current.data)===JSON.stringify(payload))return;current.confirmedData??=copy(current.data);current.data=payload;exercises.set(key,current);
  void serial('exercise:'+key,async()=>{if(JSON.stringify(current.data)!==JSON.stringify(payload))return;onStatus('Saving practice draft…');try{const value=await post({operation:'exercise',exerciseId:key,data:payload,revision:current.revision});current.revision=value.revision;current.confirmedData=copy(payload);onStatus('Practice draft saved.');}catch(error){onStatus('Practice draft not saved: '+error.message+'. Keep this page open and retry saving your practice drafts.',true);throw error;}}).catch(()=>{});
 }};
 return {api,exerciseStore,isSaving:()=>pendingCount>0,async flush(){await Promise.all([...queues.values()]);},async retryExercises(){
  const latest=new Map([...exercises].map(([id,value])=>[id,copy(value.data)]));
  // Refresh revisions, then save only this learner's current in-memory work after an explicit retry.
  const state=await call('/api/member?action=course&version='+VERSION);
  for(const [id,data]of latest){const saved=state.exercises?.[id]||{data:{},revision:0},current=exercises.get(id);if(JSON.stringify(saved.data)===JSON.stringify(data)){current.revision=saved.revision;current.confirmedData=copy(data);continue;}if(saved.revision!==current.revision&&JSON.stringify(saved.data)!==JSON.stringify(current.confirmedData))throw Error('This practice draft changed in another tab. Reload before saving.');exercises.set(id,copy(saved));exerciseStore.set(id,data);}await Promise.all([...queues.values()]);
 },get loaded(){return loaded;}};
}
