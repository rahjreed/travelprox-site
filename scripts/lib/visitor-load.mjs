import https from 'node:https';
import http from 'node:http';
import {performance} from 'node:perf_hooks';

export function createReadTransport({sockets=20,timeoutMs=20000,maxRequests=950,maxBytes=1000000}={}){
  const agents={https:new https.Agent({keepAlive:true,maxSockets:sockets,maxTotalSockets:sockets}),http:new http.Agent({keepAlive:true,maxSockets:sockets,maxTotalSockets:sockets})};
  let requests=0,inFlight=0,peakInFlight=0;
  const rows=[];
  async function get(url,{headers={},label=''}={}){
    if(++requests>maxRequests)throw Error('visitor-request-cap');
    const started=performance.now();let socketAt=null;
    return new Promise(resolve=>{
      let done=false,timer;
      const finish=row=>{if(done)return;done=true;clearTimeout(timer);if(socketAt!==null)inFlight--;const result={label,...row,durationMs:Math.round(performance.now()-started),queueMs:Math.round((socketAt??performance.now())-started)};rows.push(result);resolve(result);};
      const parsed=new URL(url),client=parsed.protocol==='https:'?https:http;
      const req=client.get(parsed,{headers,agent:agents[parsed.protocol.slice(0,-1)]},res=>{
        const chunks=[];let bytes=0;
        res.on('data',chunk=>{bytes+=chunk.length;if(bytes>maxBytes)req.destroy(Object.assign(Error('body-cap'),{code:'BODY_CAP'}));else chunks.push(chunk);});
        res.on('end',()=>finish({status:res.statusCode,bytes,contentType:res.headers['content-type']||'',mitigated:res.headers['x-vercel-mitigated']==='challenge',body:Buffer.concat(chunks).toString('utf8'),requestId:res.headers['x-vercel-id']||null}));
        res.on('error',error=>finish({status:0,error:error.code||'RESPONSE_ERROR'}));
      });
      req.on('socket',()=>{socketAt=performance.now();inFlight++;peakInFlight=Math.max(peakInFlight,inFlight);});
      req.on('error',error=>finish({status:0,error:error.code||'REQUEST_ERROR'}));
      timer=setTimeout(()=>req.destroy(Object.assign(Error('deadline'),{code:'REQUEST_DEADLINE'})),timeoutMs);
    });
  }
  return {get,rows,stats:()=>({requests,peakInFlight,socketLimit:sockets}),close:()=>{for(const agent of Object.values(agents))agent.destroy();}};
}

export async function runVisitors({users=100,durationMs=120000,rampMs=0,roundSpreadMs=0,rounds=[0,40000,80000,120000],visit,request,now=()=>performance.now(),sleep=ms=>new Promise(r=>setTimeout(r,Math.max(0,ms)))}={}){
  const started=now(),lifecycle=[],failures=[];let active=0,peakActive=0,allActiveAt=null,firstExitAt=null,stop=false;
  let releaseArrivals;const arrivalsReady=new Promise(resolve=>{releaseArrivals=resolve;});
  const jobs=Array.from({length:users},(_,user)=>(async()=>{
    await sleep(started+rampMs*user/users-now());
    if(stop){failures.push({user,error:'visitor-run-stopped-before-arrival'});return;}
    active++;peakActive=Math.max(peakActive,active);if(active===users){allActiveAt=now();releaseArrivals(allActiveAt);}
    const entry={user,startedMs:now()-started,rounds:0};lifecycle.push(entry);
    try{
      await visit(user);
      // Hold/rounds start after the last actual arrival, not its planned time.
      const holdStart=await arrivalsReady;if(stop||holdStart===null)throw Error('visitor-run-stopped');
      for(let round=0;round<rounds.length;round++){
        if(stop)throw Error('visitor-run-stopped');
        await sleep(holdStart+rounds[round]+roundSpreadMs*user/users-now());
        if(stop)throw Error('visitor-run-stopped');
        await request(user,round);entry.rounds++;
      }
      await sleep(holdStart+durationMs-now());entry.complete=true;
    }catch(error){stop=true;releaseArrivals(null);entry.error=error.message;failures.push({user,error:error.message});}
    finally{entry.finishedMs=now()-started;firstExitAt??=now();active--;}
  })());
  await Promise.allSettled(jobs);
  return {users,peakActive,allActiveDurationMs:allActiveAt===null?0:Math.max(0,firstExitAt-allActiveAt),durationMs:now()-started,lifecycle,failures};
}
