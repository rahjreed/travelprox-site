// Only the explicitly approved CD4 disposable hostname. No operator credentials.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
const host='https://tpx-cd4-audit.travelprox.com',platform='https://preview.travelprox.com',phase=process.argv[2];
if(!['active','before','after','serving','disconnected','cleaned','paused'].includes(phase))throw Error('invalid CD4 phase');
const file='artifacts/cd4-live.json';await mkdir('artifacts',{recursive:true});let report;try{report=JSON.parse(await readFile(file,'utf8'));}catch{report={host,runId:randomUUID(),phases:[],publications:{}};}
const current={phase,at:new Date().toISOString(),requests:[],checks:0};report.phases.push(current);
async function request(path,status=200,options={}){const {base=host,...rest}=options,start=performance.now(),r=await fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(30000),...rest}),body=await r.text();current.requests.push({path,base,status:r.status,elapsedMs:Math.round(performance.now()-start),routeMs:Number(r.headers.get('server-timing')?.match(/tpx-route;dur=([\d.]+)/)?.[1])||null,cache:r.headers.get('x-vercel-cache'),cacheControl:r.headers.get('cache-control')});assert.equal(r.status,status,path+' '+body.slice(0,100));current.checks++;if(phase!=='cleaned'){assert.match(r.headers.get('cache-control')||'',/no-store/);current.checks++;}return body;}
try{
 if(['before','after'].includes(phase)){for(let i=0;i<6;i++)await request('/greece?cd4_sample='+phase+'-'+report.runId+'-'+i);}
 if(phase==='serving')for(let i=0;i<3;i++)for(const path of ['/','/greece','/greece/quiz','/api/public?slug=','/api/public?slug=greece','/api/public?slug=greece&funnelQuiz=true'])await request(path+(path.includes('?')?'&':'?')+'cd4_sample='+report.runId+'-'+i);
 if(phase==='active'){
  for(const slug of ['','greece','africa','china']){await request(slug?'/'+slug:'/');await request((slug?'/'+slug:'')+'/quiz');const site=JSON.parse(await request('/api/public?slug='+slug)),quiz=JSON.parse(await request('/api/public?slug='+slug+'&funnelQuiz=true'));assert.equal(site.data.brandName,(slug?slug[0].toUpperCase()+slug.slice(1):'Root')+' Independent Live Audit');assert.equal(quiz.data.results,undefined);current.checks+=2;report.publications[slug||'root']={site:site.publicationId,quiz:quiz.publicationId};}
  for(const path of ['/api/member','/api/admin','/super-admin/','/dashboard/','/login/','/missing'])await request(path,404);
  if(process.argv.includes('--submit')){const quiz=JSON.parse(await request('/api/public?slug=greece&funnelQuiz=true'));const payload={action:'submit',id:quiz.publicationId,publicationRevision:quiz.publicationRevision,eventId:'cd4-'+report.runId,source:'CD4 managed activation',answers:quiz.data.questions.map(()=>0),name:'CD4 disposable visitor',email:'cd4-audit@example.invalid',contactConsent:true,marketingConsent:false};const options={method:'POST',headers:{'Content-Type':'application/json',Origin:host},body:JSON.stringify(payload)};assert.deepEqual(JSON.parse(await request('/api/public',200,options)),JSON.parse(await request('/api/public',200,options)));current.checks++;}
 }
 if(phase==='paused')await request('/greece');
 if(phase==='disconnected')for(const slug of ['','greece','africa','china']){await request(slug?'/'+slug:'/',404);await request((slug?'/'+slug:'')+'/quiz',404);}
 if(phase==='cleaned'){assert.match(await request('/'),/<title>Travel Pro X \| Independent Travel Marketing Technology<\/title>/);current.checks++;for(const ids of Object.values(report.publications))for(const id of [ids.site,ids.quiz])await request('/api/public?id='+id,404,{base:platform});}
 current.passed=true;console.log(JSON.stringify({phase,requests:current.requests.length,checks:current.checks,passed:true}));
}catch(error){current.passed=false;current.error=error.message;throw error;}finally{await writeFile(file,JSON.stringify(report,null,2));}
