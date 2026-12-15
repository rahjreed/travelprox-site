import {HttpError} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
import {nttsQuiz} from './ntts-quiz.js';
import {publishAsset,memberContext,validateQuizzes} from './member.js';
import {isDeepStrictEqual} from 'node:util';
import {readPublication} from './public-marketing.js';
const path='platformWorkspaces/ntts';
const compatible=q=>q?.id===nttsQuiz.id&&isDeepStrictEqual(q.questions,nttsQuiz.questions);
export async function nttsPublication(db){
 const entry=await db.runTransaction(tx=>tx.get(path));
 if(!entry?.previewEnabled)throw new HttpError(404,'ntts-preview-not-enabled');
 const id=entry.workspaceId+'_'+nttsQuiz.id;
 const stored=await db.runTransaction(tx=>tx.get('published/'+id));
 if(stored?.ownerUid!==entry.ownerUid||stored?.workspaceId!==entry.workspaceId||!compatible(stored.data))throw new HttpError(409,'ntts-quiz-requires-review');
 return {...await readPublication(db,id),publicationId:id};
}
export async function configureNttsPreview(db,uid,input){
 if(!Number.isSafeInteger(input.revision)||typeof input.enabled!=='boolean'||typeof input.reason!=='string'||input.reason.trim().length<5)throw new HttpError(400,'invalid-ntts-change');
 return db.runTransaction(async tx=>{
  await requireSuperAdmin(tx,uid);const entry=await tx.get(path);
  if(!entry||entry.revision!==input.revision)throw new HttpError(409,'ntts-conflict');
  const quizState=await tx.get('workspaces/'+entry.workspaceId+'/state/quizzes');
  if(input.enabled&&!quizState?.data?.some(compatible))throw new HttpError(409,'ntts-quiz-requires-review');
  await publishAsset({runTransaction:fn=>fn(tx)},entry.ownerUid,{type:'quiz',quizId:nttsQuiz.id,publish:input.enabled});
  const next={...entry,previewEnabled:input.enabled,revision:entry.revision+1};tx.set(path,next);audit(tx,uid,'ntts-preview-'+(input.enabled?'enabled':'disabled'),entry.workspaceId,{reason:input.reason.trim(),revision:next.revision});return next;
 });
}

// Bind NTTS to the signed-in platform owner's existing First Class workspace.
// This is a private, additive setup; no membership, site, domain or publication is changed.
async function ownerContext(tx,uid){
 await requireSuperAdmin(tx,uid);
 const context=await memberContext(tx,uid,true);
 if(!['first','first_arcade'].includes(context.entitlements.plan))throw new HttpError(403,'ntts-first-class-required');
 return context;
}
export async function ownerNttsStatus(db,uid){
 return db.runTransaction(async tx=>{
  const context=await ownerContext(tx,uid),entry=await tx.get(path);
  if(entry&&(entry.ownerUid!==uid||entry.workspaceId!==context.workspaceId))return {state:'assigned-elsewhere',previewEnabled:false};
  if(!entry)return {state:'available',previewEnabled:false};
  const quiz=await tx.get(context.path+'/state/quizzes');
  return {state:'connected',previewEnabled:entry.previewEnabled===true,quizReady:!!quiz?.data?.some(compatible),revision:entry.revision};
 });
}
export async function attachOwnerNtts(db,uid,input){
 if(!input||Object.keys(input).some(k=>k!=='reason')||typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>300)throw new HttpError(400,'audit-reason-required');
 return db.runTransaction(async tx=>{
  const context=await ownerContext(tx,uid),entry=await tx.get(path),quizPath=context.path+'/state/quizzes';
  if(entry){
   if(entry.ownerUid!==uid||entry.workspaceId!==context.workspaceId)throw new HttpError(409,'ntts-already-assigned');
   return {state:'connected',previewEnabled:entry.previewEnabled===true,revision:entry.revision};
  }
  const [current,publication]=await Promise.all([tx.get(quizPath),tx.get('published/'+context.workspaceId+'_'+nttsQuiz.id)]);
  const drafts=current?.data||[];
  const existing=drafts.find(q=>q.id===nttsQuiz.id);
  // An existing publication or customized quiz with this reserved ID must be reviewed, not replaced.
  if(publication||(existing&&!isDeepStrictEqual(existing,nttsQuiz)))throw new HttpError(409,'ntts-quiz-conflict');
  const next=existing?drafts:[...drafts,structuredClone(nttsQuiz)];
  validateQuizzes(next,context.entitlements.funnels);
  const at=new Date().toISOString();
  if(!existing)tx.set(quizPath,{data:next,revision:(current?.revision||0)+1,updatedAt:at});
  tx.set(path,{workspaceId:context.workspaceId,ownerUid:uid,brand:'No Time to Share',publicDomain:'NoTimeToShare.com',sourceRepository:'rahjreed/MLM',sourceCommit:'fefe11b9578cb70b32a49b53bd83e624d04bd0a9',previewEnabled:false,revision:1,assignedAt:at,assignmentMode:'existing-owner'},true);
  audit(tx,uid,'ntts-owner-workspace-connected',context.workspaceId,{reason:input.reason.trim(),assignmentMode:'existing-owner'});
  return {state:'connected',previewEnabled:false,revision:1};
 });
}
