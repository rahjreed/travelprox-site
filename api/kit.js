import {previewOnly,body,HttpError} from '../server/http.js';
import {authenticate} from '../server/identity.js';
import {database} from '../server/firestore.js';
import {kitStatus,startKit,finishKit,disconnectKit} from '../server/kit.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  try{
    previewOnly();if(!['GET','POST'].includes(req.method))throw new HttpError(405,'method-not-allowed');
    if(req.method==='GET'&&req.query?.callback==='1'){
      const cookie=(req.headers.cookie||'').split(';').map(value=>value.trim()).find(value=>value.startsWith('__Host-tpx-kit='))?.slice('__Host-tpx-kit='.length);
      if(!cookie||cookie!==req.query.state)throw new HttpError(400,'invalid-oauth-state');
      await finishKit(await database(),req.query.state,req.query.code,cookie);res.setHeader('Set-Cookie','__Host-tpx-kit=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');res.setHeader('Location','/dashboard/business/leads/?kit=connected');return res.status(303).end();
    }
    const user=await authenticate(req),db=await database();if(req.method==='GET')return res.status(200).json(await kitStatus(db,user.uid));
    const input=body(req,['action']);if(input.action==='disconnect')return res.status(200).json(await disconnectKit(db,user.uid));
    if(input.action!=='connect')throw new HttpError(400,'invalid-action');
    const result=await startKit(db,user.uid);res.setHeader('Set-Cookie','__Host-tpx-kit='+result.nonce+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600');return res.status(200).json({url:result.url});
  }catch(error){return res.status(error instanceof HttpError?error.status:503).json({error:error instanceof HttpError?error.message:'service-unavailable'});}
}
