import {achievementCopy,destination,missions,passport} from './itinerary-model.js';

export function celebrate(journey){
  const award=journey.celebration;if(!award)return;
  const copy=achievementCopy(award),before=passport(award.fromXP),after=passport(award.toXP),rankUp=before.name!==after.name;
  const dialog=document.createElement('dialog');dialog.className='tpx-achievement';dialog.setAttribute('aria-labelledby','achievement-title');
  // Static markup only; activity copy and server values are assigned as text below.
  dialog.innerHTML=`<div class="achievement-stars" aria-hidden="true"></div><div class="achievement-controls"><button type="button" data-sound aria-pressed="true">Sound off</button><button type="button" data-skip>Skip animation</button><button type="button" data-close aria-label="Close achievement celebration">×</button></div><div class="achievement-body"><p class="achievement-announcement">ACHIEVEMENT UNLOCKED</p><div class="achievement-badge" aria-hidden="true">✦<span>TPX</span></div><p class="achievement-rank"></p><h2 id="achievement-title"></h2><p class="achievement-message"></p><p class="achievement-earned"></p><section class="achievement-passport" aria-label="Marketing Passport"><span>MARKETING PASSPORT</span><strong data-total></strong><div class="achievement-track" role="progressbar" aria-label="Passport rank progress" aria-valuemin="0" aria-valuemax="100"><span></span></div><p data-rank></p></section><div class="achievement-next"><span>NEXT DESTINATION</span><strong></strong></div><a class="achievement-continue">Continue My Itinerary →</a><button type="button" class="achievement-exit">Keep using this tool</button><p class="achievement-confirmed">Confirmed in your private workspace · XP awarded by Travel Pro X</p></div>`;
  const find=s=>dialog.querySelector(s),total=find('[data-total]'),bar=find('.achievement-track'),fill=bar.firstElementChild;
  find('h2').textContent=copy.title;find('.achievement-message').textContent=copy.message;
  find('.achievement-earned').textContent=award.earnedXP?'+'+award.earnedXP+' XP earned':'Mission complete · XP already recorded';
  find('.achievement-rank').textContent=rankUp?'NEW PASSPORT RANK · '+after.name:after.name;
  if(rankUp)dialog.classList.add('achievement-rank-up');
  find('.achievement-next strong').textContent=journey.next?missions[journey.next].title:'Itinerary complete — explore your dashboard';
  const next=find('.achievement-continue');next.href=destination(journey);next.onclick=()=>{try{sessionStorage.removeItem('tpx-itinerary-paused');}catch{}};
  find('[data-rank]').textContent=after.next?after.name+' · '+after.ceiling+' XP to reach '+after.next:after.name+' · Highest Passport rank';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),previousFocus=document.activeElement;
  let frame,context,oscillators=[],finished=false,closed=false,started=performance.now(),muted=true;
  try{muted=localStorage.getItem('tpx-achievement-sound')!=='on';}catch{}
  const sound=find('[data-sound]');
  function updateSound(){sound.textContent=muted?'Sound off':'Sound on';sound.setAttribute('aria-pressed',String(muted));sound.setAttribute('aria-label',muted?'Enable achievement sound':'Mute achievement sound');}
  function silence(){for(const oscillator of oscillators)try{oscillator.stop();}catch{}oscillators=[];context?.close().catch(()=>{});context=null;}
  async function chime(){
    if(muted||reduced.matches||closed)return;
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
    try{context ||= new Audio();const audio=context;if(audio.state==='suspended')await audio.resume();if(muted||closed||audio!==context||audio.state!=='running')return;[523.25,659.25,783.99,1046.5].forEach((frequency,i)=>{const tone=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+i*.11;tone.type='sine';tone.frequency.value=frequency;gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.055,at+.02);gain.gain.exponentialRampToValueAtTime(.001,at+.3);tone.connect(gain);gain.connect(audio.destination);tone.start(at);tone.stop(at+.32);oscillators.push(tone);});}catch{/* Sound is optional; browser autoplay restrictions do not affect achievements. */}
  }
  sound.onclick=()=>{muted=!muted;try{localStorage.setItem('tpx-achievement-sound',muted?'off':'on');}catch{}updateSound();if(muted)silence();else chime();};updateSound();
  function render(xp){const state=passport(xp);total.textContent=Math.round(xp)+' XP';fill.style.width=state.percent+'%';bar.setAttribute('aria-valuenow',String(Math.round(state.percent)));bar.setAttribute('aria-valuetext',Math.round(xp)+' XP · '+state.name);}
  function finish(){finished=true;cancelAnimationFrame(frame);render(award.toXP);dialog.classList.add('achievement-settled');find('[data-skip]').hidden=true;}
  function tick(time){const progress=Math.min(1,(time-started)/1600);render(award.fromXP+(award.toXP-award.fromXP)*(1-(1-progress)**3));if(progress<1&&!finished)frame=requestAnimationFrame(tick);else finish();}
  function close(){if(closed)return;closed=true;cancelAnimationFrame(frame);silence();reduced.removeEventListener('change',motionChanged);window.removeEventListener('pagehide',close);dialog.close();dialog.remove();previousFocus?.focus();window.dispatchEvent(new CustomEvent('tpx:celebration-closed'));}
  function motionChanged(){if(reduced.matches){finish();silence();}}
  find('[data-skip]').onclick=()=>{finish();silence();};find('[data-close]').onclick=close;find('.achievement-exit').onclick=close;
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  reduced.addEventListener('change',motionChanged);
  if(!reduced.matches){const count=innerWidth<600?18:32;for(let i=0;i<count;i++){const piece=document.createElement('i');piece.style.setProperty('--x',((i*37)%100)+'%');piece.style.setProperty('--delay',((i%8)*.09)+'s');piece.style.setProperty('--turn',((i%2?1:-1)*(140+i*17))+'deg');find('.achievement-stars').append(piece);}}
  document.body.append(dialog);dialog.showModal();find('[data-close]').focus({preventScroll:true});dialog.scrollTop=0;render(award.fromXP);
  if(reduced.matches)finish();else{started=performance.now();frame=requestAnimationFrame(tick);chime();}
  // Avoid orphaned audio or animation frames during tool navigation.
  window.addEventListener('pagehide',close,{once:true});
}
