import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {integrationFixture} from '../../tests/integration-fixture.js';
import {localOnlyUrl,emulatorAdapters} from '../capacity/adapters.mjs';
import {recordMarketing} from '../../server/public-marketing.js';
import {startKit,finishKit,configureKit,drainKit,kitStatus,disconnectKit} from '../../server/kit.js';
const original=globalThis.fetch;globalThis.fetch=(url,options)=>{localOnlyUrl(url,['8087','9097']);return original(url,{...options,redirect:'error'});};
Object.assign(process.env,{VERCEL_ENV:'preview',TPX_KIT_CONNECT_ENABLED:'true',TPX_KIT_CLIENT_ID:'emulator-only',TPX_KIT_CLIENT_SECRET:'emulator-only',TPX_KIT_TOKEN_KEY:'ef'.repeat(32)});
const {db}=emulatorAdapters(globalThis.fetch),f=await integrationFixture(),evidence={at:new Date().toISOString(),scope:'local Standard Firestore emulator and mocked Kit only',realKitRequests:0,hostedRequests:0,sourceSha256:Object.fromEntries(await Promise.all(['server/kit.js','server/kit-provider.js','server/kit-queue.js','server/public-marketing.js','api/kit.js','api/public.js'].map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])))};
const checksum=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
// Production Firestore transport/schema/transactions, but all resource requests are remapped and fenced to localhost.
await db.runTransaction(tx=>{for(const [path,value]of f.db.docs)tx.set(path,value,true);});
const savedOther=[...f.db.docs].filter(([p])=>p.startsWith(f.other.path+'/'));
let writes=0,creates=0,revokes=0;const request=async(url,options)=>{
  assert.ok(url.startsWith('https://api.kit.com/v4/'));const path=new URL(url).pathname;
  if(path==='/v4/oauth/token')return Response.json({access_token:'emulator-access',refresh_token:'emulator-refresh',expires_in:7200});
  if(path==='/v4/account')return Response.json({account:{id:73,name:'Emulator Kit'}});
  if(path==='/v4/oauth/revoke'){revokes++;return new Response('',{status:200});}
  if(path==='/v4/subscribers'&&options.method==='GET')return Response.json({subscribers:[]});
  if(path==='/v4/subscribers'&&options.method==='POST'){writes++;creates++;const data=JSON.parse(options.body);assert.deepEqual(Object.keys(data).sort(),['email_address','first_name','state']);return Response.json({subscriber:{...data,id:501}});}
  throw Error('unexpected-mocked-Kit-call');
};
const attempt=await startKit(db,f.uid);await finishKit(db,attempt.nonce,'emulator-code',attempt.nonce,request);const state=await kitStatus(db,f.uid);await configureKit(db,f.uid,{settings:{scope:'travel',quizIds:[],tagIds:[]},revision:state.revision,acknowledged:true},request);
const input={action:'submit',id:f.quizId,eventId:'kit-emulator-one',answers:[0,1],source:'local Kit acceptance',name:'Synthetic Local',email:'local-kit@example.invalid',contactConsent:true,marketingConsent:true};
await Promise.all(Array.from({length:4},()=>recordMarketing(db,input)));const queue=await db.get(f.path+'/kitQueue/current');assert.deepEqual(Object.keys(queue.jobs),[input.eventId]);assert.ok(await db.get(f.path+'/members/'+f.uid+'/leads/'+input.eventId));
const results=await Promise.allSettled([drainKit(db,f.uid,request),drainKit(db,f.uid,request)]);for(const result of results)if(result.status==='rejected')assert.equal(result.reason.message,'kit-busy-retry');assert.equal(creates,1);assert.equal((await kitStatus(db,f.uid)).totals.synced,1);assert.equal((await kitStatus(db,f.other.uid)).connected,false);
const actualOther=await Promise.all(savedOther.map(async([path])=>[path,await db.get(path)]));assert.deepEqual(actualOther,savedOther);assert.equal(checksum(actualOther),checksum(savedOther));
// SDK clients cannot read server credentials/jobs, even with no local rules bypass in the request.
const root='http://127.0.0.1:8087/v1/projects/demo-tpx-capacity/databases/(default)/documents/';for(const suffix of ['/integrations/kit','/kitJobs/'+input.eventId]){const response=await fetch(root+f.path+suffix);assert.equal(response.status,403);}
const lead=await db.get(f.path+'/members/'+f.uid+'/leads/'+input.eventId);await disconnectKit(db,f.uid,request);assert.deepEqual(await db.get(f.path+'/members/'+f.uid+'/leads/'+input.eventId),lead);assert.equal(revokes,1);
Object.assign(evidence,{duplicateSubmissions:4,durableJobs:1,providerCreates:creates,mockedProviderWrites:writes,concurrentWorkerLease:true,otherTenantRecordsPreserved:savedOther.length,otherTenantChecksum:checksum(actualOther),browserCredentialAndJobReadsDenied:true,disconnectPreservesLead:true,revocationMockVerified:true,passed:true});
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/dx4-kit-emulator.json',JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
