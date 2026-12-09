import {createHash,randomBytes} from 'node:crypto';
import {isIP} from 'node:net';
import {HttpError} from './http.js';

const minute=60000;
export const publicWriteLimits=Object.freeze({
  view:Object.freeze({client:120,publication:1200,attempts:240}),
  submit:Object.freeze({client:30,publication:300,attempts:60})
});

export function publicClientNetwork(req){
  // Vercel supplies this header at ingress. Do not accept Forwarded or
  // arbitrary client-selected identities such as email or event ID.
  const ip=req.headers?.['x-vercel-forwarded-for'];
  if(typeof ip!=='string'||ip.length>45||ip.includes('%'))return null;
  const version=isIP(ip);
  if(version===4)return ip;
  if(version!==6)return null;
  const canonical=new URL('http://['+ip+']/').hostname.slice(1,-1);
  const mapped=/^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
  if(mapped){
    const high=parseInt(mapped[1],16),low=parseInt(mapped[2],16);
    return [high>>8,high&255,low>>8,low&255].join('.');
  }
  const [left,right]=canonical.split('::'),prefix=left?left.split(':'):[],suffix=right?right.split(':'):[];
  if(right!==undefined)prefix.push(...Array(8-prefix.length-suffix.length).fill('0'),...suffix);
  return prefix.slice(0,4).join(':')+'::/64';
}

function exceeded(resetAt,now){
  const error=new HttpError(429,'public-write-rate-limited');
  error.retryAfter=Math.max(1,Math.ceil((resetAt-now)/1000));
  return error;
}

export function createPublicAttemptLimiter(){
  let window=-1;
  const clients=new Map();
  return (action,network,now)=>{
    if(!network)return;
    const currentWindow=Math.floor(now/minute);
    if(currentWindow!==window){clients.clear();window=currentWindow;}
    const key=action+'/'+network,count=clients.get(key)||0;
    if(count>=publicWriteLimits[action].attempts)throw exceeded((window+1)*minute,now);
    // Keep the process-local optimization bounded. Shared limits still apply.
    if(count||clients.size<4096)clients.set(key,count+1);
  };
}

export async function publicWriteBudget(tx,path,publicationId,action,{network,now}){
  const key=path+'/publicWriteLimits/'+publicationId+'_'+action;
  const current=await tx.get(key);
  // Requests can reach Firestore out of arrival order across a minute boundary.
  const window=Math.max(Math.floor(now/minute),current?.window??0);
  const state=current?.window===window?current:{window,salt:randomBytes(16).toString('hex'),total:0,clients:{}};
  const clientKey=createHash('sha256').update(state.salt+'/'+(network||'unknown')).digest('hex').slice(0,32);
  const count=state.clients[clientKey]||0,limit=publicWriteLimits[action];
  if(state.total>=limit.publication||count>=limit.client)throw exceeded((window+1)*minute,now);
  state.total++;
  state.clients[clientKey]=count+1;
  return ()=>tx.set(key,state);
}
