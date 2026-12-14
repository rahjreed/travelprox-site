import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
// Isolated browser presentation fixture: real built member HTML/CSS and Kit module, synthetic status only.
const root=resolve('dist');
createServer(async(req,res)=>{
 try{
  if(['/kit-fixture/','/kit-fixture/light/'].includes(req.url)){
   let html=await readFile(root+'/dashboard/business/leads/index.html','utf8');
   html=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('<style>html{visibility:hidden}</style>','').replace('</head>','<link rel="stylesheet" href="/member/kit.css"></head>');
   if(req.url.includes('/light/'))html=html.replace('<html lang="en">','<html lang="en" data-dx1-theme="light">');
   html=html.replace(/No provider is connected here[^<]*/g,'Local presentation fixture. No Kit account or real contacts.');
   html=html.replace('</body>',`<script type="module">
    import {mountKit} from '/member/kit.js';
    let state={configured:true,eligible:true,connected:true,status:'connected',accountName:'Synthetic Kit account',syncEnabled:false,settings:{scope:'off',quizIds:[],tagIds:[]},revision:1,pending:0,totals:{synced:0,suppressed:0,failed:0},quizzes:[{id:'local-quiz',title:'Synthetic travel quiz',type:'travel'}]};
    const send=async(path,input)=>{if(!input)return structuredClone(state);if(input.action==='tags')return {tags:[{id:'7',name:'Synthetic travel tag'}]};if(input.action==='settings'){if(input.settings.scope!=='off'&&!input.acknowledged)throw Error('invalid-integration-preferences');state.settings=input.settings;state.revision++;state.syncEnabled=input.settings.scope!=='off';return {saved:true};}if(input.action==='disconnect'){state.connected=false;state.syncEnabled=false;state.status='disconnected';return {connected:false};}return {processed:0};};
    await mountKit({send});document.documentElement.style.visibility='visible';
   </script></body>`);
   res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});return res.end(html);
  }
  const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!path.startsWith(root+'/')&&!path.startsWith(root+'\\'))throw Error('path');
  res.writeHead(200,{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'});res.end(await readFile(path));
 }catch{res.writeHead(404);res.end('not found');}
}).listen(4178,'127.0.0.1',()=>console.log('Kit browser fixture: http://127.0.0.1:4178/kit-fixture/'));
