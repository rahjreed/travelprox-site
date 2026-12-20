import {createHash} from 'node:crypto';
import {memberContext} from './member.js';
import {blogAccess,journalDetails,journalProfilePhotoPath} from './subscriber-blog.js';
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
 return {path,ownerUid:binding.uid,posts,design:journalDetails(saved?.design)};
}

export async function readSubscriberJournal(db,id,articleId,now=Date.now()){
 return readSnapshot(db,async tx=>{
  const {path,posts,design}=await publication(tx,id,now);
  if(articleId!==undefined&&(!journalId(articleId)||!posts.some(post=>post.id===articleId)))throw unavailable();
  const selected=articleId||posts[0]?.id;
  const [article,profilePhoto]=await Promise.all([
   selected?tx.get(path+'/blogPublicPosts/'+selected):null,
   tx.get(journalProfilePhotoPath(path))
  ]);
  if(articleId&&!article)throw unavailable();
  return {design:{...design,profilePhoto:profilePhoto?.data||''},articles:articleId?[article]:posts.map(post=>({...post,...(article?.id===post.id?{image:article.image,imageAlt:article.imageAlt}:{})}))};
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

const eventIdPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const trimmed=(value,max)=>typeof value==='string'&&value.length<=max?value.trim():null;

export async function captureJournalInquiry(db,input,{network,now=Date.now()}){
 const name=trimmed(input.name,150),email=trimmed(input.email,254),message=trimmed(input.message,1200);
 if(!journalId(input.id)||typeof input.eventId!=='string'||!eventIdPattern.test(input.eventId)
  ||(input.articleId!==undefined&&!journalId(input.articleId))||!name||!email||!message
  ||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/[\u0000-\u001f\u007f<>]/.test(email))throw new HttpError(400,'invalid-journal-inquiry');
 if(input.contactConsent!==true)throw new HttpError(400,'contact-consent-required');
 const fingerprint=createHash('sha256').update(JSON.stringify([input.id,input.articleId||null,name,email,message])).digest('hex');
 return db.runTransaction(async tx=>{
  const {path,ownerUid,posts}=await publication(tx,input.id,now);
  const article=input.articleId?posts.find(post=>post.id===input.articleId):null;
  const key=path+'/members/'+ownerUid+'/leads/blog-'+input.eventId;
  const existing=await tx.get(key);
  if(existing){
   if(existing.inquiryFingerprint!==fingerprint)throw new HttpError(409,'journal-inquiry-conflict');
   return {ok:true};
  }
  if(input.articleId&&!article)throw unavailable();
  const take=await publicWriteBudget(tx,path,'journal-'+input.id,'submit',{network,now});
  const at=new Date(now).toISOString();
  take();
  tx.set(key,{ownerUid,name,email,phone:'',type:'Traveler',source:'Travel Blog',quiz:'',result:article?.title||'Journal homepage',
   sourceType:'subscriber-journal',articleId:article?.id||null,inquiryFingerprint:fingerprint,
   status:'New',notes:'',follow:'',revision:0,createdAt:at,date:at.slice(0,10),
   consent:['Email'],contactConsent:true,marketingConsent:false,consentAt:at,noticeVersion:'tpx-journal-inquiry-v1',
   responses:[['Trip inquiry',message]]
  },true);
  return {ok:true};
 },{batchReads:true});
}

export async function readJournalInquiries(db,uid,after=''){
 if(typeof after!=='string'||(after&&(!after.startsWith('blog-')||!eventIdPattern.test(after.slice(5)))))throw new HttpError(400,'invalid-journal-cursor');
 return readSnapshot(db,async tx=>{
  const {path}=await memberContext(tx,uid);
  const rows=await tx.list(path+'/members/'+uid+'/leads',{
   limit:26,after,equals:{field:'sourceType',value:'subscriber-journal'},
   fields:['name','email','result','createdAt','responses']
  });
  return {inquiries:rows.slice(0,25).map(({id,data})=>({id,name:data.name,email:data.email,article:data.result,
   createdAt:data.createdAt,message:data.responses?.[0]?.[1]||''})),next:rows.length>25?rows[24].id:null};
 });
}
