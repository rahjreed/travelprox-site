import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
import {HttpError} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
import {mutationWindow,subscriberAuditEnabled,funnelValidationEnabled,liveFunnelAuditEnabled} from './domain-test-scope.js';

export const vercelScope=Object.freeze({projectId:'prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn',teamId:'team_4DmeYQFJsRmDgmNg1LLsxfid',gitBranch:'preview/multi-tenant-foundation'});
export const integrationOrigin='https://preview.travelprox.com';
// Vercel's private dashboard appends ?code=... to the registered Redirect URL.
// Keep it query-free so code is not swallowed by a pre-existing action value.
export const integrationCallback=integrationOrigin+'/api/admin';
// Private integrations are deliberately hidden by the public Marketplace routes.
// This is the owner-team dashboard URL advertised by the Integration Console.
export const integrationAuthorizationPath='/roger-reeds-projects/~/integrations/tpx-domain-manager';
export const installationPath='platformIntegrations/vercelDomains';
const tokenEndpoint='https://api.vercel.com/v2/oauth/access_token';
const requiredScopes=['read:integration-configuration','read-write:project','read-write:domain'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const inflight=new Map();
const validInstallation=value=>typeof value==='string'&&/^icfg_[A-Za-z0-9]{1,128}$/.test(value);
const fail=code=>new HttpError(503,code);
export function integrationConfig(env=process.env){
  const {projectId,teamId,gitBranch}=vercelScope;
  if(env.VERCEL_ENV!=='preview'||env.VERCEL_GIT_COMMIT_REF!==gitBranch||
    env.VERCEL_PROJECT_ID&&env.VERCEL_PROJECT_ID!==projectId||
    env.TPX_CUSTOM_DOMAIN_PROJECT_ID!==projectId||env.TPX_CUSTOM_DOMAIN_TEAM_ID!==teamId||env.TPX_CUSTOM_DOMAIN_GIT_BRANCH!==gitBranch||
    env.TPX_VERCEL_INTEGRATION_AUTH_ENABLED!=='true'||
    !/^oac_[A-Za-z0-9]{1,128}$/.test(env.TPX_VERCEL_INTEGRATION_CLIENT_ID||'')||
    !/^[\x21-\x7e]{16,512}$/.test(env.TPX_VERCEL_INTEGRATION_CLIENT_SECRET||'')||
    !/^[a-f0-9]{64}$/i.test(env.TPX_VERCEL_INTEGRATION_TOKEN_KEY||''))return null;
  return {...vercelScope,clientId:env.TPX_VERCEL_INTEGRATION_CLIENT_ID,clientSecret:env.TPX_VERCEL_INTEGRATION_CLIENT_SECRET,tokenKey:env.TPX_VERCEL_INTEGRATION_TOKEN_KEY};
}
export function validateVercelReturn(value){
  if(value===undefined)return null;
  if(typeof value!=='string'||value.length>2048||/[\\\p{Cc}\p{Cf}]/u.test(value))throw new HttpError(400,'invalid-vercel-return');
  let url;try{url=new URL(value);}catch{throw new HttpError(400,'invalid-vercel-return');}
  if(url.origin!=='https://vercel.com'||url.username||url.password||url.hash||
    !/^\/(integrations\/|roger-reeds-projects\/)/.test(url.pathname))throw new HttpError(400,'invalid-vercel-return');
  return url.href;
}
function seal(token,config,id){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(config.tokenKey,'hex'),iv);
  cipher.setAAD(Buffer.from(config.clientId+':'+id));
  return {iv:iv.toString('base64'),data:Buffer.concat([cipher.update(token,'utf8'),cipher.final()]).toString('base64'),tag:cipher.getAuthTag().toString('base64')};
}
function unseal(value,config,id){
  const cipher=createDecipheriv('aes-256-gcm',Buffer.from(config.tokenKey,'hex'),Buffer.from(value.iv,'base64'));
  cipher.setAAD(Buffer.from(config.clientId+':'+id));cipher.setAuthTag(Buffer.from(value.tag,'base64'));
  return Buffer.concat([cipher.update(Buffer.from(value.data,'base64')),cipher.final()]).toString('utf8');
}
async function jsonRequest(request,url,options){
  let response,data;
  try{response=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(8000)});data=await response.json();}
  catch{throw fail('vercel-auth-unavailable');}
  if(!response.ok){
    if(data?.error?.code==='invalid_grant')throw fail('vercel-installation-revoked');
    if(response.status===401||response.status===403||['invalid_client','unauthorized_client'].includes(data?.error?.code))throw fail('vercel-auth-rejected');
    throw fail(response.status===429?'vercel-auth-rate-limited':'vercel-auth-unavailable');
  }
  return data;
}
async function mint(config,id,request){
  const data=await jsonRequest(request,tokenEndpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Authorization:'Basic '+Buffer.from(config.clientId+':'+config.clientSecret).toString('base64')},body:new URLSearchParams({grant_type:'client_credentials',installation_id:id}).toString()});
  const scopes=typeof data.scope==='string'?data.scope.split(/\s+/):[];
  if(data.installation_id!==id||data.team_id!==config.teamId||data.token_type?.toLowerCase()!=='bearer'||
    typeof data.access_token!=='string'||!/^[A-Za-z0-9_.-]{16,8192}$/.test(data.access_token)||
    !Number.isSafeInteger(data.expires_in)||data.expires_in<=180||data.expires_in>86400||
    !requiredScopes.every(scope=>scopes.includes(scope))||scopes.some(scope=>!requiredScopes.includes(scope)))throw fail('vercel-installation-scope-mismatch');
  return {token:data.access_token,expiresIn:data.expires_in};
}
async function verifyAssociation(config,id,token,request){
  const headers={Authorization:'Bearer '+token,Accept:'application/json'};
  const url=new URL('https://api.vercel.com/v1/integrations/configuration/'+id);url.searchParams.set('teamId',config.teamId);
  const installation=await jsonRequest(request,url,{headers});
  if(installation.id!==id||installation.integrationId!==config.clientId||installation.teamId!==config.teamId||
    installation.disabledAt||installation.deletedAt||['error','suspended','uninstalled'].includes(installation.status)||
    !Array.isArray(installation.projects)||installation.projects.length!==1||installation.projects[0]!==config.projectId||
    !Array.isArray(installation.scopes)||!requiredScopes.every(scope=>installation.scopes.includes(scope))||installation.scopes.some(scope=>!requiredScopes.includes(scope)))throw fail('vercel-installation-scope-mismatch');
  const project=await jsonRequest(request,'https://api.vercel.com/v9/projects/'+config.projectId+'?teamId='+config.teamId,{headers});
  if(project.id!==config.projectId||project.accountId!==config.teamId)throw fail('vercel-installation-scope-mismatch');
}
export async function startVercelInstallation(db,uid,config){
  if(!config)throw fail('vercel-auth-not-configured');
  const nonce=randomBytes(32).toString('base64url'),now=Date.now();
  await db.runTransaction(async tx=>{
    await requireSuperAdmin(tx,uid);
    const active=await tx.get('vercelInstallOperators/'+uid);
    if(active?.nextStartAt>now)throw new HttpError(429,'vercel-installation-start-limited');
    tx.set('vercelInstallSessions/'+hash(nonce),{uid,clientId:config.clientId,expiresAt:now+600000,used:false},true);
    tx.set('vercelInstallOperators/'+uid,{nextStartAt:now+30000});
    audit(tx,uid,'vercel-installation-start',config.projectId);
  });
  return {nonce,url:'https://vercel.com'+integrationAuthorizationPath+'?'+new URLSearchParams({state:nonce})};
}
export async function finishVercelInstallation(db,query,cookie,config,request=fetch){
  if(!config)throw fail('vercel-auth-not-configured');
  if(typeof query.state!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(query.state)||query.state!==cookie||
    typeof query.code!=='string'||!/^[A-Za-z0-9_-]{1,2048}$/.test(query.code)||!validInstallation(query.configurationId)||
    query.teamId!==config.teamId||!['external','marketplace'].includes(query.source))throw new HttpError(400,'invalid-vercel-installation');
  const next=validateVercelReturn(query.next),sessionPath='vercelInstallSessions/'+hash(query.state);
  const session=await db.runTransaction(async tx=>{
    const current=await tx.get(sessionPath);
    if(!current||current.used||current.expiresAt<=Date.now()||current.clientId!==config.clientId)throw new HttpError(400,'expired-vercel-installation');
    await requireSuperAdmin(tx,current.uid);tx.set(sessionPath,{...current,used:true});return current;
  });
  const exchange=await jsonRequest(request,tokenEndpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,code:query.code,redirect_uri:integrationCallback}).toString()});
  if(exchange.installation_id!==query.configurationId||exchange.team_id!==config.teamId)throw fail('vercel-installation-scope-mismatch');
  // The code-exchange token is deliberately never used or stored.
  const issuedAt=Date.now(),id=exchange.installation_id,{token,expiresIn}=await mint(config,id,request);
  await verifyAssociation(config,id,token,request);
  await db.runTransaction(async tx=>{
    await requireSuperAdmin(tx,session.uid);
    tx.set(installationPath,{status:'connected',installationId:id,clientId:config.clientId,...vercelScope,connectedAt:new Date().toISOString()});
    tx.set('vercelIntegrationTokens/'+id,{encrypted:seal(token,config,id),expiresAt:issuedAt+expiresIn*1000,leaseUntil:0,leaseId:null,clientId:config.clientId});
    audit(tx,session.uid,'vercel-installation-connected',config.projectId,{installationId:id});
  });
  return {next:next||integrationOrigin+'/super-admin/domain-integration/?connected=1'};
}
function isBound(record,config){
  return record?.status==='connected'&&record.clientId===config.clientId&&validInstallation(record.installationId)&&
    Object.entries(vercelScope).every(([key,value])=>record[key]===value);
}
export async function vercelInstallationStatus(db,uid,config){
  return db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);const record=await tx.get(installationPath);return {configured:!!config,status:record?.status||'not-installed',connected:!!config&&isBound(record,config),automationEnabled:mutationWindow(process.env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME),subscriberAuditEnabled:subscriberAuditEnabled(),funnelValidationEnabled:funnelValidationEnabled(),liveFunnelAuditEnabled:liveFunnelAuditEnabled()};});
}
export async function integrationAccessToken(db,config,{request=fetch,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),minimumValidityMs=120000}={}){
  if(!db||!config)throw fail('vercel-auth-not-configured');
  const installationId=await db.runTransaction(async tx=>{
    const installation=await tx.get(installationPath);
    if(!isBound(installation,config))throw fail('vercel-installation-required');
    return installation.installationId;
  });
  // Single-flight within a process; Firestore leases coordinate separate workers.
  const key=hash(config.clientId+':'+installationId+':'+config.clientSecret+config.tokenKey);
  if(inflight.has(key))return inflight.get(key);
  const pending=(async()=>{
    const deadline=now()+32000;
    while(now()<deadline){
      const leaseId=randomUUID();
      const result=await db.runTransaction(async tx=>{
        const installation=await tx.get(installationPath);
        if(!isBound(installation,config)||installation.installationId!==installationId)throw fail('vercel-installation-required');
        const id=installation.installationId,path='vercelIntegrationTokens/'+id,cache=await tx.get(path),at=now();
        if(cache?.clientId===config.clientId&&cache.expiresAt>at+minimumValidityMs){
          try{return {token:unseal(cache.encrypted,config,id)};}catch{/* Key rotation requires a fresh token. */}
        }
        if(cache?.leaseUntil>at)return {wait:true};
        if(cache?.retryAt>at)throw fail(cache.failure||'vercel-auth-unavailable');
        tx.set(path,{...cache,clientId:config.clientId,leaseId,leaseUntil:at+30000});
        return {id,path};
      });
      if(result.token)return result.token;
      if(result.wait){await sleep(150);continue;}
      try{
        const issuedAt=now(),issued=await mint(config,result.id,request);
        await verifyAssociation(config,result.id,issued.token,request);
        await db.runTransaction(async tx=>{
          const installation=await tx.get(installationPath),cache=await tx.get(result.path);
          if(!isBound(installation,config)||installation.installationId!==result.id||cache?.leaseId!==leaseId||cache.leaseUntil<=now())throw fail('vercel-installation-changed');
          tx.set(result.path,{clientId:config.clientId,encrypted:seal(issued.token,config,result.id),expiresAt:issuedAt+issued.expiresIn*1000,leaseUntil:0,leaseId:null});
        });
        return issued.token;
      }catch(error){
        await db.runTransaction(async tx=>{
          const installation=await tx.get(installationPath),cache=await tx.get(result.path);
          if(cache?.leaseId!==leaseId)return;
          tx.set(result.path,{clientId:config.clientId,leaseId:null,leaseUntil:0,retryAt:now()+30000,failure:error instanceof HttpError?error.message:'vercel-auth-unavailable'});
          if(installation?.installationId===result.id&&['vercel-installation-revoked','vercel-installation-scope-mismatch'].includes(error.message))tx.set(installationPath,{...installation,status:'reauthorization-required'});
        });
        throw error instanceof HttpError?error:fail('vercel-auth-unavailable');
      }
    }
    throw fail('vercel-auth-busy');
  })();
  inflight.set(key,pending);
  try{return await pending;}finally{inflight.delete(key);}
}
export async function rejectIntegrationToken(db,config,token){
  await db.runTransaction(async tx=>{
    const installation=await tx.get(installationPath);
    if(!isBound(installation,config))return;
    const path='vercelIntegrationTokens/'+installation.installationId,cache=await tx.get(path);
    try{if(unseal(cache.encrypted,config,installation.installationId)!==token)return;}catch{return;}
    tx.delete(path);tx.set(installationPath,{...installation,status:'reauthorization-required'});
  });
}
