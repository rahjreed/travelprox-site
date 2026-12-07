import {HttpError} from './http.js';
import {normalizeCustomDomain} from './domain-names.js';
import {isSubscriberHostname} from './subdomain-names.js';
import {funnelPath} from './funnels.js';

export const routingScope=Object.freeze({projectId:'prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn',teamId:'team_4DmeYQFJsRmDgmNg1LLsxfid',gitBranch:'preview/multi-tenant-foundation'});
export function customRoutingScope(env=process.env){
  return env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===routingScope.gitBranch&&
    (!env.VERCEL_PROJECT_ID||env.VERCEL_PROJECT_ID===routingScope.projectId)&&
    env.TPX_CUSTOM_DOMAIN_PROJECT_ID===routingScope.projectId&&env.TPX_CUSTOM_DOMAIN_TEAM_ID===routingScope.teamId&&
    env.TPX_CUSTOM_DOMAIN_GIT_BRANCH===routingScope.gitBranch?routingScope:null;
}
const denied=()=>new HttpError(404,'publication-unavailable');
export function requestDestination(req,env=process.env){
  // Host is the request authority accepted by Vercel. Never use Forwarded,
  // X-Forwarded-Host, query hostname, or an incoming TPX routing header.
  const raw=typeof req.headers?.get==='function'?req.headers.get('host'):req.headers?.host;
  if(typeof raw!=='string'||!raw||raw.length>253||!/^[A-Za-z0-9.-]+$/.test(raw)){
    if(!env.VERCEL_ENV&&/^localhost(?::\d{1,5})?$/.test(raw||''))return {platform:true,hostname:raw};
    throw denied();
  }
  const hostname=raw.toLowerCase().replace(/\.$/,'');
  if(typeof req.url==='string'&&/^https?:\/\//.test(req.url)){
    const url=new URL(req.url);
    if(url.username||url.password||url.host.toLowerCase().replace(/\.$/,'')!==hostname)throw denied();
  }
  const platform=new Set(['travelprox.com','www.travelprox.com','preview.travelprox.com']);
  for(const key of ['VERCEL_URL','VERCEL_BRANCH_URL','VERCEL_PROJECT_PRODUCTION_URL']){
    const value=env[key];if(typeof value==='string'&&/^[a-z0-9-]+\.vercel\.app$/i.test(value))platform.add(value.toLowerCase());
  }
  if(platform.has(hostname))return {platform:true,hostname};
  try{return {platform:false,hostname:isSubscriberHostname(hostname)?hostname:normalizeCustomDomain(hostname)};}catch{throw denied();}
}
export const customerCacheHeaders=Object.freeze({'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store',Vary:'Host','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'});
export const domainAssets=Object.freeze(['brand.css','preview.css','background.js','sections.js','templates.css','templates.js','layout.js','public-site.js','render-published.js','public-quiz.js','visitor.js','smart-link.js','universal-quiz.js','universal-quiz.css','corporate.css']);
export function customerRoute(pathname,method){
  if(pathname==='/api/public'&&['GET','POST'].includes(method))return {kind:'api'};
  if(!['GET','HEAD'].includes(method))return null;
  if(['/', '/p/', '/p/index.html'].includes(pathname))return {kind:'site',target:'/domain-site/index.html'};
  if(['/q/','/q/index.html'].includes(pathname))return {kind:'quiz',target:'/domain-quiz/index.html'};
  if(['/go/','/go/index.html'].includes(pathname))return {kind:'link',target:'/domain-link/index.html'};
  if(domainAssets.some(file=>pathname==='/domain-assets/'+file))return {kind:'asset'};
  const funnel=funnelPath(pathname);if(funnel)return {kind:funnel.quiz?'quiz':'site',target:funnel.quiz?'/domain-quiz/index.html':'/domain-site/index.html'};
  return null;
}
