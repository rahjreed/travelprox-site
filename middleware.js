import {next,rewrite} from '@vercel/functions';
import {database} from './server/firestore.js';
import {requestDestination,customRoutingScope,customerRoute,customerCacheHeaders} from './server/domain-hosts.js';
import {resolveConnectedCustomDomain,resolveConnectedCustomDomainTx} from './server/custom-domains.js';
import {ensureDomainFresh} from './server/domain-maintenance.js';
import {funnelPath,funnelPublicationForPath} from './server/funnels.js';
import {readPublication} from './server/public-marketing.js';

export const config={runtime:'nodejs',matcher:'/:path*'};
export function createMiddleware({connect=database,env=process.env,refresh=ensureDomainFresh}={}){
  return async request=>{
    try{
      const destination=requestDestination(request,env);
      if(destination.platform){
        const pathname=new URL(request.url).pathname;
        if((pathname==='/coconut-escape'||pathname.startsWith('/coconut-escape/')||pathname==='/arcade-pwa'||pathname.startsWith('/arcade-pwa/'))&&env.VERCEL_ENV==='production')return unavailable();
        return next();
      }
      const scope=customRoutingScope(env),url=new URL(request.url),route=customerRoute(url.pathname,request.method);
      if(!scope||!route)return unavailable();
      const started=performance.now(),db=await connect();
      if(!await refresh(db,destination.hostname,{env})||!await resolveConnectedCustomDomain(db,destination.hostname,scope))return unavailable();
      if(route.kind==='site'||route.kind==='quiz')await db.runTransaction(async tx=>{
        const binding=await resolveConnectedCustomDomainTx(tx,destination.hostname,scope);if(!binding)throw Error('unavailable');
        const pretty=funnelPath(url.pathname);if((pretty||url.pathname==='/')&&url.searchParams.has('id'))throw Error('ambiguous-path');
        const id=url.searchParams.get('id')||await funnelPublicationForPath(tx,binding,pretty?.slug||'',pretty?.quiz||false);
        const asset=await tx.get('published/'+id);if(!asset||asset.workspaceId!==binding.workspaceId||asset.ownerUid!==binding.ownerUid)throw Error('unavailable');
        const publication=await readPublication({runTransaction:fn=>fn(tx)},id);if(publication.type!==route.kind)throw Error('unavailable');
      });
      const headers={...customerCacheHeaders,'Server-Timing':'tpx-route;dur='+(performance.now()-started).toFixed(1)};
      if(route.target){url.pathname=route.target;return rewrite(url,{headers});}
      return next({headers});
    }catch{return unavailable();}
  };
}
function unavailable(){return new Response('Website unavailable.',{status:404,headers:customerCacheHeaders});}
export default createMiddleware();
