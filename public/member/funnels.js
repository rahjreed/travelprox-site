import {request} from './client.js';
import {vacationFitTemplate,vacationFitDraft} from './premium-funnel-template.js';
const root='/dashboard/business/funnel-library/';
const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;parent?.append(n);return n;};
const link=(text,url,parent)=>{const n=el('a',text,parent);n.href=url;n.className='textlink';return n;};
const button=(text,parent,fn)=>{const n=el('button',text,parent);n.type='button';n.onclick=fn;return n;};
const call=(operation,input={})=>request('/api/member',{action:'funnel',operation,...input});
const op=()=>crypto.randomUUID();
const field=(title,parent)=>{const label=el('label',title,parent),input=el('input','',label);input.required=true;return input;};
const editorUrl=(id,quiz=false)=>'/dashboard/business/'+(quiz?'funnels/':'website/')+'?funnel='+encodeURIComponent(id);
const problems={'premium-template-required':'Vacation Fit requires Business Class or higher. Your saved work is retained.','image-hosting-unavailable':'Image hosting is temporarily unavailable. Your funnel draft is saved. Try publishing again shortly.','funnel-publishing-limit':'Your published funnel allowance is full. Use Swap Funnel to replace a live funnel.','funnel-draft-limit':'Your workspace has reached its 25-draft storage limit. Contact support for help retaining or exporting your work.','funnel-not-ready':'Save a website and a complete quiz before publishing this funnel.','funnel-path-unavailable':'That path is already reserved in your workspace. Choose another.','save-conflict':'This funnel changed in another session. Reload before continuing.','invalid-funnel-path':'Use up to 60 letters, numbers or single hyphens.','reserved-funnel-path':'That path is reserved. Choose another.','plan-feature-required':'Custom domains and white labeling require Business Class or First Class. In Brand Studio, you can adjust these settings before publishing on your current plan.'};
const message=error=>problems[error.message]||error.message;

export async function funnelLibrary(main,navigate){
 const header=main.querySelector('header');main.replaceChildren(header);main.classList.add('funnel-library');
 const hero=el('section',undefined,main);hero.className='hero';el('div','YOUR MARKETING DESTINATIONS',hero).className='eyebrow';el('h1','My Funnels',hero);el('p','One address. Independent destinations. Your primary website stays at the root.',hero);
 link('Arcade Campaign Studio','/dashboard/studio/arcade/',hero);
 const body=el('section',undefined,main);body.className='panel';const status=el('p','Loading your funnels…',body);status.role='status';
 let library,busy=false;
 let domains;
 const run=async fn=>{if(busy)return;busy=true;body.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn();await render();}catch(error){status.textContent=message(error);}finally{busy=false;body.querySelectorAll('button').forEach(b=>b.disabled=b.dataset.locked==='true');}};
 async function render(){
  library=await request('/api/member?action=funnels');body.replaceChildren(status);status.textContent='';
  if(library.limit===0){
   el('p','Launch keeps your saved websites and funnels available for private preview. Your quizzes, leads and domain reservations are retained. Economy or above is required to create, edit or publish website funnels.',body);
   link('Review your membership','/dashboard/account/',body);
  }
  try{domains=await request('/api/member?action=domain-settings');}catch{domains=null;}
  const premiumCard=el('section',undefined,body);premiumCard.className='panel';
  el('h2','Vacation Fit',premiumCard);
  el('p','A premium travel landing page with a story, a quick quiz and personal results. Business Class and above.',premiumCard);
  const premiumActions=el('div',undefined,premiumCard);premiumActions.className='card-actions';
  button('Preview template',premiumActions,previewPremium);
  if(!library.migrationRequired&&library.premiumTemplates&&library.items.length<library.draftLimit){
   button('Create Vacation Fit funnel',premiumActions,()=>create(undefined,vacationFitTemplate));
  }else if(!library.premiumTemplates){
   link('View membership options','/dashboard/account/',premiumActions);
  }
  if(library.migrationRequired&&library.limit===0){
   if(library.legacyPreviewAvailable)link('Privately preview saved website','/dashboard/business/website/preview/',body);
   else el('p','No previously saved website is available to preview.',body);
   return;
  }
  if(library.migrationRequired){
   el('h2','Your saved work is safe',body);el('p','Workspace setup could not finish safely. Retry below, or contact support if it still needs review. Your saved content and publication links have not been changed.',body);
   button('Retry workspace setup',body,()=>run(()=>call('migrate')));return;
  }
  const visible=library.items.filter(item=>!(item.emptyPrimary&&item.revision===0&&item.status==='draft'));
  if(!visible.length){el('h2','Create Your First Funnel',body);el('p','Start with your primary website and connected quiz. Nothing is published until you choose to publish it.',body);link('Create Your First Funnel','/dashboard/business/website/',body);return;}
  el('p',library.published+' / '+library.limit+' publishing slots · '+library.items.length+' / '+library.draftLimit+' saved funnels',body);
  if(library.arcadePublished)el('p',library.websitePublished+' website funnels + '+library.arcadePublished+' arcade campaigns share this allowance. Manage game publications in Arcade Campaign Studio.',body);
  el('p','Drafts use no publishing slots. Publishing includes the website, quiz, results and calls to action together.',body);
  if(library.limit>0){link('Manage standalone quizzes','/dashboard/business/funnels/',body);el('span',' · ',body);}
  link('Domains & your TPX address','/dashboard/business/domains/',body);
  const cards=el('div',undefined,body);cards.className='dx2-funnel-grid';
  for(const item of visible){
   const card=el('section',undefined,cards);card.className='panel';el('h2',item.name+(item.root?' · Primary website':''),card);el('p',item.root?'/':'/'+item.slug,card);
   el('p',item.active?'Published':item.paused?'Paused by membership limit':'Draft',card).className='publication-status';
   if(item.active)for(const address of [domains?.subscriber?.domain,domains?.custom?.domain])if(address?.effectiveConnected){const url='https://'+address.hostname+(item.root?'/':'/'+item.slug);link(url,url,card);button('Copy funnel URL',card,async()=>{try{await navigator.clipboard.writeText(url);status.textContent='Funnel URL copied.';}catch{const copy=field('Copy this funnel URL',card);copy.value=url;copy.readOnly=true;copy.focus();copy.select();}});}
   const actions=el('div',undefined,card);actions.className='card-actions';if(library.limit>0){link('Edit website',editorUrl(item.id),actions);link('Edit quiz & results',editorUrl(item.id,true),actions);}
   link('Privately preview saved website','/dashboard/business/website/preview/?funnel='+encodeURIComponent(item.id),actions);
   if(item.active){link('Open published funnel','/p/?id='+item.site,actions);button('Publish saved changes',actions,()=>run(()=>call('publish',{id:item.id,revision:item.revision,operationId:op()})));button('Unpublish',actions,()=>{if(confirm('Unpublish '+item.name+'? Saved content and leads will remain. A retained funnel paused by your membership may take the available slot.'))run(()=>call('unpublish',{id:item.id,revision:item.revision,operationId:op()}));});}
   else if(item.paused){const selectSlot=button('Use a publishing slot',actions,()=>run(()=>call('priority',{ids:[item.id,...library.items.filter(x=>x.active).map(x=>x.id)].slice(0,library.limit),manifestRevision:library.manifestRevision})));selectSlot.disabled=library.limit===0;selectSlot.dataset.locked=String(selectSlot.disabled);}
   else{const b=button(library.published>=library.limit&&library.limit>0?'Swap Funnel':'Publish prepared draft',actions,()=>{if(library.published>=library.limit)swap(item);else run(()=>call('publish',{id:item.id,revision:item.revision,operationId:op()}));});b.disabled=library.limit===0;b.dataset.locked=String(library.limit===0);}
   const duplicate=button('Duplicate draft',actions,()=>create(item));duplicate.disabled=library.limit===0;duplicate.dataset.locked=String(library.limit===0);
   if(!item.root&&library.limit>0)button('Change URL path',actions,()=>rename(item));
  }
  const createButton=button('+ Create Funnel',body,()=>create());createButton.disabled=library.limit===0||library.items.length>=library.draftLimit;createButton.dataset.locked=String(createButton.disabled);
 }
 function dialog(title){const d=el('dialog',undefined,main);d.className='panel';el('h2',title,d);button('Close',d,()=>d.close());d.onclose=()=>d.remove();d.showModal();return d;}
 function previewPremium(){
  const sample=vacationFitDraft('Your Travel Brand');
  const d=dialog('Vacation Fit template preview');
  el('p','Sample content. Business Class and above can customize the page, questions and results.',d);
  el('h3',sample.website.tagline,d);el('p',sample.website.bio,d);
  const details=el('details',undefined,d);el('summary','Preview the starter quiz and results',details);
  for(const question of sample.quiz.questions)el('p',question.text,details);
  for(const result of sample.quiz.results){el('h3',result.title,details);el('p',result.description,details);}
  if(!library.migrationRequired&&library.premiumTemplates&&library.items.length<library.draftLimit)button('Create Vacation Fit funnel',d,()=>{d.close();create(undefined,vacationFitTemplate);});
 }
 function create(source,template){const d=dialog(source?'Duplicate into an independent draft':template?'Create a Vacation Fit funnel':'Create an independent funnel'),form=el('form',undefined,d),name=field('Funnel name',form),slug=field('URL path',form);name.maxLength=100;slug.maxLength=60;slug.placeholder='greece';el('p','Examples: /greece, /africa, /china. The same path works on your connected addresses.',form);const submit=el('button','Create draft',form),feedback=el('p','',form);feedback.role='status';form.onsubmit=async event=>{event.preventDefault();submit.disabled=true;try{const result=await call('create',{name:name.value,slug:slug.value,operationId:op(),...(source?{sourceId:source.id}:template?{template}:{})});navigate(editorUrl(result.id));}catch(error){feedback.textContent=message(error);submit.disabled=false;}};}
 function rename(item){const d=dialog('Change funnel URL path'),form=el('form',undefined,d),slug=field('New URL path',form);slug.maxLength=60;slug.value=item.slug;el('p','The old path will stop working and remain reserved. Your stable TPX publication link and lead history will stay intact.',form);const submit=el('button','Confirm path change',form),feedback=el('p','',form);feedback.role='status';form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await call('rename',{id:item.id,revision:item.revision,slug:slug.value});d.close();await render();}catch(error){feedback.textContent=message(error);submit.disabled=false;}};}
 function swap(item){
  const d=dialog('Swap Funnel'),form=el('form',undefined,d),label=el('label','Currently published funnel to replace',form),select=el('select',undefined,label);select.required=true;
  for(const current of library.items.filter(x=>x.active)){const option=el('option',current.name+(current.root?' (root website)':' /'+current.slug),select);option.value=current.id;}
  el('p','Publish “'+item.name+'” and unpublish the selected funnel in one operation. Neither funnel, its saved content nor its leads will be deleted. The outgoing public destination will stop serving.',form);
  const consent=el('label','',form),check=el('input','',consent);check.type='checkbox';check.required=true;consent.append(document.createTextNode('I confirm this publishing swap.'));
  const submit=el('button','Confirm Swap Funnel',form),feedback=el('p','',form);feedback.role='status';const operationId=op();form.onsubmit=async e=>{e.preventDefault();if(!form.reportValidity())return;submit.disabled=true;try{const outgoing=library.items.find(x=>x.id===select.value);await call('swap',{id:item.id,outgoingId:outgoing.id,revision:item.revision,outgoingRevision:outgoing.revision,operationId});d.close();await render();}catch(error){feedback.textContent=message(error);submit.disabled=false;}};
 }
 await render();
}

export async function prepareFunnelEditor(state,{main=document.querySelector('main'),url=new URL(location.href),signal,navigate}={}){
 const path=url.pathname;
 const byId=id=>main.querySelector('#'+id);
 const id=url.searchParams.get('funnel')||'primary',library=await request('/api/member?action=funnels&id='+encodeURIComponent(id));
 if(library.migrationRequired){if(id!=='primary')throw Error('Enable My Funnels before editing this destination.');return null;}
 const ctx={id,revision:library.selected.revision,draft:library.draft,library};if(!signal)window.tpxFunnelContext=ctx;
 const standalone=structuredClone(state.quizzes.data);state.website={data:ctx.draft.website,revision:ctx.revision};state.quizzes={data:ctx.draft.quiz?[ctx.draft.quiz]:[],revision:ctx.revision};
 return {
  context:ctx,
  async save(key,value,cache){
   if(library.limit===0||path.includes('/preview/'))throw Error('This is a private read-only preview. Economy or above is required to edit.');
   const parsed=JSON.parse(value);if(key==='tpx-quiz-drafts-v1'&&(!Array.isArray(parsed)||parsed.length>1))throw Error('Each funnel has one independent quiz. Use My Funnels for another destination.');
   const data={website:key==='tpx-brand-demo-v1'?parsed:ctx.draft.website,quiz:key==='tpx-quiz-drafts-v1'?(parsed[0]||null):ctx.draft.quiz};
   const result=await call('save',{id,revision:ctx.revision,data});ctx.revision=result.revision;ctx.draft={...data,revision:ctx.revision};
   state.website={data:data.website,revision:ctx.revision};state.quizzes={data:data.quiz?[data.quiz]:[],revision:ctx.revision};cache['tpx-brand-demo-v1']=data.website;cache['tpx-quiz-drafts-v1']=state.quizzes.data;
   (signal?main:window).dispatchEvent(new CustomEvent('tpx:state-saved',{detail:key==='tpx-brand-demo-v1'?'website':'quizzes'}));return {data:parsed,revision:ctx.revision};
  },
  mount(storage=window.tpxMemberStorage){
   const panel=el('section',undefined);panel.className='panel dx2-funnel-context';el('h2',library.selected.name+(library.selected.root?' · Primary website':' /'+library.selected.slug),panel);el('p',path.includes('/preview/')?'Private saved funnel preview. No changes or lead details are saved.':'You are editing this funnel only. Saved changes remain private until the complete funnel is published.',panel);link('← My Funnels',root,panel);if(!path.includes('/preview/')){el('span',' · ',panel);link(path.includes('/website/')?'Edit quiz & results':'Edit website',editorUrl(id,path.includes('/website/')),panel);}if(path.includes('/preview/')){main.prepend(panel);return;}main.querySelector('header')?.after(panel);
   if(standalone.length){const label=el('label','Copy a standalone quiz into this funnel',panel),select=el('select',undefined,label);for(const q of standalone){const o=el('option',q.title,select);o.value=q.id;}button('Copy selected quiz',panel,async()=>{if(!confirm('Replace this funnel’s saved quiz with an independent copy? The original standalone quiz will stay unchanged.'))return;try{const q=structuredClone(standalone.find(q=>q.id===select.value));q.id='quiz-'+id;await storage.setItem('tpx-quiz-drafts-v1',JSON.stringify([q]));navigate(url.href,{refresh:true});}catch(error){feedback.textContent=message(error);}});}
   const actions=el('div',undefined,panel);actions.className='card-actions';button('Publish complete funnel',actions,async()=>{if(!confirm('Publish this funnel’s saved website, quiz, results and CTA together?'))return;try{await call('publish',{id,revision:ctx.revision,operationId:op()});navigate(root);}catch(error){feedback.textContent=message(error);link('Open My Funnels to manage slots or swap',root,panel);}});link('Preview Website','/dashboard/business/website/preview/?funnel='+encodeURIComponent(id),actions);
   const feedback=el('p','',panel);feedback.role='status';
   if(path.includes('/website/')){
    const bottom=el('section',undefined,main);bottom.className='panel website-publish-panel';el('h2','Website actions',bottom);const controls=el('div',undefined,bottom);controls.className='website-publish-actions';
    button('Preview Website ↗',controls,()=>byId('openPreview')?.click()).className='website-action-secondary';
    button('Publish saved funnel',controls,()=>actions.querySelector('button').click());
    button('Unpublish funnel',controls,async()=>{if(!confirm('Unpublish this funnel? Its content and leads remain saved.'))return;try{await call('unpublish',{id,revision:ctx.revision,operationId:op()});navigate(root);}catch(error){feedback.textContent=message(error);}}).className='website-action-secondary';
   }else{
    main.querySelector('.hero h1').textContent='Funnel Quiz Builder';main.querySelector('.hero .eyebrow').textContent='INDEPENDENT FUNNEL · QUIZ & RESULTS';
    main.querySelectorAll('p').forEach(p=>{if(p.textContent==='Local design preview only. No public publishing or real lead collection yet.')p.textContent='Changes apply only to this funnel’s draft. Publish the complete funnel to update its website and quiz together.';});
    const contextualize=()=>{const quota=byId('quota');if(quota)quota.textContent='One independent quiz in this funnel · no standalone quiz slot used';const notice=byId('notice');if(notice?.textContent.includes('All quiz slots'))notice.textContent='Edit this funnel’s quiz below, or remove it from the draft to start again.';const create=byId('newQuiz');if(create)create.disabled=!!ctx.draft.quiz;for(const b of main.querySelectorAll('#library button'))if(b.textContent==='Delete')b.textContent='Remove quiz from draft';};
    contextualize();const observer=new MutationObserver(contextualize);observer.observe(byId('library'),{childList:true});signal?.addEventListener('abort',()=>observer.disconnect(),{once:true});
   }
   const note=byId('websiteQuizPublicationNote');if(note)note.textContent='This quiz is included in this funnel. Publish the complete funnel when ready; it uses no standalone quiz slot.';
   const quota=byId('websiteQuizQuota');if(quota)quota.textContent='One independent quiz in this funnel · up to 10 questions';
  }
 };
}
