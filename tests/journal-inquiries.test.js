import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {integrationFixture} from './integration-fixture.js';
import {captureJournalInquiry,readJournalInquiries} from '../server/subscriber-journal.js';
import {listLeads} from '../server/member.js';

async function fixture(){
 const {db,path,uid,other}=await integrationFixture(),now=Date.now();
 const id=randomUUID(),articleId=randomUUID(),published=new Date(now-1000).toISOString();
 db.docs.set('subscriberJournals/'+id,{uid});
 db.docs.set(path+'/billing/blog',{paidThrough:new Date(now+86400000).toISOString()});
 db.docs.set(path+'/state/subscriberBlogPublic',{id,posts:[{id:articleId,publishAt:published,title:'First cruise'}]});
 return {db,path,uid,other,budget:{network:'192.0.2.1',now},input:{id,articleId,eventId:randomUUID(),name:'Test Traveler',
  email:'tester@example.invalid',message:'Help planning a cruise',contactConsent:true}};
}

test('article requests reach the owner inbox and Lead Studio once, with reply permission only',async()=>{
 const {db,uid,other,input,budget}=await fixture();
 await captureJournalInquiry(db,input,budget);
 await captureJournalInquiry(db,input,budget);
 const {inquiries}=await readJournalInquiries(db,uid);
 assert.equal(inquiries.length,1);
 assert.equal(inquiries[0].message,input.message);
 assert.equal(inquiries[0].article,'First cruise');
 const {leads}=await listLeads(db,uid);
 assert.equal(leads[0].contactConsent,true);
 assert.equal(leads[0].marketingConsent,false);
 assert.ok(!Object.hasOwn(leads[0],'inquiryFingerprint'));
 assert.deepEqual((await readJournalInquiries(db,other.uid)).inquiries,[]);
 await assert.rejects(captureJournalInquiry(db,{...input,message:'Changed'},budget),/journal-inquiry-conflict/);
});

test('the homepage can capture requests and unpublished article IDs or unchecked consent are rejected',async()=>{
 const {db,input,budget,uid}=await fixture();
 await assert.rejects(captureJournalInquiry(db,{...input,articleId:randomUUID()},budget),/journal-unavailable/);
 await assert.rejects(captureJournalInquiry(db,{...input,contactConsent:false},budget),/contact-consent-required/);
 await captureJournalInquiry(db,{...input,articleId:undefined},budget);
 assert.equal((await readJournalInquiries(db,uid)).inquiries[0].article,'Journal homepage');
});

test('a public journal homepage can accept requests before it has visible stories',async()=>{
 const {db,input,path,uid,budget}=await fixture();
 db.docs.set(path+'/state/subscriberBlogPublic',{id:input.id,posts:[]});
 await captureJournalInquiry(db,{...input,articleId:undefined},budget);
 assert.equal((await readJournalInquiries(db,uid)).inquiries[0].article,'Journal homepage');
});
