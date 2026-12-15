import {preparedSandboxPrices} from './prepared-offers.js';
import {operationsControl} from './operations.js';
import {editorialAccess} from './blog-access.js';
import {organizationAdmin} from './private-jet.js';
import {nttsQuiz} from './ntts-quiz.js';
import {configureNttsPreview,ownerNttsStatus,attachOwnerNtts} from './ntts.js';
import {randomBytes,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {requireSuperAdmin,audit,validId} from './admin.js';
import {catalog,requireWorkspace} from './accounts.js';
import {offerSettings,configureOffers} from './offers.js';

const digest=value=>createHash('sha256').update(value).digest('hex');
const durations=[7,14,30,60,90];
const stamp=()=>new Date().toISOString();
export const nttsPath='platformWorkspaces/ntts';
export function recentOwner(identity,now=Date.now()){if(!Number.isSafeInteger(identity.authTime)||identity.authTime*1000>now+60000||now-identity.authTime*1000>15*60000)throw new HttpError(403,'recent-sign-in-required');}
const reason=input=>{if(typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>300)throw new HttpError(400,'audit-reason-required');return input.reason.trim();};
export async function ownerOverview(db,uid,{config,stripe}={}){
 const data=await db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);const users=await tx.list('users',{limit:101,fields:['uid','name','email','personalWorkspaceId']});const grants=await Promise.all(users.slice(0,100).map(row=>tx.get('workspaces/'+row.data.personalWorkspaceId+'/entitlements/current')));const orgs=await tx.list('organizations',{limit:101,fields:['name','ownerUid','status','subscription','assignedSeats']});return {subscribers:users.slice(0,100).map((row,i)=>({...row.data,id:row.id,membership:grants[i]})),subscriberPageTruncated:users.length>100,organizations:orgs.slice(0,100).map(row=>({...row.data,id:row.id})),organizationPageTruncated:orgs.length>100,ntts:await tx.get(nttsPath)};});
 const revenue={mode:'test',available:false,amountPaid:0,currency:'usd',invoices:0,truncated:false};
 if(config?.configured&&stripe)try{
  if((await stripe.accounts.retrieve()).id!==config.accountId)throw Error('account');
  const page=await stripe.invoices.list({status:'paid',limit:100});revenue.truncated=page.has_more;
  // Only this platform's known workspace/customer bindings contribute to the bounded report.
  const bindings=await db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);return Promise.all(data.subscribers.map(u=>tx.get('workspaces/'+u.personalWorkspaceId+'/billing/test')));});
  const customers=new Set(bindings.filter(Boolean).map(r=>r.customerId));
  for(const invoice of page.data)if(invoice.livemode===false&&invoice.currency==='usd'&&invoice.status==='paid'&&customers.has(typeof invoice.customer==='string'?invoice.customer:invoice.customer?.id)&&Number.isSafeInteger(invoice.amount_paid)){revenue.amountPaid+=invoice.amount_paid;revenue.invoices++;}
  revenue.available=true;
 }catch{revenue.error='Sandbox invoice reporting unavailable; no revenue estimate substituted.';}
 return {...data,revenue,observedAt:stamp(),health:{database:'Read succeeded',billing:config?.configured?'Sandbox configured':'Sandbox not configured',capacity:'RC5 blockers remain open',devices:'Physical-device acceptance pending'}};
}
export async function createInvitation(db,identity,input){
 recentOwner(identity);const why=reason(input),purpose=input.purpose||'membership';
 if(!['membership','ntts'].includes(purpose)||!Object.hasOwn(catalog,input.plan)||!durations.includes(input.days)&&input.days!==null||purpose==='ntts'&&(input.plan!=='first_arcade'||input.days!==null)||typeof input.email!=='string'||input.email.length>254||!/^\S+@\S+\.\S+$/.test(input.email)||!Number.isSafeInteger(input.expiresDays)||input.expiresDays<1||input.expiresDays>30)throw new HttpError(400,'invalid-invitation');
 const token=randomBytes(32).toString('hex'),id=digest(token),now=Date.now();
 await db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);tx.set('platformInvitations/'+id,{purpose,email:input.email.trim().toLowerCase(),plan:input.plan,days:input.days,expiresAt:new Date(now+input.expiresDays*86400000).toISOString(),status:'pending',createdBy:identity.uid,createdAt:stamp()},true);audit(tx,identity.uid,'invitation-created',id,{purpose,plan:input.plan,days:input.days,reason:why});});
 return {invitation:token,expiresAt:new Date(now+input.expiresDays*86400000).toISOString()};
}
// Called only after the normal verified Firebase identity gate. A code is not identity evidence.
export async function redeemInvitation(db,identity,token){
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new HttpError(400,'invalid-invitation');
 const id=digest(token),at=stamp();
 return db.runTransaction(async tx=>{
  const invite=await tx.get('platformInvitations/'+id),user=await tx.get('users/'+identity.uid);
  if(!invite||!user||invite.email!==identity.email.toLowerCase()||Date.parse(invite.expiresAt)<=Date.now())throw new HttpError(403,'invitation-unavailable');
  const context=await requireWorkspace(tx,identity.uid,user.personalWorkspaceId),path='workspaces/'+user.personalWorkspaceId;
  if(invite.status==='redeemed'&&invite.redeemedBy===identity.uid)return {workspaceId:user.personalWorkspaceId,redeemed:true};
  if(invite.status!=='pending'||context.grant?.source!=='none'||context.grant.status!=='pending')throw new HttpError(409,'existing-membership-protected');
  const registry=invite.purpose==='ntts'?await tx.get(nttsPath):null;
  if(invite.purpose==='ntts'){
   const website=await tx.get(path+'/state/website'),quizzes=await tx.get(path+'/state/quizzes'),manifest=await tx.get(path+'/publishing/current'),leads=await tx.list(path+'/members/'+identity.uid+'/leads',{limit:1}),analytics=await tx.get(path+'/state/analytics');
   if(registry||website?.data||quizzes?.data?.length||manifest||leads.length||analytics)throw new HttpError(409,'ntts-requires-empty-dedicated-account');
  }
  const grant={status:'active',source:'complimentary',plan:invite.plan,lifetime:invite.days===null,validUntil:invite.days===null?null:new Date(Date.now()+invite.days*86400000).toISOString(),schemaVersion:1,revision:(context.grant.revision||0)+1,updatedAt:at};
  tx.set(path+'/entitlements/current',grant);tx.set('platformInvitations/'+id,{...invite,status:'redeemed',redeemedBy:identity.uid,redeemedAt:at});
  if(invite.purpose==='ntts'){tx.set(path+'/state/quizzes',{data:[nttsQuiz],revision:1,updatedAt:at});tx.set(nttsPath,{workspaceId:user.personalWorkspaceId,ownerUid:identity.uid,brand:'No Time to Share',publicDomain:'NoTimeToShare.com',sourceRepository:'rahjreed/MLM',sourceCommit:'fefe11b9578cb70b32a49b53bd83e624d04bd0a9',previewEnabled:false,revision:1,assignedAt:at},true);tx.set(path,{...context.workspace,dedicatedBrand:'ntts'});}
  audit(tx,identity.uid,'invitation-redeemed',user.personalWorkspaceId,{invitationId:id,purpose:invite.purpose,createdBy:invite.createdBy});return {workspaceId:user.personalWorkspaceId,redeemed:true};
 });
}
export async function ownerCommand(db,identity,input,adapters){
 if(input.operation==='operations')return operationsControl(db,identity,input.data);
 if(input.operation==='editorial')return editorialAccess(db,identity,input.data);
 if(input.operation==='ntts-self-status')return ownerNttsStatus(db,identity.uid);
 if(input.operation==='overview')return ownerOverview(db,identity.uid,adapters);
 if(input.operation==='organization-read')return organizationAdmin(db,identity.uid,{...input.data,operation:'read'},adapters);
 if(input.operation==='offers')return {...await offerSettings(db,identity.uid),preparedPrices:preparedSandboxPrices};
 if(input.operation==='invitations')return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const rows=await tx.list('platformInvitations',{limit:101});return {items:rows.slice(0,100).map(r=>({...r.data,id:r.id})),truncated:rows.length>100};});
 recentOwner(identity);
 if(input.operation==='organization-contract'||input.operation==='organization-verify')return organizationAdmin(db,identity.uid,{...input.data,operation:input.operation==='organization-contract'?'contract':'verify'},adapters);
 if(input.operation==='ntts-self-attach')return attachOwnerNtts(db,identity.uid,input.data);
 if(input.operation==='ntts-preview')return configureNttsPreview(db,identity.uid,input.data);
 if(input.operation==='configure-offers')return configureOffers(db,identity.uid,input.data,adapters);
 if(input.operation==='invite')return createInvitation(db,identity,input.data);
 if(input.operation==='revoke-invitation')return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const why=reason(input.data),id=input.data.id;if(!/^[a-f0-9]{64}$/.test(id||''))throw new HttpError(400,'invalid-invitation');const invite=await tx.get('platformInvitations/'+id);if(!invite||invite.status!=='pending')throw new HttpError(409,'invitation-unavailable');tx.set('platformInvitations/'+id,{...invite,status:'revoked'});audit(tx,identity.uid,'invitation-revoked',id,{reason:why});return {revoked:true};});
 throw new HttpError(400,'invalid-owner-operation');
}
