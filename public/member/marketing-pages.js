const business='/dashboard/business/';

export async function mountMarketingPage(main,url,account,{signal,navigate}){
  const path=url.pathname.replace(/\/$/,'')+'/';
  if(path===business+'funnel-library/'){
    await (await import('./funnels.js')).funnelLibrary(main,navigate);
    return;
  }
  if(!account.entitlements.funnels){
    const header=main.querySelector('header');
    const panel=document.createElement('section');
    panel.className='panel';
    const heading=document.createElement('h1'),description=document.createElement('p'),upgrade=document.createElement('a');
    heading.textContent='Business tools';
    description.textContent='Economy or above includes website and funnel editors, publishing, Smart Marketing Links, Lead Studio and Analytics. Your saved work is retained.';
    upgrade.href='/dashboard/account/';upgrade.className='textlink';upgrade.textContent='Review your membership';
    panel.append(heading,description,upgrade);
    for(const [label,href] of [['View saved funnels','/dashboard/business/funnel-library/'],['View domain reservations','/dashboard/business/domains/'],['Back to dashboard','/dashboard/']]){
      const row=document.createElement('p'),link=document.createElement('a');
      link.href=href;link.className='textlink';link.textContent=label;row.append(link);panel.append(row);
    }
    main.replaceChildren(...[header,panel].filter(Boolean));
    return;
  }
  if(path===business+'website/'||path===business+'funnels/'){
    return (await import('./member-editor.js')).mountMemberEditor(main,url,account,{signal,navigate});
  }
  if(path===business+'analytics/')await (await import('./analytics.js')).mountAnalytics(main,url,navigate);
  else if(path===business+'leads/')await (await import('./leads.js')).mountLeads(main,signal);
  else if(path===business+'links/')await (await import('./links.js')).mountMarketingLinks(main,account);
  else if(path===business){
    const grid=main.querySelector('.grid');if(grid){
      const tile=document.createElement('a');tile.className='tile tool';tile.href='/dashboard/business/funnel-library/';
      const title=document.createElement('h3');title.textContent='My Funnels';
      const description=document.createElement('p');description.textContent='Manage websites and publishing slots.';
      const tag=document.createElement('span');tag.className='tag';tag.textContent='Explore →';
      const symbol=document.createElement('span');symbol.className='symbol';
      symbol.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5"/></svg>';
      tile.append(symbol,title,description,tag);grid.append(tile);
    }
  }
}
