// Loopback-only, memory-only test workspaces. No Firebase/Stripe/provider calls.
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {integrationFixture} from './integration-fixture.js';
import {createHandler as memberHandler} from '../api/member.js';
import {createHandler as publicHandler} from '../api/public.js';
import {accountSummary} from '../server/accounts.js';
import {listLeads} from '../server/member.js';
Object.assign(process.env,{VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/multi-tenant-foundation',TPX_CUSTOM_DOMAIN_AUTOMATION:'false'});
const f=await integrationFixture(),root=resolve('dist');
const client=`export async function request(path='/api/member',data){const r=await fetch(path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const out=await r.json();if(!r.ok)throw Error(out.error||'Request failed');return out;}export const ready=request('/api/account');export const logout=()=>location.assign('/audit');export const auth={currentUser:null};`;
createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:4177');res.setHeader('Cache-Control','no-store');
  if(url.pathname==='/audit/phone'){res.setHeader('Content-Type','text/html');res.end('<title>Phone-sized published quiz audit</title><meta name="viewport" content="width=device-width"><h1>375px published quiz</h1><iframe title="Phone-sized quiz" style="width:375px;height:844px;border:1px solid #64748b" src="/q/?id='+f.quizId+'&utm_source=Mobile%20audit"></iframe>');return;}
  if(url.pathname==='/audit'){res.setHeader('Content-Type','text/html');res.end(`<meta name="viewport" content="width=device-width"><title>Isolated TPX integration audit</title><h1>Memory-only audit workspaces</h1><p>No real accounts, payments, DNS or leads are affected.</p><ul>${[['Brand Studio','/dashboard/business/website/'],['Quiz Builder','/dashboard/business/funnels/'],['Published website','/p/?id='+f.siteId],['Published quiz','/q/?id='+f.quizId+'&utm_source=Integration%20audit'],['Lead Studio','/dashboard/business/leads/'],['Domains','/dashboard/business/domains/'],['Server evidence','/audit/evidence']].map(([label,path])=>'<li><a href="'+path+'">'+label+'</a></li>').join('')}</ul>`);return;}
  if(url.pathname==='/audit/evidence'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({leads:await listLeads(f.db,f.uid),other:await listLeads(f.db,f.other.uid)},null,2));return;}
  if(url.pathname==='/api/account'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(await accountSummary(f.db,f.uid)));return;}
  if(url.pathname==='/member/client.js'||url.pathname==='/member/visitor.js'){res.setHeader('Content-Type','text/javascript');res.end(url.pathname.includes('visitor')?'export const visitorHeaders=async()=>({});':client);return;}
  if(['/api/member','/api/public'].includes(url.pathname)){
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>800000)throw Error('oversize');}
   const input={method:req.method,url:url.pathname,headers:{host:'preview.travelprox.com',origin:'https://preview.travelprox.com'},query:Object.fromEntries(url.searchParams),body:raw?JSON.parse(raw):undefined};
   const out={setHeader:(k,v)=>res.setHeader(k,v),status(code){res.statusCode=code;return this;},json(data){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));}};
   const factory=url.pathname==='/api/member'?memberHandler:publicHandler;await factory({identity:async()=>({uid:f.uid}),connect:async()=>f.db,domainConfig:()=>null})(input,out);return;
  }
  let file=resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+sep)){res.writeHead(404);res.end();return;}
  if((await stat(file)).isDirectory())file=resolve(file,'index.html');const data=await readFile(file);
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'})[extname(file)]||'application/octet-stream');res.end(data);
 }catch(error){res.statusCode=error.code==='ENOENT'?404:500;res.end('Audit fixture request failed.');}
}).listen(4177,'127.0.0.1',()=>console.log('Isolated integration audit: http://127.0.0.1:4177/audit'));
