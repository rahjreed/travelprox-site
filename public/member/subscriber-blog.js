import {appendArticleBody} from './blog-article-body.js';
import {prepareBlogImage} from './blog-image.js';
import {prepareArticleForSave} from './blog-article-fields.js';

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
 try{state=await request(workspaceUrl.searchParams.get('view')==='website'?endpoint+'&preview=1':endpoint);}catch(e){status.textContent='Blog storage unavailable: '+e.message;return;}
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
 const editor=panels.get('New Article'),design=panels.get('Blog Settings'),library=panels.get('My Articles'),calendar=panels.get('Publishing Calendar'),analytics=panels.get('Blog Analytics');
 const field=name=>editor.querySelector('[name="'+name+'"]');
 const [title,category,body,file,alt,seo,cta,url]=['title','category','body','image','imageAlt','seo','cta','url'].map(field);
 const fields=[title,category,body,file,alt,seo,cta,url];
 const editorStatus=editor.querySelector('.blog-article-status');
 editorStatus.id='blog-article-feedback';
 let invalidArticleField=null;
 function clearArticleIssue(){
  if(!invalidArticleField)return;
  invalidArticleField.removeAttribute('aria-invalid');
  invalidArticleField.removeAttribute('aria-describedby');
  invalidArticleField.setCustomValidity('');
  invalidArticleField=null;
  editorStatus.textContent='';
 }
 function showArticleIssue(issue){
  clearArticleIssue();
  invalidArticleField=field(issue.field);
  invalidArticleField.setAttribute('aria-invalid','true');
  invalidArticleField.setAttribute('aria-describedby',editorStatus.id);
  invalidArticleField.setCustomValidity(issue.message);
  editorStatus.textContent=issue.message;
  invalidArticleField.focus();
  invalidArticleField.reportValidity();
 }
 for(const input of fields)input.addEventListener('input',()=>{if(invalidArticleField===input)clearArticleIssue();});
 let id='',image='',reading=false,busy=false;
 const save=editor.querySelector('[data-save-article]'),privatePreview=editor.querySelector('[data-preview-article]');
 const saveDesign=design.querySelector('button');
 const buttons=[save,privatePreview,saveDesign];
 const name=design.querySelector('[name="name"]'),aboutHeading=design.querySelector('[name="aboutHeading"]'),aboutBio=design.querySelector('[name="aboutBio"]');
 const profileFile=design.querySelector('[name="profilePhoto"]'),profileAlt=design.querySelector('[name="profilePhotoAlt"]'),signature=design.querySelector('[name="signature"]');
 const settingsFields=[name,aboutHeading,aboutBio,profileFile,profileAlt,signature];
 let profilePhoto=state.design.profilePhoto||'',readingProfile=false;
 function fillSettings(){
  name.value=state.design.name;
  aboutHeading.value=state.design.aboutHeading||'About Me';
  aboutBio.value=state.design.aboutBio||'';
  profileAlt.value=state.design.profilePhotoAlt||'';
  signature.value=state.design.signature||'';
 }
 fillSettings();
 const settingsDirty=()=>name.value!==state.design.name||aboutHeading.value!==(state.design.aboutHeading||'About Me')||aboutBio.value!==(state.design.aboutBio||'')
  ||profilePhoto!==(state.design.profilePhoto||'')||profileAlt.value!==(state.design.profilePhotoAlt||'')||signature.value!==(state.design.signature||'');
 const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 const inbox=panels.get('Blog Inquiries');
 const inboxTile=[...tools.children].find(tile=>tile.querySelector('h3')?.textContent==='Blog Inquiries');
 const inboxStatus=el('p','');inboxStatus.role='status';
 const inquiryRows=el('div','');
 let inquiryCursor='',inquiriesLoading=false;
 async function loadInquiries(reset){
  if(inquiriesLoading)return;
  inquiriesLoading=true;moreInquiries.disabled=true;
  if(reset){inquiryRows.replaceChildren();inquiryCursor='';}
  inboxStatus.textContent='Loading inquiries…';
  try{
   const result=await request(endpoint+'&inquiries=1'+(inquiryCursor?'&after='+encodeURIComponent(inquiryCursor):''));
   for(const inquiry of result.inquiries){
    const row=el('article','');row.className='panel';
    const title=el('h3',inquiry.name),email=el('a',inquiry.email);
    email.href='mailto:'+encodeURIComponent(inquiry.email).replace('%40','@');
    const message=el('p',inquiry.message);message.style.whiteSpace='pre-wrap';
    row.append(title,email,el('p',inquiry.article+' · '+new Date(inquiry.createdAt).toLocaleDateString()),message);
    inquiryRows.append(row);
   }
   inquiryCursor=result.next||'';
   moreInquiries.hidden=!inquiryCursor;
   inboxStatus.textContent=inquiryRows.childElementCount?'':'No inquiries yet. Readers can send trip requests from your published blog.';
  }catch{
   inboxStatus.textContent='Inquiries could not be loaded. Reopen this panel to try again.';
  }finally{inquiriesLoading=false;moreInquiries.disabled=false;}
 }
 const moreInquiries=button('Load more inquiries',()=>loadInquiries(false));moreInquiries.hidden=true;
 inbox.append(inboxStatus,inquiryRows,moreInquiries);
 inboxTile.addEventListener('click',()=>loadInquiries(true));
 const profilePreview=el('img','');
 profilePreview.alt='';
 profilePreview.style.cssText='display:block;width:108px;height:108px;object-fit:cover;border-radius:50%;margin:8px 0';
 const profileStatus=el('p','');profileStatus.role='status';
 const removeProfile=button('Remove About photo',()=>{
  if(readingProfile||busy)return;
  profilePhoto='';profileAlt.value='';profileFile.value='';
  profileStatus.textContent='Save settings to remove this photo.';
  refreshProfilePhoto();
 });
 function refreshProfilePhoto(){
  if(profilePhoto)profilePreview.src=profilePhoto;
  else profilePreview.removeAttribute('src');
  profilePreview.style.display=profilePhoto?'block':'none';
  removeProfile.hidden=!profilePhoto;
  removeProfile.disabled=readingProfile||state.trial?.canEdit===false;
 }
 profileFile.closest('label').after(profilePreview,removeProfile,profileStatus);
 profileFile.onchange=async()=>{
  const selected=profileFile.files[0];
  if(!selected||readingProfile||busy){profileFile.value='';return;}
  readingProfile=true;saveDesign.disabled=true;removeProfile.disabled=true;
  profileStatus.textContent='Preparing your photo…';
  try{
   profilePhoto=await prepareBlogImage(selected,{maxSide:640,encodedLimit:80000});
   profileStatus.textContent='Photo ready. Save settings to use it on your blog.';
  }catch(error){profileStatus.textContent=error.message;}
  finally{
   readingProfile=false;profileFile.value='';saveDesign.disabled=state.trial?.canEdit===false;refreshProfilePhoto();
  }
 };
 refreshProfilePhoto();
 const open=label=>[...tools.children].find(b=>b.querySelector('h3')?.textContent===label)?.click();
 const article=()=>({id,title:title.value,category:category.value,body:body.value,seo:seo.value,cta:cta.value,url:url.value,image,imageAlt:alt.value.trim()});
 let savedArticle=JSON.stringify(article());
 const articleDirty=()=>JSON.stringify(article())!==savedArticle;
 const canReset=()=>!busy&&!reading&&(!articleDirty()||confirm('Discard unsaved article changes?'));
 const illustration=el('img');
 illustration.className='blog-editor-cover';
 const imageStatus=el('p');imageStatus.role='status';
 file.closest('label').after(imageStatus,illustration);
 const articlePreview=el('details');
 articlePreview.append(el('summary','Preview article formatting'));
 const sample=el('article');sample.style.cssText='max-width:660px;padding:20px 0;line-height:1.7';
 articlePreview.className='blog-editor-format-preview';
 articlePreview.append(sample);editor.querySelector('.blog-article-writing').append(articlePreview);
 function reflect(){
  illustration.hidden=!image;
  removeImage.hidden=!image;
  if(image){illustration.src=image;illustration.alt=alt.value.trim();}
  else illustration.removeAttribute('src');
  sample.replaceChildren(el('h1',title.value||'Article title'));
  appendArticleBody(sample,body.value);
 }
 const format=el('div');
 format.className='blog-editor-format';
 const insertHeading=(marker,label)=>button(label,()=>{
  const {selectionStart:start,selectionEnd:end,value}=body;
  const selected=value.slice(start,end).trim()||'Heading text';
  const before=start>0&&!value.slice(0,start).endsWith('\n')?'\n\n':'';
  const after=end<value.length&&!value.slice(end).startsWith('\n')?'\n\n':'\n';
  body.setRangeText(before+marker+selected+after,start,end,'end');
  body.focus();body.setSelectionRange(start+before.length+marker.length,start+before.length+marker.length+selected.length);
  reflect();
 });
 format.append(insertHeading('## ','Add section heading (H2)'),insertHeading('### ','Add subheading (H3)'));
 body.closest('label').before(format);
 for(const el of [title,body,alt])el.addEventListener('input',reflect);

 function clear(){
  if(!canReset())return false;
  id='';image='';clearArticleIssue();editorStatus.textContent='';for(const f of fields)f.value='';
  imageStatus.textContent='';reflect();savedArticle=JSON.stringify(article());return true;
 }
 async function edit(a){
  if(!canReset())return;
  let photo=a.image||'';
  if(a.hasImage){
   reading=true;
   try{photo=(await request(endpoint+'&articleImage='+encodeURIComponent(a.id))).image;}
   catch(error){status.textContent='Could not load the featured image. '+error.message;return;}
   finally{reading=false;}
  }
  clearArticleIssue();editorStatus.textContent='';
  id=a.id;image=photo;title.value=a.title;category.value=a.category;body.value=a.body;file.value='';alt.value=a.imageAlt||'';seo.value=a.seo;cta.value=a.cta;url.value=a.url;
  imageStatus.textContent='';reflect();savedArticle=JSON.stringify(article());open('New Article');
 }
 const libraryStatus=el('p','');libraryStatus.className='blog-library-status';libraryStatus.role='status';
 const publicArticle=(a,text='Open public article')=>{
  const link=el('a',text);
  link.href=state.publicUrl+'&article='+encodeURIComponent(a.id);link.target='_blank';link.rel='noopener';
  return link;
 };
 function articleCard(a,live,label){
  const row=el('section');row.className='panel blog-library-card';row.dataset.articleId=a.id;
  const heading=el('h3',a.title);
  const actions=el('div');actions.className='blog-library-actions';
  const articleLink=publicArticle(a,'View article');
  if(!live)articleLink.href=previewUrl+'&article='+encodeURIComponent(a.id);
  articleLink.className='blog-library-link';
  if(!live)articleLink.title='Open a private preview';
  const rename=button('Edit title',()=>{
   heading.hidden=true;actions.hidden=true;renameForm.hidden=false;nameField.focus();nameField.select();
  });
  rename.dataset.renameArticle='';
  const editArticle=button('Edit article',()=>edit(a));
  const remove=button('Delete',()=>{if(confirm('Delete this article and remove any public version?'))void change('delete',{id:a.id},libraryStatus);});
  remove.classList.add('blog-library-delete');
  actions.append(articleLink,rename,editArticle,remove);
  const renameForm=el('form');renameForm.className='blog-library-rename';renameForm.hidden=true;
  const titleLabel=el('label','Article title'),nameField=el('input');
  nameField.value=a.title;nameField.maxLength=140;nameField.required=true;titleLabel.append(nameField);
  const saveTitle=el('button','Save title');saveTitle.type='submit';
  const cancel=button('Cancel',()=>{
   renameForm.hidden=true;heading.hidden=false;actions.hidden=false;nameField.value=a.title;renameStatus.textContent='';rename.focus();
  });
  const renameStatus=el('p','');renameStatus.role='status';
  const renameActions=el('div');renameActions.className='blog-library-actions';renameActions.append(saveTitle,cancel);
  renameForm.append(titleLabel,renameActions,renameStatus);
  renameForm.onsubmit=async event=>{
   event.preventDefault();
   const newTitle=nameField.value.trim();
   if(!newTitle){renameStatus.textContent='Add an article title.';nameField.focus();return;}
   if(newTitle===a.title){cancel.click();return;}
   for(const control of [saveTitle,cancel,nameField])control.disabled=true;
   try{
    if(!await change('rename-article',{id:a.id,title:newTitle},renameStatus))return;
    if(id===a.id){
     if(title.value===a.title)title.value=newTitle;
     const baseline=JSON.parse(savedArticle);
     if(baseline.id===id){baseline.title=newTitle;savedArticle=JSON.stringify(baseline);}
     reflect();
    }
    libraryStatus.textContent='Article title saved.';
    library.querySelector('[data-article-id="'+a.id+'"] [data-rename-article]')?.focus();
   }finally{for(const control of [saveTitle,cancel,nameField])control.disabled=false;}
  };
  row.append(heading,el('p',label),actions,renameForm);
  return row;
 }

 function render(){
  renderTrial();
  const libraryActions=el('div');libraryActions.className='blog-library-actions blog-library-toolbar';
  libraryActions.append(button('New article',()=>{if(clear())open('New Article');}));
  if(state.publicUrl){
   const link=el('a','Open public blog');link.href=state.publicUrl;link.target='_blank';link.rel='noopener';link.className='blog-library-link';libraryActions.append(link);
  }
  library.replaceChildren(el('h2','My Articles'),libraryActions,libraryStatus);
  calendar.replaceChildren(el('h2','Publishing Calendar'),el('p','Scheduled articles become public at the date and time you choose. Times are shown in your local time zone.'));
  if(!state.articles.length){library.append(el('p','No articles yet.'));calendar.append(el('p','Save an article draft to schedule it.'));}
  const sorted=[...state.articles].sort((a,b)=>(a.publication?.publishAt||'9999').localeCompare(b.publication?.publishAt||'9999'));
  for(const a of sorted){
   const live=a.publication&&Date.parse(a.publication.publishAt)<=Date.now();
   const label=live?'Published':a.publication?'Scheduled for '+new Date(a.publication.publishAt).toLocaleString():a.status==='preview-published'?'Private preview':'Draft';
   library.append(articleCard(a,live,label));
   const card=el('section');card.className='panel';
   card.append(el('h3',a.title),el('p',a.publication?(live?'Published ':'Scheduled for ')+new Date(a.publication.publishAt).toLocaleString():label));
   if(live)card.append(publicArticle(a));
   else{
    const label=el('label','Publish on ');
    const date=el('input');date.type='datetime-local';label.append(date);
    if(a.publication){const d=new Date(a.publication.publishAt);date.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
    card.append(label,button(a.publication?'Update schedule':'Schedule publication',()=>{
     if(!date.value||Date.parse(date.value)<=Date.now()){status.textContent='Choose a future date and time.';return;}
     if(confirm('Make this article public at the selected time?'))void change('schedule-public',{id:a.id,date:new Date(date.value).toISOString()});
    }));
   }
   if(a.publication)card.append(button(live?'Unpublish article':'Cancel schedule',()=>{
    if(confirm(live?'Remove this article from the public blog?':'Cancel this publication schedule?'))void change('unpublish',{id:a.id});
   }));
   calendar.append(card);
  }
  const stats=state.analytics||{};
  analytics.replaceChildren(el('h2','Blog Analytics'),el('p','Counts activity on your public blog. Private previews are excluded.'));
  const metrics=el('div');metrics.className='grid';
  for(const [label,value]of [['Article views',stats.views],['Offer-link clicks',stats.clicks]]){
   const card=el('section');card.className='panel';card.append(el('h3',label),el('p',String(value||0)));metrics.append(card);
  }
  analytics.append(metrics);
  if(!state.articles.some(a=>a.publication&&Date.parse(a.publication.publishAt)<=Date.now())){
   analytics.append(el('p','Publish an article to start tracking reader activity.'));
  }
  for(const a of state.articles.filter(a=>stats.articles?.[a.id])){
   const counts=stats.articles[a.id],row=el('section');row.className='panel';
   row.append(el('h3',a.title),el('p',counts.views+' views · '+counts.clicks+' offer-link clicks'));analytics.append(row);
  }
  const allowed=state.trial?.canEdit!==false;
  for(const b of [...buttons,...editor.querySelectorAll('button'),...library.querySelectorAll('button'),...calendar.querySelectorAll('button')])b.disabled=!allowed;
  for(const field of [...fields,...settingsFields,...calendar.querySelectorAll('input')])field.disabled=!allowed;
  saveDesign.disabled=!allowed||readingProfile;
  refreshProfilePhoto();
 }
 async function change(operation,data,destination){
  if(busy)return false;
  busy=true;
  const feedback=destination||(view.contains(editor)?editorStatus:status);
  feedback.textContent='Saving…';
  try{
   state={...await request(endpoint,{operation,revision:state.revision,data}),checkoutAvailable:state.checkoutAvailable};
   render();
   feedback.textContent='Saved to your private blog workspace.';
   return true;
  }catch(e){
   feedback.textContent={
    'image-hosting-unavailable':'Image hosting is temporarily unavailable. Please try again shortly.',
    'invalid-blog-title':'Enter an article title between 1 and 140 characters.',
    'invalid-blog-data':'Some article details could not be saved. Check the fields and try again.',
    'preview-article-limit':'This blog has reached its 20-article limit. Remove an unused draft to make room.',
    'save-conflict':'This blog changed in another tab. Copy any unsaved work before refreshing.'
   }[e.message]||e.message;
   return false;
  }finally{busy=false;}
 }
 file.onchange=async()=>{
  const selected=file.files[0];
  if(!selected)return;
  if(reading){file.value='';return;}
  reading=true;
  imageStatus.textContent='Preparing your image…';
  try{
   image=await prepareBlogImage(selected);
   reflect();imageStatus.textContent='Image ready. Save the article to keep it.';
  }catch(error){imageStatus.textContent=error.message;}
  finally{file.value='';reading=false;}
 };
 async function saveArticle(){
  if(reading||busy)return false;
  clearArticleIssue();
  const snapshot=article();
  const {article:valid,issue}=prepareArticleForSave(snapshot);
  if(issue){showArticleIssue(issue);return false;}
  const previous=new Set(state.articles.map(a=>a.id));
  if(!await change('article',valid))return false;
  if(!id)id=state.articles.find(a=>!previous.has(a.id))?.id||'';
  if(url.value===snapshot.url)url.value=valid.url;
  savedArticle=JSON.stringify({...snapshot,url:valid.url,id});
  return true;
 }
 save.onclick=saveArticle;
 privatePreview.onclick=async()=>{if(await saveArticle()&&await change('preview-publish',{id}))location.assign(previewUrl);};
 const publish=button('Publish now',async()=>{
  if(busy||reading||!confirm('Publish this article to your public blog?'))return;
  if(await saveArticle()&&await change('publish',{id})){open('My Articles');status.textContent='Published to your public blog.';}
 });
 publish.className='blog-editor-secondary';privatePreview.after(publish);
 saveDesign.onclick=async()=>{
  if(readingProfile||busy)return;
  const photo=profilePhoto;
  const data={name:name.value,aboutHeading:aboutHeading.value,aboutBio:aboutBio.value,profilePhotoAlt:profileAlt.value,signature:signature.value};
  if(photo!==(state.design.profilePhoto||''))data.profilePhoto=photo;
  if(!await change('design',data))return;
  profilePhoto=state.design.profilePhoto||'';
  if(name.value===data.name&&aboutHeading.value===data.aboutHeading&&aboutBio.value===data.aboutBio
   &&profileAlt.value===data.profilePhotoAlt&&signature.value===data.signature)fillSettings();
  profileStatus.textContent='';
  status.textContent='Blog settings saved.';
  refreshProfilePhoto();
 };
 const reset=button('Start fresh',clear);reset.className='blog-editor-secondary';
 editor.querySelector('.blog-article-actions').append(reset);
 const removeImage=button('Remove featured image',()=>{
  if(reading)return;
  image='';alt.value='';file.value='';imageStatus.textContent='';reflect();
 });
 removeImage.className='blog-editor-secondary';illustration.after(removeImage);
 for(const b of buttons)b.disabled=false;
 reflect();
 render();
 return ()=>({busy:busy||reading||readingProfile,dirty:articleDirty()||settingsDirty()});
}
