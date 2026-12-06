import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {integrationFixture,auditQuiz} from './integration-fixture.js';
import {saveMemberState,publishAsset,readMemberState,listLeads} from '../server/member.js';
import {readPublication,recordMarketing} from '../server/public-marketing.js';
const window={};for(const file of ['background','sections','layout'])runInNewContext(await readFile('public/dashboard-preview/business/website/'+file+'.js','utf8'),{window});
const themes=Object.entries(window.tpxTravelThemes.themes);
test('all sixteen editor templates match the theme registry and fourteen vacation/two recruiting categories',async()=>{
 assert.equal(themes.length,16);assert.equal(themes.filter(([id])=>window.tpxSections.isRecruiting(id)).length,2);
 const html=await readFile('public/dashboard-preview/business/website/index.html','utf8');for(const[id,name]of themes){assert.ok(html.includes('value="'+id+'"'));assert.equal(typeof name.photo,'string');assert.equal(typeof name.support,'string');}
 assert.ok(html.indexOf('id="websiteQuizBuilder"')>html.indexOf('id="template"'));
});
for(const [template,theme]of themes)test('template integration: '+theme.name,async()=>{
 const f=await integrationFixture(),current=(await readMemberState(f.db,f.uid)).website;
 const order=Array.from(window.tpxLayout.normalize(template,[]));assert.equal(new Set(order).size,order.length);
 const website={...current.data,template,brandName:'Audit '+theme.name,tagline:'Audit customized headline',sections:{...window.tpxSections.defaultsFor(template),destinationTitle:'Audit destination',hideStory:true},layoutOrder:[...order].reverse(),...window.tpxTravelThemes.defaultsFor(template)};
 const saved=await saveMemberState(f.db,f.uid,{resource:'website',revision:current.revision,data:website});assert.equal(saved.data.template,template);
 const published=await publishAsset(f.db,f.uid,{type:'site',publish:true});assert.equal(published.url,'/p/?id='+f.siteId);
 const output=await readPublication(f.db,f.siteId);assert.equal(output.data.sections.destinationTitle,'Audit destination');assert.deepEqual(output.data.layoutOrder,[...order].reverse());assert.equal(output.data.whiteLabel,true);
 const targets=Object.fromEntries(['.site-hero','.site-next'].map(key=>[key,{style:{},classList:{toggle(){}}}]));window.applyTravelBackground({querySelector:key=>targets[key]},website);
 assert.ok(targets['.site-hero'].style.backgroundImage.includes(theme.photo));assert.ok(targets['.site-next'].style.backgroundImage.includes(theme.support));
 window.applyTravelBackground({querySelector:key=>targets[key]},{...website,backgroundSource:'solid'});assert.equal(targets['.site-hero'].style.backgroundImage,'');
 window.applyTravelBackground({querySelector:key=>targets[key]},{...website,...window.tpxTravelThemes.defaultsFor(template)});assert.ok(targets['.site-hero'].style.backgroundImage.includes(theme.photo));
 f.db.docs.set(f.path+'/entitlements/current',{status:'active',source:'complimentary',plan:'economy',lifetime:true,validUntil:null});assert.equal((await readPublication(f.db,f.siteId)).data.whiteLabel,false);
 await publishAsset(f.db,f.uid,{type:'site',publish:false});await assert.rejects(()=>readPublication(f.db,f.siteId));assert.ok(await f.db.get(f.path+'/state/website'));
});
for(let count=1;count<=10;count++)test('quiz '+count+' questions: publish, consent gate, idempotent correct-workspace lead',async()=>{
 const f=await integrationFixture(),state=await readMemberState(f.db,f.uid),q=auditQuiz(count);
 await saveMemberState(f.db,f.uid,{resource:'quizzes',revision:state.quizzes.revision,data:[q]});await publishAsset(f.db,f.uid,{type:'quiz',quizId:q.id,publish:true});
 const publicQuiz=await readPublication(f.db,f.quizId);assert.equal(publicQuiz.data.questions.length,count);assert.equal(publicQuiz.data.questions[0].options.length,4);assert.equal(publicQuiz.data.results,undefined);
 const input={action:'submit',id:f.quizId,eventId:'audit-response',source:'Integration audit',answers:Array(count).fill(0),name:'Audit Contact',email:'audit@example.invalid',contactConsent:true,marketingConsent:false};
 for(const patch of [{name:''},{email:''},{email:'invalid'},{contactConsent:false}])await assert.rejects(()=>recordMarketing(f.db,{...input,...patch}));assert.equal((await listLeads(f.db,f.uid)).leads.length,0);
 const first=await recordMarketing(f.db,input),again=await recordMarketing(f.db,input);assert.deepEqual(again,first);assert.equal(first.result.videoUrl,q.results[0].videoUrl);assert.equal(first.result.buttonUrl,q.results[0].buttonUrl);
 const leads=await listLeads(f.db,f.uid);assert.equal(leads.leads.length,1);assert.equal(leads.leads[0].marketingConsent,false);assert.equal(leads.leads[0].responses.length,count);assert.equal((await listLeads(f.db,f.other.uid)).leads.length,0);
});
test('zero and eleven questions cannot save; legacy two-answer quizzes remain publishable',async()=>{
 const f=await integrationFixture(),state=await readMemberState(f.db,f.uid);
 for(const n of[0,11])await assert.rejects(()=>saveMemberState(f.db,f.uid,{resource:'quizzes',revision:state.quizzes.revision,data:[auditQuiz(n)]}));
 const q=auditQuiz(1);q.questions[0].options=q.questions[0].options.slice(0,2);for(const result of q.results){delete result.videoUrl;delete result.buttonUrl;delete result.buttonText;}
 await saveMemberState(f.db,f.uid,{resource:'quizzes',revision:state.quizzes.revision,data:[q]});await publishAsset(f.db,f.uid,{type:'quiz',quizId:q.id,publish:true});assert.equal((await readPublication(f.db,f.quizId)).data.questions[0].options.length,2);
});
