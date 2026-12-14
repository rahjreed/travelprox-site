import {createHash,randomUUID} from 'node:crypto';
import {HttpError} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';
const settingsPath='platformSettings/operations';
export const alertKinds=['critical-system','payment-failure','lead-failure','database-quota','service-outage'];
const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);
const configured=env=>env.VERCEL_ENV==='preview'&&env.TPX_ALERT_EMAIL_ENABLED==='true'&&typeof env.RESEND_API_KEY==='string'&&env.RESEND_API_KEY.length>10&&validEmail(env.TPX_ALERT_EMAIL_FROM);
const fresh=i=>{if(!Number.isSafeInteger(i.authTime)||Date.now()-i.authTime*1000>900000||i.authTime*1000>Date.now()+60000)throw new HttpError(403,'recent-sign-in-required');};
export async function operationsControl(db,identity,input,{env=process.env,request=fetch}={}){
 if(input.operation==='read')return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const settings=await tx.get(settingsPath),rows=await tx.list('operationalAlerts',{limit:51});return {settings:settings||{revision:0,email:'',captureEnabled:false},deliveryConfigured:configured(env),captureHookEnabled:env.TPX_OPS_ALERT_CAPTURE==='true',alerts:rows.slice(0,50).map(r=>({id:r.id,kind:r.data.kind,code:r.data.code,status:r.data.status,createdAt:r.data.createdAt})),truncated:rows.length>50};},{readOnly:true});
 fresh(identity);
 if(input.operation==='configure'){
  if((input.email!==''&&!validEmail(input.email))||typeof input.captureEnabled!=='boolean'||input.captureEnabled&&!input.email||!Number.isSafeInteger(input.revision)||typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>300)throw new HttpError(400,'invalid-alert-settings');
  return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const current=await tx.get(settingsPath);if((current?.revision||0)!==input.revision)throw new HttpError(409,'alert-settings-conflict');const next={email:input.email.trim().toLowerCase(),captureEnabled:input.captureEnabled,revision:input.revision+1,updatedAt:new Date().toISOString()};tx.set(settingsPath,next);audit(tx,identity.uid,'operational-alert-settings','operations',{revision:next.revision,reason:input.reason.trim()});return next;});
 }
 await db.runTransaction(tx=>requireSuperAdmin(tx,identity.uid));
 if(input.operation==='prepare-test')return recordOperationalAlert(db,{kind:input.kind,code:'owner-benign-test',nonce:randomUUID()},{env,autoDeliver:false});
 if(input.operation==='deliver'){
  if(input.confirmed!==true||typeof input.id!=='string'||!/^alert-[a-f0-9]{64}$/.test(input.id))throw new HttpError(400,'explicit-alert-confirmation-required');
  return deliverOperationalAlert(db,input.id,{env,request,actorUid:identity.uid});
 }
 throw new HttpError(400,'invalid-alert-operation');
}
export async function recordOperationalAlert(db,event,{env=process.env,request=fetch,now=Date.now(),autoDeliver=true}={}){
 if(!alertKinds.includes(event.kind)||typeof event.code!=='string'||!/^[-a-z0-9:]{1,80}$/.test(event.code))throw new HttpError(400,'invalid-alert');
 const safe={event:'tpx.operational-alert',kind:event.kind,code:event.code};console.error(JSON.stringify(safe));
 const key='alert-'+createHash('sha256').update(JSON.stringify([event.kind,event.code,Math.floor(now/300000),event.nonce||''])).digest('hex');
 const outcome=await db.runTransaction(async tx=>{const settings=await tx.get(settingsPath),existing=await tx.get('operationalAlerts/'+key);if(!settings?.captureEnabled||!validEmail(settings.email))return 'disabled';if(existing)return 'duplicate';tx.set('operationalAlerts/'+key,{kind:event.kind,code:event.code,status:'pending',createdAt:new Date(now).toISOString(),environment:'preview',schemaVersion:1},true);return 'queued';});
 if(outcome==='queued'&&autoDeliver&&configured(env))await deliverOperationalAlert(db,key,{env,request});
 return {id:key,outcome};
}
export async function deliverOperationalAlert(db,id,{env=process.env,request=fetch,actorUid,now=Date.now()}={}){
 if(!configured(env))throw new HttpError(503,'alert-email-delivery-disabled');
 const token=randomUUID(),ctx=await db.runTransaction(async tx=>{if(actorUid)await requireSuperAdmin(tx,actorUid);const settings=await tx.get(settingsPath),record=await tx.get('operationalAlerts/'+id);if(!settings?.captureEnabled||!validEmail(settings.email))throw new HttpError(409,'alert-capture-disabled');if(!record)throw new HttpError(404,'alert-not-found');if(record.status==='accepted')return {skip:true};if(record.lease?.expiresAt>now)throw new HttpError(409,'alert-delivery-busy');if(now-Date.parse(record.createdAt)>23*3600000)throw new HttpError(409,'alert-retry-window-expired');const delivery=record.delivery||{from:env.TPX_ALERT_EMAIL_FROM,to:[settings.email],subject:'TPX Preview: '+record.kind,text:'Travel Pro X Preview operational alert\nCategory: '+record.kind+'\nCode: '+record.code+'\nObserved: '+record.createdAt+'\nReview the matching deployment logs. No subscriber data is included.'};tx.set('operationalAlerts/'+id,{...record,delivery,status:'delivering',lease:{token,expiresAt:now+60000}});return {delivery};});
 if(ctx.skip)return {outcome:'already-accepted'};
 try{
  const response=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'tpx-'+id},body:JSON.stringify(ctx.delivery),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new HttpError(503,'alert-email-provider-unavailable');const data=await response.json();if(typeof data.id!=='string'||data.id.length>150)throw new HttpError(503,'alert-email-provider-unconfirmed');
  await db.runTransaction(async tx=>{const record=await tx.get('operationalAlerts/'+id);if(record?.lease?.token!==token)throw new HttpError(409,'alert-delivery-conflict');tx.set('operationalAlerts/'+id,{...record,status:'accepted',lease:null,providerId:data.id,acceptedAt:new Date().toISOString()});if(actorUid)audit(tx,actorUid,'operational-alert-email-accepted',id);});return {outcome:'provider-accepted',inboxDelivery:'unverified'};
 }catch(error){await db.runTransaction(async tx=>{const record=await tx.get('operationalAlerts/'+id);if(record?.lease?.token===token)tx.set('operationalAlerts/'+id,{...record,status:'retry-pending',lease:null});}).catch(()=>{});throw error;}
}
