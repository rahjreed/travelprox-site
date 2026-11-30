import {endpoint,body,HttpError} from '../server/http.js';
import {database} from '../server/firestore.js';
import {readPublication,recordMarketing,resolveSmartLink} from '../server/public-marketing.js';
export const createHandler=({connect=database}={})=>endpoint(['GET','POST'],async req=>{
  const db=await connect();
  if(req.method==='GET')return req.query?.linkId?resolveSmartLink(db,req.query.id,req.query.linkId):readPublication(db,req.query?.id);
  const input=body(req,['action','id','eventId','source','answers','name','email','contactConsent','marketingConsent'],16000);
  if(!['view','submit'].includes(input.action))throw new HttpError(400,'invalid-action');
  return recordMarketing(db,input);
});
export default createHandler();
