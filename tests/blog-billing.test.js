import assert from 'node:assert/strict';
import {test} from 'node:test';
import {integrationFixture} from './integration-fixture.js';
import {blogTrial,readBlog,changeBlog} from '../server/subscriber-blog.js';
import {createBlogCheckout,processBlogEvent,cancelBlogRenewal} from '../server/blog-billing.js';

const day=86400000;
const config={configured:true,syncEnabled:true,webhookSecret:'whsec_fixture',blogPrice:'price_blog',accountId:'acct_fixture'};
const event=(type,object)=>({type,livemode:false,data:{object}});

test('free blog access starts at account creation and expires at exactly 30 days',()=>{
 const created=Date.UTC(2026,0,1),createdAt=new Date(created).toISOString(),expires=created+30*day;
 assert.equal(blogTrial(createdAt,{},created).daysRemaining,30);
 assert.equal(blogTrial(createdAt,{},expires-1).canEdit,true);
 assert.equal(blogTrial(createdAt,{},expires).canEdit,false);
 assert.equal(blogTrial(null,{},expires).canEdit,false);
});

test('expired workspaces retain drafts and require a separate verified blog payment',async()=>{
 const {db,uid,workspaceId,path}=await integrationFixture();
 const base=await db.get(path+'/entitlements/current');
 assert.equal((await readBlog(db,uid)).trial.canEdit,true);
 await changeBlog(db,uid,{operation:'design',revision:0,data:{name:'Example Travel Blog'}});
 const profile=await db.get('users/'+uid);
 db.docs.set('users/'+uid,{...profile,createdAt:new Date(Date.now()-31*day).toISOString()});
 await assert.rejects(changeBlog(db,uid,{operation:'design',revision:1,data:{name:'Locked Edit'}}),/blog-trial-inactive/);
 assert.equal((await readBlog(db,uid)).design.name,'Example Travel Blog');
 let session,subscription,creates=0;
 const stripe={
  accounts:{retrieve:async()=>({id:config.accountId})},
  prices:{retrieve:async()=>({id:config.blogPrice,active:true,livemode:false,currency:'usd',unit_amount:1997,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x-blog'}}})},
  checkout:{sessions:{
   create:async input=>{
    creates++;
    assert.equal(input.customer,undefined);
    assert.deepEqual(input.line_items,[{price:config.blogPrice,quantity:1}]);
    assert.equal(input.subscription_data.trial_period_days,undefined);
    return session={id:'cs_test_blog',livemode:false,mode:'subscription',status:'open',url:'https://checkout.stripe.com/test',metadata:input.metadata,subscription:'sub_blog'};
   },
   retrieve:async()=>session
  }},
  subscriptions:{retrieve:async()=>subscription,update:async(id,patch)=>{subscription={...subscription,...patch};}}
 };
 const checkout=await createBlogCheckout(db,uid,{config,stripe});
 assert.deepEqual(await createBlogCheckout(db,uid,{config,stripe}),checkout);
 assert.equal(creates,1);
 assert.equal(await processBlogEvent(db,event('checkout.session.completed',{...session,metadata:{tpx_app:'travel-pro-x'}}),stripe),null);
 await processBlogEvent(db,event('checkout.session.completed',{...session,payment_status:'unpaid'}),stripe);
 assert.equal((await readBlog(db,uid)).trial.canEdit,false);
 subscription={
  id:'sub_blog',customer:'cus_blog',metadata:session.metadata,status:'active',livemode:false,
  items:{data:[{price:{id:config.blogPrice},quantity:1,current_period_end:Math.floor(Date.now()/1000)+3600}]},
  latest_invoice:{status:'paid',livemode:false,currency:'usd',amount_paid:1997,customer:'cus_blog',subscription:'sub_blog'}
 };
 await processBlogEvent(db,event('checkout.session.async_payment_succeeded',{...session,payment_status:'paid'}),stripe);
 assert.equal((await readBlog(db,uid)).trial.paid,true);
 await cancelBlogRenewal(db,uid,{config,stripe});
 assert.equal((await readBlog(db,uid)).trial.cancelScheduled,true);
 assert.deepEqual(await db.get(path+'/entitlements/current'),base);
 subscription.status='canceled';
 await processBlogEvent(db,event('customer.subscription.deleted',subscription),stripe);
 assert.equal((await readBlog(db,uid)).trial.canEdit,false);
});

test('First Class + Arcade includes Blog Studio beyond the trial and blocks a separate checkout',async()=>{
 const {db,uid,path}=await integrationFixture();
 const profile=await db.get('users/'+uid);
 db.docs.set('users/'+uid,{...profile,createdAt:new Date(Date.now()-31*day).toISOString()});
 const grant=await db.get(path+'/entitlements/current');
 db.docs.set(path+'/entitlements/current',{...grant,plan:'first_arcade'});
 const included=await readBlog(db,uid);
 assert.equal(included.trial.included,true);
 assert.equal(included.trial.canEdit,true);
 assert.equal(included.trial.paid,false);
 await changeBlog(db,uid,{operation:'design',revision:0,data:{name:'Included Blog Studio'}});
 const stripe={
  accounts:{retrieve:async()=>({id:config.accountId})},
  prices:{retrieve:async()=>({id:config.blogPrice,active:true,livemode:false,currency:'usd',unit_amount:1997,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x-blog'}}})}
 };
 await assert.rejects(createBlogCheckout(db,uid,{config,stripe}),/blog-access-already-active/);
 db.docs.set(path+'/entitlements/current',grant);
 const downgraded=await readBlog(db,uid);
 assert.equal(downgraded.trial.included,false);
 assert.equal(downgraded.trial.canEdit,false);
 assert.equal(downgraded.design.name,'Included Blog Studio');
});

test('a Blog payment reported after an Arcade upgrade cannot start a recurring add-on',async()=>{
 const {db,workspaceId,path}=await integrationFixture();
 const grant=await db.get(path+'/entitlements/current');
 db.docs.set(path+'/entitlements/current',{...grant,plan:'first_arcade'});
 const attempt={id:'blog-just-purchased',priceId:config.blogPrice};
 db.docs.set(path+'/billing/blog',{attempt,version:1});
 const subscription={
  id:'sub_bloglate',customer:'cus_bloglate',status:'active',livemode:false,
  metadata:{tpx_app:'travel-pro-x-blog',tpx_workspace:workspaceId,tpx_attempt:attempt.id},
  items:{data:[{price:{id:attempt.priceId},quantity:1,current_period_end:Math.floor(Date.now()/1000)+3600}]},
  latest_invoice:{status:'paid',livemode:false,currency:'usd',amount_paid:1997,customer:'cus_bloglate',subscription:'sub_bloglate'}
 };
 const stripe={subscriptions:{
  retrieve:async()=>structuredClone(subscription),
  update:async(id,patch)=>{
   assert.equal(id,subscription.id);
   assert.deepEqual(patch,{cancel_at_period_end:true});
   Object.assign(subscription,patch);
  }
 }};
 await processBlogEvent(db,event('customer.subscription.created',subscription),stripe);
 const stored=await db.get(path+'/billing/blog');
 assert.equal(stored.subscriptionId,subscription.id);
 assert.equal(stored.cancelScheduled,true);
 assert.ok(Date.parse(stored.paidThrough)>Date.now());
});
