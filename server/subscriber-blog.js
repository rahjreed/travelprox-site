import {memberContext} from './member.js';
import {readSnapshot} from './firestore.js';
import {HttpError} from './http.js';
import {randomUUID} from 'node:crypto';
const initial=()=>({revision:0,design:{name:'My Travel Journal',layout:'Magazine',accent:'#b9914c'},articles:[]});
const standardize=state=>({...state,design:{name:state.design?.name||'My Travel Journal',layout:'Magazine',accent:'#b9914c'}});
const DAY=86400000;
export const blogPriceCents=1997;
export function blogTrial(createdAt, billing={}, now=Date.now()){
 const started=Date.parse(createdAt||'');
 const expires=Number.isFinite(started)?started+30*DAY:0;
 const daysRemaining=Math.max(0,Math.ceil((expires-now)/DAY));
 const paid=Date.parse(billing.paidThrough||'')>now;
 return {daysRemaining,expiresAt:expires?new Date(expires).toISOString():null,
  expired:daysRemaining===0,paid,canEdit:paid||daysRemaining>0,priceCents:blogPriceCents,
  cancelScheduled:billing.cancelScheduled===true};
}
export function blogAccess({profile,entitlements},billing,now){
 const trial=blogTrial(profile.createdAt,billing,now);
 const included=entitlements.active&&entitlements.plan==='first_arcade';
 return {...trial,included,canEdit:trial.canEdit||included};
}
const response=(state,context,billing)=>({...state,trial:blogAccess(context,billing)});
const str=(v,n)=>typeof v==='string'&&v.length<=n;
const fail=()=>{throw new HttpError(400,'invalid-blog-data')};
export async function readBlog(db,uid){
 return readSnapshot(db,async tx=>{const c=await memberContext(tx,uid);const [state,billing]=await Promise.all([tx.get(c.path+'/state/subscriberBlog'),tx.get(c.path+'/billing/blog')]);return response(standardize(state||initial()),c,billing||{});});
}
export async function changeBlog(db,uid,{operation,revision,data}){
 if(!Number.isSafeInteger(revision)||revision<0||!data||typeof data!=='object'||Array.isArray(data))fail();
 return db.runTransaction(async tx=>{
  const c=await memberContext(tx,uid),path=c.path+'/state/subscriberBlog';
  const [saved,billing]=await Promise.all([tx.get(path),tx.get(c.path+'/billing/blog')]);
  const current=saved||initial();
  if(current.revision!==revision)throw new HttpError(409,'save-conflict');
  const next=standardize(structuredClone(current));
  if(!blogAccess(c,billing||{}).canEdit)throw new HttpError(403,'blog-trial-inactive');
  if(operation==='design'){
   if(!str(data.name,100)||!data.name.trim())fail();
   next.design.name=data.name.trim();
  }else if(operation==='article'){
   if(!str(data.title,140)||!data.title.trim()||!str(data.category,80)||!str(data.body,20000)||!str(data.seo,160)||!str(data.cta,100)||!str(data.url,2048)||!str(data.image,180000))fail();
   if(data.image&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data.image))fail();
   if(data.url){try{const u=new URL(data.url);if(u.protocol!=='https:'||u.username||u.password)fail();}catch{fail();}}
   const old=data.id?next.articles.find(a=>a.id===data.id):null;
   if(data.id&&!old)throw new HttpError(404,'article-not-found');
   if(!old&&next.articles.length>=20)throw new HttpError(400,'preview-article-limit');
   const article={id:old?.id||randomUUID(),title:data.title.trim(),category:data.category,body:data.body,seo:data.seo,cta:data.cta,url:data.url,image:data.image,status:old?.status||'draft',scheduled:old?.scheduled||'',updatedAt:new Date().toISOString()};
   next.articles=old?next.articles.map(a=>a.id===old.id?article:a):[article,...next.articles];
  }else if(operation==='schedule'||operation==='preview-publish'||operation==='draft'){
   const a=next.articles.find(a=>a.id===data.id);if(!a)throw new HttpError(404,'article-not-found');
   if(operation==='schedule'){if(!str(data.date,40)||!Number.isFinite(Date.parse(data.date))||Date.parse(data.date)<=Date.now())fail();a.scheduled=new Date(data.date).toISOString();a.status='scheduled';}
   else{a.status=operation==='draft'?'draft':'preview-published';a.scheduled='';}
  }else if(operation==='delete'){
   if(!next.articles.some(a=>a.id===data.id))throw new HttpError(404,'article-not-found');
   next.articles=next.articles.filter(a=>a.id!==data.id);
  }else fail();
  next.revision++;
  if(Buffer.byteLength(JSON.stringify(next))>650000)throw new HttpError(400,'preview-storage-limit');
  tx.set(path,next);return response(next,c,billing||{});
 });
}
