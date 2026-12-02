import {fixture,uid} from './billing-fixture.js';
import {catalog} from '../server/accounts.js';
import {reconcileMembership} from '../server/billing-sync.js';
export async function portalFixture(){
  const f=await fixture();Object.assign(f.config,{planChangesEnabled:true,portalEnabled:true,portalConfiguration:'bpc_membership',portalBillingConfiguration:'bpc_billing',prices:Object.fromEntries(Object.keys(catalog).map(id=>[id,'price_'+id]))});
  const prices=Object.keys(catalog).map(id=>({...structuredClone(f.subscription.items.data[0].price),id:'price_'+id,unit_amount:catalog[id].monthlyCents,product:{id:'prod_'+id,active:true,livemode:false,metadata:{tpx_app:'travel-pro-x',tpx_plan:id}}}));
  const membership={id:'bpc_membership',active:true,livemode:false,default_return_url:'https://preview.travelprox.com/dashboard/account/',metadata:{tpx_app:'travel-pro-x',tpx_purpose:'membership'},features:{invoice_history:{enabled:true},payment_method_update:{enabled:true},customer_update:{enabled:false},subscription_cancel:{enabled:true,mode:'at_period_end',proration_behavior:'none'},subscription_update:{enabled:true,default_allowed_updates:['price'],proration_behavior:'always_invoice',trial_update_behavior:'continue_trial',billing_cycle_anchor:'unchanged',schedule_at_period_end:{conditions:[{type:'decreasing_item_amount'}]},products:prices.map(p=>({product:p.product.id,prices:[p.id],adjustable_quantity:{enabled:false}}))}}};
  const billing=structuredClone(membership);billing.id='bpc_billing';billing.metadata.tpx_purpose='billing';billing.features.subscription_update.enabled=false;billing.features.subscription_cancel.enabled=false;
  const portalRequests=[];f.stripe.prices={retrieve:async id=>structuredClone(prices.find(p=>p.id===id))};
  f.stripe.billingPortal={configurations:{retrieve:async id=>structuredClone(id==='bpc_membership'?membership:billing)},sessions:{create:async params=>{portalRequests.push(params);return {id:'bps_fixture',livemode:false,customer:params.customer,url:'https://billing.stripe.com/p/session/test_fixture'};}}};
  const setPlan=plan=>{f.subscription.items.data[0].price=structuredClone(prices.find(p=>p.id==='price_'+plan));f.subscription.latest_invoice.lines={data:[{amount:catalog[plan].monthlyCents,pricing:{price_details:{price:'price_'+plan}}}]};};setPlan('economy');
  await reconcileMembership(f.db,uid,f);return {...f,prices,membership,billing,portalRequests,setPlan};
}
