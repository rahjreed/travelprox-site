import {cp,readFile,writeFile,readdir,mkdir} from 'node:fs/promises';
import path from 'node:path';
const source='public/dashboard-preview',target='dist/dashboard';
await cp(source,target,{recursive:true});
async function walk(dir){for(const item of await readdir(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isDirectory())await walk(file);else if(item.name.endsWith('.html')&&!file.replaceAll('\\','/').includes('/studio/prompterson/')){
  let text=await readFile(file,'utf8');text=text.replaceAll('/dashboard-preview/','/dashboard/');
  text=text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,match=>{
    if(/src=["'][^"']*(?:dashboard\.js|brand\.js|builder\.js|preview\.js|kit-settings\.js|academy\.js)[^"']*["']/.test(match))return '';
    if(!/\bsrc=/.test(match))return ''; // demo inline scripts never run in a private member workspace
    return match;
  });
  text=text.replace('Design preview · Sample account · No live subscriber data','Your private Travel Pro X workspace');
  text=text.replaceAll('Change your demo plan in Account.','Your membership is managed by Travel Pro X.');
  text=text.replace('</head>','<link rel="stylesheet" href="/member/management.css"><style>html{visibility:hidden}</style><script type="module" src="/member/dashboard.js"></script></head>');
  await writeFile(file,text);
}}}
await walk(target);
await mkdir(target+'/business/links',{recursive:true});await cp(target+'/business/analytics/index.html',target+'/business/links/index.html');
await mkdir(target+'/business/organization',{recursive:true});await cp(target+'/business/analytics/index.html',target+'/business/organization/index.html');
const replace=(text,old,value)=>{if(!text.includes(old))throw Error('Member adapter needs review: '+old.slice(0,70));return text.replaceAll(old,value);};
let brand=await readFile(source+'/business/website/brand.js','utf8');
brand=brand.replaceAll('localStorage.getItem','window.tpxMemberStorage.getItem');
brand=replace(brand,"new URLSearchParams(location.search).get('previewClass')==='first'?'first':JSON.parse(window.tpxMemberStorage.getItem('tpx-dashboard-demo-v2'))?.plan||'first'","window.tpxAccount.entitlements.plan");
brand=replace(brand,'function saveDraft(){','async function saveDraft(){');
brand=replace(brand,'localStorage.setItem(key,JSON.stringify(draft));','await window.tpxMemberStorage.setItem(key,JSON.stringify(draft));');
brand=replace(brand,"$('brandForm').onsubmit=e=>{e.preventDefault();saveDraft()}","$('brandForm').onsubmit=async e=>{e.preventDefault();await saveDraft()}");
brand=replace(brand,"$('openPreview').onclick=()=>{if(saveDraft())", "$('openPreview').onclick=async()=>{if(await saveDraft())");
brand=brand.replaceAll('/dashboard-preview/','/dashboard/').replaceAll('saved locally in this preview','saved securely to your private workspace').replaceAll('Brand draft saved on this browser.','Brand draft saved to your private workspace.').replaceAll('Unable to save draft. Browser storage may be full.','Unable to save. Reload if another session changed this draft.');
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
quiz=replace(quiz,"$('closePreview').onclick=()=>{$('player').hidden=true};library();","window.tpxRenderQuizLibrary=library;$('closePreview').onclick=()=>{$('player').hidden=true};library();");
await writeFile(target+'/business/funnels/builder.js',quiz);
let preview=await readFile(source+'/business/website/preview/preview.js','utf8');
preview=preview.replaceAll('localStorage.getItem','window.tpxMemberStorage.getItem');
await writeFile(target+'/business/website/preview/preview.js',preview);
const published=preview.slice(0,preview.indexOf('const q=Array.isArray(qs)'))+"$('previewCTA').onclick=()=>{if(window.tpxPublicQuiz)location.assign('/q/?id='+encodeURIComponent(window.tpxPublicQuiz));else $('quizStatus').textContent='No published quiz is currently linked.';};})();";
await mkdir('dist/p',{recursive:true});
let publicPage=await readFile(target+'/business/website/preview/index.html','utf8');publicPage=publicPage.replace(/<script type="module" src="\/member\/dashboard.js"><\/script>/,'<script type="module" src="/member/public-site.js"></script>').replace('Preview only','Published website');
publicPage=publicPage.replaceAll('href="../','href="/dashboard/business/website/').replaceAll('src="../','src="/dashboard/business/website/').replace('href="preview.css','href="/dashboard/business/website/preview/preview.css');
await writeFile('dist/p/index.html',publicPage);await writeFile('dist/member/render-published.js',published);
console.log('Built authenticated member pages from approved dashboard layouts.');
