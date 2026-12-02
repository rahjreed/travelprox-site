import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {provisionIndividual} from '../server/accounts.js';
export const uid='sync-alice',secret='whsec_localFixtureNotARealSecret',sdk=new Stripe('sk_test_localFixtureNotARealKey');
class MemoryStore{
  docs=new Map();queue=Promise.resolve();
  async runTransaction(fn){const previous=this.queue;let release;this.queue=new Promise(resolve=>{release=resolve;});await previous;const docs=structuredClone(this.docs);let writing=false;try{const result=await fn({get:async path=>{assert.equal(writing,false);return structuredClone(docs.get(path)||null);},set:(path,value)=>{writing=true;docs.set(path,structuredClone(value));}});this.docs=docs;return result;}finally{release();}}
}
export async function fixture(){
  const db=new MemoryStore(),workspace=(await provisionIndividual(db,{uid,email:'sync@example.invalid',name:'Sync fixture'})).workspaceId,path='workspaces/'+workspace;
  const config={configured:true,syncEnabled:true,accountId:'acct_fixture',prices:{economy:'price_economy'},webhookSecret:secret};
  const metadata={tpx_app:'travel-pro-x',tpx_workspace:workspace,tpx_plan:'economy',tpx_attempt:'attempt-fixture'};
  const record={attempt:{id:'attempt-fixture',plan:'economy',priceId:'price_economy'},customerId:'cus_fixture',sessionId:'cs_test_fixture',status:'complete',trialUsed:true};db.docs.set(path+'/billing/test',record);
  const session={id:'cs_test_fixture',customer:'cus_fixture',subscription:'sub_fixture',status:'complete',livemode:false,mode:'subscription',client_reference_id:uid,payment_status:'no_payment_required',metadata};
  const now=Math.floor(Date.now()/1000),subscription={id:'sub_fixture',customer:'cus_fixture',livemode:false,status:'trialing',metadata,trial_start:now-60,trial_end:now-60+7*86400,items:{data:[{quantity:1,current_period_end:now+7*86400-60,price:{id:'price_economy',livemode:false,active:true,currency:'usd',unit_amount:1900,type:'recurring',billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'},product:{active:true,livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_plan:'economy'}}}}]},latest_invoice:{lines:{data:[{amount:1900,pricing:{price_details:{price:'price_economy'}}}]},livemode:false,currency:'usd',status:'paid',customer:'cus_fixture',parent:{subscription_details:{subscription:'sub_fixture'}}}};
  let retrieves=0;const stripe={webhooks:sdk.webhooks,accounts:{retrieve:async()=>({id:config.accountId})},customers:{retrieve:async()=>({id:'cus_fixture',livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_workspace:workspace}})},checkout:{sessions:{retrieve:async()=>structuredClone(session),list:async()=>({data:[structuredClone(session)],has_more:false})}},subscriptions:{retrieve:async()=>{retrieves++;return structuredClone(subscription);}}};
  const makeEvent=(id,type='customer.subscription.updated')=>({id,type,livemode:false,created:now,data:{object:{id:'sub_fixture',metadata}}});
  return {db,workspace,path,config,stripe,session,subscription,makeEvent,retrieves:()=>retrieves};
}
