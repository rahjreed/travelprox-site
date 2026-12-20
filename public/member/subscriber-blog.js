export async function connectBlogStudio({root,tools,view,panels,request,url:workspaceUrl=new URL(location.href)}){
 const endpoint='/api/member?action=subscriber-blog';
 const status=document.createElement('p');status.role='status';root.querySelector('.panel').append(status);
 const ad=document.createElement('section');ad.className='panel';ad.style.cssText='border:1px solid #b9914c;padding:24px;margin:20px 0';
 ad.innerHTML='<span class="tag">CALLISTA DIGITAL · BESPOKE DESIGN</span><h2>Go beyond the template.</h2><p>Want a blog built entirely around your professional brand? Callista Digital creates custom websites and blogs with tailored layouts, typography, visual identity and a premium branded experience.</p><p>Custom design is a separate premium service. Request a personalized quote.</p><a class="textlink" href="/dashboard/studio/?workspace=blog&amp;offer=go-beyond">Discover Go Beyond →</a>';
 root.append(ad);
 if(workspaceUrl.searchParams.get('offer')==='go-beyond'){
  root.replaceChildren();
  const page=document.createElement('section');page.className='panel';page.style.cssText='padding:clamp(16px,4vw,40px);border:1px solid #b9914c';
  page.innerHTML='<a class="textlink" href="/dashboard/studio/?workspace=blog">← Back to Blog Studio</a><section style="background:#14243a;color:#f3f5f9;padding:clamp(22px,5vw,48px);border-radius:16px;margin:18px 0"><p style="color:#e6c785;font-size:12px;font-weight:800;letter-spacing:.12em">CALLISTA DIGITAL · BESPOKE DESIGN</p><h1 style="color:#fff;margin:12px 0">Go beyond the template.</h1><p style="color:#e2e8f0;font-size:18px;max-width:650px">Your travel business has its own identity. Give it a website and blog designed around your brand, your audience and your ambitions.</p><p style="color:#e6c785">Custom design. Professional branding. Personal attention.</p></section><h2>Built around you, not a template</h2><div class="grid" id="beyond-benefits"></div><h2>Choose the experience that fits your business</h2><div class="grid"><section class="panel"><h3>TPX Blog Studio</h3><p>Self-service publishing with one professional magazine layout, a consistent color palette and a simple article editor. Ideal for getting started quickly.</p></section><section class="panel" style="border:1px solid #b9914c"><h3>Callista Digital custom blog</h3><p>Individually designed around your brand and goals, with a tailored website and blog experience. Scope, integrations and ongoing support are agreed in your personalized quote.</p></section></div><h2>How it works</h2><p><strong>1. Tell us about your brand.</strong> Share your business, audience and design goals.</p><p><strong>2. Get a personalized proposal.</strong> We discuss your requirements, scope and pricing before you commit.</p><p><strong>3. Bring your brand to life.</strong> Callista Digital builds the agreed custom experience for your review.</p><section class="panel" style="border:1px solid #b9914c;margin-top:24px"><h2>Ready to go beyond?</h2><p>Tell us what you have in mind. There is no automatic purchase or change to your TPX membership.</p><a id="beyond-email" href="mailto:hello@callistadigital.com" style="display:inline-block;background:#e6c785;color:#14243a;padding:14px 20px;border-radius:9px;font-weight:800;text-decoration:none">Email Callista Digital →</a><p><small>hello@callistadigital.com · Opens your email app so you can review and send your inquiry.</small></p></section>';
  const grid=page.querySelector('#beyond-benefits');
  const icon=(d)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('width','32');s.setAttribute('height','32');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.6');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');s.style.color='#b9914c';const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',d);s.append(p);return s;};
  for(const [title,copy,d] of [
   ['Distinctive visual identity','A custom layout, typography and color direction that reflects your business.','M12 3a9 9 0 1 0 0 18h1.5a1.5 1.5 0 0 0 1-2.6 1.5 1.5 0 0 1 1-2.6H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3z M7.5 10h.01 M10 6.5h.01 M15 7h.01 M17.5 11h.01'],
   ['Professional first impression','A cohesive experience designed for your audience across desktop and mobile.','M3 4h18v13H3z M8 21h8 M12 17v4 M3 8h18'],
   ['Content with purpose','Tailored article layouts and calls to action aligned with your travel marketing goals.','M4 3h12l4 4v14H4z M8 11h8 M8 15h8 M8 18h5'],
   ['Room to grow','Discuss custom pages, integrations and future features based on your needs.','M3 3v18h18 M6 16l5-6 4 3 6-8 M16 5h5v5']
  ]){
   const card=document.createElement('section');card.className='panel';const heading=document.createElement('h3'),p=document.createElement('p');heading.textContent=title;p.textContent=copy;card.append(icon(d),heading,p);grid.append(card);
  }
  const comparison=page.querySelectorAll('.grid')[1];
  comparison.children[0].prepend(icon('M4 4h16v16H4z M4 10h16 M10 10v10'));
  comparison.children[1].prepend(icon('M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z'));
  const subject='TPX Go Beyond | Custom blog inquiry';
  const message='Hello Callista Digital,\n\nI am interested in the Go Beyond custom blog service.\n\nBusiness name:\nCurrent website (if any):\nBrand or design goals:\n\nPlease let me know the next steps.\n';
  page.querySelector('#beyond-email').href='mailto:hello@callistadigital.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(message);
  root.append(page);return;
 }
 let state;
 try{state=await request(endpoint);}catch(e){status.textContent='Blog storage unavailable: '+e.message;return;}
 const trialPanel=document.createElement('section');trialPanel.className='panel';trialPanel.style.cssText='border:1px solid #b9914c;margin:16px 0;padding:20px';
 root.querySelector('.panel').after(trialPanel);
 function renderTrial(){
  const t=state.trial;
  if(!t)return;
  trialPanel.replaceChildren();
  const heading=document.createElement('h2');
  const message=document.createElement('p');
  heading.textContent=t.included?'Blog Studio is included with First Class + Arcade':t.paid?'Your Blog Studio subscription is active':t.expired?'Your 30 free days have ended':t.daysRemaining+' days of free Blog Studio access remaining';
  message.textContent=t.included
    ?(t.paid&&!t.cancelScheduled?'Your plan includes Blog Studio. You can cancel your separate Blog Studio renewal below.':'Your First Class + Arcade membership includes Blog Studio at no extra charge.')
    :t.paid
    ?(t.cancelScheduled?'Renewal is canceled. You can edit until the end of your paid billing period.':'Blog Studio renews separately at $19.97/month. You can cancel its renewal here.')
    :t.expired?'Your drafts are saved. Subscribe separately for $19.97/month to unlock editing and publishing.':'Your 30 free days started when you created your TPX account. There is no automatic charge at the end.';
  trialPanel.append(heading,message);
  const returned=workspaceUrl.searchParams.get('blogCheckout')==='success';
  if(returned&&!t.paid&&!t.included){
    const pending=document.createElement('p');pending.textContent='Waiting for Stripe to confirm your Blog Studio payment.';
    const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Check payment status';
    refresh.onclick=async()=>{try{state=await request(endpoint);render();}catch(error){status.textContent=error.message;}};
    trialPanel.append(pending,refresh);
    return;
  }
  if((!t.paid&&(t.included||!t.expired))||t.cancelScheduled)return;
  const action=document.createElement('button');action.type='button';
  action.textContent=t.paid?'Cancel Blog Studio renewal':'Subscribe to Blog Studio · $19.97/month';
  action.disabled=!state.checkoutAvailable;
  action.onclick=async()=>{
   if(t.paid&&!confirm('Cancel Blog Studio renewal? Access continues through the current paid period.'))return;
   if(busy)return;
   busy=true;
   action.disabled=true;
   try{
    const result=await request('/api/billing',{action:t.paid?'blog-cancel':'blog-checkout'});
    if(!t.paid){busy=false;location.assign(result.url);return;}
    state=await request(endpoint);
    render();
   }catch(error){status.textContent=error.message==='blog-checkout-pending'?'A checkout is already being processed. Return here once Stripe confirms it.':error.message;}
   finally{busy=false;action.disabled=false;}
  };
  trialPanel.append(action);
  if(!state.checkoutAvailable){const note=document.createElement('p');note.textContent='Blog Studio checkout is currently unavailable.';trialPanel.append(note);}
 }
 const previewUrl='/dashboard/studio/?workspace=blog&view=website';
 const previewTile=[...tools.children].find(b=>b.querySelector('h3')?.textContent==='View My Blog');
 if(previewTile){
  const link=document.createElement('a');link.className=previewTile.className;link.href=previewUrl;link.target='_blank';link.rel='noopener';link.style.textAlign='left';link.innerHTML=previewTile.innerHTML;link.querySelector('p').textContent='Open your blog as visitors would see it';link.querySelector('.tag').textContent='Open website preview ↗';previewTile.replaceWith(link);
 }
 if(workspaceUrl.searchParams.get('view')==='website'){
  const {renderBlogWebsite}=await import('./subscriber-blog-website.js');
  renderBlogWebsite(root,state);return;
 }
 const editor=panels.get('New Article'),design=panels.get('Blog Settings'),library=panels.get('My Articles'),calendar=panels.get('Publishing Calendar'),preview=panels.get('View My Blog');
 const fields=editor.querySelectorAll('input,textarea'),[title,category,body,file,seo,cta,url]=fields;
 let id='',image='',reading=false,busy=false;
 const buttons=[...editor.querySelectorAll('button'),...design.querySelectorAll('button')];
 const [save,publish,saveDesign]=buttons;
 publish.textContent='Publish to private preview';
 const name=design.querySelector('input');
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 const open=label=>[...tools.children].find(b=>b.querySelector('h3')?.textContent===label)?.click();
 const article=()=>({id,title:title.value,category:category.value,body:body.value,seo:seo.value,cta:cta.value,url:url.value,image});
 let savedArticle=JSON.stringify(article());
 const articleDirty=()=>JSON.stringify(article())!==savedArticle;
 const canReset=()=>!busy&&!reading&&(!articleDirty()||confirm('Discard unsaved article changes?'));
 function clear(){if(!canReset())return false;id='';image='';for(const f of fields)f.value='';savedArticle=JSON.stringify(article());return true;}
 function edit(a){if(!canReset())return;id=a.id;image=a.image;title.value=a.title;category.value=a.category;body.value=a.body;file.value='';seo.value=a.seo;cta.value=a.cta;url.value=a.url;savedArticle=JSON.stringify(article());open('New Article');}
 function render(){
  renderTrial();
  name.value=state.design.name;
  library.replaceChildren(el('h2','My Articles'),button('New article',()=>{if(clear())open('New Article');}));
  if(!state.articles.length)library.append(el('p','No articles yet.'));
  for(const a of state.articles){const row=document.createElement('section');row.className='panel';row.append(el('h3',a.title),el('p',a.status==='preview-published'?'Published to private preview':a.status),button('Edit',()=>edit(a)),button('Delete',()=>{if(confirm('Delete this article?'))change('delete',{id:a.id});}));library.append(row);}
  calendar.replaceChildren(el('h2','Publishing Calendar'),el('p','Preview schedule only. Automatic public publication is not connected.'));
  for(const a of state.articles){const row=document.createElement('div'),date=document.createElement('input');date.type='datetime-local';if(a.scheduled){const d=new Date(a.scheduled);date.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}row.append(el('h3',a.title),date,button('Save schedule',()=>{if(!date.value){status.textContent='Choose a date and time.';return;}change('schedule',{id:a.id,date:new Date(date.value).toISOString()});}));calendar.append(row);}
  preview.replaceChildren(el('h2','Private blog preview'),el('p','Not publicly accessible.'));
  const brand=el('h2',state.design.name);brand.style.color='#b9914c';preview.append(brand);
  const list=document.createElement('div');list.style.display='grid';list.style.gap='16px';list.style.gridTemplateColumns='repeat(auto-fit,minmax(min(240px,100%),1fr))';
  for(const a of state.articles.filter(a=>a.status==='preview-published')){const item=document.createElement('article');item.className='panel';if(a.image){const img=document.createElement('img');img.src=a.image;img.alt='';img.style.cssText='width:100%;max-height:220px;object-fit:cover;border-radius:8px';item.append(img);}const h=el('h3',a.title);h.style.color='#b9914c';const copy=el('p',a.body);copy.style.whiteSpace='pre-wrap';item.append(h,el('small',a.category),copy);if(a.cta&&a.url){const link=el('a',a.cta);link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';item.append(link);}list.append(item);}
  if(!list.children.length)list.append(el('p','Publish an article to private preview to see it here.'));preview.append(list);
  const allowed=state.trial?.canEdit!==false;
  for(const b of [...buttons,...editor.querySelectorAll('button'),...library.querySelectorAll('button'),...calendar.querySelectorAll('button')])b.disabled=!allowed;
  for(const field of [...fields,name,...calendar.querySelectorAll('input')])field.disabled=!allowed;
 }
 async function change(operation,data){if(busy)return false;busy=true;status.textContent='Saving…';try{state={...await request(endpoint,{operation,revision:state.revision,data}),checkoutAvailable:state.checkoutAvailable};render();status.textContent=operation==='request-upgrade'?'Interest saved. No payment was taken.':'Saved to your private blog workspace.';return true;}catch(e){status.textContent=e.message;return false;}finally{busy=false;}}
 file.onchange=()=>{const f=file.files[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>130000){file.value='';status.textContent='Choose a PNG, JPEG or WebP image under 130 KB for this preview.';return;}reading=true;const reader=new FileReader();reader.onload=()=>{image=String(reader.result);reading=false;};reader.onerror=()=>{reading=false;status.textContent='Image could not be read.';};reader.readAsDataURL(f);};
 async function saveArticle(){if(reading||busy)return false;const previous=new Set(state.articles.map(a=>a.id));const snapshot=article();const ok=await change('article',snapshot);if(ok){if(!id)id=state.articles.find(a=>!previous.has(a.id))?.id||'';savedArticle=JSON.stringify({...snapshot,id});}return ok;}
 save.onclick=saveArticle;publish.onclick=async()=>{if(await saveArticle()&&await change('preview-publish',{id}))location.assign(previewUrl);};
 saveDesign.onclick=()=>change('design',{name:name.value});
 editor.append(button('Start fresh',clear),button('Remove featured image',()=>{image='';file.value='';}));
 for(const b of buttons)b.disabled=false;
 render();
 return ()=>({busy:busy||reading,dirty:articleDirty()||name.value!==state.design.name});
}
