import {cp,readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import path from 'node:path';
const source='public/dashboard-preview',target='dist/dashboard';
await cp(source,target,{recursive:true});
async function walk(dir){for(const item of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())await walk(file);else if(item.name.endsWith('.html')){
  let text=await readFile(file,'utf8');text=text.replaceAll('/dashboard-preview/','/dashboard/').replaceAll('href="/dashboard/studio/academy/"','href="/dashboard/studio/academy/course/"');
  text=text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,match=>{
    if(/src=["'][^"']*(?:dashboard\.js|brand\.js|builder\.js|preview\.js|kit-settings\.js|academy\.js|prompt\.js)[^"']*["']/.test(match))return '';
    if(!/\bsrc=/.test(match))return ''; // demo inline scripts never run in a private member workspace
    return match;
  });
  text=text.replace(/<div class="notice" data-demo-only>[\s\S]*?<\/div>/,'<div class="notice">Your private Travel Pro X workspace</div>');
  text=text.replace('Public demo · Local website preview','Private website preview');
  text=text.replaceAll('Change your demo plan in Account.','Your membership is managed by Travel Pro X.');
  text=text.replace('Domain setup and publishing are not connected. Use sample information only.','Manage domain ownership, DNS and SSL in Domains & Publishing. Publish your saved changes using Website actions below.');
  text=text.replace(/<button\b[^>]*\bdisabled\b[^>]*>Publish Website \(coming soon\)<\/button>/g,'');
  // Keep keyboard and visual order aligned in the five-item member bottom navigation.
  text=text.replace(/<nav(?:\s[^>]*)?>[\s\S]*?<\/nav>/gi,nav=>{
    const links=[...nav.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>[\s\S]*?<\/a>/gi)];
    if(links.length!==5||links[1][1]!=='/dashboard/studio/'||links[2][1]!=='/dashboard/missions/'||links[0][1]!=='/dashboard/'||links[3][1]!=='/dashboard/business/'||links[4][1]!=='/dashboard/account/')return nav;
    return nav.slice(0,links[1].index)+links[2][0]+nav.slice(links[1].index+links[1][0].length,links[2].index)+links[1][0]+nav.slice(links[2].index+links[2][0].length);
  });
  const relative=path.relative(target,file).split(path.sep).join('/');
  if(['business/website/index.html','business/funnels/index.html'].includes(relative)){
    text=text.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g,link=>link.includes('href="/dashboard/dashboard.css"')?link:link.replace('<link ','<link data-member-route-style '));
    text=text.replace(/<style>/g,'<style data-member-route-style>');
    text=text.replace(/<script defer src=/g,'<script data-member-route-script defer src=');
  }
  if(relative==='studio/prompts/index.html')text=text.replace('href="prompt.css"','data-member-route-style href="/dashboard/studio/prompts/prompt.css"');
  if(relative==='studio/prompterson/index.html')text=text.replace(/<style>/g,'<style data-member-route-style>');
  if(relative==='business/leads/index.html')text=text.replace('</head>','<link data-member-route-style rel="stylesheet" href="/member/kit.css"></head>');
  const shellCss=relative.startsWith('business/website/preview/')||relative.startsWith('studio/coconut-escape/')?'':'<link rel="stylesheet" href="/member/desktop-shell.css">';
  if(shellCss)text=text.replace('<body>','<body class="dx2-workspace">');
  const workspaceCss=shellCss?'<script src="/member/workspace-theme.js"></script>'+(relative.startsWith('account/')?'<link rel="stylesheet" href="/member/account.css">':'')+'<link rel="stylesheet" href="/member/workspace.css">':'';
  text=text.replace('</head>','<link rel="stylesheet" href="/member/management.css">'+shellCss+workspaceCss+'<style>html{visibility:hidden}</style><script type="module" src="/member/dashboard.js"></script></head>');
  await writeFile(file,text);
}}}
await walk(target);
// Versioned supplied course: isolated design, normal member authentication, no demo/instructor assets.
const courseDir=target+'/studio/academy/course';await mkdir(courseDir,{recursive:true});
await writeFile(courseDir+'/index.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>Marketing No-Crash Course | Travel Pro X</title><script src="/member/workspace-theme.js"></script><link rel="stylesheet" href="/member/course-v2/course.css"><link rel="stylesheet" href="/member/course-v2/integration.css"><style>html{visibility:hidden}</style></head><body><a class="skip" href="#course-main">Skip to lessons</a><div class="academy-member-nav"><a href="/dashboard/studio/">Back to Create</a><a href="/dashboard/">Dashboard</a><button type="button" id="course-logout">Sign out</button></div><div class="academy-save"><span id="course-save-status" role="status" aria-live="polite">Use fictional practice examples; no personal contact information. Education is included in every active membership tier. Your existing XP is preserved.</span><button type="button" id="retry-course-save">Retry practice saves</button></div><div id="tpx-course"></div><nav class="academy-bottom" aria-label="Member navigation"><a href="/dashboard/">Home</a><a href="/dashboard/missions/">Missions</a><a class="create" href="/dashboard/studio/">Create</a><a href="/dashboard/business/">Business</a><a href="/dashboard/account/">Account</a></nav><script type="module" src="/member/course-v2/bootstrap.js"></script></body></html>`);
// Preserve bookmarks to the former Creator Tools entry point.
await writeFile(target+'/studio/academy/index.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="0;url=/dashboard/studio/academy/course/"><title>Marketing No-Crash Course | Travel Pro X</title></head><body><main><a href="/dashboard/studio/academy/course/">Continue to the Crash Course</a></main></body></html>`);

// Build a standalone arcade from the same approved source; no member bootstrap.
const arcadeSource=source+'/studio/coconut-escape',arcadeTarget='dist/coconut-escape';
await mkdir(arcadeTarget,{recursive:true});
const arcadeFiles=["index.html","game.css","game.js","gamepad.js","engine.js","maze.js","render.js","sprites.js","scenery.js","characters.js","audio.js","cabinet.woff"];
for(const file of arcadeFiles)await cp(arcadeSource+'/'+file,arcadeTarget+'/'+file);
// Approved Miles casual build; keep legacy arcadeSource untouched for ranked Signature replay.
const fullArcade=await readFile('scripts/coconut-full.html','utf8');
const fullBack=/<a class="back"[^>]*>[\s\S]*?<\/a>/;
const pwaHead="<link rel=\"manifest\" href=\"./manifest.webmanifest\"><link rel=\"icon\" href=\"./icon.svg\" type=\"image/svg+xml\"><link rel=\"apple-touch-icon\" href=\"./icon-192.png\"><meta name=\"apple-mobile-web-app-capable\" content=\"yes\"><meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\"><script type=\"module\" src=\"./pwa.js\"></script>";
let arcade=fullArcade.replace('<title>Coconut Escape | Travel Studio Arcade</title>','<title>Coconut Escape Arcade</title>'+pwaHead).replace(fullBack,'<span class="back">TPX ARCADE · DEMO</span>');
await writeFile(arcadeTarget+'/index.html',arcade);
await writeFile('dist/dashboard-preview/studio/coconut-escape/index.html',fullArcade);
const memberGame=fullArcade.replaceAll('/dashboard-preview/','/dashboard/').replace('</head>','<link rel="stylesheet" href="/member/management.css"><style>html{visibility:hidden}</style><script type="module" src="/member/dashboard.js"></script></head>');
await writeFile(target+'/studio/coconut-escape/index.html',memberGame);
for(const file of ['manifest.webmanifest','icon.svg','pwa.js','sw.js'])await cp('public/arcade-pwa/'+file,arcadeTarget+'/'+file);
const {deflateSync}=await import('node:zlib');
function arcadePng(size){
 const raw=Buffer.alloc((size*4+1)*size);
 const palette={dark:[16,19,36,255],mint:[128,232,201,255],sea:[22,44,61,255],sun:[255,181,130,255],brown:[164,107,57,255],gold:[216,164,102,255],cream:[255,240,204,255],pink:[255,121,141,255]};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const a=x*512/size,b=y*512/size,d=Math.hypot(a-256,b-256);let c=palette.dark;
  if(d<179)c=palette.mint;if(d<167)c=palette.sea;
  if(d<158&&Math.hypot(a-256,b-237)<113&&b<293)c=palette.sun;
  if(a>205&&a<320&&b>268&&b<382)c=palette.brown;
  if(a>189&&a<335&&b>286&&b<365)c=palette.brown;
  if(a>214&&a<310&&b>288&&b<345)c=palette.gold;
  if(a>232&&a<290&&b>277&&b<292)c=palette.cream;
  if(b>195&&b<277&&Math.abs(a-(318-(b-195)*.38))<5)c=palette.cream;
  if(b>165&&b<230&&a>319-(b-165)*.74&&a<319+(b-165)*.57)c=palette.pink;
  if(a>147&&a<365&&b>406&&b<414)c=palette.mint;
  const offset=y*(size*4+1)+1+x*4;raw.set(c,offset);
 }
 const chunk=(name,data)=>{const type=Buffer.from(name),body=Buffer.concat([type,data]);let crc=0xffffffff;for(const byte of body){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}const head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE((crc^0xffffffff)>>>0);return Buffer.concat([head,body,tail]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
for(const size of [192,512])await writeFile(arcadeTarget+'/icon-'+size+'.png',arcadePng(size));
// Content-derived cache revision prevents stale game files after future releases.
const {createHash}=await import('node:crypto');
const hash=createHash('sha256');for(const file of (await readdir(arcadeTarget)).sort())if(file!=='sw.js'){hash.update(file);hash.update(await readFile(arcadeTarget+'/'+file));}
await writeFile(arcadeTarget+'/sw.js',(await readFile(arcadeTarget+'/sw.js','utf8')).replace('__ARCADE_REVISION__',hash.digest('hex').slice(0,20)));

let recordingPage=await readFile('dist/prompterson/index.html','utf8');
recordingPage=recordingPage.replace('</head>','<script src="/member/workspace-theme.js"></script><script type="module" src="/member/recording.js"></script></head>');
await writeFile('dist/prompterson/index.html',recordingPage);
let launcher=await readFile(target+'/studio/prompterson/index.html','utf8');
launcher=launcher.replace('href="/prompterson/"','href="/prompterson/?itinerary=1"');
await writeFile(target+'/studio/prompterson/index.html',launcher);
await mkdir(target+'/business/links',{recursive:true});await writeFile(target+'/business/links/index.html',(await readFile(target+'/business/analytics/index.html','utf8')).replace('My Performance | Travel Pro X','Smart Marketing Links | Travel Pro X'));
await mkdir(target+'/business/organization',{recursive:true});await cp(target+'/business/analytics/index.html',target+'/business/organization/index.html');
await mkdir(target+'/business/domains',{recursive:true});await writeFile(target+'/business/domains/index.html',(await readFile(target+'/business/analytics/index.html','utf8')).replace('<title>My Performance | Travel Pro X</title>','<title>Domains &amp; publishing | Travel Pro X</title>'));
await mkdir(target+'/business/funnel-library',{recursive:true});await writeFile(target+'/business/funnel-library/index.html',(await readFile(target+'/business/analytics/index.html','utf8')).replace('<title>My Performance | Travel Pro X</title>','<title>My Funnels | Travel Pro X</title>'));
const replace=(text,old,value)=>{if(!text.includes(old))throw Error('Member adapter needs review: '+old.slice(0,70));return text.replaceAll(old,value);};
let brand=await readFile(source+'/business/website/brand.js','utf8');
brand=brand.replaceAll('localStorage.getItem','window.tpxMemberStorage.getItem');
brand=replace(brand,"new URLSearchParams(location.search).get('previewClass')==='first'?'first':JSON.parse(window.tpxMemberStorage.getItem('tpx-dashboard-demo-v2'))?.plan||'first'","window.tpxAccount.entitlements.plan");
brand=replace(brand,'function saveDraft(){','async function saveDraft(){');
brand=replace(brand,'localStorage.setItem(key,JSON.stringify(draft));','await window.tpxMemberStorage.setItem(key,JSON.stringify(draft));');
brand=replace(brand,"$('brandForm').onsubmit=e=>{e.preventDefault();saveDraft()}","$('brandForm').onsubmit=async e=>{e.preventDefault();await saveDraft()}");
brand=replace(brand,"$('openPreview').onclick=()=>{if(saveDraft())", "$('openPreview').onclick=async()=>{if(await saveDraft())");
brand=brand.replaceAll('/dashboard-preview/','/dashboard/').replaceAll('saved locally in this preview','saved securely to your private workspace').replaceAll('Brand draft saved on this browser.','Brand draft saved to your private workspace.').replaceAll('Unable to save draft. Browser storage may be full.','Unable to save. Reload if another session changed this draft.');
brand=brand.replace("const quizStorageKey='tpx-quiz-drafts-v1',quizLimit=","const quizStorageKey='tpx-quiz-drafts-v1',quizLimit=window.tpxFunnelContext?1:");
brand=brand.replace("q.brand=$('brandName')","if(window.tpxFunnelContext)q.id='quiz-'+window.tpxFunnelContext.id;q.brand=$('brandName')");
brand=brand.replace("link.href='/dashboard/business/website/preview/';","link.href='/dashboard/business/website/preview/'+(window.tpxFunnelContext?'?funnel='+encodeURIComponent(window.tpxFunnelContext.id):'');");
brand=brand.replace("used+' of '+quizLimit+' quiz slots used · up to 10 questions per quiz'","window.tpxFunnelContext?'Independent quiz for this funnel · up to 10 questions':used+' of '+quizLimit+' quiz slots used · up to 10 questions per quiz'");
brand=replace(brand,'(()=>{const $=id=>document.getElementById(id)',"export function mountBrand({main,storage,account,funnel}){const $=id=>main.querySelector('#'+id)");
brand=brand.replaceAll('window.tpxMemberStorage||window.localStorage','storage').replaceAll('window.tpxMemberStorage','storage').replaceAll('window.tpxAccount','account').replaceAll('window.tpxFunnelContext','funnel');
const draftStart=brand.indexOf('const draft=Object.fromEntries(fields.map'),draftEnd=brand.indexOf('try{await storage.setItem(key',draftStart);
if(draftStart<0||draftEnd<0)throw Error('Missing website draft adapter');
const draftValues=brand.slice(draftStart,draftEnd);
brand=brand.slice(0,draftStart)+"const draft=draftValues();"+brand.slice(draftEnd);
brand=replace(brand,'async function saveDraft(){','function draftValues(){'+draftValues+'return draft}async function saveDraft(){');
brand=replace(brand,'await storage.setItem(key,JSON.stringify(draft));','const snapshot=JSON.stringify(draft);await storage.setItem(key,snapshot);savedDraft=snapshot;');
brand=replace(brand,';render()})();',';render();let savedDraft=JSON.stringify(draftValues());return {dirty:()=>quizDirty||JSON.stringify(draftValues())!==savedDraft,busy:()=>quizBusy||backgroundLoading||sectionLoading||logoLoading};}');
await writeFile(target+'/business/website/brand.js',brand);
let quiz=await readFile(source+'/business/funnels/builder.js','utf8');
quiz=quiz.replaceAll('localStorage.getItem','window.tpxMemberStorage.getItem');
const start=quiz.indexOf('function plan(){'),end=quiz.indexOf('function limit(){');if(start<0||end<0)throw Error('Missing quiz plan adapter');quiz=quiz.slice(0,start)+"function plan(){return window.tpxAccount.entitlements.plan}\n"+quiz.slice(end);
quiz=replace(quiz,'function persist(next){try{localStorage.setItem(key,JSON.stringify(next));','async function persist(next){try{await window.tpxMemberStorage.setItem(key,JSON.stringify(next));');
quiz=replace(quiz,"button('Delete',row,()=>{","button('Delete',row,async()=>{");quiz=replace(quiz,"if(persist(drafts.filter(x=>x.id!==q.id)))","if(await persist(drafts.filter(x=>x.id!==q.id)))");
quiz=replace(quiz,"$('startQuiz').onclick=()=>{","$('startQuiz').onclick=async()=>{");quiz=replace(quiz,'if(!persist([...drafts,q]))','if(!await persist([...drafts,q]))');
quiz=replace(quiz,"$('editor').onsubmit=e=>{","$('editor').onsubmit=async e=>{");quiz=replace(quiz,"textContent=persist(next)?","textContent=await persist(next)?");
quiz=quiz.replaceAll('Draft saved on this browser.','Draft saved to your private workspace.').replaceAll('your demo membership','your membership').replaceAll('Change your demo plan in Account.','Your quiz limit follows your membership.');
quiz=replace(quiz,"row.className='saved-row';","row.className='saved-row';row.dataset.quizId=q.id;");
quiz=replace(quiz,"$('closePreview').onclick=()=>{$('player').hidden=true;$('playContent').replaceChildren()};library();","window.tpxRenderQuizLibrary=library;$('closePreview').onclick=()=>{$('player').hidden=true;$('playContent').replaceChildren()};library();");
quiz=quiz.replace("function limit(){","function limit(){if(window.tpxFunnelContext)return 1;").replace("const q=template($('template').value);","const q=template($('template').value);if(window.tpxFunnelContext)q.id='quiz-'+window.tpxFunnelContext.id;");
quiz=replace(quiz,"'use strict';",'');
quiz=replace(quiz,'(()=>{','export function mountQuizBuilder({main,storage,account,funnel}){');
quiz=quiz.replaceAll('window.tpxMemberStorage','storage').replaceAll('window.tpxAccount','account').replaceAll('window.tpxFunnelContext','funnel').replace('id=>document.getElementById(id)',"id=>main.querySelector('#'+id)").replace('window.tpxRenderQuizLibrary=library;','');
quiz=replace(quiz,'})();','return {library,dirty:()=>{if(!active)return false;const values=Object.fromEntries(["brand","title","intro","cta"].map(key=>[key,$(key).value.trim()]));return JSON.stringify({...active,...values})!==JSON.stringify(drafts.find(draft=>draft.id===active.id));}}; }');
await writeFile(target+'/business/funnels/builder.js',quiz);
let preview=await readFile(source+'/business/website/preview/preview.js','utf8');
preview=preview.replaceAll('localStorage.getItem','window.tpxMemberStorage.getItem');
await writeFile(target+'/business/website/preview/preview.js',preview);
const published=preview.slice(0,preview.indexOf('const q=Array.isArray(qs)'))+"$('previewCTA').onclick=()=>{if(window.tpxPublicQuiz)location.assign(window.tpxPublicQuizUrl||('/q/?id='+encodeURIComponent(window.tpxPublicQuiz)));else $('quizStatus').textContent='No published quiz is currently linked.';};})();";
await mkdir('dist/p',{recursive:true});
let publicPage=await readFile(target+'/business/website/preview/index.html','utf8');publicPage=publicPage.replace(/<script type="module" src="\/member\/dashboard.js"><\/script>/,'<script type="module" src="/member/public-site.js"></script>').replace('Private website preview','Loading published website…').replace('Preview only','Published website');
publicPage=publicPage.replaceAll('href="../','href="/dashboard/business/website/').replaceAll('src="../','src="/dashboard/business/website/').replace('href="preview.css','href="/dashboard/business/website/preview/preview.css');
await writeFile('dist/p/index.html',publicPage);await writeFile('dist/member/render-published.js',published);
// Customer hosts expose only public shells and an explicit asset allowlist.
// No dashboard routes, member bootstrap, auth or billing scripts are copied.
await mkdir('dist/domain-assets',{recursive:true});
for(const file of ['brand.css','background.js','sections.js','templates.css','templates.js','layout.js'])await cp(target+'/business/website/'+file,'dist/domain-assets/'+file);
await cp(target+'/business/website/preview/preview.css','dist/domain-assets/preview.css');
for(const file of ['public-site.js','render-published.js','public-quiz.js','visitor.js','smart-link.js','universal-quiz.js','universal-quiz.css'])await cp('dist/member/'+file,'dist/domain-assets/'+file);
await cp('dist/corporate.css','dist/domain-assets/corporate.css');
await mkdir('dist/domain-site',{recursive:true});
await writeFile('dist/domain-site/index.html',publicPage
  .replace('<link rel="stylesheet" href="/member/management.css">','')
  .replaceAll('/dashboard/business/website/preview/preview.css','/domain-assets/preview.css')
  .replaceAll('/dashboard/business/website/','/domain-assets/')
  .replaceAll('/member/public-site.js','/domain-assets/public-site.js').replaceAll('/member/universal-quiz','/domain-assets/universal-quiz'));
for(const [original,destination] of [['q','domain-quiz'],['go','domain-link']]){
  await mkdir('dist/'+destination,{recursive:true});
  const html=await readFile('dist/'+original+'/index.html','utf8');
  await writeFile('dist/'+destination+'/index.html',html.replaceAll('/corporate.css','/domain-assets/corporate.css').replaceAll('/member/','/domain-assets/'));
}
console.log('Built authenticated member pages from approved dashboard layouts.');

let prompt=await readFile(source+'/studio/prompts/prompt.js','utf8');
const promptStart=prompt.indexOf("const format=value('format'),business=value('path')==='business';const prompt=");
const promptEnd=prompt.indexOf(';show(prompt)',promptStart);
if(promptStart<0||promptEnd<0)throw Error('Prompt activity adapter needs review');
prompt=prompt.slice(0,promptStart)+"const {prompt}=await window.tpxGeneratePrompt(Object.fromEntries(['path','goal','audience','platform','format','tone','length','topic','cta','details'].map(id=>[id,value(id)])))"+prompt.slice(promptEnd);
prompt=prompt.replace("addEventListener('submit',e=>{e.preventDefault();","addEventListener('submit',async e=>{e.preventDefault();const submit=e.submitter||$('promptForm').querySelector('button[type=submit]');submit.disabled=true;try{");
prompt=prompt.replace(";show(prompt)});",";show(prompt)}catch{document.getElementById('result').hidden=false;document.getElementById('status').textContent='Prompt generation unavailable. Please try again.';}finally{submit.disabled=false;}});");
prompt=replace(prompt,"(()=>{'use strict';const $=id=>document.getElementById(id)","export function mountPromptStudio({main,url,generate}){const $=id=>main.querySelector('#'+id)");
prompt=prompt.replaceAll('window.tpxGeneratePrompt','generate').replaceAll('new URLSearchParams(location.search)','url.searchParams').replaceAll("document.getElementById('result')","$('result')").replaceAll("document.getElementById('status')","$('status')");
if(!prompt.trimEnd().endsWith('})();'))throw Error('Prompt workspace adapter needs review');
prompt=prompt.trimEnd().slice(0,-5)+';return ()=>({busy:$(\'promptForm\').querySelector(\'button[type=submit]\').disabled}); }\n';
await writeFile(target+'/studio/prompts/prompt.js',prompt);

// TPX-only Signature edition wraps the unchanged original engine. Never ship the demo runtime.
const signatureRuntime='dist/signature/runtime';await mkdir(signatureRuntime,{recursive:true});
for(const file of arcadeFiles)await cp(arcadeSource+'/'+file,signatureRuntime+'/'+file);
let signatureGame=await readFile(signatureRuntime+'/index.html','utf8');
signatureGame=signatureGame.replace('<script type="module" src="game.js"></script>','<script type="module" src="bridge.js"></script>').replace('<script type="module" src="./game.js"></script>','<script type="module" src="./bridge.js"></script>');
signatureGame=signatureGame.replace(/<a class="back"[^>]*>[\s\S]*?<\/a>/,'<span class="back">TPX SIGNATURE EDITION</span>').replace('</head>','<style>body{min-width:0}.page{padding:4px}footer{display:none}</style></head>');
await writeFile(signatureRuntime+'/index.html',signatureGame);
await cp('public/signature/bridge.js',signatureRuntime+'/bridge.js');
await mkdir(target+'/studio/arcade',{recursive:true});await cp('public/arcade-studio/index.html',target+'/studio/arcade/index.html');
const signatureHash=createHash('sha256');async function signatureFiles(dir){let files=[];for(const e of await readdir(dir,{withFileTypes:true})){const f=dir+'/'+e.name;files.push(...(e.isDirectory()?await signatureFiles(f):[f]));}return files;}for(const f of [...await signatureFiles('public/signature'),...arcadeFiles.map(f=>arcadeSource+'/'+f)].sort()){signatureHash.update(f);signatureHash.update(await readFile(f));}
await writeFile('dist/signature/sw.js',(await readFile('public/signature/sw.js','utf8')).replace('__SIGNATURE_REVISION__',signatureHash.digest('hex').slice(0,20)));

for(const relative of ['studio/index.html','business/funnels/index.html']){const file=target+'/'+relative;let text=await readFile(file,'utf8');text=text.replace('<main>','<main><section class="panel"><h2>Arcade Campaign Studio</h2><p>Subscriber-branded game funnels, verified scores and consented travel inquiries. First Class + Arcade access required.</p><a class="textlink" href="/dashboard/studio/arcade/">Open Arcade Campaign Studio →</a></section>');await writeFile(file,text);}
