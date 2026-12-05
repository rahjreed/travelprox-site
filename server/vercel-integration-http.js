import {previewOnly,body,HttpError} from './http.js';
import {integrationConfig,integrationOrigin,startVercelInstallation,finishVercelInstallation,vercelInstallationStatus} from './vercel-integration.js';

const cookieName='__Host-tpx-vercel-install';
const cookie=value=>cookieName+'='+value+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age='+(value?'600':'0');
export const isVercelCallback=req=>req.query?.action==='vercel-callback'||
  (req.method==='GET'&&req.query&&!Object.hasOwn(req.query,'action')&&
    ['code','configurationId'].some(key=>Object.hasOwn(req.query,key)));
export function createVercelAuthHandler({identity,connect,config=integrationConfig,request=fetch}){
  return async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    try{
      previewOnly();
      if(req.headers.host!==new URL(integrationOrigin).host)throw new HttpError(404,'not-found');
      if(isVercelCallback(req)){
        if(req.method!=='GET')throw new HttpError(405,'method-not-allowed');
        const cookies=(req.headers.cookie||'').split(';').map(value=>value.trim()).filter(value=>value.startsWith(cookieName+'='));
        const nonce=cookies.length===1?cookies[0].slice(cookieName.length+1):null;
        const auth=config();
        if(!auth)throw new HttpError(503,'vercel-auth-not-configured');
        // Reject unsolicited callbacks before accessing Firestore.
        if(!nonce||nonce!==req.query.state)throw new HttpError(400,'invalid-vercel-installation');
        const result=await finishVercelInstallation(await connect(),req.query,nonce,auth,request);
        res.setHeader('Set-Cookie',cookie(''));res.setHeader('Location',result.next);return res.status(303).end();
      }
      if(!['GET','POST'].includes(req.method))throw new HttpError(405,'method-not-allowed');
      const user=await identity(req),db=await connect();
      if(req.method==='GET')return res.status(200).json(await vercelInstallationStatus(db,user.uid,config()));
      if(req.headers.origin!==integrationOrigin)throw new HttpError(403,'vercel-installation-origin-denied');
      const input=body(req,['operation']);
      if(input.operation!=='start')throw new HttpError(400,'invalid-operation');
      const result=await startVercelInstallation(db,user.uid,config());
      res.setHeader('Set-Cookie',cookie(result.nonce));return res.status(200).json({url:result.url});
    }catch(error){
      if(isVercelCallback(req))res.setHeader('Set-Cookie',cookie(''));
      return res.status(error instanceof HttpError?error.status:503).json({error:error instanceof HttpError?error.message:'vercel-auth-unavailable'});
    }
  };
}
