import {HttpError} from './http.js';
import {catalog} from './accounts.js';
import {offerPath,membershipLabels,defaultOffers,currentOfferId,previousArcadeStandardOfferId} from './offers.js';

export function planForPrice(config,id){return config.priceDefinitions?.[id]?.plan||Object.keys(config.prices).find(p=>config.prices[p]===id);}
export function termsFor(config,plan,priceId=config.prices?.[plan]){
 const offer=config.priceDefinitions?.[priceId];
 return {id:plan,label:membershipLabels[plan],monthlyCents:offer?.amount??catalog[plan]?.monthlyCents,trialDays:7,...(offer?{interval:offer.interval,offerId:offer.id,cohort:offer.cohort}:{})};
}
export function plansFor(config){return Object.keys(config.prices).map(plan=>termsFor(config,plan));}
// All Price versions remain recognized for continuously subscribed members.
// Only current selections are used for a new checkout, re-enrollment or upgrade.
export async function loadOfferConfig(db,base,{uid,interval}={}){
 if(interval!==undefined&&!['month','year'].includes(interval))throw new HttpError(400,'invalid-billing-interval');
 const settings=await db.runTransaction(tx=>tx.get(offerPath));if(!settings){if(interval==='year')throw new HttpError(409,'annual-offers-not-configured');return base;}
 const priceDefinitions={};for(const [plan,priceId]of Object.entries(base.prices))if(priceId)priceDefinitions[priceId]={...defaultOffers[plan+'-founding-month'],priceId};
 for(const offer of Object.values(settings.offers))if(offer.priceId)priceDefinitions[offer.priceId]=offer;
 let record;
 if(uid)record=await db.runTransaction(async tx=>{const user=await tx.get('users/'+uid);return user?tx.get('workspaces/'+user.personalWorkspaceId+'/billing/test'):null;});
 const currentInterval=interval||priceDefinitions[record?.currentPriceId||record?.attempt?.priceId]?.interval||'month';
 if(!settings.enabled){if(interval==='year')throw new HttpError(409,'annual-offers-not-configured');return {...base,priceDefinitions,currentInterval,offerRevision:settings.revision};}
 const prices={};
 for(const plan of Object.keys(catalog)){
  const cadence=currentInterval==='year'&&defaultOffers[plan+'-'+settings.cohort+'-year']?'year':'month';
  const selection=settings.selections[plan+'-'+cadence];
  const id=selection&&selection!==previousArcadeStandardOfferId?selection:currentOfferId(plan,settings.cohort,cadence);
  const offer=settings.offers[id];
  if(offer?.priceId&&offer.plan===plan&&offer.interval===cadence)prices[plan]=offer.priceId;
 }
 return {...base,prices,priceDefinitions,currentInterval,offersEnabled:true,offerRevision:settings.revision,availableIntervals:['month',...(Object.values(settings.offers).some(o=>o.priceId&&o.interval==='year')?['year']:[])]};
}

export async function publicOffers(db,interval='month'){
 const base={prices:Object.fromEntries(['launch','economy','business','first'].map(p=>[p,'legacy-'+p]))};
 const config=await loadOfferConfig(db,base,{interval});
 return {interval,availableIntervals:config.availableIntervals||['month'],plans:plansFor(config).filter(p=>(p.interval||'month')===interval).map(p=>({id:p.id,label:p.label,amount:p.monthlyCents,interval:p.interval||'month',cohort:p.cohort||'founding'}))};
}
