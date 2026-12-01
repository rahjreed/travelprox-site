import {memberContext} from './member.js';
import {HttpError} from './http.js';

export const journeySteps=['brief','quiz','website','publish','script','record','links'];
const manual=new Set(['brief','script','record']);
// Progress and the reward ledger live outside the generic client-writable progress document.
export async function journey(db,uid,{step,lesson,track}={}) {
  if(step!==undefined&&!manual.has(step))throw new HttpError(400,'invalid-mission-step');
  if(lesson!==undefined&&(!['a','e','r','record','list'].includes(lesson)||!['travel','business'].includes(track)))throw new HttpError(400,'invalid-lesson');
  return db.runTransaction(async tx=>{
    const context=await memberContext(tx,uid),path=context.path+'/state/journey';
    const [stored,progress,quizzes,website,links]=await Promise.all(['journey','progress','quizzes','website','links'].map(key=>tx.get(context.path+'/state/'+key)));
    const data=stored||{completed:{},rewards:{},lessons:{travel:[],business:[]}};
    const before=JSON.stringify(stored);
    const business=context.entitlements.funnels>0;
    const eligible=journeySteps.filter(id=>business||!['quiz','website','publish','links'].includes(id));
    const quizIds=(quizzes?.data||[]).map(q=>q.id),connected=quizIds.includes(website?.data?.quiz);
    const [siteLive,quizLive]=await Promise.all([tx.get('published/'+context.workspaceId+'_site'),connected?tx.get('published/'+context.workspaceId+'_'+website.data.quiz):null]);
    if(lesson&&!data.lessons[track].includes(lesson))data.lessons[track].push(lesson);
    const detected={brief:Object.values(data.lessons).some(ids=>ids.length===5),quiz:quizIds.length>0,website:connected,publish:!!(siteLive&&quizLive&&siteLive.data?.quiz===website.data.quiz),script:progress?.data?.missions?.[0]===true,record:progress?.data?.missions?.[1]===true,links:(links?.data||[]).some(link=>link.type==='site'?!!siteLive:quizIds.includes(link.quizId))};
    const now=new Date().toISOString();
    for(const id of eligible)if(detected[id])data.completed[id] ||= now;
    if(step){if(!eligible.includes(step))throw new HttpError(403,'plan-feature-required');data.completed[step] ||= now;}
    // Each milestone contributes once, even across retries, devices, and plan changes.
    for(const id of eligible)if(data.completed[id]&&!Object.hasOwn(data.rewards,id))data.rewards[id]=(['script','record'].includes(id)&&detected[id])?0:25;
    const result={...data,eligible,next:eligible.find(id=>!data.completed[id])||null,xp:Object.values(data.rewards).reduce((sum,n)=>sum+n,0)};
    if(JSON.stringify(data)!==before)tx.set(path,data);
    return result;
  });
}
