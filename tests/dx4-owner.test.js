import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {AuditStore} from './integration-fixture.js';import {ownerCommand} from '../server/owner-command.js';
test('prepared sandbox offer IDs prefill only after owner authorization and never activate or bind on read',async()=>{const db=new AuditStore();db.docs.set('platformAdmins/owner',{role:'super-admin',active:true});const before=structuredClone([...db.docs]),result=await ownerCommand(db,{uid:'owner'},{operation:'offers'}),e=JSON.parse(readFileSync(new URL('../docs/evidence/dx3-sandbox-offers.json',import.meta.url)));assert.equal(result.enabled,false);for(const offer of e.offers){assert.equal(result.preparedPrices[offer.id],offer.price.id);assert.equal(result.offers[offer.id].priceId,null);}assert.deepEqual([...db.docs],before);await assert.rejects(ownerCommand(db,{uid:'editor'},{operation:'offers'}),/super-admin-required/);});

import {integrationFixture,auditQuiz} from './integration-fixture.js';
import {nttsQuiz} from '../server/ntts-quiz.js';
import {attachOwnerNtts,ownerNttsStatus} from '../server/ntts.js';
test('existing First Class owner can attach NTTS privately without altering membership or current website',async()=>{
 const {db,uid,path,other,workspaceId}=await integrationFixture();
 db.docs.set('platformAdmins/'+uid,{role:'super-admin',active:true});
 const before=structuredClone(db.docs),status=await ownerNttsStatus(db,uid);
 assert.equal(status.state,'available');assert.deepEqual(db.docs,before);
 const result=await ownerCommand(db,{uid,authTime:Math.floor(Date.now()/1000)},{operation:'ntts-self-attach',data:{reason:'Approved owner connection'}});
 assert.equal(result.state,'connected');assert.equal(result.previewEnabled,false);
 assert.deepEqual(db.docs.get(path+'/state/quizzes').data,[auditQuiz(),nttsQuiz]);
 assert.equal(db.docs.get('platformWorkspaces/ntts').workspaceId,workspaceId);
 assert.equal(db.docs.has('published/'+workspaceId+'_'+nttsQuiz.id),false);
 for(const [key,value]of before)if(key!==path+'/state/quizzes')assert.deepEqual(db.docs.get(key),value,key);
 const after=structuredClone(db.docs);
 assert.equal((await ownerNttsStatus(db,uid)).quizReady,true);
 await attachOwnerNtts(db,uid,{reason:'Repeat connection'});assert.deepEqual(db.docs,after);
 await assert.rejects(attachOwnerNtts(db,other.uid,{reason:'Unauthorized connection'}),/super-admin-required/);
 db.docs.set('platformAdmins/'+other.uid,{role:'super-admin',active:true});
 assert.equal((await ownerNttsStatus(db,other.uid)).state,'assigned-elsewhere');
 await assert.rejects(attachOwnerNtts(db,other.uid,{reason:'Do not replace registry'}),/ntts-already-assigned/);
});
test('NTTS owner attachment blocks stale sessions, ineligible plans, ID conflicts and exhausted slots',async()=>{
 const {db,uid,path}=await integrationFixture();db.docs.set('platformAdmins/'+uid,{role:'super-admin',active:true});
 await assert.rejects(ownerCommand(db,{uid,authTime:1},{operation:'ntts-self-attach',data:{reason:'Stale session'}}),/recent-sign-in-required/);
 const grant=structuredClone(db.docs.get(path+'/entitlements/current'));db.docs.set(path+'/entitlements/current',{...grant,plan:'business'});
 await assert.rejects(attachOwnerNtts(db,uid,{reason:'Ineligible owner plan'}),/ntts-first-class-required/);
 db.docs.set(path+'/entitlements/current',grant);
 const original=structuredClone(db.docs.get(path+'/state/quizzes'));
 db.docs.set(path+'/state/quizzes',{...original,data:[{...nttsQuiz,title:'Existing customized quiz'}]});
 const beforeConflict=structuredClone(db.docs);
 await assert.rejects(attachOwnerNtts(db,uid,{reason:'Conflicting quiz ID'}),/ntts-quiz-conflict/);assert.deepEqual(db.docs,beforeConflict);
 db.docs.set(path+'/state/quizzes',{...original,data:Array.from({length:10},(_,i)=>({...auditQuiz(),id:'audit-'+i}))});
 const beforeFull=structuredClone(db.docs);
 await assert.rejects(attachOwnerNtts(db,uid,{reason:'No free slots'}),/quiz-limit-exceeded/);assert.deepEqual(db.docs,beforeFull);
});
