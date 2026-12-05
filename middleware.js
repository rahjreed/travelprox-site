import {next,rewrite} from '@vercel/functions';
import {database} from './server/firestore.js';
import {requestDestination,customRoutingScope,customerRoute,customerCacheHeaders} from './server/domain-hosts.js';
import {resolveConnectedCustomDomain} from './server/custom-domains.js';

export const config={runtime:'nodejs',matcher:'/:path*'};
export function createMiddleware({connect=database,env=process.env}={}){
  return async request=>{
    try{
      const destination=requestDestination(request,env);
      if(destination.platform)return next();
      const scope=customRoutingScope(env),url=new URL(request.url),route=customerRoute(url.pathname,request.method);
      if(!scope||!route)return unavailable();
      if(!await resolveConnectedCustomDomain(await connect(),destination.hostname,scope))return unavailable();
      if(route.target){url.pathname=route.target;return rewrite(url,{headers:customerCacheHeaders});}
      return next({headers:customerCacheHeaders});
    }catch{return unavailable();}
  };
}
function unavailable(){return new Response('Website unavailable.',{status:404,headers:customerCacheHeaders});}
export default createMiddleware();
