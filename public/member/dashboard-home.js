import {request} from './client.js';

export function mountDashboardHome(main,account){
  const header=main.querySelector(':scope > header');
  if(header){
    const arcade=document.createElement('section');arcade.className='tpx-home-arcade';arcade.setAttribute('aria-label','TPX Arcade');
    arcade.innerHTML='<div class="tpx-arcade-copy"><span class="tpx-arcade-kicker">TPX ARCADE</span><h2>Take a tropical break.</h2><p>Coconut Escape · Play now</p><small>Coconut Escape · Included member arcade</small></div><a class="tpx-arcade-play" href="/dashboard/studio/coconut-escape/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8h12l4 9-3 3-5-4h-4l-5 4-3-3z M7 10v6 M4 13h6 M17 11h1 M19 14h1"/></svg><span>Play now</span></a>';
    const utility=main.querySelector(':scope > .dx2-mobile-utility');
    (utility||header).after(arcade);
    if(account.superAdmin&&['first','first_arcade'].includes(account.entitlements.plan)){
      const ntts=document.createElement('section');ntts.className='panel tpx-owner-ntts';ntts.style.cssText='margin:16px 0;padding:22px;border:1px solid #b9914c;border-radius:18px;background:linear-gradient(120deg,#152c48,#243b57);color:#f4f7fb';
      ntts.setAttribute('aria-label','No Time to Share');
      const label=document.createElement('span');label.textContent='YOUR TRAVEL BUSINESS';label.style.cssText='font-size:11px;font-weight:800;letter-spacing:.13em;color:#f2cb77';
      const title=document.createElement('h2');title.textContent='No Time to Share';title.style.cssText='color:#fff;margin:8px 0';
      const message=document.createElement('p');message.role='status';message.style.color='#e2e9f3';message.textContent='Checking your private NTTS connection…';
      const actions=document.createElement('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:10px;margin-top:12px';
      const addLink=(text,url)=>{const a=document.createElement('a');a.href=url;a.textContent=text;a.className='textlink';a.style.cssText='padding:10px 14px;border:1px solid #94a8c1;border-radius:9px;color:#fff;text-decoration:none';actions.append(a);};
      const endpoint='/api/admin?action=command';
      const describe=async()=>{actions.replaceChildren();try{
        const info=await request(endpoint+'&operation=ntts-self-status');
        if(info.state==='available'){
          message.textContent='Connect the preserved NTTS Flight Plan Quiz to this existing First Class workspace. Your membership, current website, funnels, leads and live NTTS domain will not be changed.';
          const connect=document.createElement('button');connect.type='button';connect.textContent='Connect No Time to Share';connect.style.cssText='background:#e9c373;color:#14243a;border:0;padding:12px 16px;border-radius:10px;font-weight:800';
          connect.onclick=async()=>{if(!confirm('Connect the NTTS quiz as a private draft in your existing workspace? This does not publish anything or change your membership.'))return;connect.disabled=true;try{await request(endpoint,{operation:'ntts-self-attach',data:{reason:'Owner approved NTTS integration into existing First Class workspace'}});await describe();}catch(error){message.textContent=error.message==='recent-sign-in-required'?'Sign out, sign in again, then retry within 15 minutes.':error.message==='ntts-quiz-conflict'?'An existing quiz or publication needs review. Nothing was overwritten.':error.message==='quiz-limit-exceeded'?'Your quiz slots are full. Nothing was overwritten.':error.message;connect.disabled=false;}};
          actions.append(connect);
        }else if(info.state==='connected'){
          message.textContent=(info.quizReady?'Your NTTS Flight Plan Quiz is in your private quiz library.':'The existing NTTS binding needs quiz review.')+' Preview collection: '+(info.previewEnabled?'enabled.':'disabled. Nothing is collecting through the NTTS Preview binding yet.');
          addLink('Manage NTTS quiz','/dashboard/business/funnels/');addLink('Lead Studio','/dashboard/business/leads/');addLink('Analytics','/dashboard/business/analytics/');addLink('NTTS integration settings','/super-admin/');
        }else{message.textContent='NTTS is already assigned to another workspace. No records were moved. Review the existing assignment in Super Admin.';addLink('Super Admin','/super-admin/');}
        addLink('View preserved NTTS Preview','/ntts-preview/');
      }catch(error){message.textContent='NTTS setup could not be loaded: '+error.message;}};
      ntts.append(label,title,message,actions);arcade.after(ntts);void describe();
    }

  }
}
