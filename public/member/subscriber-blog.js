export async function connectBlogStudio({root,tools,view,panels,request}){
 const endpoint='/api/member?action=subscriber-blog';
 const status=document.createElement('p');status.role='status';root.querySelector('.panel').append(status);
 const ad=document.createElement('section');ad.className='panel';ad.style.cssText='border:1px solid #b9914c;padding:24px;margin:20px 0';
 ad.innerHTML='<span class="tag">CALLISTA DIGITAL · BESPOKE DESIGN</span><h2>Go beyond the template.</h2><p>Want a blog built entirely around your professional brand? Callista Digital creates custom websites and blogs with tailored layouts, typography, visual identity and a premium branded experience.</p><p>Custom design is a separate premium service. Request a personalized quote.</p><a class="textlink" href="https://callistadigital.com/" target="_blank" rel="noopener noreferrer">Inquire about a custom blog ↗</a>';
 root.append(ad);
 let state;
 try{state=await request(endpoint);}catch(e){status.textContent='Blog storage unavailable: '+e.message;return;}
 const editor=panels.get('New Article'),design=panels.get('Blog Designer'),library=panels.get('My Articles'),calendar=panels.get('Publishing Calendar'),preview=panels.get('View My Blog');
 const fields=editor.querySelectorAll('input,textarea'),[title,category,body,file,seo,cta,url]=fields;
 let id='',image='',reading=false,busy=false;
 const buttons=[...editor.querySelectorAll('button'),...design.querySelectorAll('button')];
 const [save,publish,saveDesign]=buttons;
 publish.textContent='Publish to private preview';
 const [name,layout,accent]=design.querySelectorAll('input,select');
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 const open=label=>[...tools.children].find(b=>b.querySelector('h3')?.textContent===label)?.click();
 function clear(){id='';image='';for(const f of fields)f.value='';}
 function edit(a){id=a.id;image=a.image;title.value=a.title;category.value=a.category;body.value=a.body;file.value='';seo.value=a.seo;cta.value=a.cta;url.value=a.url;open('New Article');}
 function render(){
  name.value=state.design.name;layout.value=state.design.layout;accent.value=state.design.accent;
  library.replaceChildren(el('h2','My Articles'),button('New article',()=>{clear();open('New Article');}));
  if(!state.articles.length)library.append(el('p','No articles yet.'));
  for(const a of state.articles){const row=document.createElement('section');row.className='panel';row.append(el('h3',a.title),el('p',a.status==='preview-published'?'Published to private preview':a.status),button('Edit',()=>edit(a)),button('Delete',()=>{if(confirm('Delete this article?'))change('delete',{id:a.id});}));library.append(row);}
  calendar.replaceChildren(el('h2','Publishing Calendar'),el('p','Preview schedule only. Automatic public publication is not connected.'));
  for(const a of state.articles){const row=document.createElement('div'),date=document.createElement('input');date.type='datetime-local';if(a.scheduled){const d=new Date(a.scheduled);date.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}row.append(el('h3',a.title),date,button('Save schedule',()=>{if(!date.value){status.textContent='Choose a date and time.';return;}change('schedule',{id:a.id,date:new Date(date.value).toISOString()});}));calendar.append(row);}
  preview.replaceChildren(el('h2','Private blog preview'),el('p','Not publicly accessible.'));
  const brand=el('h2',state.design.name);brand.style.color=state.design.accent;preview.append(brand);
  const list=document.createElement('div');list.style.display='grid';list.style.gap='16px';if(state.design.layout!=='Classic')list.style.gridTemplateColumns='repeat(auto-fit,minmax(min(240px,100%),1fr))';
  for(const a of state.articles.filter(a=>a.status==='preview-published')){const item=document.createElement('article');item.className='panel';if(a.image){const img=document.createElement('img');img.src=a.image;img.alt='';img.style.cssText='width:100%;max-height:220px;object-fit:cover;border-radius:8px';item.append(img);}const h=el('h3',a.title);h.style.color=state.design.accent;const copy=el('p',a.body);copy.style.whiteSpace='pre-wrap';item.append(h,el('small',a.category),copy);if(a.cta&&a.url){const link=el('a',a.cta);link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';item.append(link);}list.append(item);}
  if(!list.children.length)list.append(el('p','Publish an article to private preview to see it here.'));preview.append(list);
 }
 async function change(operation,data){if(busy)return false;busy=true;status.textContent='Saving…';try{state=await request(endpoint,{operation,revision:state.revision,data});render();status.textContent='Saved to your private blog workspace.';return true;}catch(e){status.textContent=e.message;return false;}finally{busy=false;}}
 file.onchange=()=>{const f=file.files[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>130000){file.value='';status.textContent='Choose a PNG, JPEG or WebP image under 130 KB for this preview.';return;}reading=true;const reader=new FileReader();reader.onload=()=>{image=String(reader.result);reading=false;};reader.onerror=()=>{reading=false;status.textContent='Image could not be read.';};reader.readAsDataURL(f);};
 async function saveArticle(){if(reading||busy)return false;const previous=new Set(state.articles.map(a=>a.id));const ok=await change('article',{id,title:title.value,category:category.value,body:body.value,seo:seo.value,cta:cta.value,url:url.value,image});if(ok&&!id)id=state.articles.find(a=>!previous.has(a.id))?.id||'';return ok;}
 save.onclick=saveArticle;publish.onclick=async()=>{if(await saveArticle()&&await change('preview-publish',{id}))open('View My Blog');};
 saveDesign.onclick=()=>change('design',{name:name.value,layout:layout.value,accent:accent.value});
 editor.append(button('Start fresh',clear),button('Remove featured image',()=>{image='';file.value='';}));
 for(const b of buttons)b.disabled=false;
 render();
}
