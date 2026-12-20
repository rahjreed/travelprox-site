import {memberContext} from './member.js';
import {blogAccess} from './subscriber-blog.js';
import {readSnapshot} from './firestore.js';
import {HttpError} from './http.js';
import {publicWriteBudget} from './public-rate-limit.js';

const journalId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const unavailable=()=>new HttpError(404,'journal-unavailable');
async function publication(tx,id,now){
 if(!journalId(id))throw unavailable();
 const binding=await tx.get('subscriberJournals/'+id);
 if(!binding)throw unavailable();
 let context;
 try{context=await memberContext(tx,binding.uid);}catch(error){
  if(error.status===403||error.status===404)throw unavailable();
  throw error;
 }
 const {path}=context;
 const [saved,billing,manifest]=await Promise.all([
  tx.get(path+'/state/subscriberBlog'),tx.get(path+'/billing/blog'),tx.get(path+'/state/subscriberBlogPublic')
 ]);
 if(manifest?.id!==id||!blogAccess(context,billing||{},now).canEdit)throw unavailable();
 const posts=manifest.posts.filter(post=>Date.parse(post.publishAt)<=now).sort((a,b)=>b.publishAt.localeCompare(a.publishAt));
 return {path,posts,name:saved?.design?.name||'My Travel Journal'};
}

export async function readSubscriberJournal(db,id,articleId,now=Date.now()){
 return readSnapshot(db,async tx=>{
  const {path,posts,name}=await publication(tx,id,now);
  if(articleId!==undefined&&(!journalId(articleId)||!posts.some(post=>post.id===articleId)))throw unavailable();
  const selected=articleId||posts[0]?.id;
  const article=selected?await tx.get(path+'/blogPublicPosts/'+selected):null;
  if(articleId&&!article)throw unavailable();
  return {design:{name},articles:articleId?[article]:posts.map(post=>({...post,...(article?.id===post.id?{image:article.image,imageAlt:article.imageAlt}:{})}))};
 });
}

export async function recordSubscriberJournalEvent(db,{id,articleId,event},{network,now=Date.now()}){
 if(!journalId(articleId)||!['view','click'].includes(event))throw new HttpError(400,'invalid-journal-event');
 return db.runTransaction(async tx=>{
  const {path,posts}=await publication(tx,id,now);
  if(!posts.some(post=>post.id===articleId))throw unavailable();
  if(event==='click'){
   const article=await tx.get(path+'/blogPublicPosts/'+articleId);
   if(!article?.cta||!article.url)throw unavailable();
  }
  const key=path+'/state/subscriberBlogAnalytics';
  const stats=await tx.get(key)||{views:0,clicks:0,articles:{}};
  const take=await publicWriteBudget(tx,path,'journal-'+id,'view',{network,now});
  const counter=event==='view'?'views':'clicks';
  const current=stats.articles[articleId]||{views:0,clicks:0};
  take();
  tx.set(key,{...stats,[counter]:stats[counter]+1,articles:{...stats.articles,[articleId]:{...current,[counter]:current[counter]+1}}});
  return {recorded:true};
 },{batchReads:true});
}
