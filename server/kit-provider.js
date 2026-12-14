import {HttpError} from './http.js';

export const kitConfigured=()=>process.env.VERCEL_ENV==='preview'&&process.env.TPX_KIT_CONNECT_ENABLED==='true'&&!!process.env.TPX_KIT_CLIENT_ID&&!!process.env.TPX_KIT_CLIENT_SECRET&&/^[0-9a-f]{64}$/i.test(process.env.TPX_KIT_TOKEN_KEY||'');
export class KitError extends HttpError {
  constructor(status,code,retryAfter=0){super(status,code);this.retryAfter=retryAfter;}
}
// Fixed provider origin, no browser-supplied URL, no redirects, no response bodies in errors/logs.
export async function kitRequest(path,{token,method='GET',data,form}={},request=fetch){
  let response;
  try{response=await request('https://api.kit.com/v4/'+path,{method,redirect:'error',headers:{Accept:'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(data||form?{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'}:{})},...(data||form?{body:form?new URLSearchParams(form).toString():JSON.stringify(data)}:{}),signal:AbortSignal.timeout(5000)});}
  catch{throw new KitError(502,'kit-temporary-failure');}
  if(!response.ok){const seconds=Number(response.headers.get('retry-after')),date=Date.parse(response.headers.get('retry-after'));const delay=Number.isFinite(seconds)&&seconds>0?seconds:Number.isFinite(date)?Math.ceil((date-Date.now())/1000):60;
    throw new KitError(response.status===429?429:response.status>=500?502:response.status,'kit-'+(response.status===429?'rate-limited':response.status>=500?'temporary-failure':response.status===401||response.status===403?'reconnect-required':'request-rejected'),Math.min(86400,Math.max(1,delay)));
  }
  if(path==='oauth/revoke')return {};
  try{return await response.json();}catch{throw new KitError(502,'kit-invalid-response');}
}
export async function kitTokens(grant,request=fetch){
  let value;try{value=await kitRequest('oauth/token',{method:'POST',data:{client_id:process.env.TPX_KIT_CLIENT_ID,client_secret:process.env.TPX_KIT_CLIENT_SECRET,...grant}},request);}catch(error){if(grant.grant_type==='refresh_token'&&[400,401,403].includes(error.status))throw new KitError(409,'kit-reconnect-required');throw error;}
  if(typeof value.access_token!=='string'||!value.access_token||typeof value.refresh_token!=='string'||!value.refresh_token||!Number.isSafeInteger(value.expires_in)||value.expires_in<60)throw new KitError(502,'kit-invalid-response');
  return {access_token:value.access_token,refresh_token:value.refresh_token,expiresAt:Date.now()+value.expires_in*1000};
}
export const revokeKit=(tokens,request=fetch)=>kitRequest('oauth/revoke',{method:'POST',form:{token:tokens.refresh_token,client_id:process.env.TPX_KIT_CLIENT_ID,client_secret:process.env.TPX_KIT_CLIENT_SECRET,token_type_hint:'refresh_token'}},request);
