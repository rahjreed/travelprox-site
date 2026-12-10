import {randomBytes,createHmac} from 'node:crypto';
import {HttpError} from './http.js';

const keyPath='trialPolicy/identityKey';
export async function ensureTrialKey(db){
  await db.runTransaction(async tx=>{if(!await tx.get(keyPath))tx.set(keyPath,{version:1,key:randomBytes(32).toString('hex')});});
}
export function verifiedEmailKey(email){
  if(typeof email!=='string'||!email.includes('@'))throw new HttpError(409,'trial-identity-requires-review');
  let [local,domain]=email.trim().normalize('NFKC').toLowerCase().split('@');
  if(['gmail.com','googlemail.com'].includes(domain)){domain='gmail.com';local=local.split('+')[0].replaceAll('.','');}
  return local+'@'+domain;
}
// Called inside the billing transaction before any writes. No raw email, card,
// fingerprint, or network address is stored in the cross-account registry.
export async function trialClaim(tx,ctx,record,{identity,consume=false,fingerprint,historical=false}={}){
  const policy=await tx.get(keyPath);if(!policy?.key)throw new HttpError(503,'trial-policy-unavailable');
  if(identity&&identity.uid!==ctx.user.uid)throw new HttpError(403,'trial-identity-mismatch');
  const values=['uid:'+ctx.user.uid,'email:'+verifiedEmailKey(ctx.user.email),...(identity?.email?['email:'+verifiedEmailKey(identity.email)]:[]),...(record.customerId?['customer:'+record.customerId]:[]),...(fingerprint?['payment:'+fingerprint]:[])];
  const hashes=[...new Set([...(record.attempt.trialClaims||[]),...values.map(v=>createHmac('sha256',policy.key).update('test:v1:'+v).digest('hex'))])];
  const claims=await Promise.all(hashes.map(h=>tx.get('trialClaims/'+h)));
  // A verified expired checkout can release a reservation, but consumed history
  // is permanent. An ambiguous or lost provider response never releases it.
  const owners=await Promise.all(claims.map(c=>c&&c.workspaceId!==ctx.workspaceId&&c.status==='reserved'?tx.get('workspaces/'+c.workspaceId+'/billing/test'):null));
  const conflict=(c,i)=>c&&c.workspaceId!==ctx.workspaceId&&(c.status==='consumed'||owners[i]?.attempt?.id!==c.attemptId||owners[i]?.status!=='expired');
  if(!historical&&claims.some(conflict))return {eligible:false,hashes,writes:()=>{}};
  const historyPath='trialHistory/'+ctx.workspaceId+'/attempts/'+record.attempt.id;
  const history=await tx.get(historyPath);
  const stamp=new Date().toISOString();
  return {eligible:true,hashes,writes:()=>{
    hashes.forEach((h,i)=>{const prior=claims[i];if(historical&&conflict(prior,i))return;tx.set('trialClaims/'+h,{workspaceId:ctx.workspaceId,attemptId:record.attempt.id,status:consume||prior?.status==='consumed'?'consumed':'reserved',firstSeenAt:prior?.firstSeenAt||stamp,updatedAt:stamp});});
    if(consume)tx.set(historyPath,{workspaceId:ctx.workspaceId,attemptId:record.attempt.id,identifiers:[...new Set([...(history?.identifiers||[]),...hashes])],consumedAt:history?.consumedAt||stamp,schemaVersion:1});
  }};
}
// Additive, resumable import of LR2's trusted consumed-trial markers. New trials
// stay closed until the bounded scan finishes; original billing history is untouched.
export async function indexHistoricalTrials(db){
  await ensureTrialKey(db);
  const path='trialPolicy/historicalIndex',state=await db.runTransaction(tx=>tx.get(path));
  if(state?.complete)return;
  const after=state?.after||'',rows=await db.runTransaction(tx=>tx.list('users',{limit:50,after}));
  for(const {id} of rows)await db.runTransaction(async tx=>{
    const user=await tx.get('users/'+id);if(!user?.personalWorkspaceId)return;
    const record=await tx.get('workspaces/'+user.personalWorkspaceId+'/billing/test');
    if(!record?.attempt||!record.trialUsed&&record.status!=='complete')return;
    const claim=await trialClaim(tx,{user,workspaceId:user.personalWorkspaceId},record,{consume:true,historical:true});claim.writes();
  });
  await db.runTransaction(async tx=>{const current=await tx.get(path);if((current?.after||'')!==after||current?.complete)return;tx.set(path,{after:rows.at(-1)?.id||after,complete:rows.length<50,schemaVersion:1});});
  if(rows.length===50)throw new HttpError(409,'trial-history-indexing');
}
export async function paymentFingerprint(stripe,subscription,customerId){
  let method=subscription.default_payment_method;
  if(typeof method==='string'||method&&method.livemode===undefined)method=await stripe.paymentMethods.retrieve(typeof method==='string'?method:method.id);
  if(!method)return null;
  if(method.livemode!==false||(typeof method.customer==='string'?method.customer:method.customer?.id)!==customerId)throw new HttpError(409,'trial-payment-binding-mismatch');
  return method.card?.fingerprint||method.us_bank_account?.fingerprint||null;
}
