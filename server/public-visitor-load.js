import {createHash,timingSafeEqual} from 'node:crypto';
import {HttpError} from './http.js';
import {readPublication} from './public-marketing.js';
import {workloadRoot,workloadIds,workloadStore,publicWorkload} from './public-workload.js';
const check=(ok,status,code)=>{if(!ok)throw new HttpError(status,code);};
const hash=value=>createHash('sha256').update(value).digest();

export function authorizeVisitorLoad(req,env=process.env,now=Date.now()){
  const expires=Date.parse(env.TPX_RC4_VISITORS_EXPIRES_AT||'');
  check(env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF==='preview/multi-tenant-foundation'&&expires>now,404,'not-found');
  const secret=env.TPX_RC4_VISITORS_SECRET;
  check(typeof secret==='string'&&secret.length>=32&&timingSafeEqual(hash(req.headers?.authorization||''),hash('Bearer '+secret)),401,'visitor-credential-required');
  check(req.method==='GET',405,'method-not-allowed');
}

export async function visitorLoad(db,req){
  const state=await db.get(workloadRoot);
  check(state?.closed===true&&state.requests===135,409,'visitor-baseline-mismatch');
  // No seed, reset, reservation, analytics, event, lead or entitlement writes.
  // Shared helpers receive a read-only transaction interface even if changed later.
  const readOnly={get:(...args)=>db.get(...args),list:(...args)=>db.list(...args),runTransaction:fn=>db.runTransaction(tx=>fn({get:(...args)=>tx.get(...args),list:(...args)=>tx.list(...args)}))};
  if(req.query.mode==='snapshot'){
    check(Object.keys(req.query).every(k=>['workload','mode'].includes(k)),400,'invalid-visitor-query');
    return publicWorkload(readOnly,{method:'GET'},null);
  }
  const {user,round}=req.query;
  check(Object.keys(req.query).every(k=>['workload','user','round'].includes(k))&&/^(?:[0-9]|[1-9][0-9])$/.test(user||'')&&/^[0-3]$/.test(round||''),400,'invalid-visitor-query');
  const startedAt=Date.now(),result=await readPublication(workloadStore(readOnly),workloadIds[0]);
  return {...result,probe:{user:Number(user),round:Number(round),startedAt,finishedAt:Date.now()}};
}
