import {createHash,timingSafeEqual} from 'node:crypto';
import {HttpError,body} from './http.js';
import {readPublication,recordMarketing} from './public-marketing.js';
import {publicClientNetwork} from './public-rate-limit.js';

export const workloadRoot='_rc3PublicWrite/provider-v1';
export const workloadPrefix=workloadRoot+'/scopes/data/';
export const workloadCap=160;
const owners=['rc3-owner-a','rc3-owner-b'];
export const workloadIds=['rc3-public-a','rc3-public-b'];
const hash=value=>createHash('sha256').update(value).digest();
const check=(ok,status,code)=>{if(!ok)throw new HttpError(status,code);};

export function authorizePublicWorkload(req,env=process.env,now=Date.now()){
  const expires=Date.parse(env.TPX_RC3_WORKLOAD_EXPIRES_AT||'');
  check(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='preview/multi-tenant-foundation'&&Number.isFinite(expires)&&expires>now,404,'not-found');
  const secret=env.TPX_RC3_WORKLOAD_SECRET;
  check(typeof secret==='string'&&secret.length>=32&&timingSafeEqual(hash(req.headers?.authorization||''),hash('Bearer '+secret)),401,'workload-credential-required');
}

// All shared marketing reads AND writes are mapped below this fixed namespace.
// No user-supplied Firestore path, real identity, entitlement or publication enters it.
export function workloadStore(db){
  const mapped=path=>{
    check(typeof path==='string'&&/^(users\/rc3-owner-[ab]|published\/rc3-public-[ab]|workspaces\/rc3-workspace-[ab](?:\/[a-zA-Z0-9_-]+)*)$/.test(path),400,'workload-path-rejected');
    return workloadPrefix+path;
  };
  return {runTransaction:fn=>db.runTransaction(tx=>fn({
    get:path=>tx.get(mapped(path)),
    set:(path,value,create)=>tx.set(mapped(path),value,create)
  }))};
}

function seed(tx){
  const quiz={id:'rc3-quiz',type:'travel',brand:'RC3 disposable',title:'RC3 workload',intro:'Synthetic workload only',cta:'Done',questions:[{text:'Test choice',options:[{text:'A',result:0},{text:'B',result:0}]}],results:[{title:'Synthetic result',description:'No contact will be made.'}]};
  for(let i=0;i<2;i++){
    const uid=owners[i],workspaceId='rc3-workspace-'+('ab'[i]),path='workspaces/'+workspaceId;
    const docs={
      ['users/'+uid]:{uid,email:uid+'@example.invalid',personalWorkspaceId:workspaceId},
      [path]:{type:'individual',ownerUid:uid,status:'active'},
      [path+'/members/'+uid]:{uid,role:'owner',active:true},
      [path+'/entitlements/current']:{status:'active',source:'complimentary',plan:'economy',lifetime:true,validUntil:null},
      [path+'/state/quizzes']:{data:[quiz]},
      ['published/'+workloadIds[i]]:{ownerUid:uid,workspaceId,type:'quiz',data:quiz}
    };
    for(const [key,value] of Object.entries(docs))tx.set(workloadPrefix+key,value,true);
  }
}

export async function publicWorkload(db,req,limitAttempts,now=Date.now()){
  if(req.method==='GET'){
    const state=await db.get(workloadRoot);
    check(state,409,'workload-not-initialized');
    if(req.query?.publicationId!==undefined){
      check(!state.closed,409,'workload-closed');
      check(workloadIds.includes(req.query.publicationId),400,'invalid-workload-publication');
      return readPublication(workloadStore(db),req.query.publicationId);
    }
    const tenants=[];
    for(let i=0;i<2;i++){
      const path=workloadPrefix+'workspaces/rc3-workspace-'+('ab'[i]);
      const [analytics,events,leads,submitBudget,viewBudget]=await Promise.all([
        db.get(path+'/state/analytics'),db.list(path+'/marketingEvents',{limit:workloadCap+1}),
        db.list(path+'/members/'+owners[i]+'/leads',{limit:workloadCap+1}),
        db.get(path+'/publicWriteLimits/'+workloadIds[i]+'_submit'),db.get(path+'/publicWriteLimits/'+workloadIds[i]+'_view')
      ]);
      tenants.push({id:workloadIds[i],analytics:analytics?.data||null,events:events.map(row=>row.id),leads:leads.map(({id,data})=>({id,ownerUid:data.ownerUid,contactConsent:data.contactConsent,marketingConsent:data.marketingConsent})),budgets:{submit:submitBudget?{window:submitBudget.window,total:submitBudget.total}:null,view:viewBudget?{window:viewBudget.window,total:viewBudget.total}:null}});
    }
    return {state,tenants};
  }
  const input=body(req,['action','id','eventId','source','answers','name','email','contactConsent','marketingConsent'],2000);
  if(['initialize','close'].includes(input.action)){
    check(Object.keys(input).length===1,400,'invalid-workload-control');
    return db.runTransaction(async tx=>{
      const previous=await tx.get(workloadRoot);
      if(input.action==='initialize'){
        check(!previous,409,'workload-already-initialized');
        seed(tx);
        const state={createdAt:now,closed:false,requests:0,cap:workloadCap};
        tx.set(workloadRoot,state,true);return state;
      }
      check(previous,409,'workload-not-initialized');
      const state={...previous,closed:true,closedAt:previous.closedAt||now};tx.set(workloadRoot,state);return state;
    });
  }
  check(['view','submit'].includes(input.action)&&workloadIds.includes(input.id)&&/^rc3-(view|submit|control)-\d{1,2}$/.test(input.eventId||'')&&['RC3 workload','RC3 conflict'].includes(input.source),400,'invalid-workload-event');
  if(input.action==='submit')check(input.name==='RC3 synthetic lead'&&input.email==='rc3@example.invalid'&&JSON.stringify(input.answers)==='[0]'&&input.contactConsent===true&&input.marketingConsent===false,400,'invalid-workload-contact');
  else check(Object.keys(input).every(k=>['action','id','eventId','source'].includes(k)),400,'invalid-workload-view');
  // A separate durable reservation bounds even rejected writes and retries.
  // It adds fixture overhead, so these timings are not a production capacity SLA.
  await db.runTransaction(async tx=>{
    const state=await tx.get(workloadRoot);
    check(state&&!state.closed,409,'workload-closed');
    check(state.requests<workloadCap,409,'workload-cap-reached');
    tx.set(workloadRoot,{...state,requests:state.requests+1});
  });
  const budget={network:publicClientNetwork(req),now};
  limitAttempts(input.action,budget.network,now);
  return recordMarketing(workloadStore(db),input,null,budget);
}
