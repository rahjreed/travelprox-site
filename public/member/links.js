import {request} from './client.js';

export async function mountMarketingLinks(main,account){
  const [state,funnelState]=await Promise.all([request(),request('/api/member?action=funnels')]);
  const section=document.createElement('section');
  section.className='panel';
  const title=document.createElement('h1');
  title.textContent='Smart Marketing Links';
  section.append(title);

  const form=document.createElement('form'),name=document.createElement('input');
  name.placeholder='Campaign or traffic source';
  name.required=true;
  name.maxLength=80;
  name.ariaLabel='Traffic source';
  const destination=document.createElement('select');
  destination.ariaLabel='Published destination';
  const addDestination=(value,text)=>destination.add(new Option(text,value));
  if(funnelState.migrationRequired&&state.publications.site)addDestination('site','Published website');
  for(const quiz of state.quizzes.data.slice(0,account.entitlements.funnels)){
   if(state.publications[quiz.id])addDestination(quiz.id,quiz.title);
  }
  for(const funnel of funnelState.items.filter(item=>item.active)){
   addDestination('funnel:'+funnel.site,'Funnel · '+funnel.name);
  }

  const save=document.createElement('button'),message=document.createElement('p');
  save.textContent='Create link';
  message.role='status';
  if(!destination.options.length){
   destination.disabled=true;
   save.disabled=true;
   name.disabled=true;
   addDestination('','No published destinations');
   message.textContent='Publish a website or quiz in Brand Studio, My Funnels, or Quiz Builder to create a link.';
  }
  form.append(name,destination,save,message);
  section.append(form);
  main.replaceChildren(main.querySelector('header'),section);

  function render(){
   section.querySelectorAll('[data-link]').forEach(node=>node.remove());
   for(const row of state.links.data){
    const item=document.createElement('p'),anchor=document.createElement('a');
    item.dataset.link='true';
    anchor.className='textlink';
    anchor.textContent=row.name;
    const id=row.type==='funnel'?row.publicationId:account.workspaceId+(row.type==='site'?'_site':'_'+row.quizId);
    anchor.href='/go/?'+new URLSearchParams({id,linkId:row.id});
    item.append(anchor);
    section.append(item);
   }
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   if(save.disabled)return;
   save.disabled=true;
   const value=destination.value;
   const target=value.startsWith('funnel:')?{type:'funnel',publicationId:value.slice(7)}:value==='site'?{type:'site'}:{type:'quiz',quizId:value};
   try{
    const row={id:crypto.randomUUID(),name:name.value,...target};
    state.links=await request('/api/member',{action:'save',resource:'links',data:[...state.links.data,row],revision:state.links.revision});
    render();
    message.textContent='Link saved. It works while its destination stays published.';
   }catch(error){message.textContent=error.message;}
   finally{save.disabled=false;}
  };
  render();
}
