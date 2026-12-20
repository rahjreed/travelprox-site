export const planLabel=plan=>({launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'})[plan];

export function decorateMemberPage(account,root=document){
  root.querySelectorAll('[data-plan]').forEach(el=>el.textContent=planLabel(account.entitlements.plan)+' · '+(account.entitlements.lifetime?'Lifetime complimentary':'Active'));
  root.querySelectorAll('[data-plan-heading]').forEach(el=>el.textContent=planLabel(account.entitlements.plan)+' · Business Tools');
  // The public demo renderer is intentionally stripped from authenticated pages.
  // Resolve tile labels using the same entitlement gate as the member routes.
  const businessIncluded=account.entitlements.funnels>0;
  root.querySelectorAll('[data-business]').forEach(tile=>{
    tile.classList.toggle('locked',!businessIncluded);
    tile.querySelectorAll('.access').forEach(access=>{access.textContent=businessIncluded?'✓ Included in '+planLabel(account.entitlements.plan):'Economy and above';});
  });
  root.querySelectorAll('.notice').forEach(el=>{if(el.textContent.trim()==='Your private Travel Pro X workspace'||/Design preview|Sample account|No live subscriber/.test(el.textContent))el.remove();});
  const header=root===document?root.querySelector('main>header'):root.querySelector(':scope > header');
  if(header&&account.superAdmin&&!header.querySelector('a[href="/super-admin/"]')){const link=document.createElement('a');link.href='/super-admin/';link.className='textlink';link.textContent='Super Admin';header.append(link);}
  return header;
}

export function appendBusinessLinks(main){
  const links=document.createElement('p');
  links.className='notice';
  for(const [text,url] of [['Smart Marketing Links','links'],['Private Jet organization','organization']]){
    const link=document.createElement('a');
    link.href='/dashboard/business/'+url+'/';
    link.className='textlink';
    link.textContent=text;
    links.append(link,document.createTextNode(' · '));
  }
  main.append(links);
}

export function appendSignOut(main,logout,website=false){
  const button=document.createElement('button');
  button.textContent='Sign out';
  button.onclick=logout;
  if(website)button.classList.add('website-sign-out');
  main.append(button);
}
