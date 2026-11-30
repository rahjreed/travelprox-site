import {randomBytes,createHash,createCipheriv,createDecipheriv} from 'node:crypto';
import {HttpError} from './http.js';
import {memberContext} from './member.js';
export const kitCallback='https://preview.travelprox.com/api/kit?callback=1';
export const kitConfigured=()=>process.env.TPX_KIT_CONNECT_ENABLED==='true'&&!!process.env.TPX_KIT_CLIENT_ID&&!!process.env.TPX_KIT_CLIENT_SECRET&&/^[0-9a-f]{64}$/i.test(process.env.TPX_KIT_TOKEN_KEY||'');
export function encryptKit(value,workspaceId,key=process.env.TPX_KIT_TOKEN_KEY) {
  if(!/^[0-9a-f]{64}$/i.test(key||''))throw new HttpError(503,'integration-not-configured');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(key,'hex'),iv);cipher.setAAD(Buffer.from(workspaceId));
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);return {version:1,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),data:data.toString('base64')};
}
export function decryptKit(value,workspaceId,key=process.env.TPX_KIT_TOKEN_KEY) {
  const cipher=createDecipheriv('aes-256-gcm',Buffer.from(key,'hex'),Buffer.from(value.iv,'base64'));cipher.setAAD(Buffer.from(workspaceId));cipher.setAuthTag(Buffer.from(value.tag,'base64'));return JSON.parse(Buffer.concat([cipher.update(Buffer.from(value.data,'base64')),cipher.final()]).toString());
}
export async function kitStatus(db,uid) {
  return db.runTransaction(async tx=>{const {path}=await memberContext(tx,uid,true),record=await tx.get(path+'/integrations/kit');return {configured:kitConfigured(),connected:record?.status==='connected',syncEnabled:false};});
}
export async function startKit(db,uid) {
  if(!kitConfigured())throw new HttpError(503,'integration-not-configured');
  const nonce=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(nonce).digest('hex');
  const workspaceId=await db.runTransaction(async tx=>{const context=await memberContext(tx,uid,true);tx.set('kitOAuth/'+hash,{uid,workspaceId:context.workspaceId,expiresAt:Date.now()+600000,used:false},true);return context.workspaceId;});
  const query=new URLSearchParams({client_id:process.env.TPX_KIT_CLIENT_ID,response_type:'code',redirect_uri:kitCallback,state:nonce,tenant_name:workspaceId});
  return {url:'https://api.kit.com/v4/oauth/authorize?'+query,nonce};
}
export async function finishKit(db,state,code,cookie,request=fetch) {
  if(!kitConfigured())throw new HttpError(503,'integration-not-configured');
  if(typeof state!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(state)||cookie!==state||typeof code!=='string'||code.length>4096)throw new HttpError(400,'invalid-oauth-state');
  const path='kitOAuth/'+createHash('sha256').update(state).digest('hex');
  const session=await db.runTransaction(async tx=>{const current=await tx.get(path);if(!current||current.used||current.expiresAt<=Date.now())throw new HttpError(400,'expired-oauth-state');await memberContext(tx,current.uid,true);tx.set(path,{...current,used:true});return current;});
  const response=await request('https://api.kit.com/v4/oauth/token',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({client_id:process.env.TPX_KIT_CLIENT_ID,client_secret:process.env.TPX_KIT_CLIENT_SECRET,grant_type:'authorization_code',code,redirect_uri:kitCallback}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new HttpError(502,'kit-authorization-failed');const tokens=await response.json();
  if(typeof tokens.access_token!=='string'||typeof tokens.refresh_token!=='string')throw new HttpError(502,'kit-authorization-failed');
  await db.runTransaction(async tx=>{const context=await memberContext(tx,session.uid,true);if(context.workspaceId!==session.workspaceId)throw new HttpError(403,'workspace-access-denied');tx.set(context.path+'/integrations/kit',{status:'connected',tokens:encryptKit(tokens,context.workspaceId),connectedAt:new Date().toISOString(),syncEnabled:false});});
  return {connected:true,syncEnabled:false};
}
export async function disconnectKit(db,uid) {
  return db.runTransaction(async tx=>{const {path}=await memberContext(tx,uid,true);tx.delete(path+'/integrations/kit');return {connected:false,syncEnabled:false};});
}
