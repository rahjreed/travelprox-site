import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../api/public.js';
import {publicClientNetwork,publicWriteLimits} from '../server/public-rate-limit.js';
import {integrationFixture} from './integration-fixture.js';

function request(handler,input,ip='192.0.2.1',headers={}){
  const result={headers:{}};
  return handler({method:'POST',headers:{host:'preview.travelprox.com','x-vercel-forwarded-for':ip,...headers},body:input},{
    setHeader(key,value){result.headers[key]=value;},
    status(code){result.status=code;return this;},
    json(data){result.data=data;}
  }).then(()=>result);
}

async function setup(t){
  const old=process.env.VERCEL_ENV;
  process.env.VERCEL_ENV='preview';
  t.after(()=>{if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;});
  const f=await integrationFixture();
  let now=61000,connections=0;
  const handler=()=>createHandler({connect:async()=>{connections++;return f.db;},now:()=>now});
  return {...f,handler,advance:()=>{now+=60000;},connections:()=>connections};
}

test('trusted client network groups IPv6 privacy addresses and IPv4-mapped forms',()=>{
  const client=(ip)=>publicClientNetwork({headers:{'x-vercel-forwarded-for':ip}});
  assert.equal(client('2001:db8::1'),client('2001:0db8:0000:0000:0202::a'));
  assert.notEqual(client('2001:db8::1'),client('2001:db8:0:1::1'));
  assert.equal(client('::ffff:192.0.2.1'),client('192.0.2.1'));
  for(const ip of [undefined,'192.0.2.1, 192.0.2.2','fe80::1%eth0'])assert.equal(client(ip),null);
  assert.equal(publicClientNetwork({headers:{'x-forwarded-for':'192.0.2.1','x-real-ip':'192.0.2.1'}}),null);
});

test('normal submissions preserve consent, source, idempotency and the same payload after a limit',async t=>{
  const f=await setup(t),a=f.handler(),b=f.handler();
  const lead={action:'submit',id:f.quizId,eventId:'lead',source:'Winter campaign',answers:[0,1],name:'Visitor',email:'visitor@example.invalid',contactConsent:true,marketingConsent:false};
  assert.equal((await request(a,{...lead,contactConsent:false})).status,400);
  const first=await request(a,lead);
  assert.equal(first.status,200);
  const extra=await Promise.all(Array.from({length:publicWriteLimits.submit.client},(_,i)=>request(i%2?a:b,{...lead,eventId:'new-'+i})));
  assert.equal(extra.filter(result=>result.status===200).length,publicWriteLimits.submit.client-1);
  const denied=extra.at(-1),last={...lead,eventId:'new-'+(extra.length-1)};
  assert.equal(denied.status,429);
  assert.deepEqual(denied.data,{error:'public-write-rate-limited'});
  assert.equal(denied.headers['Retry-After'],'59');
  assert.equal(denied.headers['Cache-Control'],'no-store');
  assert.deepEqual((await request(b,lead)).data,first.data);
  assert.equal((await request(a,{...lead,source:'Different'})).status,409);
  const saved=await f.db.get(f.path+'/members/'+f.uid+'/leads/lead');
  assert.deepEqual([saved.source,saved.ownerUid,saved.contactConsent,saved.marketingConsent],['Winter campaign',f.uid,true,false]);
  assert.equal((await f.db.get(f.path+'/state/analytics')).data.leads,publicWriteLimits.submit.client);
  f.advance();
  assert.equal((await request(b,last)).status,200);
});

test('campaign views allow shared networks and distributed bursts, with a bounded publication budget',async t=>{
  const f=await setup(t),a=f.handler(),b=f.handler();
  const {publication,client}=publicWriteLimits.view;
  const event=(i,id=f.siteId)=>({action:'view',id,eventId:'view-'+i,source:'Winter campaign'});
  const shared=await Promise.all(Array.from({length:client-10},(_,i)=>request(a,event(i))));
  assert.ok(shared.every(result=>result.status===200));
  for(let i=shared.length;i<publication;i++){
    const ip='198.51.'+(i>>8)+'.'+(i%256);
    assert.equal((await request(i%2?a:b,event(i),ip)).status,200);
  }
  assert.equal((await request(b,event(publication),'203.0.113.2')).status,429);
  assert.equal((await request(b,event(publication,f.quizId),'203.0.113.2')).status,200);
  assert.equal((await request(b,event(publication,f.other.siteId),'203.0.113.2')).status,200);
  assert.equal((await f.db.get(f.path+'/state/analytics')).data.views,publication+1);
});

test('one network cannot avoid the attempt limit with new IDs or spoofed alternate headers',async t=>{
  const f=await setup(t),handler=f.handler();
  const attempts=publicWriteLimits.view.attempts;
  for(let i=0;i<attempts;i++){
    const result=await request(handler,{action:'view',id:'absent-'+i,eventId:'attempt-'+i},'2001:db8::'+(i+1).toString(16));
    assert.equal(result.status,404);
  }
  assert.equal((await request(handler,{action:'view',id:f.siteId,eventId:'over-limit'},'2001:db8::ffff',{'x-forwarded-for':'192.0.2.2'})).status,429);
  assert.equal(f.connections(),attempts);
  f.advance();
  assert.equal((await request(handler,{action:'view',id:f.siteId,eventId:'over-limit'},'2001:db8::ffff')).status,200);
});


test('delayed traffic cannot reset the current publication budget at a window boundary',async t=>{
  const f=await setup(t),handler=f.handler(),event=i=>({action:'view',id:f.siteId,eventId:'boundary-'+i});
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  const delayed=createHandler({connect:async()=>{await held;return f.db;},now:()=>119000});
  const pending=request(delayed,event('old'));
  f.advance();
  assert.equal((await request(handler,event('new'))).status,200);
  release();
  assert.equal((await pending).status,200);
  const budget=await f.db.get(f.path+'/publicWriteLimits/'+f.siteId+'_view');
  assert.equal(budget.window,2);
  assert.equal(budget.total,2);
});
