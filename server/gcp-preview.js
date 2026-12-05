// Server only. Resolve the platform token inside each request context.
import {getVercelOidcToken} from '@vercel/oidc';
import {createHash} from 'node:crypto';
const project = 'travel-pro-x-dev';
const audience = '//iam.googleapis.com/projects/52799505075/locations/global/workloadIdentityPools/travel-pro-x-vercel/providers/vercel-preview';
const account = 'travel-pro-x-backend@travel-pro-x-dev.iam.gserviceaccount.com';
async function requestJson(request,url, options, stage) {
  const response = await request(url, {...options, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(stage + ':' + response.status);
  return response.json();
}
export function createPreviewTokenProvider({oidc=getVercelOidcToken,request=fetch,env=process.env,now=Date.now}={}){
 let cache=null,pending=null;
 return async()=>{
  if (env.VERCEL_ENV !== 'preview') throw new Error('preview-only');
  const token = await oidc();
  if (!token) throw new Error('missing-runtime-oidc');
  const key=createHash('sha256').update(token).digest('hex');
  if(cache?.key===key&&cache.expiresAt>now()+30000)return cache.token;
  if(pending?.key===key)return pending.promise;
  const promise=(async()=>{
  const exchange = await requestJson(request,'https://sts.googleapis.com/v1/token', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({audience, grantType:'urn:ietf:params:oauth:grant-type:token-exchange', requestedTokenType:'urn:ietf:params:oauth:token-type:access_token', subjectTokenType:'urn:ietf:params:oauth:token-type:jwt', subjectToken:token, scope:'https://www.googleapis.com/auth/cloud-platform'})
  }, 'sts');
  const result = await requestJson(request,'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+account+':generateAccessToken', {
    method:'POST', headers:{Authorization:'Bearer '+exchange.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({scope:['https://www.googleapis.com/auth/datastore'], lifetime:'600s'})
  }, 'impersonation');
  if (!result.accessToken) throw new Error('missing-access-token');
  const expiry=Date.parse(result.expireTime);
  // Memory-only, short-lived, issuer-token-bound credentials. Recheck the
  // request's Vercel identity before reuse; never cache workspace data.
  if(Number.isFinite(expiry)&&expiry>now())cache={key,token:result.accessToken,expiresAt:Math.min(expiry,now()+570000)};
  return result.accessToken;
  })();pending={key,promise};
  try{return await promise;}finally{if(pending?.promise===promise)pending=null;}
 };
}
export const previewAccessToken=createPreviewTokenProvider();
export async function checkFirestore(token) {
  // Read a reserved, non-customer document. A 404 proves authorized read of a missing document.
  const response = await fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/_systemChecks/connectivity', {headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if (response.status !== 404 && !response.ok) throw new Error('firestore:'+response.status);
}
