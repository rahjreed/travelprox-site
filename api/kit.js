import {previewOnly,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {trustedPreviewOrigin} from '../server/admin.js';
import {kitStatus,startKit,finishKit,disconnectKit,kitTags,configureKit,drainKit} from '../server/kit.js';
export const config={maxDuration:60};
export const createHandler=({identity=authenticate,connect=database,request=fetch}={})=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  try{
    previewOnly();if(!['GET','POST'].includes(req.method))throw new HttpError(405,'method-not-allowed');
    if(req.method==='GET'&&req.query?.callback==='1'){
      const cookie=(req.headers.cookie||'').split(';').map(value=>value.trim()).find(value=>value.startsWith('__Host-tpx-kit='))?.slice('__Host-tpx-kit='.length);
      res.setHeader('Set-Cookie','__Host-tpx-kit=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
      await finishKit(await connect(),req.query.state,req.query.code,cookie,request);res.setHeader('Location','/dashboard/business/leads/?kit=connected');return res.status(303).end();
    }
    const user=await identity(req),db=await connect();if(req.method==='GET')return res.status(200).json(await kitStatus(db,user.uid));
    if(!trustedPreviewOrigin(req.headers?.origin))throw new HttpError(403,'invalid-origin');
    const input=body(req,['action','settings','revision','acknowledged']);
    const fields=input.action==='settings'?['action','settings','revision','acknowledged']:['action'];if(Object.keys(input).some(k=>!fields.includes(k)))throw new HttpError(400,'unexpected-field');
    if(input.action==='disconnect')return res.status(200).json(await disconnectKit(db,user.uid,request));
    if(input.action==='tags')return res.status(200).json(await kitTags(db,user.uid,request));
    if(input.action==='settings')return res.status(200).json(await configureKit(db,user.uid,input,request));
    if(input.action==='sync')return res.status(200).json(await drainKit(db,user.uid,request));
    if(input.action!=='connect')throw new HttpError(400,'invalid-action');
    const result=await startKit(db,user.uid,req.headers.origin);res.setHeader('Set-Cookie','__Host-tpx-kit='+result.nonce+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600');return res.status(200).json({url:result.url});
  }catch(error){return res.status(error instanceof HttpError?error.status:503).json({error:error instanceof HttpError?error.message:'service-unavailable'});}
};
export default createHandler();
