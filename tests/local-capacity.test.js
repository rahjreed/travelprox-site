import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {UnsecuredJWT} from 'jose';
import {emulatorAdapters,localOnlyUrl,project} from '../scripts/capacity/adapters.mjs';
import {root} from '../server/firestore.js';

test('capacity transport admits only exact loopback HTTP ports',()=>{
  assert.equal(localOnlyUrl('http://127.0.0.1:8087/v1/test',['8087']).port,'8087');
  for(const url of ['https://preview.travelprox.com','https://firestore.googleapis.com','https://api.stripe.com','http://localhost:8087','http://127.0.0.2:8087','http://user@127.0.0.1:8087','http://127.0.0.1:9099'])assert.throws(()=>localOnlyUrl(url,['8087']),/capacity-external-network-denied/);
});

test('emulator adapters require demo environment and never forward a production datastore URL',async t=>{
  const keys=['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','GCLOUD_PROJECT'],previous=keys.map(k=>process.env[k]);
  t.after(()=>keys.forEach((key,i)=>{if(previous[i]===undefined)delete process.env[key];else process.env[key]=previous[i];}));
  Object.assign(process.env,{FIRESTORE_EMULATOR_HOST:'127.0.0.1:8087',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9097',GCLOUD_PROJECT:project});
  const urls=[];
  const {db,identity}=emulatorAdapters(async(url,options)=>{urls.push(url);if(url.includes('accounts:lookup'))return new Response(JSON.stringify({users:[{localId:'local-user',email:'local@example.invalid',emailVerified:true}]}));if(url.endsWith(':commit')){assert.equal(JSON.parse(options.body).writes[0].update.name,'projects/demo-tpx-capacity/databases/(default)/documents/users/local-user');return new Response('{}');}if(url.endsWith(':batchGet')){const input=JSON.parse(options.body);assert.equal(input.transaction,'snapshot-id');assert.equal(input.documents[0],'projects/demo-tpx-capacity/databases/(default)/documents/users/local-user');return new Response(JSON.stringify([{found:{fields:{value:{stringValue:'same-snapshot'}}}}]));}return new Response('{}',{status:404});});
  assert.equal(await db.get('users/local-user'),null);
  assert.ok(urls[0].startsWith('http://127.0.0.1:8087/v1/projects/demo-tpx-capacity/'));
  assert.ok(!urls[0].includes('travel-pro-x-dev'));
  assert.deepEqual(await db.get('users/local-user','snapshot-id'),{value:'same-snapshot'});
  await db.call(root+':commit',{method:'POST',body:{writes:[{update:{name:root+'/users/local-user',fields:{}}}]}});
  await assert.rejects(db.call(root+':commit',{method:'POST',body:{writes:[{update:{name:'projects/foreign/databases/(default)/documents/users/local-user',fields:{}}}]}}),/capacity-foreign-resource-rejected/);
  const now=Math.floor(Date.now()/1000),claims={sub:'local-user',email_verified:true,iat:now,auth_time:now,exp:now+3600,aud:project,iss:'https://securetoken.google.com/'+project,firebase:{sign_in_provider:'password'}};
  const token=new UnsecuredJWT(claims).encode();
  assert.equal((await identity({headers:{authorization:'Bearer '+token}})).uid,'local-user');
  assert.ok(urls.at(-1).startsWith('http://127.0.0.1:9097/'));
  await assert.rejects(identity({headers:{authorization:'Bearer '+new UnsecuredJWT({...claims,aud:'travel-pro-x-dev'}).encode()}}),{status:401});
  process.env.GCLOUD_PROJECT='travel-pro-x-dev';assert.throws(()=>emulatorAdapters(()=>{}),/capacity-emulator-environment-required/);
});

test('hosted workload CLIs are suspended before accepting any destination',()=>{
  for(const script of ['scripts/check-public-workload.mjs','scripts/check-public-visitors.mjs']){
    assert.throws(()=>execFileSync(process.execPath,[script],{stdio:'pipe'}),error=>error.status===1&&error.stderr.toString().includes('Hosted load testing is suspended'));
  }
});

test('batched emulator reads map both request and response resource names without changing snapshots',async t=>{
 const keys=['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','GCLOUD_PROJECT'],previous=keys.map(k=>process.env[k]);t.after(()=>keys.forEach((k,i)=>{if(previous[i]===undefined)delete process.env[k];else process.env[k]=previous[i];}));Object.assign(process.env,{FIRESTORE_EMULATOR_HOST:'127.0.0.1:8087',FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9097',GCLOUD_PROJECT:project});
 const {db}=emulatorAdapters(async(url,o)=>{const b=JSON.parse(o.body);assert.equal(b.transaction,'snapshot');assert.ok(b.documents.every(n=>n.startsWith('projects/demo-tpx-capacity/')));return Response.json(b.documents.map(name=>name.endsWith('/missing')?{missing:name}:{found:{name,fields:{ok:{booleanValue:true}}}}));});assert.deepEqual(await db.getMany(['test/a','test/missing'],'snapshot'),[{ok:true},null]);
});
