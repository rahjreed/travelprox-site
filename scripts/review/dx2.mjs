// Local visual review only. Synthetic data and in-memory operations; never deploy this server.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(fileURLToPath(new URL('../../dist/',import.meta.url)));
const client=`
export const account={workspaceId:'dx2-local',superAdmin:false,profile:{name:'Jamie Explorer',email:'jamie@example.test',company:'Explorer Travel',objective:'Build meaningful travel conversations'},entitlements:{plan:'business',active:true,funnels:5,lifetime:false,source:'subscription'}};
export const auth={currentUser:{emailVerified:true}};export const ready=Promise.resolve(account);export const logout=()=>{};
const quiz={id:'travel',type:'travel',brand:'Explorer Travel',title:'Find your travel style',intro:'Discover a trip that feels like you.',cta:'Let’s plan your next adventure',questions:[{text:'Your ideal vacation?',options:[{text:'A peaceful beach',result:0},{text:'A city adventure',result:1}]}],results:[{title:'Relaxation seeker',description:'A quiet coastal retreat.'},{title:'Adventure explorer',description:'Culture, cuisine and new discoveries.'}]};
const state={website:{revision:1,data:{brand:'Explorer Travel',quiz:'travel'}},quizzes:{revision:1,data:[quiz]},progress:{revision:1,data:{missions:[true,false,false]}},publications:{travel:true}};
const items=[{id:'primary',name:'Explorer Travel',root:true,active:true,revision:1,site:'local-primary'},{id:'greece',name:'Discover Greece',slug:'greece',active:false,revision:1}];
const leads=[{id:'one',name:'Alex Morgan',email:'alex@example.test',type:'travel',status:'New',quiz:quiz.title,result:'Adventure explorer',source:'Instagram',entryPath:'/greece',marketingConsent:true,revision:1,responses:[['Your ideal vacation?','A city adventure']]},{id:'two',name:'Taylor Lee',email:'taylor@example.test',type:'travel',status:'Follow-up',quiz:quiz.title,result:'Relaxation seeker',source:'Direct',marketingConsent:true,revision:1}];
export async function request(url='/api/member',data){
 const u=new URL(url,location.origin),action=data?.action||u.searchParams.get('action');
 if(url.startsWith('/api/account'))return structuredClone(account);
 if(url.includes('view=operation'))return {operation:null};
 if(url.startsWith('/api/billing'))return {verified:true,portalAvailable:false,nativeAvailable:true,membership:{plan:'business',label:'Business Class',source:'subscription',active:true,subscriptionStatus:'active',monthlyCents:3900,nextBillingAt:'2027-01-13T12:00:00Z'},plans:[{id:'launch',label:'Launch',monthlyCents:700},{id:'economy',label:'Economy',monthlyCents:1900},{id:'business',label:'Business Class',monthlyCents:3900},{id:'first',label:'First Class',monthlyCents:5900}],retention:{alternatives:[]}};
 if(action==='journey')return {eligible:['brief','quiz','website','publish','script','record','links'],completed:{brief:true,quiz:true},next:'website',xp:650,today:{},publication:{connected:true,quizLive:true},lessons:{travel:[],business:[]},checks:{},awards:[],celebrations:[]};
 if(action==='funnels')return {limit:5,published:1,draftLimit:25,items,selected:items[0],draft:{website:state.website.data,quiz,revision:1},manifestRevision:1};
 if(action==='domain-settings')return {subscriber:{},custom:{}};
 if(action==='analytics')return {views:1284,submissions:86,leads:34,sources:{instagram:{name:'Instagram',views:840,submissions:58,leads:24},direct:{name:'Direct',views:444,submissions:28,leads:10}}};
 if(action==='responses')return {responses:[{quiz:quiz.title,result:quiz.results[1],createdAt:'2026-12-13T12:00:00Z',answers:[['Your ideal vacation?','A city adventure']]}],next:''};
 if(action==='leads')return {leads:structuredClone(leads),next:''};
 if(action==='lead'){const lead=leads.find(x=>x.id===data.id);Object.assign(lead,data,{revision:2});return {lead:structuredClone(lead)};}
 if(action==='save')return {data:data.data,revision:2};
 if(action==='activity')return {text:'Create a warm introduction to a coastal getaway. Invite readers to explore their travel style.',token:'local-only'};
 if(!action)return structuredClone(state);
 throw Error('Local review fixture: unsupported operation '+action);
}
`;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2'};
http.createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://127.0.0.1').pathname;if(req.method!=='GET')throw Error('Read only');if(pathname==='/member/client.js'){res.setHeader('content-type','text/javascript');res.end(client);return;}if(pathname.startsWith('/api/'))throw Error('No provider access');let filename=path.resolve(root,'.'+decodeURIComponent(pathname)+(pathname.endsWith('/')?'index.html':''));if(!filename.startsWith(root+path.sep)&&filename!==root)throw Error('Invalid path');const body=await readFile(filename);res.setHeader('content-type',types[path.extname(filename)]||'application/octet-stream');res.setHeader('cache-control','no-store');res.end(body);}catch{res.writeHead(404);res.end('Local review resource unavailable');}}).listen(4178,'127.0.0.1',()=>console.log('DX2 local fixture http://127.0.0.1:4178/dashboard/ — no provider access'));
