const labels={launch:'Launch',economy:'Economy',business:'Business Class',first:'First Class',first_arcade:'First Class + Arcade'};
export function showActivation(activation){
  if(!Object.hasOwn(labels,activation?.plan))return;
  const dialog=document.createElement('dialog');dialog.className='membership-welcome';dialog.setAttribute('aria-labelledby','welcome-title');
  dialog.innerHTML=`<div class="welcome-particles" aria-hidden="true"></div><div class="welcome-content"><p class="welcome-eyebrow">CALLISTA DIGITAL · TRAVEL PRO X</p><div class="welcome-runway" aria-hidden="true"><svg class="welcome-plane" viewBox="0 0 80 80" fill="none"><path d="M72 7 48 39l-3 31-8 5-7-29L5 37l6-7 29 4L65 6c4-4 10-3 7 1Z" fill="currentColor"/><path d="m30 46 18-7" stroke="#fff2c6" stroke-width="2"/></svg><span></span></div><p class="welcome-eyebrow">CLEARED FOR TAKEOFF</p><h1 id="welcome-title">Congratulations.<br>Welcome aboard!</h1><p class="welcome-class"></p><p class="welcome-confirmation"></p><p class="welcome-date"></p><a class="welcome-begin" href="/dashboard/missions/">Begin My Marketing Itinerary →</a><button class="welcome-skip" type="button">Skip animation</button><p class="welcome-note">Your membership has been securely confirmed.</p></div>`;
  dialog.querySelector('.welcome-class').textContent=labels[activation.plan]+' membership';
  const trial=activation.subscriptionStatus==='trialing';
  dialog.querySelector('.welcome-confirmation').textContent=trial?'Your seven-day trial is active. Your marketing journey starts now.':'Your membership is active. Your next destination is waiting.';
  if(trial&&Number.isFinite(Date.parse(activation.trialEndsAt)))dialog.querySelector('.welcome-date').textContent='Trial ends '+new Intl.DateTimeFormat(undefined,{dateStyle:'long'}).format(new Date(activation.trialEndsAt))+'.';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const settle=()=>{dialog.classList.add('welcome-settled');dialog.querySelector('.welcome-skip').hidden=true;};
  dialog.querySelector('.welcome-skip').onclick=settle;
  if(!reduced.matches){for(let i=0;i<(innerWidth<600?18:30);i++){const particle=document.createElement('i');particle.style.setProperty('--x',((i*37)%100)+'%');particle.style.setProperty('--delay',(i%8)*.11+'s');dialog.querySelector('.welcome-particles').append(particle);}}
  dialog.addEventListener('cancel',event=>{event.preventDefault();location.replace('/dashboard/');});
  document.body.append(dialog);dialog.showModal();dialog.querySelector('.welcome-begin').focus();if(reduced.matches)settle();
}
