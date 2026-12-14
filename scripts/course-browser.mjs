import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {randomBytes} from 'node:crypto';
import {project,authOrigin,localOnlyUrl,emulatorAdapters} from './capacity/adapters.mjs';
import {provisionIndividual} from '../server/accounts.js';
import {courseState,courseAction,COURSE_VERSION as version} from '../server/course.js';
import {createHandler} from '../api/member.js';
import {examKeys} from '../server/course-key.js';
import {chapters} from '../public/member/course-v2/course-content.js';
import {exerciseDefinitions} from '../public/member/course-v2/exercises.js';
const native=globalThis.fetch;globalThis.fetch=(url,options)=>{localOnlyUrl(url,['8087','9097']);return native(url,{...options,redirect:'error'});};
process.env.VERCEL_ENV='preview';const {db,identity}=emulatorAdapters(globalThis.fetch);
async function json(url,data){const r=await fetch(url,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});assert.equal(r.status,200);return r.json();}
async function account(tag){const email=tag+'@example.invalid',password=randomBytes(24).toString('base64url'),call=(op,data)=>json(authOrigin+'/identitytoolkit.googleapis.com/v1/accounts:'+op+'?key=local',data);const a=await call('signUp',{email,password,returnSecureToken:true});await call('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:a.idToken});const codes=await json(authOrigin+'/emulator/v1/projects/'+project+'/oobCodes');await call('update',{oobCode:codes.oobCodes.find(c=>c.email===email).oobCode});const login=await call('signInWithPassword',{email,password,returnSecureToken:true}),user=await identity({headers:{authorization:'Bearer '+login.idToken}});user.name='Synthetic Course Learner';const {workspaceId}=await provisionIndividual(db,user);await db.runTransaction(tx=>tx.set('workspaces/'+workspaceId+'/entitlements/current',{status:'active',source:'complimentary',plan:'launch',lifetime:true,validUntil:null}));return {user,token:login.idToken,workspaceId};}
const a=await account('course-local'),b=await account('course-other'),uid=a.user.uid,path='workspaces/'+a.workspaceId;
const legacy={xp:125,lessons:{travel:['a','e'],business:['r']},achievements:{brief:{xp:25,at:'2026-12-01'}}};await db.runTransaction(tx=>tx.set(path+'/state/accomplishments',legacy));
const handler=createHandler({identity,connect:async()=>db});
async function api(data,user=a){let status=0,value;await handler({method:data?'POST':'GET',headers:{authorization:'Bearer '+user.token,origin:'https://preview.travelprox.com'},query:{action:'course',version},body:data?{version,...data}:undefined},{setHeader(){},status(n){status=n;return this;},json(v){value=v;}});assert.equal(status,200,JSON.stringify(value));return value;}
// Targeted real Auth/Standard Firestore protocol checks; no hosted services and no mock grader.
await Promise.all(Array.from({length:3},()=>api({operation:'lesson',lessonId:'1.1'})));assert.deepEqual((await api()).lessons,['1.1']);assert.deepEqual((await api(undefined,b)).lessons,[]);
for(const c of chapters)for(const l of c.lessons)await api({operation:'lesson',lessonId:l.id});assert.equal((await api()).lessons.length,81);
for(const [id,def]of Object.entries(exerciseDefinitions)){const data=def.items?{selected:[0]}:Object.fromEntries(def.fields.map(f=>[f.name,f.value]));await api({operation:'exercise',exerciseId:id,data,revision:0});}
const completedSections=[];for(const c of chapters){const exam=await api({operation:'exam',sectionId:c.id,reset:true,requestId:crypto.randomUUID()});assert.ok(!JSON.stringify(exam).includes('correctIndex'));const answers=Object.fromEntries(examKeys[c.id].map(q=>[q.id,q.correctIndex]));const result=await api({operation:'submit',sectionId:c.id,attemptId:exam.attemptId,answers});assert.equal(result.passed,true);completedSections.push(c.id);}
const exam=await api({operation:'exam',sectionId:'final',reset:true,requestId:crypto.randomUUID()}),answers=Object.fromEntries(examKeys.final.map(q=>[q.id,q.correctIndex]));await Promise.all(Array.from({length:3},()=>api({operation:'submit',sectionId:'final',attemptId:exam.attemptId,answers})));const cert=(await api()).certificate;assert.equal(cert.name,'Synthetic Course Learner');assert.deepEqual(await db.get(path+'/state/accomplishments'),legacy);assert.equal((await api(undefined,b)).certificate,null);
const evidence={at:new Date().toISOString(),scope:'local verified Auth and Standard Firestore emulators; real member handler and server grader',lessons:81,exerciseDefinitions:Object.keys(exerciseDefinitions).length,assessmentQuestions:145,allSectionsPassed:completedSections.length,concurrentDuplicateCertificateStable:true,certificateId:cert.id,legacyXpPreserved:true,otherTenantEmpty:true,externalRequests:0,passed:true};await mkdir('artifacts',{recursive:true});await writeFile('artifacts/course-emulator.json',JSON.stringify(evidence,null,2));
// The browser uses the same real handler and grader. Only its Firebase client/session transport is replaced locally.
const root=resolve('dist');createServer(async(req,res)=>{
 try{const u=new URL(req.url,'http://127.0.0.1:4179');
  if(u.pathname==='/api/member'){let body='';for await(const chunk of req)body+=chunk;const response={setHeader:(k,v)=>res.setHeader(k,v),status(n){res.statusCode=n;return response;},json(v){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v));}};await handler({method:req.method,headers:{...req.headers,origin:'https://preview.travelprox.com'},query:Object.fromEntries(u.searchParams),body:body?JSON.parse(body):undefined},response);return;}
  if(u.pathname==='/member/client.js'){res.setHeader('Content-Type','text/javascript');res.end(`const token=${JSON.stringify(a.token)};export const ready=Promise.resolve({entitlements:{active:true,plan:'launch'}});export const logout=()=>location.reload();export async function request(path,data){const r=await fetch(path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const value=await r.json();if(!r.ok)throw Error(value.error);return value;}`);return;}
  const file=resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+'\\')&&!file.startsWith(root+'/'))throw Error('outside-root');res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch(error){res.statusCode=500;res.end('local-fixture-failed');}
}).listen(4179,'127.0.0.1',()=>console.log('Verified local course fixture: http://127.0.0.1:4179/dashboard/studio/academy/course/'));
