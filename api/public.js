import {endpoint,body,HttpError} from '../server/http.js';
import {database} from '../server/firestore.js';
import {readPublication,recordMarketing,resolveSmartLink} from '../server/public-marketing.js';
import {authenticate} from '../server/identity.js';
import {hostPublicationStore} from '../server/domain-routing.js';
import {customerCacheHeaders} from '../server/domain-hosts.js';
import {readBlog} from '../server/blog.js';
import {funnelPublicationForPath} from '../server/funnels.js';
export const createHandler=({connect=database,identity=authenticate}={})=>{
 const handler=endpoint(['GET','POST'],async req=>{
  const scoped=hostPublicationStore(await connect(),req),db=scoped.db;
  if(req.query?.resource==='blog'){
    if(scoped.custom)throw new HttpError(404,'publication-unavailable');
    if(req.method!=='GET')throw new HttpError(405,'method-not-allowed');
    return readBlog(db,req.query.slug,req.query.after);
  }
  if(req.method==='GET'){
    if(req.query?.linkId)return resolveSmartLink(db,req.query.id,req.query.linkId);
    if(scoped.custom&&!req.query?.id){
      return db.runTransaction(async(tx,route)=>{
        const publicationId=await funnelPublicationForPath(tx,route,req.query?.slug||'',req.query?.funnelQuiz==='true');
        const result=await readPublication({runTransaction:fn=>fn(tx)},publicationId);
        return {...result,publicationId};
      });
    }
    return readPublication(db,req.query?.id);
  }
  const input=body(req,['action','id','eventId','source','answers','name','email','contactConsent','marketingConsent','publicationRevision'],16000);
  if(!['view','submit'].includes(input.action))throw new HttpError(400,'invalid-action');
  const visitor=req.headers?.authorization?await identity(req):null;
  return recordMarketing(db,input,visitor);
 });
 return (req,res)=>{
   for(const [key,value] of Object.entries(customerCacheHeaders))res.setHeader(key,value);
   return handler(req,res);
 };
};
export default createHandler();
