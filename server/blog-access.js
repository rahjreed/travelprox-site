import {randomBytes,createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {requireSuperAdmin,audit,validId} from './admin.js';
const hash=v=>createHash('sha256').update(v).digest('hex');
const why=i=>{if(typeof i.reason!=='string'||i.reason.trim().length<5||i.reason.length>300)throw new HttpError(400,'audit-reason-required');return i.reason.trim();};
export async function requireBlogEditor(tx,uid){
 const [admin,editor]=await Promise.all([tx.get('platformAdmins/'+uid),tx.get('blogEditors/'+uid)]);
 if(admin?.active===true&&admin.role==='super-admin')return 'super-admin';
 if(editor?.active!==true||editor.role!=='blog-editor')throw new HttpError(403,'blog-editor-required');
 return 'blog-editor';
}
export async function editorialSession(db,identity){return db.runTransaction(async tx=>({role:await requireBlogEditor(tx,identity.uid),name:identity.name||'Blog Editor'}),{readOnly:true});}
export async function editorialPosts(db,uid,after=''){
 if(after&&!validId(after))throw new HttpError(400,'invalid-cursor');
 return db.runTransaction(async tx=>{await requireBlogEditor(tx,uid);const rows=await tx.list('blogDrafts',{limit:26,after,fields:['slug','title','excerpt','author','category','status','isPublic','revision','updatedAt']});return {posts:rows.slice(0,25).map(r=>r.data),next:rows.length>25?rows[24].id:null};},{readOnly:true});
}
export async function editorialAccess(db,identity,input){
 if(input.operation==='read')return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const [editors,invites]=await Promise.all([tx.list('blogEditors',{limit:101}),tx.list('blogEditorInvitations',{limit:101})]);return {editors:editors.slice(0,100).map(r=>({...r.data,uid:r.id})),invitations:invites.slice(0,100).map(r=>({...r.data,id:r.id})),truncated:editors.length>100||invites.length>100};},{readOnly:true});
 if(!Number.isSafeInteger(identity.authTime)||Date.now()-identity.authTime*1000>900000||identity.authTime*1000>Date.now()+60000)throw new HttpError(403,'recent-sign-in-required');
 const reason=why(input);
 if(input.operation==='invite'){
  if(typeof input.email!=='string'||input.email.length>254||!/^\S+@\S+\.\S+$/.test(input.email))throw new HttpError(400,'invalid-editor-invitation');
  const email=input.email.trim().toLowerCase(),token=randomBytes(32).toString('hex'),id=hash(token);
  await db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const generation=await tx.get('blogEditorEmails/'+hash(email));tx.set('blogEditorInvitations/'+id,{email,generation:generation?.revision||0,status:'pending',createdBy:identity.uid,expiresAt:Date.now()+7*86400000,createdAt:new Date().toISOString()},true);audit(tx,identity.uid,'blog-editor-invited',id,{reason});});return {invitation:token};
 }
 if(input.operation==='revoke-invitation')return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);if(!/^[a-f0-9]{64}$/.test(input.id||''))throw new HttpError(400,'invalid-invitation');const path='blogEditorInvitations/'+input.id,invite=await tx.get(path);if(!invite||invite.status!=='pending')throw new HttpError(409,'invitation-unavailable');tx.set(path,{...invite,status:'revoked'});audit(tx,identity.uid,'blog-editor-invitation-revoked',input.id,{reason});return {revoked:true};});
 if(input.operation==='revoke'){
  if(!validId(input.uid)||!Number.isSafeInteger(input.revision))throw new HttpError(400,'invalid-editor-revocation');
  return db.runTransaction(async tx=>{await requireSuperAdmin(tx,identity.uid);const path='blogEditors/'+input.uid,editor=await tx.get(path);if(!editor||editor.revision!==input.revision)throw new HttpError(409,'editor-conflict');const key='blogEditorEmails/'+hash(editor.email),generation=await tx.get(key);tx.set(key,{revision:(generation?.revision||0)+1});tx.set(path,{...editor,active:false,revision:editor.revision+1,revokedAt:new Date().toISOString()});audit(tx,identity.uid,'blog-editor-revoked',input.uid,{reason});return {revoked:true};});
 }
 throw new HttpError(400,'invalid-editor-operation');
}
export async function redeemEditorial(db,identity,token){
 if(!/^[a-f0-9]{64}$/.test(token||''))throw new HttpError(400,'invalid-invitation');
 const path='blogEditorInvitations/'+hash(token),email=identity.email.toLowerCase();
 return db.runTransaction(async tx=>{const invite=await tx.get(path),editor=await tx.get('blogEditors/'+identity.uid),generation=await tx.get('blogEditorEmails/'+hash(email));
  if(!invite||invite.email!==email||invite.expiresAt<=Date.now()||invite.generation!==(generation?.revision||0))throw new HttpError(403,'invitation-unavailable');
  await requireSuperAdmin(tx,invite.createdBy);
  if(invite.status==='redeemed'&&invite.redeemedBy===identity.uid&&editor?.active)return {redeemed:true};
  if(invite.status!=='pending')throw new HttpError(403,'invitation-unavailable');
  tx.set('blogEditors/'+identity.uid,{email,role:'blog-editor',active:true,revision:(editor?.revision||0)+1,grantedBy:invite.createdBy,updatedAt:new Date().toISOString()});tx.set(path,{...invite,status:'redeemed',redeemedBy:identity.uid});audit(tx,identity.uid,'blog-editor-invitation-redeemed',identity.uid,{invitationId:hash(token)});return {redeemed:true};
 });
}
