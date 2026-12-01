import {endpoint,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {journey} from '../server/journey.js';
import {activity} from '../server/activity.js';
import {readMemberState,saveMemberState,updateProfile,listLeads,updateLead,publishAsset,marketingAnalytics,listResponses} from '../server/member.js';
export const createHandler=({identity=authenticate,connect=database}={})=>endpoint(['GET','POST'],async req=>{
  const user=await identity(req),db=await connect();
  if(req.method==='GET') {
    if(req.query?.action==='leads')return listLeads(db,user.uid,req.query.after);
    if(req.query?.action==='analytics')return marketingAnalytics(db,user.uid);
    if(req.query?.action==='responses')return listResponses(db,user.uid,req.query.after);
    if(!req.query?.action||req.query.action==='state')return readMemberState(db,user.uid);
    throw new HttpError(400,'invalid-action');
  }
  const input=body(req,['action','resource','data','revision','name','company','objective','id','status','notes','follow','type','quizId','publish','operation','kind','lesson','track','token','answer','recording','fields'],750000);
  const actions={activity:['action','operation','kind','lesson','track','token','answer','recording','fields'],journey:['action','operation','lesson','answer'],save:['action','resource','data','revision'],profile:['action','name','company','objective'],lead:['action','id','status','notes','follow','revision'],publish:['action','type','quizId','publish']};
  if(!Object.hasOwn(actions,input.action)||Object.keys(input).some(key=>!actions[input.action].includes(key)))throw new HttpError(400,'invalid-action');
  return ({activity,journey,save:saveMemberState,profile:updateProfile,lead:updateLead,publish:publishAsset})[input.action](db,user.uid,input);
});
export default createHandler();
