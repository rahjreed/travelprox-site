// Protocol-level public visitors, not browser rendering or authenticated creators.
throw new Error('Hosted load testing is suspended. Use npm run test:capacity:local.');
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createReadTransport,runVisitors} from './lib/visitor-load.mjs';
const [origin,output]=process.argv.slice(2),url=new URL(origin),secret=process.env.TPX_RC4_VISITORS_SECRET;
assert.equal(url.protocol,'https:');assert.equal(url.origin,origin);
assert.ok(url.hostname==='preview.travelprox.com'||/^travelprox-[a-z0-9]+-roger-reeds-projects\.vercel\.app$/.test(url.hostname));
assert.ok(secret?.length>=32&&output);
const transport=createReadTransport(),headers={authorization:'Bearer '+secret};
const evidence={origin,startedAt:new Date().toISOString(),model:{users:100,holdMs:120000,rampMs:50000,roundSpreadMs:25000,socketLimit:20,maxRequests:950,rounds:[0,40000,80000,120000],httpRetries:0},responses:[]};
const fixture='/api/public?workload=rc4';
const requireOk=row=>{if(row.status!==200)throw Error('visitor-http-'+row.status+' '+row.label+' '+(row.error||''));};
const json=row=>{requireOk(row);return JSON.parse(row.body);};
try{
  evidence.before=json(await transport.get(origin+fixture+'&mode=snapshot',{headers,label:'before'}));
  evidence.visitors=await runVisitors({
    rampMs:50000,roundSpreadMs:25000,
    visit:async user=>{
      for(const path of ['/q/','/corporate.css','/member/universal-quiz.css?v=2','/member/public-quiz.js','/member/universal-quiz.js']){
        const row=await transport.get(origin+path,{label:'user-'+user+' '+path});requireOk(row);assert.ok(row.body.length>0);
        assert.ok(row.contentType.includes(path.includes('.css')?'text/css':path.endsWith('.js')?'javascript':'text/html'));
        if(path==='/q/')assert.ok(row.body.includes('/member/public-quiz.js'));
      }
    },
    request:async(user,round)=>{
      const row=await transport.get(origin+fixture+'&user='+user+'&round='+round,{headers,label:'read-'+user+'-'+round}),data=json(row);
      assert.equal(data.type,'quiz');assert.equal(data.data.title,'RC3 workload');assert.equal(data.data.questions.length,1);
      assert.equal(data.probe.user,user);assert.equal(data.probe.round,round);row.probe=data.probe;
    }
  });
  const afterRow=await transport.get(origin+fixture+'&mode=snapshot',{headers,label:'after'});
  evidence.preservationReadback={status:afterRow.status,mitigated:afterRow.mitigated,error:afterRow.error||null};
  if(afterRow.status===200)evidence.after=json(afterRow);
  if(evidence.visitors.failures.length)throw Error('visitor-failures:'+evidence.visitors.failures.length+'; first:'+evidence.visitors.failures[0].error);
  requireOk(afterRow);
  assert.deepEqual(evidence.after,evidence.before);
  assert.equal(evidence.visitors.peakActive,100);
  assert.ok(evidence.visitors.allActiveDurationMs>=119900);assert.ok(evidence.visitors.lifecycle.every(v=>v.complete&&v.rounds===4));
  const latencies=transport.rows.filter(r=>r.label.startsWith('read-')).map(r=>r.durationMs).sort((a,b)=>a-b);
  evidence.p95ReadMs=latencies[Math.ceil(latencies.length*.95)-1];
  assert.equal(latencies.length,400);assert.ok(evidence.p95ReadMs<=5000,'candidate-p95-over-5-seconds');
  evidence.passed=true;
}catch(error){evidence.failure=error.message;process.exitCode=1;}
finally{
  evidence.transport=transport.stats();
  evidence.responses=transport.rows.map(({body,...row})=>row);
  evidence.finishedAt=new Date().toISOString();transport.close();
  await writeFile(output,JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({output,passed:evidence.passed||false,failure:evidence.failure,transport:evidence.transport,peakActive:evidence.visitors?.peakActive,holdMs:evidence.visitors?.allActiveDurationMs,p95:evidence.p95ReadMs}));
}
