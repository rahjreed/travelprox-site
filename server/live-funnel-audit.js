// Fixed disposable fixture operations only. Provider attachment remains operator-controlled.
import {HttpError} from './http.js';
import {funnelAction,readFunnels} from './funnels.js';
export const liveFunnelOperations=['seed-core','seed-destinations','seed-reserve','fill-limit','swap-in','swap-back','root-off','root-on','economy','business','china-off','china-on'];
const destinations={primary:['Root','travel-education'],greece:['Greece','mediterranean-escape'],africa:['Africa','african-horizons'],china:['China','china-discovery'],reserve:['Reserve','luxury-escape'],replacement:['Replacement','personal-brand']};
export async function liveFunnelOperation({db,uid,manifest,fixtureContext,manifestPath,hostname},operation){
 const path='workspaces/'+manifest.workspaceId;
 async function authorize(){return db.runTransaction(async tx=>{await fixtureContext(tx);const workspace=await tx.get(path),grant=await tx.get(path+'/entitlements/current');if(workspace?.ownerUid!==uid||workspace.auditFixture!==hostname||grant?.source!=='complimentary'||grant.lifetime!==false)throw new HttpError(409,'live-audit-fixture-collision');});}
 async function mutate(operation,args={}){await authorize();return funnelAction(db,uid,{action:'funnel',operation,...args});}
 async function item(slug){const library=await readFunnels(db,uid),value=library.items.find(i=>slug==='primary'?i.root:i.slug===slug);if(!value)throw new HttpError(409,'live-audit-seed-required');return value;}
 async function publish(slug,on){const current=await item(slug);if(on===current.active&&current.status===(on?'published':'draft'))return {unchanged:true};return mutate(on?'publish':'unpublish',{id:current.id,revision:current.revision,operationId:'live-'+operation+'-'+current.revision});}
 if(operation.startsWith('seed-')){
  await mutate('migrate');const names=operation==='seed-core'?['primary','greece']:operation==='seed-destinations'?['africa','china']:['reserve','replacement'];
  for(const slug of names){
   const [title,template]=destinations[slug];let library=await readFunnels(db,uid),selected=library.items.find(i=>slug==='primary'?i.root:i.slug===slug);
   if(!selected){const created=await mutate('create',{name:title+' live audit',slug,sourceId:'primary',operationId:'live-create-'+slug});selected={id:created.id};}
   const state=await readFunnels(db,uid,selected.id),published=!['reserve','replacement'].includes(slug),brand=title+' Independent Live Audit';
   if(state.draft.website?.brandName===brand&&state.draft.quiz?.title===title+' live quiz'&&(!published||state.items.find(i=>i.id===selected.id).active))continue;
   const original=state.draft.quiz||(await readFunnels(db,uid,'primary')).draft.quiz;if(!original)throw new HttpError(409,'live-audit-quiz-required');
   const quiz={...structuredClone(original),brand,title:title+' live quiz',cta:title+' follow-up invitation.',results:original.results.map((r,i)=>({...r,title:title+' result '+(i+1),description:'Independent '+title+' recommendation.',buttonText:'Visit '+title+' information',buttonUrl:'https://travelprox.com/?destination='+slug}))};
   const saved=await mutate('save',{id:selected.id,revision:state.selected.revision,data:{website:{...state.draft.website,template,brandName:brand,tagline:title+' independent destination',whiteLabel:true},quiz}});
   if(published)await mutate('publish',{id:selected.id,revision:saved.revision,operationId:'live-seed-'+slug+'-'+saved.revision});
  }
  await db.runTransaction(async tx=>{const m=await fixtureContext(tx);tx.set(manifestPath,{...m,[operation]:true});});return {seeded:operation,...await readFunnels(db,uid)};
 }
 if(['economy','business'].includes(operation)){
  await db.runTransaction(async tx=>{
   const m=await fixtureContext(tx),rows=[];
   for(const [owner,workspaceId]of [[uid,m.workspaceId],[m.otherUid,m.otherWorkspaceId]]){
    const fixturePath='workspaces/'+workspaceId,workspace=await tx.get(fixturePath),grant=await tx.get(fixturePath+'/entitlements/current');
    if(!owner||!workspaceId||workspace?.ownerUid!==owner||workspace.auditFixture!==hostname||grant?.source!=='complimentary'||grant.lifetime!==false||grant.status!=='active')throw new HttpError(409,'live-audit-fixture-collision');
    rows.push({fixturePath,grant,primary:owner===uid});
   }
   const validUntil=new Date(Date.now()+7200000).toISOString();
   for(const row of rows)tx.set(row.fixturePath+'/entitlements/current',{...row.grant,...(row.primary?{plan:operation}:{}),validUntil});
  });
  return {fixturePlan:operation,...await readFunnels(db,uid)};
 }
 if(operation==='fill-limit'){
  await publish('reserve',true);const replacement=await item('replacement');let denied=false;
  try{await mutate('publish',{id:replacement.id,revision:replacement.revision,operationId:'live-denied-'+replacement.revision});}catch(error){if(error.message!=='funnel-publishing-limit')throw error;denied=true;}
  if(!denied)throw new HttpError(409,'live-audit-quota-not-enforced');return {quotaRejectionVerified:true,...await readFunnels(db,uid)};
 }
 if(['swap-in','swap-back'].includes(operation)){
  const incoming=await item(operation==='swap-in'?'replacement':'greece'),outgoing=await item(operation==='swap-in'?'greece':'replacement');
  if(incoming.active&&outgoing.status==='draft')return {alreadySwapped:true,...await readFunnels(db,uid)};
  const args={id:incoming.id,outgoingId:outgoing.id,revision:incoming.revision,outgoingRevision:outgoing.revision,operationId:'live-'+operation+'-'+incoming.revision+'-'+outgoing.revision};const first=await mutate('swap',args),retry=await mutate('swap',args);
  if(first.id!==retry.id||first.swappedOut!==retry.swappedOut||first.published!==retry.published||first.url!==retry.url)throw new HttpError(409,'live-audit-retry-mismatch');return {swapVerified:true,retryVerified:true,...await readFunnels(db,uid)};
 }
 if(['root-off','root-on','china-off','china-on'].includes(operation)){await publish(operation.startsWith('root')?'primary':'china',operation.endsWith('-on'));return readFunnels(db,uid);}
 throw new HttpError(400,'invalid-operation');
}
