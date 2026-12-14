// Loopback-only responsive review of the production build. All API data is synthetic.
// Never deploy this server or use it as provider-backed evidence.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defaultOffers} from '../../server/offers.js';
const root=fileURLToPath(new URL('../../dist/',import.meta.url));
const old=await readFile(new URL('./dx2.mjs',import.meta.url),'utf8');
let client=old.split('const client=`')[1].split('`;')[0];
client=client.replace("if(action==='funnels')return", "if(action==='funnels'&&location.search.includes('new=1'))return {limit:10,published:0,draftLimit:25,items:[{id:'primary',root:true,name:'Primary',status:'draft',emptyPrimary:true,revision:0}],manifestRevision:1};if(action==='funnels')return");
const offers=Object.fromEntries(Object.entries(defaultOffers).map(([id,o])=>[id,{...o,priceId:'price_local_'+id}]));
const overview={subscribers:[{name:'Synthetic subscriber',email:'local@example.test',membership:{plan:'first_arcade',status:'active',lifetime:true}}],organizations:[{id:'org-local',name:'Synthetic Private Jet'}],revenue:{available:true,amountPaid:9900},health:{database:'Local fixture',billing:'Mocked sandbox',capacity:'RC5 blockers remain open',devices:'Physical checks pending'},observedAt:new Date().toISOString()};
const admin=`import {renderCommand} from './command.js';
const $=id=>document.getElementById(id),status=s=>$('adminStatus').textContent=s;let busy=false;
const overview=${JSON.stringify(overview)},offers=${JSON.stringify(offers)};
const api=async(query='',payload)=>{const op=payload?.operation||new URL('http://local/'+query).searchParams.get('operation');if(op==='overview')return overview;if(op==='offers')return {revision:16,enabled:false,cohort:'founding',offers,selections:{}};if(op==='invitations')return {items:[],truncated:false};if(op==='organization-read')return {organization:{name:'Synthetic Private Jet',requestedSeats:12},contract:null,members:[{uid:'owner-local',role:'owner'}]};if(op==='editorial')return {editors:[],invitations:[],truncated:false};if(op==='operations')return {settings:{revision:0,email:'',captureEnabled:false},deliveryConfigured:false,captureHookEnabled:false,alerts:[]};if(op==='invite')return {invitation:'LOCAL-ONLY-CODE-NO-PROVIDER-WRITES'};status('Local fixture only: '+op);return {};};
const run=async f=>{if(busy)return;busy=true;try{await f();}catch(e){status(e.message);}finally{busy=false;}};
$('adminIdentity').textContent='LOCAL SYNTHETIC REVIEW — no authentication or provider writes';$('adminApp').hidden=false;$('directory').hidden=true;$('ownerTools').hidden=false;
for(const button of document.querySelectorAll('[data-section]'))button.onclick=()=>run(()=>renderCommand($('ownerTools'),button.dataset.section,{api,run,status}));
await renderCommand($('ownerTools'),'overview',{api,run,status});`;
const receipts=new Map();let views=0;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
const json=(res,value,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname;res.setHeader('cache-control','no-store');
 if(p==='/blog-editor/auth.js'){res.setHeader('content-type','text/javascript');res.end("import {renderWorkspace} from './workspace.js';const post={slug:'local-editor-review',title:'Synthetic travel article',excerpt:'A useful synthetic article summary for browser review.',body:'A private draft for local review.\\n\\n## A safe section\\n\\nNo public content is changed.',author:'Local Editor',category:'Local review',revision:1,isPublic:false};const api=async(op,data)=>{if(op.startsWith('posts'))return {posts:[structuredClone(post)],next:null};if(op.startsWith('draft'))return {post:structuredClone(post)};if(op==='save'){Object.assign(post,data,{revision:post.revision+1});return {post:structuredClone(post)};}if(op==='publish'){post.isPublic=data.publish;post.revision++;return {post:structuredClone(post)};}throw Error('Local-only fixture');};document.getElementById('editorIdentity').textContent='LOCAL SYNTHETIC EDITOR — no Firebase or public writes';document.getElementById('editorGate').hidden=true;const main=document.getElementById('editorWorkspace');main.hidden=false;await renderWorkspace(main,{api,status:s=>document.getElementById('editorStatus').textContent=s,name:'Local Editor'});");return;}
 if(p==='/member/client.js'||p==='/super-admin/admin.js'){res.setHeader('content-type','text/javascript');res.end(p.includes('super-admin')?admin:client);return;}
 if(p==='/api/public'){
  if(req.method==='GET'&&u.searchParams.get('resource')==='offers'){const interval=u.searchParams.get('interval')||'month';json(res,{interval,availableIntervals:['month','year'],plans:Object.values(defaultOffers).filter(o=>o.cohort==='standard'&&o.interval===interval).map(o=>({id:o.plan,label:o.label,amount:o.amount,interval:o.interval,cohort:o.cohort}))});return;}
  if(req.method==='GET'&&u.searchParams.has('ntts')){json(res,{publicationId:'local_ntts'});return;}
  if(req.method==='POST'){let body='';for await(const c of req){body+=c;if(body.length>20000)throw Error('Too large');}const input=JSON.parse(body);if(input.action==='view'){views++;json(res,{recorded:true});return;}if(input.action!=='submit'||!input.contactConsent||!input.marketingConsent||input.answers?.length!==6){json(res,{error:'invalid-local-input'},400);return;}const previous=receipts.get(input.eventId);if(previous&&previous!==body){json(res,{error:'event-conflict'},409);return;}receipts.set(input.eventId,body);console.log('LOCAL NTTS accepted; unique responses='+receipts.size);json(res,{accepted:true});return;}
 }
 if(p==='/__review/status'){json(res,{synthetic:true,uniqueResponses:receipts.size,views});return;}
 if(p.startsWith('/api/')||req.method!=='GET')throw Error('No provider access');
 const filename=path.resolve(root,'.'+decodeURIComponent(p)+(p.endsWith('/')?'index.html':''));if(!filename.startsWith(path.resolve(root)+path.sep))throw Error('Invalid path');
 const body=await readFile(filename);res.setHeader('content-type',types[path.extname(filename)]||'application/octet-stream');res.end(body);
 }catch{res.writeHead(404);res.end('Local review resource unavailable');}
}).listen(4180,'127.0.0.1',()=>console.log('DX4 local synthetic review http://127.0.0.1:4180/super-admin/ — no provider access'));
