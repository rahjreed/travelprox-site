import assert from 'node:assert/strict';
import {test} from 'node:test';
import {integrationFixture} from './integration-fixture.js';
import {changeBlog,readBlog,readBlogImage} from '../server/subscriber-blog.js';
import {blogPublicationMedia} from '../server/publication-media.js';
import {readSubscriberJournal,recordSubscriberJournalEvent} from '../server/subscriber-journal.js';

test('article photos, scheduled public snapshots, and journal analytics stay separate from drafts',async()=>{
 const {db,uid}=await integrationFixture();
 const draft={title:'A coastal trip',category:'Travel',body:'Intro.\n\n## Planning\nPack lightly.\n\n### A rainy day\nBring a jacket.',seo:'A short guide',cta:'Travel offer',url:'https://example.com/travel',image:'data:image/png;base64,AA==',imageAlt:'Coastal rocks'};
 let state=await changeBlog(db,uid,{operation:'article',revision:0,data:draft});
 const id=state.articles[0].id;
 assert.equal(state.articles[0].image,undefined);
 assert.equal((await readBlogImage(db,uid,id)).image,draft.image);
 const publishAt=Date.now()+60*60*1000;
 state=await changeBlog(db,uid,{operation:'schedule-public',revision:state.revision,data:{id,date:new Date(publishAt).toISOString()}});
 const journal=state.publicUrl.split('=')[1];
 assert.equal((await readSubscriberJournal(db,journal,undefined,publishAt-1)).articles.length,0);
 await assert.rejects(readSubscriberJournal(db,journal,id,publishAt-1),/journal-unavailable/);
 await assert.rejects(recordSubscriberJournalEvent(db,{id:journal,articleId:id,event:'view'},{network:null,now:publishAt-1}),/journal-unavailable/);
 const published=await readSubscriberJournal(db,journal,id,publishAt);
 assert.equal(published.articles[0].imageAlt,'Coastal rocks');
 state=await changeBlog(db,uid,{operation:'article',revision:state.revision,data:{...draft,id,title:'Unpublished revision',image:''}});
 assert.equal((await readBlogImage(db,uid,id)).image,'');
 assert.equal((await readSubscriberJournal(db,journal,id,publishAt)).articles[0].title,draft.title);
 for(const event of ['view','click'])await recordSubscriberJournalEvent(db,{id:journal,articleId:id,event},{network:null,now:publishAt});
 const {analytics}=await readBlog(db,uid);
 assert.deepEqual(analytics.articles[id],{views:1,clicks:1});
 state=await changeBlog(db,uid,{operation:'unpublish',revision:state.revision,data:{id}});
 await assert.rejects(readSubscriberJournal(db,journal,id,publishAt),/journal-unavailable/);
 assert.equal(state.articles[0].title,'Unpublished revision');
});

test('Preview publishes an isolated photo only after the owner publishes the draft',async()=>{
 const {db,uid,other}=await integrationFixture();
 const calls=[];
 const upload=blogPublicationMedia({env:{
  VERCEL_ENV:'preview',BUNNY_BLOG_STORAGE_ZONE:'tpx-blog-preview-media',
  BUNNY_BLOG_CDN_HOSTNAME:'tpx-blog-preview-media.b-cdn.net',BUNNY_BLOG_STORAGE_PASSWORD:'preview-only'
 },request:async(url)=>{calls.push(url);return {ok:true};}});
 const image='data:image/jpeg;base64,/9j/2Q==';
 const draft={title:'A private preview draft',category:'Travel',body:'Preview article.',seo:'Trip notes',cta:'',url:'',image,imageAlt:'Preview photo'};
 let state=await changeBlog(db,uid,{operation:'article',revision:0,data:draft},{upload});
 const id=state.articles[0].id;
 assert.equal(calls.length,0);
 assert.equal(state.publicUrl,null);
 const attempt=await readBlog(db,other.uid);
 await assert.rejects(readBlogImage(db,other.uid,id),/article-not-found/);
 await assert.rejects(changeBlog(db,other.uid,{operation:'publish',revision:attempt.revision,data:{id}},{upload}),/article-not-found/);
 state=await changeBlog(db,uid,{operation:'publish',revision:state.revision,data:{id}},{upload});
 const journal=state.publicUrl.split('=')[1];
 const published=await readSubscriberJournal(db,journal,id);
 assert.equal(calls.length,1);
 assert.equal((await readBlogImage(db,uid,id)).image,image);
 assert.match(published.articles[0].image,/^https:\/\/tpx-blog-preview-media\.b-cdn\.net\//);
});
