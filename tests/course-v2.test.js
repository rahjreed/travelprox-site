import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {courseState,courseAction,COURSE_VERSION as version} from '../server/course.js';
import {examKeys} from '../server/course-key.js';
import {chapters} from '../public/member/course-v2/course-content.js';
import {exerciseDefinitions} from '../public/member/course-v2/exercises.js';
import {createCourseAdapter} from '../public/member/course-v2/adapter.js';
import {integrationFixture} from './integration-fixture.js';
import {createHandler} from '../api/member.js';
import {HttpError} from '../server/http.js';
const action=(f,data)=>courseAction(f.db,f.uid,{version,...data});
const start=(f,id,reset=false,requestId=randomUUID())=>action(f,{operation:'exam',sectionId:id,reset,requestId});
const answers=(id,score)=>Object.fromEntries(examKeys[id].map((q,i)=>[q.id,i<score?q.correctIndex:(q.correctIndex+1)%q.choices.length]));
async function submit(f,id,score){const exam=await start(f,id,true);return action(f,{operation:'submit',sectionId:id,attemptId:exam.attemptId,answers:answers(id,score)});}
test('canonical 12 sections, 81 lessons, 36 mounted tools and 145 questions retain secure content contracts',()=>{
 assert.equal(chapters.length,12);assert.equal(chapters.flatMap(c=>c.lessons).length,81);assert.equal(Object.values(examKeys).flat().length,145);assert.equal(examKeys.final.length,25);
 const mounts=chapters.flatMap(c=>c.lessons).flatMap(l=>[...l.html.matchAll(/data-exercise="([^"]+)"/g)].map(m=>m[1]));assert.equal(mounts.length,36);for(const key of mounts)assert.ok(exerciseDefinitions[key],key);
 for(const chapter of chapters){assert.equal(examKeys[chapter.id].length,10);for(const lesson of chapter.lessons){assert.ok(!/<script|<iframe|<img|\bon\w+=|javascript:/i.test(lesson.html),lesson.id);}}
 for(const bank of Object.values(examKeys)){assert.equal(new Set(bank.map(q=>q.id)).size,bank.length);for(const q of bank)assert.ok(q.explanation&&q.correctIndex>=0&&q.correctIndex<q.choices.length);}
});
test('every active commercial tier and authorized complimentary member can learn without gaining tool permissions',async()=>{
 for(const source of ['complimentary','subscription'])for(const plan of ['launch','economy','business','first','first_arcade']){const f=await integrationFixture();Object.assign(f.db.docs.get(f.path+'/entitlements/current'),{plan,source,validUntil:source==='subscription'?new Date(Date.now()+3600000).toISOString():null});const before=structuredClone(f.db.docs.get(f.path+'/entitlements/current'));assert.equal((await courseState(f.db,f.uid,version)).lessons.length,0);await action(f,{operation:'lesson',lessonId:'1.1'});await start(f,'1');assert.deepEqual(f.db.docs.get(f.path+'/entitlements/current'),before);}
});
test('legacy progress, achievements, XP, certificates, membership and unrelated tenant records remain byte-equivalent',async()=>{
 const f=await integrationFixture();for(const [key,value]of Object.entries({accomplishments:{xp:987,lessons:{travel:['a','e'],business:['r']},achievements:{brief:{xp:25}}},progress:{data:{missions:[true,false,true]}},journey:{completed:{brief:'legacy'}},certificate:{id:'legacy-cert'}}))f.db.docs.set(f.path+'/state/'+key,value);
 const before=structuredClone([...f.db.docs]);await action(f,{operation:'lesson',lessonId:'1.1'});await submit(f,'1',8);const state=await courseState(f.db,f.uid,version);assert.equal(state.lessons.length,1);assert.equal(Object.keys(state.passed).length,1);assert.equal(state.certificate,null);for(const [path,value]of before)assert.deepEqual(await f.db.get(path),value,path);
});
test('all chapter thresholds grade on server: 7 fails, 8 passes; subsequent failure preserves best and first pass',async()=>{
 const f=await integrationFixture();for(const c of chapters){assert.equal((await submit(f,c.id,7)).passed,false);assert.equal((await submit(f,c.id,8)).passed,true);await submit(f,c.id,0);const state=await courseState(f.db,f.uid,version);assert.equal(state.best[c.id],8);assert.equal(state.passed[c.id],true);}
});
test('final is server locked; 19 fails and 20 passes; one personalized immutable certificate under concurrent/replayed submissions',async()=>{
 const f=await integrationFixture();await assert.rejects(start(f,'final'),/course-final-locked/);for(const c of chapters)await submit(f,c.id,10);assert.equal((await submit(f,'final',19)).passed,false);assert.equal((await courseState(f.db,f.uid,version)).certificate,null);
 const exam=await start(f,'final',true),input={operation:'submit',sectionId:'final',attemptId:exam.attemptId,answers:answers('final',20)};const results=await Promise.all(Array.from({length:6},()=>action(f,input)));assert.ok(results.every(r=>r.passed&&r.score===20));const cert=(await courseState(f.db,f.uid,version)).certificate;assert.equal(cert.name,'audit-alice');assert.equal(cert.version,version);assert.match(cert.id,/^TPX-/);await submit(f,'final',25);assert.deepEqual((await courseState(f.db,f.uid,version)).certificate,cert);await assert.rejects(action(f,{...input,answers:answers('final',25)}),/course-attempt-submitted/);
});
test('unsubmitted payload never contains keys; only a valid full submit reveals feedback; invalid/forged fields fail',async()=>{
 const f=await integrationFixture(),exam=await start(f,'1');assert.ok(!JSON.stringify(exam).includes('correctIndex'));assert.ok(!JSON.stringify(exam).includes('explanation'));for(const map of [{},{[exam.questions[0].id]:0},{...answers('1',10),'foreign':0},{...answers('1',10),'1-01':9}])await assert.rejects(action(f,{operation:'submit',sectionId:'1',attemptId:exam.attemptId,answers:map}),/course-answers-required/);
 await assert.rejects(action(f,{operation:'submit',sectionId:'1',attemptId:exam.attemptId,answers:answers('1',10),score:10,passed:true}),/invalid-course-action/);const result=await action(f,{operation:'submit',sectionId:'1',attemptId:exam.attemptId,answers:answers('1',0)});assert.equal(result.score,0);assert.equal(result.feedback.length,10);
});
test('draft revision, cross-tab retakes and request receipts prevent stale writes and duplicate attempt creation',async()=>{
 const f=await integrationFixture(),requestId=randomUUID(),first=await start(f,'1',true,requestId);assert.equal((await start(f,'1',true,requestId)).attemptId,first.attemptId);const partial={'1-01':2};await action(f,{operation:'draft',sectionId:'1',attemptId:first.attemptId,revision:0,answers:partial});assert.deepEqual((await start(f,'1')).answers,partial);await assert.rejects(action(f,{operation:'draft',sectionId:'1',attemptId:first.attemptId,revision:0,answers:{}}),/course-save-conflict/);const next=await start(f,'1',true);assert.notEqual(next.attemptId,first.attemptId);await assert.rejects(action(f,{operation:'submit',sectionId:'1',attemptId:first.attemptId,answers:answers('1',10)}),/course-attempt-replaced/);
});
test('exercise drafts validate schema/ranges, reject contact examples, persist guarded revisions and stay private',async()=>{
 const f=await integrationFixture();await action(f,{operation:'exercise',exerciseId:'position',data:{audience:'Families'},revision:0});const state=await courseState(f.db,f.uid,version);assert.equal(state.exercises.position.data.audience,'Families');assert.deepEqual((await courseState(f.db,f.other.uid,version)).exercises,{});await assert.rejects(action(f,{operation:'exercise',exerciseId:'position',data:{audience:'Other'},revision:0}),/course-save-conflict/);
 for(const [id,data]of [['script',{seconds:-1}],['script',{seconds:Infinity}],['position',{email:'test@example.invalid'}],['position',{audience:'private@example.invalid'}],['position',{audience:'555-123-4567'}],['position',{audience:'x'.repeat(501)}],['unknown',{}]])await assert.rejects(action(f,{operation:'exercise',exerciseId:id,data,revision:1}),/invalid-course-exercise|course-use-fictional-examples/);
});
test('workspace/identity/version isolation rejects borrowed attempts, inactive grants and invalid lessons',async()=>{
 const f=await integrationFixture(),exam=await start(f,'1');await assert.rejects(courseAction(f.db,f.other.uid,{version,operation:'submit',sectionId:'1',attemptId:exam.attemptId,answers:answers('1',10)}),/course-attempt-unavailable/);await assert.rejects(action(f,{operation:'lesson',lessonId:'legacy-a'}),/invalid-course-lesson/);await assert.rejects(courseState(f.db,f.uid,'forged-version'),/course-version-changed/);f.db.docs.get(f.path+'/entitlements/current').status='revoked';await assert.rejects(courseState(f.db,f.uid,version),/membership-required/);await assert.rejects(action(f,{operation:'lesson',lessonId:'1.1'}),/membership-required/);
});
test('member HTTP boundary requires verified identity, strict Preview origin, known fields and version',async()=>{
 const prior=process.env.VERCEL_ENV;process.env.VERCEL_ENV='preview';try{const f=await integrationFixture(),response=()=>({setHeader(){},status(n){this.code=n;return this;},json(v){this.value=v;}}),handler=createHandler({identity:async()=>({uid:f.uid}),connect:async()=>f.db});for(const [origin,data,code]of [['https://evil.invalid',{version,operation:'lesson',lessonId:'1.1'},403],['https://preview.travelprox.com',{version,operation:'lesson',lessonId:'1.1',workspaceId:f.other.workspaceId},400]]){const res=response();await handler({method:'POST',headers:{origin},query:{action:'course'},body:data},res);assert.equal(res.code,code);}const denied=response();await createHandler({identity:async()=>{throw new HttpError(403,'email-verification-required');},connect:async()=>{throw Error('must not connect');}})({method:'GET',query:{action:'course',version},headers:{}},denied);assert.equal(denied.code,403);const res=response();await handler({method:'GET',query:{action:'course',version},headers:{}},res);assert.equal(res.code,200);assert.equal(res.value.certificate,null);
 }finally{if(prior===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=prior;}
});
test('adapter serializes rapid answer saves and recovers a lost committed draft acknowledgement',async()=>{
 const f=await integrationFixture();let lost=true;const adapter=createCourseAdapter({call:async(path,data)=>{if(!data)return courseState(f.db,f.uid,version);const out=await courseAction(f.db,f.uid,data);if(data.operation==='draft'&&lost){lost=false;throw Error('network response lost');}return out;}});await adapter.api.getState();await adapter.api.getExam('1');await Promise.all([adapter.api.saveDraft('1',{'1-01':0}),adapter.api.saveDraft('1',{'1-01':1,'1-02':2})]);const resumed=await adapter.api.getExam('1');assert.deepEqual(resumed.answers,{'1-01':1,'1-02':2});assert.equal(resumed.revision,2);
});
test('educational calculators handle zero/invalid cohorts without infinity or live side effects',()=>{
 for(const [key,def]of Object.entries(exerciseDefinitions)){if(def.items)continue;const defaults=Object.fromEntries(def.fields.map(f=>[f.name,f.value]));const result=def.run(defaults);assert.ok(!/Infinity|NaN/.test(JSON.stringify(result)),key);const zeros={...defaults};for(const f of def.fields)if(f.type==='number'&&f.min===0)zeros[f.name]=0;assert.ok(!/Infinity|NaN/.test(JSON.stringify(def.run(zeros))),key);}
});
test('browser integration preserves real authentication and excludes demo fallback, raw instructor material and local authority',async()=>{
 const files=await Promise.all(['public/member/course-v2/bootstrap.js','public/member/course-v2/adapter.js','public/member/course-v2/course.js'].map(f=>readFile(f,'utf8')));assert.ok(files[0].includes('await ready'));assert.ok(files[0].includes('demo:false'));assert.ok(!files.join('').includes('demo-answers'));assert.ok(!files.join('').includes('localStorage'));assert.ok(!files.join('').includes('examKeys'));assert.ok(files[2].includes('exam.result||null'));
});

test('certificate issuance requires a saved learner name and can resume after profile correction',async()=>{
 const f=await integrationFixture();for(const c of chapters)await submit(f,c.id,10);f.db.docs.get('users/'+f.uid).name='';const exam=await start(f,'final',true),input={operation:'submit',sectionId:'final',attemptId:exam.attemptId,answers:answers('final',20)};await assert.rejects(action(f,input),/course-profile-name-required/);assert.equal((await courseState(f.db,f.uid,version)).certificate,null);f.db.docs.get('users/'+f.uid).name='Saved Learner Name';await action(f,input);assert.equal((await courseState(f.db,f.uid,version)).certificate.name,'Saved Learner Name');
});
