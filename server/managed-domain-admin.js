import {HttpError} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
import {registryHostname,customDomainId,customDomainAction} from './custom-domains.js';
import {subscriberDomainAction} from './subscriber-domains.js';
import {managedControlPath,managedScope,managedAdapters,managedEnabled} from './managed-domains.js';
export async function managedDomainAdmin(db,uid,input,{env=process.env,adapters=managedAdapters(db,env)}={}){
 if(env.VERCEL_ENV!=='preview'||!['list','history','pause','resume','retry','disconnect'].includes(input.operation)||Object.keys(input).some(k=>!['operation','hostname','revision','after'].includes(k)))throw new HttpError(400,'invalid-domain-action');
 await db.runTransaction(tx=>requireSuperAdmin(tx,uid));
 if(input.after!==undefined&&(typeof input.after!=='string'||!/^[a-zA-Z0-9_-]{0,128}$/.test(input.after)))throw new HttpError(400,'invalid-cursor');
 if(input.operation==='list'){
  const rows=await db.list('customDomains',{limit:25,after:input.after||''}),control=await db.get(managedControlPath);
  return {paused:control?.paused!==false,controlRevision:control?.revision||0,scope:managedScope(env),next:rows.length===25?rows.at(-1).id:null,domains:rows.map(({id,data:d})=>({id,hostname:d.hostname,kind:d.kind||'custom',ownerUid:d.ownerUid,workspaceId:d.workspaceId,status:d.status,revision:d.revision,failure:d.failure||null,provider:d.provider||null,integration:d.integration||null,retryAt:d.attempt?.nextCheckAt||d.revalidation?.retryAt||null}))};
 }
 if(['pause','resume'].includes(input.operation))return db.runTransaction(async tx=>{
  await requireSuperAdmin(tx,uid);const old=await tx.get(managedControlPath);
  if((old?.revision||0)!==input.revision)throw new HttpError(409,'domain-claim-changed');
  if(input.operation==='resume'&&!managedScope(env))throw new HttpError(503,'managed-activation-paused');
  const next={paused:input.operation==='pause',revision:(old?.revision||0)+1,updatedAt:new Date().toISOString(),actorUid:uid};tx.set(managedControlPath,next);audit(tx,uid,'managed-domain-'+input.operation,'bounded-preview');return next;
 });
 const hostname=registryHostname(input.hostname),claim=await db.get('customDomains/'+customDomainId(hostname));
 if(!claim)throw new HttpError(404,'domain-claim-not-found');
 if(input.operation==='history'){
  const rows=await db.list('workspaces/'+claim.workspaceId+'/domainAudit',{limit:50,after:input.after||''});return {events:rows.filter(r=>r.data.hostname===hostname).map(r=>({id:r.id,...r.data})),next:rows.length===50?rows.at(-1).id:null};
 }
 if(input.revision!==claim.revision)throw new HttpError(409,'domain-claim-changed');
 const operation=input.operation==='retry'?'verify':'disconnect';
 const guarded=adapters&&{...adapters,verifyDomain:(host,before)=>adapters.verifyDomain(host,async()=>{await db.runTransaction(tx=>requireSuperAdmin(tx,uid));await before();})};
 if(operation==='verify'&&(!guarded||!await managedEnabled(db,hostname,env)))throw new HttpError(503,'managed-activation-paused');
 const authorize=tx=>requireSuperAdmin(tx,uid);
 const onChange=(tx,domain)=>audit(tx,uid,'managed-domain-'+input.operation,hostname,{revision:domain.revision,status:domain.status,failure:domain.failure||null});
 const options={authorize,onChange,operatorUid:uid};
 return claim.kind==='subscriber'
  ?subscriberDomainAction(db,claim.ownerUid,{action:'subdomain',operation,label:hostname.split('.')[0],revision:claim.revision},{...options,adapters:guarded})
  :customDomainAction(db,claim.ownerUid,{action:'domain',operation,hostname,revision:claim.revision},{...options,automation:guarded});
}
