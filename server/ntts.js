import {HttpError} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
import {nttsQuiz} from './ntts-quiz.js';
import {publishAsset} from './member.js';
import {readPublication} from './public-marketing.js';
const path='platformWorkspaces/ntts';
const compatible=q=>q?.id===nttsQuiz.id&&JSON.stringify(q.questions)===JSON.stringify(nttsQuiz.questions);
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
