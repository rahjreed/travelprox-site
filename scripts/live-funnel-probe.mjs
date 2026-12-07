// Explicitly approved disposable host only. No admin credentials or provider mutations.
// Run with --submit only during baseline to create synthetic, consented test leads.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const host='https://tpx-funnel-audit.travelprox.com',platform='https://preview.travelprox.com';
const phase=process.argv[2]||'baseline',foreign=process.argv.find(a=>a.startsWith('--foreign='))?.slice(10);
const file='artifacts/live-multi-funnel.json';await mkdir('artifacts',{recursive:true});
let report;try{report=JSON.parse(await readFile(file,'utf8'));}catch{report={host,runId:randomUUID(),phases:[],publications:{}};}
const phaseResult={phase,at:new Date().toISOString(),requests:[],checks:0};report.phases.push(phaseResult);
async function request(path,status=200,{base=host,...options}={}){
 const start=performance.now(),response=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(30000),...options}),ttfb=performance.now()-start,text=await response.text();
 const record={path,base,status:response.status,ttfbMs:Math.round(ttfb),totalMs:Math.round(performance.now()-start),routeMs:Number(response.headers.get('server-timing')?.match(/tpx-route;dur=([\d.]+)/)?.[1])||null,cache:response.headers.get('cache-control'),vary:response.headers.get('vary'),vercelCache:response.headers.get('x-vercel-cache')};phaseResult.requests.push(record);
 assert.equal(response.status,status,phase+' '+path+' '+text.slice(0,100));phaseResult.checks++;
 if(base===host&&phase!=='cleaned'){assert.match(record.cache||'',/no-store/);phaseResult.checks++;}
 return {text,json:()=>JSON.parse(text),headers:response.headers};
}
async function state(paths){for(const[path,status]of Object.entries(paths)){await request(path,status);await request((path==='/'?'':path)+'/quiz',status);}}
try{
 if(phase==='baseline'||phase==='restored'){
  for(const slug of ['','greece','africa','china']){
   const title=slug?slug[0].toUpperCase()+slug.slice(1):'Root',path=slug?'/'+slug:'/';await request(path);await request((slug?'/'+slug:'')+'/quiz');
   const site=(await request('/api/public?slug='+slug)).json(),quiz=(await request('/api/public?slug='+slug+'&funnelQuiz=true')).json();
   assert.equal(site.data.brandName,title+' Independent Live Audit');assert.equal(quiz.data.title,title+' live quiz');assert.equal(quiz.data.results,undefined);phaseResult.checks+=3;
   if(report.publications[slug||'root']){assert.equal(report.publications[slug||'root'].site,site.publicationId);assert.equal(report.publications[slug||'root'].quiz,quiz.publicationId);phaseResult.checks+=2;}
   report.publications[slug||'root']={site:site.publicationId,quiz:quiz.publicationId,funnelId:site.funnelId};
   await request('/api/public?id='+site.publicationId,200,{base:platform});await request('/api/public?id='+quiz.publicationId,200,{base:platform});
   if(phase==='baseline'&&process.argv.includes('--submit')){
    const payload={action:'submit',id:quiz.publicationId,publicationRevision:quiz.publicationRevision,eventId:'live-'+(slug||'root')+'-'+report.runId,source:title+' live campaign',answers:quiz.data.questions.map(()=>0),name:title+' disposable visitor',email:(slug||'root')+'-live@example.invalid',contactConsent:true,marketingConsent:false};
    const options={method:'POST',headers:{'Content-Type':'application/json',Origin:host},body:JSON.stringify(payload)};
    const first=(await request('/api/public',200,options)).json(),retry=(await request('/api/public',200,options)).json();assert.deepEqual(first,retry);assert.equal(first.result.title,title+' result 1');phaseResult.checks+=2;
   }
  }
  const root=report.publications.root.site,legacy=root.replace(/_site$/,'_audit-quiz');await request('/api/public?id='+legacy,200,{base:platform});
  if(phase==='baseline'){
   for(const path of ['/dashboard/','/super-admin/','/api/member','/api/admin','/api/billing','/login/','/auth/account/','/domain-site/index.html','/member/client.js','/missing-path','/greece/unknown'])await request(path,404);
   const spoofed=(await request('/api/public?slug=',200,{headers:{'X-Forwarded-Host':'foreign.example.com','X-Original-Host':'foreign.example.com','X-Tenant-Id':'foreign'}})).json();assert.equal(spoofed.publicationId,root);phaseResult.checks++;
   if(foreign){assert.match(foreign,/^[a-zA-Z0-9_-]{1,128}$/);await request('/api/public?id='+foreign,200,{base:platform});await request('/api/public?id='+foreign,404);await request('/greece?id='+foreign,404);const foreignQuiz=foreign.replace(/_site$/,'_audit-quiz');await request('/api/public?id='+foreignQuiz,200,{base:platform});await request('/api/public',404,{method:'POST',headers:{'Content-Type':'application/json',Origin:host},body:JSON.stringify({action:'submit',id:foreignQuiz,eventId:'foreign-denied-'+report.runId,source:'Foreign denial',answers:[0,0],name:'Isolation test',email:'isolation@example.invalid',contactConsent:true,marketingConsent:false})});}
   for(let i=0;i<2;i++)for(const slug of ['','greece','africa','china'])await request('/api/public?slug='+slug);
  }
 }else if(phase==='limit')await state({'/':200,'/greece':200,'/africa':200,'/china':200,'/reserve':200,'/replacement':404});
 else if(phase==='swap'){
  await state({'/':200,'/greece':404,'/africa':200,'/china':200,'/replacement':200});
  await request('/api/public?id='+report.publications.greece.site,404,{base:platform});await request('/api/public?id='+report.publications.greece.quiz,404,{base:platform});
 }else if(phase==='paused')await state({'/':200,'/greece':404,'/africa':404,'/china':404,'/replacement':200});
 else if(phase==='root-off'){
  await state({'/':404,'/greece':200,'/africa':200,'/china':200});await request('/api/public?id='+report.publications.root.site,404,{base:platform});
 }else if(phase==='china-off')await state({'/':200,'/greece':200,'/africa':200,'/china':404});
 else if(phase==='disconnected')await state({'/':404,'/greece':404,'/africa':404,'/china':404});
 else if(phase==='cleaned'){
  const root=await request('/');assert.match(root.text,/<title>Travel Pro X \| Independent Travel Marketing Technology<\/title>/);phaseResult.checks++;
  for(const ids of Object.values(report.publications))for(const id of [ids.site,ids.quiz])await request('/api/public?id='+id,404,{base:platform});
 }else throw Error('Unknown controlled test phase');
 phaseResult.passed=true;console.log(JSON.stringify({phase,checks:phaseResult.checks,requests:phaseResult.requests.length,passed:true}));
}catch(error){phaseResult.passed=false;phaseResult.error=error.message;throw error;}
finally{await writeFile(file,JSON.stringify(report,null,2));}
