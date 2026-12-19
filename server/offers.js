import {HttpError} from './http.js';
import {requireSuperAdmin,audit} from './admin.js';

export const offerPath='platformSettings/membershipOffers';
export const membershipLabels={launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'};
export const previousArcadeStandardOfferId='first_arcade-standard-month';
export function currentOfferId(plan,cohort,interval){
 const id=plan+'-'+cohort+'-'+interval;
 return id===previousArcadeStandardOfferId?id+'-199':id;
}
const amounts={month:{launch:[700,700],economy:[1900,3900],business:[3900,5900],first:[5900,9900],first_arcade:[9900,19900]},year:{business:[39000,59000],first:[59000,99000],first_arcade:[99000,139000]}};
export const defaultOffers=Object.fromEntries(Object.entries(amounts).flatMap(([interval,plans])=>Object.entries(plans).flatMap(([plan,prices])=>['founding','standard'].map((cohort,index)=>{const id=currentOfferId(plan,cohort,interval);return [id,{id,plan,label:membershipLabels[plan],cohort,interval,amount:prices[index],priceId:null}];}))));
export function validateOfferPrice(price,offer){
 if(!price||price.livemode!==false||!price.active||price.currency!=='usd'||price.unit_amount!==offer.amount||price.type!=='recurring'||price.billing_scheme!=='per_unit'||price.recurring?.interval!==offer.interval||price.recurring.interval_count!==1||price.recurring.usage_type!=='licensed'||price.transform_quantity||price.custom_unit_amount||!price.product||typeof price.product!=='object'||price.product.livemode!==false||price.product.active!==true||price.product.metadata?.tpx_app!=='travel-pro-x'||price.product.metadata?.tpx_plan!==offer.plan)throw new HttpError(409,'offer-price-mismatch');
}
export function withCurrentArcadeOffer(settings){
 const id=currentOfferId('first_arcade','standard','month');
 const offers={[id]:defaultOffers[id],...settings.offers};
 if(!offers[previousArcadeStandardOfferId]?.priceId)delete offers[previousArcadeStandardOfferId];
 return {...settings,offers};
}
export async function offerSettings(db,uid){return db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);return withCurrentArcadeOffer(await tx.get(offerPath)||{revision:0,enabled:false,cohort:'founding',offers:defaultOffers,selections:{}});});}
export async function configureOffers(db,uid,input,{config,stripe}={}){
 const reason=typeof input.reason==='string'?input.reason.trim():'';
 if(reason.length<5||reason.length>300||!Number.isSafeInteger(input.revision)||!['bind','select','create-price'].includes(input.operation))throw new HttpError(400,'invalid-offer-change');
 const before=await offerSettings(db,uid);
 if(before.revision!==input.revision)throw new HttpError(409,'offer-conflict');
 let offer;
 if(input.operation==='select'){
  if(typeof input.enabled!=='boolean'||!['founding','standard'].includes(input.cohort)||!input.selections||Object.keys(input.selections).some(key=>!Object.values(defaultOffers).some(o=>o.plan+'-'+o.interval===key)))throw new HttpError(400,'invalid-offer-selection');
  for(const [key,id]of Object.entries(input.selections)){const o=before.offers[id];if(id===previousArcadeStandardOfferId||!o?.priceId||key!==o.plan+'-'+o.interval)throw new HttpError(400,'offer-not-bound');}
 }else{
  const o=input.offer;
  if(!o||Object.keys(o).some(k=>!['id','plan','label','cohort','interval','amount','priceId'].includes(k))||!/^[a-z][a-z0-9_-]{2,80}$/.test(o.id||'')||!Object.hasOwn(membershipLabels,o.plan)||!['founding','standard','promotion'].includes(o.cohort)||!['month','year'].includes(o.interval)||o.interval==='year'&&!amounts.year[o.plan]||!Number.isSafeInteger(o.amount)||o.amount<50||o.amount>200000||typeof o.label!=='string'||!o.label.trim()||o.label.length>100)throw new HttpError(400,'invalid-offer');
  if(before.offers[o.id]?.priceId&&(before.offers[o.id].priceId!==o.priceId||['plan','interval','amount','cohort'].some(k=>before.offers[o.id][k]!==o[k])))throw new HttpError(409,'offer-terms-immutable');
  if(!config?.configured||!stripe)throw new HttpError(503,'test-billing-not-configured');
  if((await stripe.accounts.retrieve()).id!==config.accountId)throw new HttpError(503,'billing-account-mismatch');
  offer={...o};
  if(input.operation==='create-price'&&!o.priceId){
   const key='tpx-dx3-offer-'+o.id+'-'+before.revision;
   const product=await stripe.products.create({name:membershipLabels[o.plan],metadata:{tpx_app:'travel-pro-x',tpx_plan:o.plan}},{idempotencyKey:key+'-product'});
   if(product.livemode!==false)throw new HttpError(503,'billing-mode-mismatch');
   const price=await stripe.prices.create({product:product.id,currency:'usd',unit_amount:o.amount,recurring:{interval:o.interval},metadata:{tpx_offer:o.id}},{idempotencyKey:key+'-price'});
   if(price.livemode!==false)throw new HttpError(503,'billing-mode-mismatch');offer.priceId=price.id;
  }
  if(!/^price_[A-Za-z0-9]+$/.test(offer.priceId||''))throw new HttpError(400,'invalid-price');
  validateOfferPrice(await stripe.prices.retrieve(offer.priceId,{expand:['product']}),offer);
 }
 return db.runTransaction(async tx=>{await requireSuperAdmin(tx,uid);const current=withCurrentArcadeOffer(await tx.get(offerPath)||before);if(current.revision!==input.revision)throw new HttpError(409,'offer-conflict');
  const next={...current,revision:current.revision+1,updatedAt:new Date().toISOString()};
  if(offer){if(Object.values(current.offers).some(x=>x.priceId===offer.priceId&&x.id!==offer.id))throw new HttpError(409,'price-already-bound');next.offers={...current.offers,[offer.id]:offer};}
  else{next.cohort=input.cohort;next.enabled=input.enabled;next.selections=input.selections;}
  tx.set(offerPath,next);audit(tx,uid,'membership-offers-'+input.operation,'membershipOffers',{reason,revision:next.revision,offerId:offer?.id||null});return next;
 });
}
