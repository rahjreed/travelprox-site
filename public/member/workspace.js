// DX2 presentation enhancements; never writes a subscriber record.
const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;};
function arcade(){const a=make('a','dx2-arcade-shortcut','Arcade');a.href='/dashboard/studio/coconut-escape/';a.setAttribute('aria-label','Open Coconut Escape arcade');return a;}
function organizeBrand(form){
 const preview=document.getElementById('sitePreview')?.closest('.panel');if(!preview||form.parentElement.classList.contains('dx2-editor-layout'))return;
 const layout=make('div','dx2-editor-layout');form.before(layout);layout.append(form,preview);preview.classList.add('dx2-preview-panel');
 const bar=make('div','dx2-preview-toolbar'),modes=make('div','dx2-preview-modes');bar.append(make('strong','','Live website preview'),modes);preview.prepend(bar);
 for(const [label,value]of [['Full width','full'],['Phone','phone']]){const b=make('button','',label);b.type='button';b.setAttribute('aria-pressed',String(value==='full'));b.onclick=()=>{preview.dataset.previewMode=value;for(const x of modes.children)x.setAttribute('aria-pressed',String(x===b));};modes.append(b);}
 form.querySelectorAll('.background-controls').forEach(el=>el.open=false);
 const heading=preview.querySelector('h2');if(heading)heading.classList.add('dx2-preview-original-heading');
 let group,body;
 for(const child of [...form.children]){
  if(child.matches('h2,#websiteQuizBuilder')){
   group=make('details','dx2-control-group');const summary=make('summary'),content=make('div','dx2-control-body');form.insertBefore(group,child);group.append(summary,content);body=content;
   if(child.matches('h2')){summary.append(child);group.open=/Business identity/.test(child.textContent);}else{summary.append(make('h2','','Connected quiz'));content.append(child);}
  }else if(child.matches('.actions')||child.id==='brandStatus'||child.matches('button[type=submit]')){if(child.matches('.actions'))child.classList.add('dx2-editor-actions');group=null;body=null;}
  else if(body)body.append(child);
 }
}
export function updateWorkspacePage(path){
 document.body.dataset.dx2Page=path.split('/').filter(Boolean).slice(1).join('-')||'home';
}
export function mountWorkspace(){
 const main=document.querySelector('body>main');if(!main||!document.body.classList.contains('dx2-workspace'))return;
 const path=location.pathname;updateWorkspacePage(path);
 const top=document.querySelector('.dx1-top-actions');if(top&&!top.querySelector('.dx2-arcade-shortcut'))top.prepend(arcade());
 const mobile=make('div','dx2-mobile-utility'),appearance=make('button');appearance.type='button';
 const sync=()=>{const light=document.documentElement.dataset.dx1Theme==='light';appearance.textContent=light?'Dark appearance':'Light appearance';appearance.setAttribute('aria-label','Switch to '+(light?'dark':'light')+' appearance');};
 appearance.onclick=()=>{const next=document.documentElement.dataset.dx1Theme==='light'?'dark':'light';const button=[...document.querySelectorAll('.dx1-theme-choice')].find(b=>b.textContent.toLowerCase()===next);if(button)button.click();else window.tpxWorkspaceTheme?.set(next);};sync();window.addEventListener('tpx:themechange',sync);mobile.append(arcade(),appearance);const header=main.querySelector(':scope>header');if(header)header.after(mobile);else main.prepend(mobile);
 const form=document.getElementById('brandForm');if(form)organizeBrand(form);
 const library=document.getElementById('library')?.closest('section'),editor=document.getElementById('editor'),player=document.getElementById('player');
 if(library&&editor&&player){const layout=make('div','dx2-quiz-layout');library.before(layout);library.classList.add('dx2-quiz-library');layout.append(library,editor,player);}
 const prompt=document.getElementById('promptForm'),result=document.getElementById('result');if(prompt&&result){const layout=make('div','dx2-prompt-layout');prompt.before(layout);layout.append(prompt,result);}
 if(path.includes('/studio/academy/')){const lessons=[...main.querySelectorAll('[data-lesson]')];if(lessons.length){const grid=make('div','dx2-course-grid');lessons[0].before(grid);grid.append(...lessons);}}
 const search=document.getElementById('search');if(search&&document.getElementById('leads')){const toolbar=make('div','dx2-crm-toolbar');search.closest('label').before(toolbar);const funnel=main.querySelector('select[aria-label="Filter leads by funnel"]');if(funnel){const label=make('label','','Destination');funnel.before(label);label.append(funnel);}
 for(const el of [funnel,search,document.getElementById('type'),document.getElementById('filter'),document.getElementById('export')])if(el)toolbar.append(el.closest('label')||el);}
}
