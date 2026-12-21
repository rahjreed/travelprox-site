import {memberContext} from './member.js';
import {readSnapshot} from './firestore.js';
import {HttpError} from './http.js';
import {blogPublicationMedia} from './publication-media.js';
import {randomUUID} from 'node:crypto';
import {blogImageData,prepareArticleForSave} from '../public/member/blog-article-fields.js';
const aboutHeadings=['About Me','About Us'];
export const journalProfilePhotoPath=path=>path+'/state/subscriberBlogProfilePhoto';
export function journalDetails(design){
 return {name:design?.name||'My Travel Journal',aboutHeading:design?.aboutHeading==='About Us'?'About Us':'About Me',
  aboutBio:typeof design?.aboutBio==='string'?design.aboutBio:'',
  profilePhotoAlt:typeof design?.profilePhotoAlt==='string'?design.profilePhotoAlt:'',
  signature:typeof design?.signature==='string'?design.signature:''};
}
const initial=()=>({revision:0,articles:[]});
const standardize=state=>({...state,design:{...journalDetails(state.design),layout:'Magazine',accent:'#b9914c'}});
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
const idPattern=/^[a-f0-9-]{36}$/;
const manifestPath=path=>path+'/state/subscriberBlogPublic';
const imagePath=(path,id)=>path+'/blogImages/'+id;
const postPath=(path,id)=>path+'/blogPublicPosts/'+id;
const publicLink=id=>'/travel-journal/?journal='+encodeURIComponent(id);
const response=(state,context,billing,manifest={},analytics={},profilePhoto='')=>({...state,
 design:{...state.design,profilePhoto},
 articles:state.articles.map(a=>({...a,publication:manifest.posts?.find(post=>post.id===a.id)||null})),
 publicUrl:manifest.id?publicLink(manifest.id):null,analytics,
 trial:blogAccess(context,billing)});
const str=(v,n)=>typeof v==='string'&&v.length<=n;
const fail=()=>{throw new HttpError(400,'invalid-blog-data')};
export async function readBlog(db,uid,{includeImages=false}={}){
 return readSnapshot(db,async tx=>{
  const c=await memberContext(tx,uid);
  const [saved,billing,manifest,analytics,profilePhoto]=await Promise.all([
   tx.get(c.path+'/state/subscriberBlog'),tx.get(c.path+'/billing/blog'),tx.get(manifestPath(c.path)),tx.get(c.path+'/state/subscriberBlogAnalytics'),tx.get(journalProfilePhotoPath(c.path))
  ]);
  const state=standardize(saved||initial());
  if(includeImages){
   state.articles=await Promise.all(state.articles.map(async a=>a.hasImage?{...a,image:(await tx.get(imagePath(c.path,a.id)))?.data||''}:a));
  }
  return response(state,c,billing||{},manifest||{},analytics||{},profilePhoto?.data);
 });
}
export async function readBlogImage(db,uid,id){
 if(!idPattern.test(id||''))fail();
 return readSnapshot(db,async tx=>{
  const c=await memberContext(tx,uid),state=await tx.get(c.path+'/state/subscriberBlog');
  const article=state?.articles.find(a=>a.id===id);
  if(!article)throw new HttpError(404,'article-not-found');
  return {image:article.hasImage?(await tx.get(imagePath(c.path,id)))?.data||'':article.image||''};
 });
}
export async function changeBlog(db,uid,{operation,revision,data},{upload=blogPublicationMedia()}={}){
 if(!Number.isSafeInteger(revision)||revision<0||!data||typeof data!=='object'||Array.isArray(data))fail();
 return db.runTransaction(async tx=>{
  const c=await memberContext(tx,uid),path=c.path+'/state/subscriberBlog';
  const profilePath=journalProfilePhotoPath(c.path);
  const [saved,billing,publicState,analytics,savedProfilePhoto]=await Promise.all([
   tx.get(path),tx.get(c.path+'/billing/blog'),tx.get(manifestPath(c.path)),tx.get(c.path+'/state/subscriberBlogAnalytics'),tx.get(profilePath)
  ]);
  let manifest=publicState||{id:null,posts:[]};
  let profilePhoto=savedProfilePhoto?.data||'';
  const current=saved||initial();
  if(current.revision!==revision)throw new HttpError(409,'save-conflict');
  const next=standardize(structuredClone(current));
  if(!blogAccess(c,billing||{}).canEdit)throw new HttpError(403,'blog-trial-inactive');
  if(operation==='design'){
   if(!str(data.name,100)||!data.name.trim())fail();
   if(data.aboutHeading!==undefined&&!aboutHeadings.includes(data.aboutHeading))fail();
   if(data.aboutBio!==undefined&&!str(data.aboutBio,1600))fail();
   if(data.signature!==undefined&&!str(data.signature,400))fail();
   if(data.profilePhotoAlt!==undefined&&!str(data.profilePhotoAlt,160))fail();
   if(data.profilePhoto!==undefined&&(!str(data.profilePhoto,85000)||(data.profilePhoto&&!blogImageData.test(data.profilePhoto))))fail();
   if(data.profilePhoto!==undefined){
    profilePhoto=manifest.id&&data.profilePhoto?await upload(c.workspaceId,'blog-profile',data.profilePhoto):data.profilePhoto;
    if(profilePhoto)tx.set(profilePath,{data:profilePhoto});
    else if(savedProfilePhoto)tx.delete(profilePath);
   }
   if(data.signature!==undefined)next.design.signature=data.signature.trim();
   if(data.profilePhotoAlt!==undefined)next.design.profilePhotoAlt=data.profilePhotoAlt.trim();
   next.design.name=data.name.trim();
   if(data.aboutHeading!==undefined)next.design.aboutHeading=data.aboutHeading;
   if(data.aboutBio!==undefined)next.design.aboutBio=data.aboutBio.trim();
  }else if(operation==='rename-article'){
   if(!str(data.title,140)||!data.title.trim())throw new HttpError(400,'invalid-blog-title');
   const article=next.articles.find(a=>a.id===data.id);
   if(!article)throw new HttpError(404,'article-not-found');
   const title=data.title.trim();
   const entry=manifest.posts.find(post=>post.id===article.id);
   const published=entry?await tx.get(postPath(c.path,article.id)):null;
   if(entry&&!published)throw new HttpError(409,'article-publication-missing');
   article.title=title;
   article.updatedAt=new Date().toISOString();
   if(entry){
    manifest={...manifest,posts:manifest.posts.map(post=>post.id===article.id?{...post,title}:post)};
    tx.set(postPath(c.path,article.id),{...published,title});
    tx.set(manifestPath(c.path),manifest);
   }
  }else if(operation==='article'){
   const {article:valid,issue}=prepareArticleForSave(data);
   if(issue)throw new HttpError(400,issue.code);
   data=valid;
   const old=data.id?next.articles.find(a=>a.id===data.id):null;
   if(data.id&&!old)throw new HttpError(404,'article-not-found');
   if(!old&&next.articles.length>=20)throw new HttpError(400,'preview-article-limit');
   const article={id:old?.id||randomUUID(),title:data.title.trim(),category:data.category,body:data.body,seo:data.seo,cta:data.cta,url:data.url,hasImage:!!data.image,imageAlt:data.imageAlt||'',status:old?.status||'draft',scheduled:old?.scheduled||'',updatedAt:new Date().toISOString()};
   next.articles=old?next.articles.map(a=>a.id===old.id?article:a):[article,...next.articles];
   if(data.image)tx.set(imagePath(c.path,article.id),{data:data.image});
   else if(old?.hasImage)tx.delete(imagePath(c.path,article.id));
  }else if(operation==='publish'||operation==='schedule-public'){
   const a=next.articles.find(a=>a.id===data.id);
   if(!a)throw new HttpError(404,'article-not-found');
   const now=Date.now();
   const old=manifest.posts.find(post=>post.id===a.id);
   const publishAt=operation==='schedule-public'?Date.parse(data.date):now;
   if(!Number.isFinite(publishAt)||operation==='schedule-public'&&(publishAt<=now||old&&Date.parse(old.publishAt)<=now))fail();
   const photo=a.hasImage?(await tx.get(imagePath(c.path,a.id)))?.data||'':a.image||'';
   const image=await upload(c.workspaceId,'blog',photo);
   if(profilePhoto.startsWith('data:')){
    const hostedProfilePhoto=await upload(c.workspaceId,'blog-profile',profilePhoto);
    if(hostedProfilePhoto!==profilePhoto){
     profilePhoto=hostedProfilePhoto;
     tx.set(profilePath,{data:profilePhoto});
    }
   }
   const publication={id:a.id,title:a.title,category:a.category,body:a.body,seo:a.seo,cta:a.cta,url:a.url,image,imageAlt:a.imageAlt||'',publishAt:new Date(publishAt).toISOString()};
   const entry={id:a.id,publishAt:publication.publishAt,title:a.title,category:a.category,excerpt:articleExcerpt(a.body),...(image!==photo?{image,imageAlt:publication.imageAlt}:{})};
   if(!manifest.id){
    manifest={...manifest,id:randomUUID()};
    tx.set('subscriberJournals/'+manifest.id,{uid},true);
   }
   manifest={...manifest,posts:[...manifest.posts.filter(post=>post.id!==a.id),entry]};
   tx.set(postPath(c.path,a.id),publication);
   tx.set(manifestPath(c.path),manifest);
  }else if(operation==='unpublish'){
   if(!manifest.posts.some(post=>post.id===data.id))throw new HttpError(404,'article-not-found');
   manifest={...manifest,posts:manifest.posts.filter(post=>post.id!==data.id)};
   tx.delete(postPath(c.path,data.id));
   tx.set(manifestPath(c.path),manifest);
  }else if(operation==='preview-publish'||operation==='draft'){
   const a=next.articles.find(a=>a.id===data.id);if(!a)throw new HttpError(404,'article-not-found');
   a.status=operation==='draft'?'draft':'preview-published';a.scheduled='';
  }else if(operation==='delete'){
   if(!next.articles.some(a=>a.id===data.id))throw new HttpError(404,'article-not-found');
   const removed=next.articles.find(a=>a.id===data.id);
   next.articles=next.articles.filter(a=>a.id!==data.id);
   if(removed.hasImage)tx.delete(imagePath(c.path,data.id));
   if(analytics?.articles?.[data.id]){
    delete analytics.articles[data.id];
    tx.set(c.path+'/state/subscriberBlogAnalytics',analytics);
   }
   if(manifest.posts.some(post=>post.id===data.id)){
    manifest={...manifest,posts:manifest.posts.filter(post=>post.id!==data.id)};
    tx.delete(postPath(c.path,data.id));
    tx.set(manifestPath(c.path),manifest);
   }
  }else fail();
  next.revision++;
  if(Buffer.byteLength(JSON.stringify(next))>650000)throw new HttpError(400,'preview-storage-limit');
  tx.set(path,next);return response(next,c,billing||{},manifest,analytics||{},profilePhoto);
 });
}

function articleExcerpt(body){return body.split(/\r?\n/).filter(line=>!/^#{1,6}\s/.test(line)).join(' ').trim().slice(0,220);}
