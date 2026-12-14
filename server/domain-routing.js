import {HttpError} from './http.js';
import {requestDestination,customRoutingScope} from './domain-hosts.js';
import {resolveConnectedCustomDomainTx} from './custom-domains.js';
import {ensureDomainFresh} from './domain-maintenance.js';

// The transaction wrapper rechecks ownership, eligibility and publication
// before each public operation. No host->tenant cache or browser override.
export function hostPublicationStore(db,req,{env=process.env}={}){
  const destination=requestDestination(req,env);
  if(destination.platform)return {db,custom:false,scopeKey:destination.hostname};
  const scope=customRoutingScope(env);
  if(!scope)throw new HttpError(404,'publication-unavailable');
  const scoped={runTransaction:async (fn,options)=>{
   if(!await ensureDomainFresh(db,destination.hostname,{env}))throw new HttpError(404,'publication-unavailable');
   return db.runTransaction(async tx=>{
    let route;
    try{route=await resolveConnectedCustomDomainTx(tx,destination.hostname,scope);}catch(error){
      if([400,403,404,409].includes(error.status))throw new HttpError(404,'publication-unavailable');throw error;
    }
    if(!route)throw new HttpError(404,'publication-unavailable');
    // Every publication read (including Smart Link targets) must belong to
    // the same workspace and immutable owner as the hostname registry.
    const guarded={...tx,get:async path=>{
      const value=await tx.get(path);
      if(path.startsWith('published/')&&value&&(value.workspaceId!==route.workspaceId||value.ownerUid!==route.ownerUid))throw new HttpError(404,'publication-unavailable');
      return value;
    }};
    return fn(guarded,route);
   },options);
  }};
  return {db:scoped,custom:true,scopeKey:destination.hostname};
}
