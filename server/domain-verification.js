import {isIP} from 'node:net';
import {HttpError} from './http.js';
import {domainTxtPrefix,normalizeCustomDomain} from './domain-names.js';
import {integrationConfig,integrationAccessToken,rejectIntegrationToken,vercelScope} from './vercel-integration.js';
import {mutationWindow} from './domain-test-scope.js';
import {verifyTls} from './domain-tls.js';
import {isSubscriberHostname} from './subdomain-names.js';

const {projectId,teamId,gitBranch}=vercelScope;

export function domainAutomationConfig(env=process.env){
  const auth=integrationConfig(env);
  if(!auth||!mutationWindow(env.TPX_CUSTOM_DOMAIN_TEST_HOSTNAME,env))return null;
  return {...vercelScope,auth};
}

const absoluteName=value=>typeof value==='string'?value.toLowerCase().replace(/\.$/,''):'';
const pause=()=>new Promise(resolve=>setTimeout(resolve,150));
const transient=status=>[408,425,500,502,503,504].includes(status);
async function lookupJson(request,url,options={}){
  try{
    const response=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(2500)});
    let data;
    try{data=await response.json();}
    catch{if(response.ok)return {status:502};}
    return {status:response.status,data,retryAfter:response.headers.get('retry-after')};
  }catch{return {status:502};}
}

export function trustedTxtResolver(request=fetch){
  return async name=>{
    const prefix=domainTxtPrefix+'.';
    if(typeof name!=='string'||!name.startsWith(prefix)||name!==prefix+normalizeCustomDomain(name.slice(prefix.length)))throw new HttpError(400,'invalid-domain');
    const url=new URL('https://dns.google/resolve');
    url.searchParams.set('name',name);
    url.searchParams.set('type','TXT');
    for(let attempt=0;attempt<2;attempt++){
      const {status,data}=await lookupJson(request,url,{headers:{Accept:'application/dns-json'}});
      if(status===200&&data?.Status===3&&data.TC!==true)return [];
      if(status===200&&data?.Status===0&&data.TC!==true){
        const answers=data.Answer??[];
        if(!Array.isArray(answers)||answers.length>50)throw new HttpError(503,'dns-lookup-failed');
        // Check TXT records at the exact requested name. Ignore CNAMEs and
        // TXT records belonging to their targets.
        return answers.filter(record=>record?.type===16&&absoluteName(record.name)===name&&
          typeof record.data==='string'&&record.data.length<=1024&&/^(?:[a-z0-9=-]+|"[a-z0-9=-]*"(?: +"[a-z0-9=-]*")*)$/i.test(record.data))
          .map(record=>record.data.startsWith('"')?Array.from(record.data.matchAll(/"([^"]*)"/g),chunk=>chunk[1]):[record.data]);
      }
      if(attempt===0&&(transient(status)||status===200&&data?.Status===2)){await pause();continue;}
      break;
    }
    throw new HttpError(503,'dns-lookup-failed');
  };
}

const providerFailure=(code,status=503)=>new HttpError(status,code);
function responseError(status,retryAfter){
  if(status===401||status===403)return providerFailure('vercel-permission-required');
  if(status===429){
    const seconds=/^\d+$/.test(retryAfter||'')?Number(retryAfter):Math.ceil((Date.parse(retryAfter)-Date.now())/1000);
    const retryAfterMs=Number.isFinite(seconds)?Math.max(0,Math.min(seconds,300))*1000:0;
    return Object.assign(providerFailure('vercel-rate-limited'),{retryAfterMs});
  }
  if(status===402)return providerFailure('vercel-account-action-required');
  if(status===409)return providerFailure('vercel-domain-conflict',409);
  if(status===400||status===404||status===410)return providerFailure('vercel-domain-rejected',409);
  return providerFailure('vercel-unavailable');
}
const rankOK=rank=>Number.isSafeInteger(rank)&&rank>=1;
const dnsName=value=>typeof value==='string'&&value.length<=254&&/^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.?$/i.test(value);
function dnsConfiguration(data){
  if(typeof data?.misconfigured!=='boolean')throw providerFailure('vercel-unavailable');
  const recommendedA=(Array.isArray(data.recommendedIPv4)?data.recommendedIPv4:[]).slice(0,20)
    .filter(entry=>rankOK(entry?.rank)&&Array.isArray(entry.value))
    .flatMap(entry=>entry.value.slice(0,20).filter(value=>typeof value==='string'&&isIP(value)===4)
      .map(value=>({type:'A',value,rank:entry.rank})));
  const recommendedCNAME=(Array.isArray(data.recommendedCNAME)?data.recommendedCNAME:[]).slice(0,20)
    .filter(entry=>rankOK(entry?.rank)&&dnsName(entry.value))
    .map(entry=>({type:'CNAME',value:entry.value,rank:entry.rank}));
  return {configured:!data.misconfigured,records:[...recommendedA,...recommendedCNAME].sort((a,b)=>a.rank-b.rank)};
}
function ownershipRecords(domain){
  if(domain.verified||!Array.isArray(domain.verification))return [];
  return domain.verification.slice(0,20)
    .filter(record=>record?.type==='TXT'&&dnsName(record.domain)&&typeof record.value==='string'&&
      record.value.length>0&&record.value.length<=1024&&!/[\p{Cc}\p{Cf}]/u.test(record.value))
    .map(record=>({type:'TXT',name:record.domain,value:record.value}));
}

export function vercelDomainAdapter(config,request=fetch,{readOnly=false,allowWildcard=false,checkTls=verifyTls,canMutate=mutationWindow,normalizeHost=normalizeCustomDomain}={}){
  if(typeof config.getAccessToken!=='function')throw providerFailure('domain-automation-not-configured');
  if(config.projectId!==projectId||config.teamId!==teamId||config.gitBranch!==gitBranch)throw providerFailure('domain-automation-not-configured');
  const routes='/projects/'+projectId+'/domains';
  async function api(path,{method='GET',body,query={},authorizeMutation}={}){
    const url=new URL(path,'https://api.vercel.com');
    url.search=new URLSearchParams({...query,teamId});
    const token=await config.getAccessToken();
    const options={method,headers:{Authorization:'Bearer '+token,Accept:'application/json'}};
    if(body){
      options.headers['Content-Type']='application/json';
      options.body=JSON.stringify(body);
    }
    if(authorizeMutation)await authorizeMutation();
    let result=await lookupJson(request,url,options);
    if(method==='GET'&&transient(result.status)){
      await pause();result=await lookupJson(request,url,options);
    }
    if([401,403].includes(result.status)&&config.rejectAccessToken)await config.rejectAccessToken(token);
    return result;
  }
  const verifyDomain=async function(hostname,beforeMutation){
    hostname=normalizeHost(hostname);
    const domainPath='/v9'+routes+'/'+encodeURIComponent(hostname);
    function bound(data,expected=hostname){
      if(data?.projectId!==projectId||data.name!==expected||data.gitBranch!==gitBranch||
        (data.teamId!=null&&data.teamId!==teamId)||
        data.redirect!=null||data.redirectStatusCode!=null||data.customEnvironmentId!=null||typeof data.verified!=='boolean'){
        throw providerFailure('vercel-domain-scope-mismatch',409);
      }
      return data;
    }
    async function read(){
      const {status,data,retryAfter}=await api(domainPath);
      if(status===404)return null;
      if(status!==200)throw responseError(status,retryAfter);
      return bound(data);
    }
    async function authorizeMutation(){
      if(!canMutate(hostname))throw providerFailure('vercel-mutation-window-required');
      await beforeMutation();
      if(!canMutate(hostname))throw providerFailure('vercel-mutation-window-required');
    }
    let domain=await read();
    // Read-only wildcard reuse is valid only in the same deployment scope.
    // A production wildcard never authorizes a Preview hostname; exact foreign
    // attachments already failed bound() above and cannot be bypassed here.
    if(!domain&&allowWildcard&&isSubscriberHostname(hostname)){
      const wildcard=await api('/v9'+routes+'/'+encodeURIComponent('*.travelprox.com'));
      if(wildcard.status===200&&wildcard.data?.gitBranch===gitBranch)domain=bound(wildcard.data,'*.travelprox.com');
      else if(![200,404].includes(wildcard.status))throw responseError(wildcard.status,wildcard.retryAfter);
    }
    if(!domain){
      if(readOnly)throw providerFailure('vercel-domain-missing',409);
      if(!canMutate(hostname))throw providerFailure('vercel-mutation-window-required');
      const {status,data,retryAfter}=await api('/v10'+routes,{method:'POST',body:{name:hostname,gitBranch},authorizeMutation});
      if(status===200||status===201)domain=bound(data);
      else if(status===400||status===409||transient(status)){
        // A duplicate or lost response is resolved by reading the target
        // attachment. Never retry the write blindly or reassign a domain.
        domain=await read();
        if(!domain)throw responseError(status,retryAfter);
      }else throw responseError(status,retryAfter);
    }
    if(!domain.verified&&!readOnly&&domain.name===hostname){
      if(!canMutate(hostname))throw providerFailure('vercel-mutation-window-required');
      const {status,data,retryAfter}=await api(domainPath+'/verify',{method:'POST',authorizeMutation});
      if(status===200)domain=bound(data);
      else if(status===400||status===409||transient(status)){
        const current=await read();
        if(!current||!current.verified&&(status!==400||!ownershipRecords(current).length))throw responseError(status,retryAfter);
        domain=current;
      }else throw responseError(status,retryAfter);
    }
    const result=await api('/v6/domains/'+encodeURIComponent(hostname)+'/config',{query:{projectIdOrName:projectId}});
    if(result.status!==200)throw responseError(result.status,result.retryAfter);
    const dns=dnsConfiguration(result.data),tls=domain.verified&&dns.configured?await checkTls(hostname):{tlsReady:false};
    return {projectId,teamId,gitBranch,hostname,verified:domain.verified,ownershipRecords:ownershipRecords(domain),...dns,...tls};
  };
  verifyDomain.remove=async(hostname,beforeMutation)=>{
    if(readOnly)throw providerFailure('vercel-read-only-adapter');
    hostname=normalizeCustomDomain(hostname);
    if(!canMutate(hostname))throw providerFailure('vercel-mutation-window-required');
    const path='/v9'+routes+'/'+encodeURIComponent(hostname),current=await api(path);
    if(current.status===404)return {removed:true};
    if(current.status!==200)throw responseError(current.status,current.retryAfter);
    const data=current.data;
    if(data?.name!==hostname||data.projectId!==projectId||data.gitBranch!==gitBranch||data.redirect!=null||data.customEnvironmentId!=null||(data.teamId!=null&&data.teamId!==teamId))throw providerFailure('vercel-domain-scope-mismatch',409);
    await beforeMutation();
    if(!canMutate(hostname))throw providerFailure('vercel-mutation-window-required');
    const removed=await api(path,{method:'DELETE'});
    if(removed.status!==200&&removed.status!==204&&removed.status!==404&&!transient(removed.status))throw responseError(removed.status,removed.retryAfter);
    const after=await api(path);
    if(after.status!==404)throw providerFailure('vercel-cleanup-not-confirmed');
    return {removed:true};
  };
  return verifyDomain;
}

// Member verification can inspect existing assignments while all writes remain
// disabled. It cannot attach, reassign, verify with POST, or remove a hostname.
export function readOnlyDomainAdapters(db,env=process.env,normalizeHost=normalizeCustomDomain,{allowWildcard=true}={}){
 const auth=integrationConfig(env);if(!auth)return null;
 return {resolveTxt:trustedTxtResolver(),scope:vercelScope,verifyDomain:vercelDomainAdapter({...vercelScope,getAccessToken:()=>integrationAccessToken(db,auth),rejectAccessToken:t=>rejectIntegrationToken(db,auth,t)},fetch,{readOnly:true,allowWildcard,normalizeHost})};
}

export function domainVerificationAdapters(config,db){
  return config?{resolveTxt:trustedTxtResolver(),verifyDomain:vercelDomainAdapter({...config,getAccessToken:()=>integrationAccessToken(db,config.auth),rejectAccessToken:token=>rejectIntegrationToken(db,config.auth,token)}),scope:{
    projectId:config.projectId,teamId:config.teamId,gitBranch:config.gitBranch
  }}:null;
}
