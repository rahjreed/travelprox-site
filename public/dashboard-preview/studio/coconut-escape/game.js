import {controllerInput} from './gamepad.js';
import {TIME_BONUS_POINTS, TIME_BONUS_SECONDS, Game,HZ,achievementFor,readSaveSlot,writeSaveSlot,preserveSaveSlot,checkpointSlot,retryLevel,retrySupplies,attemptLabel} from './engine.js';
import {createRenderer} from './render.js';
import {palm,coconut,cocoBomb,drink,fruit} from './sprites.js';
import {CHARACTER_SIZE,person} from './characters.js';
import {ArcadeAudio} from './audio.js';

const $=id=>document.getElementById(id);
const bombIcon=document.querySelector('[data-perk="cocoBomb"] canvas');
if(bombIcon)cocoBomb(bombIcon.getContext('2d'),8,8);
const game=new Game(), audio=new ArcadeAudio(), canvas=$('maze'), render=createRenderer(canvas);
const campaign=location.pathname.match(/^\/arcade\/([a-f0-9]{32})(?:\/|$)/)?.[1];
const bestKey='tpx-coconut-best-v1'+(campaign?'-'+campaign:'');
let best=0, style='man', lastTime=null, debt=0, dirty=true;
let selectedTraveler=null;
try {best=Math.max(0,parseInt(localStorage.getItem(bestKey),10)||0);} catch {}
const recordsKey=bestKey+'-records-v2';
let records={level:0,cleared:0,lifeSeconds:0};
try{const saved=JSON.parse(localStorage.getItem(recordsKey)||'null');if(saved)for(const k of Object.keys(records))if(Number.isSafeInteger(saved[k])&&saved[k]>=0)records[k]=saved[k];}catch{}
const modeKey=bestKey+'-mode',savePrefix=bestKey+'-save-v1:';
let mode='adventure',activeSlot=null,stale=false,saveError='',lastSaved=0;
try{if(localStorage.getItem(modeKey)==='classic')mode='classic';}catch{}
const slotKey=()=>savePrefix+mode;
function readSlot(){
  try{return readSaveSlot(localStorage,slotKey());}
  catch{return {raw:null,slot:{version:1,unlocked:1,active:null},invalid:false,unavailable:true};}
}
function refreshSlot(){
  activeSlot=readSlot();stale=false;
  saveError=activeSlot.unavailable?'Device storage is unavailable. Progress cannot be saved.':activeSlot.invalid?'This saved game is incompatible. Start a new attempt to replace it.':'';
}
refreshSlot();
function preserveProgress(){
  if(!['title','over'].includes(game.phase)&&!saveNow())return false;
  try{for(const m of ['adventure','classic'])preserveSaveSlot(localStorage,savePrefix+m);return true;}catch{return false;}
}
// A service-worker update must not reload an unsaved or unconfirmed game.
window.addEventListener('coconut-before-update',event=>{
  if(!preserveProgress())event.preventDefault();
});
try{for(const m of ['adventure','classic'])preserveSaveSlot(localStorage,savePrefix+m);}catch{}
function setMode(next){
  if(!['adventure','classic'].includes(next)||!['title','over'].includes(game.phase))return;
  if(mode===next)return;
  mode=next;try{localStorage.setItem(modeKey,mode);}catch{}
  refreshSlot();syncMenuTraveler();update();
}
function saveNow(){
  if(game.phase==='title'||!activeSlot||stale)return false;
  lastSaved=performance.now();
  const slot=checkpointSlot(game,mode,activeSlot.slot,style);
  try{
    activeSlot.raw=writeSaveSlot(localStorage,slotKey(),activeSlot.raw,slot);
    activeSlot.slot=slot;activeSlot.invalid=false;lastSaved=performance.now();saveError='';return true;
  }catch(error){
    saveError=error.message==='This save changed in another tab'?'A newer save exists in another tab. Return to the menu to continue it.':'Could not save on this device. Check available storage.';
    if(error.message==='This save changed in another tab'){stale=true;game.pause();audio.stop();resetClock();}
    return false;
  }
}
const timeLabel=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const pad=(n,len)=>String(n).padStart(len,'0');
function headshot(canvas,options) {
  const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
  const scale=Math.min(canvas.width/CHARACTER_SIZE.width,canvas.height/CHARACTER_SIZE.height);
  c.save();c.translate(canvas.width/2,canvas.height/2+scale);c.scale(scale,scale);
  person(c,0,0,options);c.restore();
}
const travelerButtons=document.querySelectorAll('[data-style]');
const travelerName=style=>style==='woman'?'Maya':'Kai';
function showTraveler(next){
  style=next;
  for(const button of travelerButtons)button.setAttribute('aria-pressed',String(button.dataset.style===style));
  headshot($('head'),{style});
  dirty=true;
}
function syncMenuTraveler(){
  showTraveler(selectedTraveler??activeSlot.slot.active?.style??'man');
}
for(const b of travelerButtons) {
  headshot(b.querySelector('canvas'),{style:b.dataset.style});
  b.onclick=()=>{
    if(!['title','over'].includes(game.phase))return;
    selectedTraveler=b.dataset.style;
    syncMenuTraveler();
  };
}
for(const el of document.querySelectorAll('[data-boss]')) {
  el.width=CHARACTER_SIZE.width;el.height=CHARACTER_SIZE.height;el.setAttribute('aria-hidden','true');
  headshot(el,{id:Number(el.dataset.boss)});
}
for(const el of document.querySelectorAll('[data-item]')) {
  (el.dataset.item==='nut'?coconut:el.dataset.item==='fruit'?fruit:drink)(el.getContext('2d'),9,8);
}
syncMenuTraveler();
const logo=$('mark').getContext('2d');
for(let y=0;y<26;y++){
  const r=Math.round(Math.sqrt(Math.max(0,13**2-(y-13)**2)));
  if(y<15||y%4!==0){logo.fillStyle=y<9?'#ffe2a0':y<17?'#ffb582':'#f88783';logo.fillRect(24-r,y+1,r*2,1);}
}
palm(logo,8,31,.88);logo.fillStyle='#65bca9';logo.fillRect(1,31,33,2);

// Fit the cabinet to the visible screen, including browser chrome and cutouts.
const root=document.documentElement,shell=document.querySelector('.shell'),cabinet=document.querySelector('.cabinet');
const touchInput=matchMedia('(any-pointer: coarse)');
const desktopCabinet=matchMedia('(min-width:721px) and (pointer:fine) and (hover:hover)');
let touchLandscape=false,fitPending=false;
function fitDimensions(width,height,hasPad){
  const w=Math.max(0,width),h=Math.max(0,height);
  // Keep room for the 42px power-up column on either side of the centered pad.
  const padWidth=Math.max(0,Math.min(304,w*.86,w-88));
  const reserve=hasPad?Math.min(150,h*.39,padWidth):0;
  const board=Math.max(0,Math.floor(Math.min(w,h-reserve)));
  const pad=hasPad?Math.max(0,Math.floor(Math.min(padWidth,h-board))):0;
  return {board,pad};
}
function fitCabinet(){
  fitPending=false;
  if(!root.classList.contains('in-game'))return;
  const css=getComputedStyle(cabinet),px=v=>parseFloat(v)||0;
  const outerHeight=node=>{
    if(getComputedStyle(node).display==='none')return 0;
    const c=getComputedStyle(node);return node.offsetHeight+px(c.marginTop)+px(c.marginBottom);
  };
  // The desktop grid shares one row between the deck and power tools.
  // Measure the available layout, not the already-fitted cabinet, to avoid
  // feeding its previous fitted width back into the next resize.
  if(root.classList.contains('wide-cabinet')){
    const layout=cabinet.parentElement;
    const sideWidth=px(css.getPropertyValue('--cabinet-side-width'));
    const controlsHeight=sideWidth?0:Math.max(outerHeight(cabinet.querySelector('.deck')),outerHeight($('controlDeck')));
    // In short landscape all HUD, controls and notices are in the side rail,
    // so they never consume any of the maze's vertical space.
    const fixed=sideWidth?0:outerHeight(cabinet.querySelector('.hud'))+controlsHeight+
      outerHeight($('saveNotice'))+outerHeight($('fruitNotice'));
    const width=layout.clientWidth-px(css.paddingLeft)-px(css.paddingRight)-px(css.borderLeftWidth)-px(css.borderRightWidth)-sideWidth-(sideWidth?px(css.columnGap):0);
    const height=layout.clientHeight-px(css.paddingTop)-px(css.paddingBottom)-px(css.borderTopWidth)-px(css.borderBottomWidth)-fixed-2;
    const board=Math.max(0,Math.floor(Math.min(width,height)));
    const next=board+'px';if(cabinet.style.getPropertyValue('--game-board')!==next)cabinet.style.setProperty('--game-board',next);
    return;
  }
  const padDeck=$('padDeck'),padStyle=getComputedStyle(padDeck),hasPad=padStyle.display!=='none';
  const fixed=[cabinet.querySelector('.metal'),cabinet.querySelector('.hud'),cabinet.querySelector('.deck'),$('saveNotice'),$('fruitNotice'),hasPad?null:$('powerTools')].filter(Boolean).reduce((sum,node)=>sum+outerHeight(node),0);
  const padChrome=hasPad?px(padStyle.paddingTop)+px(padStyle.paddingBottom)+px(padStyle.borderTopWidth)+px(padStyle.borderBottomWidth)+px(padStyle.marginTop)+px(padStyle.marginBottom):0;
  const width=cabinet.clientWidth-px(css.paddingLeft)-px(css.paddingRight);
  const height=cabinet.clientHeight-px(css.paddingTop)-px(css.paddingBottom)-fixed-padChrome-2;
  const {board,pad}=fitDimensions(width,height,hasPad);
  for(const [name,value] of [['--game-board',board],['--game-pad',pad]]){
    const next=value+'px';if(cabinet.style.getPropertyValue(name)!==next)cabinet.style.setProperty(name,next);
  }
}
function scheduleFit(){if(!fitPending){fitPending=true;requestAnimationFrame(fitCabinet);}}
function syncViewport(){
  const v=window.visualViewport,w=v?.width||window.innerWidth,h=v?.height||window.innerHeight;
  const landscape=touchInput.matches&&w>h;
  if(landscape!==touchLandscape){
    touchLandscape=landscape;
    contact=null;
    resetPad();
  }
  root.classList.toggle('touch-landscape',landscape);
  root.classList.toggle('short-landscape',landscape&&h<=460);
  root.classList.toggle('wide-cabinet',landscape||desktopCabinet.matches);
  root.style.setProperty('--viewport-width',w+'px');
  root.style.setProperty('--viewport-height',h+'px');
  root.style.setProperty('--view-center-x',((v?.offsetLeft||0)+w/2)+'px');
  root.style.setProperty('--view-center-y',((v?.offsetTop||0)+h/2)+'px');
  scheduleFit();
}
function lockGameViewport(active){
  const was=root.classList.contains('in-game');
  root.classList.toggle('in-game',active);
  if(was!==active){
    if(active)window.scrollTo(0,0);else {cabinet.style.removeProperty('--game-board');cabinet.style.removeProperty('--game-pad');}
    syncViewport();
  }
}

function update() {
  if(game.phase!=='title'){
    const next={level:Math.max(records.level,game.level),cleared:Math.max(records.cleared,game.clearedLevel),lifeSeconds:Math.max(records.lifeSeconds,Math.floor(game.longestLifeTicks/HZ))};
    if(Object.keys(next).some(k=>next[k]!==records[k])){records=next;try{localStorage.setItem(recordsKey,JSON.stringify(records));}catch{}}
  }
  setText($('recordLevel'),String(records.level));setText($('recordLife'),timeLabel(records.lifeSeconds));
  setText($('recordRank'),achievementFor(records.cleared)||'Clear level 25 to earn your first title');
  const menuSave=game.phase==='title'?activeSlot?.slot.active?.state:null;
  const menuLevel=game.phase==='title'?(menuSave?.level??(mode==='adventure'?activeSlot?.slot.unlocked:1)??1):game.level;
  setText($('score'),pad(menuSave?.score??(game.phase==='title'?0:game.score),6));
  if(game.score>best) {
    best=game.score;try{localStorage.setItem(bestKey,String(best));}catch{}
  }
  setText($('best'),pad(best,6));setText($('level'),pad(menuLevel,2));setText($('lives'),String(menuSave?.lives??(game.phase==='title'?3:game.lives)));
  setText($('islandName'),game.phase==='title'&&menuSave?'SAVED LEVEL '+pad(menuLevel,2):game.destination.toUpperCase()+(game.phase==='title'?'':' · LEVEL '+pad(game.level,2)));
  setText($('titleIslandName'),game.destination.toUpperCase());
  canvas.setAttribute('aria-label',game.destination+' maze. '+(touchLandscape?'Swipe to steer.':'Steer with a controller, keyboard, swipe or the arcade touch pad.'));
  const phase=game.phase, title=phase==='title',over=phase==='over',paused=phase==='paused';
  document.documentElement.classList.toggle('playing',phase==='play'||phase==='ready');
  lockGameViewport(!title&&!over);

  $('titles').hidden=!title&&!over;
  $('travelerSelect').hidden=!title&&!over;
  $('modeSelect').hidden=!title&&!over;
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  const hasSave=!!activeSlot?.slot.active;
  $('newAttempt').hidden=!(title||over)||(!hasSave&&!activeSlot?.invalid);
  $('saveExit').hidden=!paused;
  $('swapTraveler').hidden=!paused||stale;
  setText($('swapTraveler'),'Switch to '+travelerName(style==='woman'?'man':'woman'));
  $('modeInfo').textContent=mode==='classic'?'Classic Arcade: three lives, then a fresh level 1 run with one of each power-up.':'Endless Adventure: continue at your last unlocked level, with three new lives when an attempt ends.';
  $('saveInfo').textContent=saveError||(hasSave?'Saved on this device · Level '+activeSlot.slot.active.state.level+' · Score '+activeSlot.slot.active.state.score+' · Lives '+activeSlot.slot.active.state.lives:'This device only · '+(mode==='adventure'?'Continue at level '+activeSlot.slot.unlocked:'Restart at level 1'));
  $('saveNotice').hidden=!saveError||title||over;
  $('saveNotice').textContent=saveError;

  $('controlDeck').hidden=title||over;
  $('padDeck').hidden=title||over;
  $('powerTools').hidden=title||over;
  for(const button of document.querySelectorAll('[data-perk]')){
    const kind=button.dataset.perk,count=game.supplies.inventory[kind],frozen=kind==='freeze'&&game.freezeTicks>0;
    setText(button.querySelector('strong'),frozen?Math.ceil(game.freezeTicks/HZ)+'s':String(count));
    button.disabled=phase!=='play'||!count||frozen||(kind==='fireball'&&!!game.trap)||(kind==='cocoBomb'&&!game.bosses.some(boss=>boss.state==='active'));
    button.dataset.active=String(frozen);
    button.setAttribute('aria-label',(kind==='cocoBomb'?'Coco-Bomb':kind==='fireball'?'Black Hole Trap':kind)+' · '+count+' available'+(frozen?' · '+Math.ceil(game.freezeTicks/HZ)+' seconds active':''));
  }
  if(!['play','ready'].includes(phase))resetPad();
  const banner={ready:'Ready!',paused:'Game paused',clear:achievementFor(game.level)&&[25,50,100,200,300,400,500,1000].includes(game.level)?'Milestone unlocked!':'Island cleared!',over:'Vacation over',death:game.lives?'Caught!':'Last life lost'}[phase];
  $('banner').hidden=!banner;
  if(banner){
    const bonus=phase==='clear'?game.stageTimeBonus:0;
    setText($('banner'),bonus?`${banner} +${bonus} time bonus`:banner);
  }
  $('action').hidden=!title&&!over&&!paused;
  setText($('action').querySelector('b'),paused?'Resume':attemptLabel(mode,activeSlot.slot,over));
  $('restart').hidden=!paused||stale;
  $('pause').disabled=title||over;setText($('pause'),paused?'Resume':'Pause');
  const messages={title:`+${TIME_BONUS_POINTS} for a ${TIME_BONUS_SECONDS}s clear`,over:'Final score '+game.score,paused:'On a break',ready:'Get ready',clear:'Next: new island',death:'Caught by a boss'};
  const status=messages[phase] || (game.power?'Drink power  '+(game.power/HZ).toFixed(1)+' s':game.items.size+' left');
  const bonusClock=phase==='play'&&game.bonusSecondsLeft?` · Bonus ${timeLabel(game.bonusSecondsLeft)}`:'';
  setText($('status'),status+bonusClock);
  const notice=$('fruitNotice');notice.hidden=!game.fruit||title||over;
  if(game.fruit)setText(notice,game.fruit.name+' +'+game.fruit.points+' · below the boss house · '+Math.ceil(game.fruit.ticks/HZ)+'s');
}
function resetClock(){lastTime=null;debt=0;dirty=true;}
function pause() {game.pause();if(game.phase==='paused')saveNow();audio.stop();resetClock();update();}
function wakeSound(){
  if(audio.sound&&audio.ctx?.state!=='running')void audio.enable().then(()=>audio.sync(game));
}
function resume() {
  if(stale)return;
  wakeSound();
  game.resume();resetClock();canvas.focus({preventScroll:true});update();
}
function start(forceNew=false) {
  if(stale&&!['title','over'].includes(game.phase))return;
  if(['title','over'].includes(game.phase)){refreshSlot();syncMenuTraveler();}
  const existing=activeSlot.slot.active;
  if(activeSlot.invalid&&!forceNew){saveError='Saved game is incompatible. Choose New attempt to replace it.';update();return;}
  if(existing&&!forceNew){
    wakeSound();
    try{
      game.mode=mode;game.restoreState(existing.state);audio.stopTitle();
      selectedTraveler=null;
      saveNow();resetClock();update();
      // Restored games deliberately reopen paused so no lives are lost while loading.
      canvas.focus({preventScroll:true});return;
    }catch(error){saveError='Saved game is incompatible. Choose New attempt to replace it.';update();return;}
  }
  if((existing||activeSlot.invalid||game.phase==='paused')&&forceNew&&!window.confirm(mode==='classic'?'Replace this Classic attempt? Start at level 1 with one of each power-up. Your records are kept.':'Replace this mode’s active saved attempt? Unlocked levels, achievements and unused power-ups are kept.'))return;
  audio.stop();
  wakeSound();
  game.mode=mode;
  const level=retryLevel(mode,activeSlot.slot);
  selectedTraveler=null;
  game.start(level,retrySupplies(mode,activeSlot.slot));saveNow();resetClock();canvas.focus({preventScroll:true});update();
}
function leaveSavedGame(){
  const saved=saveNow();
  if(!saved&&!window.confirm('This attempt could not be saved. Return to the menu anyway?'))return;
  audio.stop();game.phase='title';refreshSlot();syncMenuTraveler();resetClock();update();
}
function swapTraveler(){
  if(game.phase!=='paused'||stale)return;
  showTraveler(style==='woman'?'man':'woman');
  saveNow();update();
}
function activatePerk(kind){
  if(!game.usePower(kind))return;
  saveNow();canvas.focus({preventScroll:true});audio.effect(kind);dirty=true;update();
}
document.querySelectorAll('[data-perk]').forEach(b=>b.onclick=()=>activatePerk(b.dataset.perk));
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('action').onclick=()=>game.phase==='paused'?resume():start();
$('restart').onclick=()=>start(true);
$('newAttempt').onclick=()=>start(true);
$('saveExit').onclick=leaveSavedGame;
$('swapTraveler').onclick=swapTraveler;
$('pause').onclick=()=>game.phase==='paused'?resume():pause();
window.addEventListener('storage',e=>{
  if(e.key!==null&&e.key!==slotKey())return;
  if(['title','over'].includes(game.phase)){refreshSlot();syncMenuTraveler();update();return;}
  if(readSlot().raw===activeSlot.raw)return;
  stale=true;saveError='A newer save exists in another tab. Return to the menu to continue it.';
  game.pause();audio.stop();resetClock();update();
});
const sound=$('sound');
const soundLabel=sound.querySelector('b');
function needsMusicTap(){
  return game.phase==='title'&&audio.sound&&audio.ctx?.state!=='running';
}
function updateSoundControl(){
  const needsTap=needsMusicTap();
  setText(soundLabel,needsTap?'Play music':audio.sound?'Sound on':'Sound off');
  const pressed=needsTap?null:String(audio.sound);
  if(sound.getAttribute('aria-pressed')!==pressed){
    if(pressed===null)sound.removeAttribute('aria-pressed');
    else sound.setAttribute('aria-pressed',pressed);
  }
}
sound.onclick=()=>{
  if(!needsMusicTap())audio.sound=!audio.sound;
  if(audio.sound) wakeSound();
  else audio.stop();
  updateSoundControl();
};
// A controller start or an interruption can leave audio waiting for a browser gesture.
function recoverSoundOnInput(event){
  if(event.isTrusted&&!sound.contains(event.target)&&['title','ready','play'].includes(game.phase))wakeSound();
}
document.addEventListener('pointerup',recoverSoundOnInput,true);
document.addEventListener('click',recoverSoundOnInput,true);
document.addEventListener('keydown',recoverSoundOnInput,true);
const directionKeys={arrowleft:'left',arrowright:'right',arrowup:'up',arrowdown:'down'};
const perkKeys={a:'teleport',s:'fireball',d:'freeze',f:'cocoBomb','1':'teleport','2':'fireball','3':'freeze','4':'cocoBomb'};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const key=e.key.toLowerCase();
  const perk=perkKeys[key];
  if(perk&&!e.repeat&&game.phase==='play'){e.preventDefault();activatePerk(perk);return;}
  const dir=directionKeys[key];
  if(dir&&['play','ready'].includes(game.phase)){e.preventDefault();game.input(dir);}
  else if(e.code==='Space'&&!e.repeat&&!e.target.closest('button,a')&&!['title','over'].includes(game.phase)){
    e.preventDefault();game.phase==='paused'?resume():pause();
  }
});
let contact=null;
const controlPad=$('arcadePad');
let padContact=null,highlightTimer=null;
function resetPad(){padContact=null;clearTimeout(highlightTimer);delete controlPad.dataset.active;}
function padDirection(dx,dy){return Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');}
function sendPad(dir){
  if(touchLandscape||!['play','ready'].includes(game.phase))return;
  game.input(dir);controlPad.dataset.active=dir;
  clearTimeout(highlightTimer);highlightTimer=setTimeout(()=>delete controlPad.dataset.active,160);
}
controlPad.addEventListener('pointerdown',e=>{
  if(touchLandscape||!e.isPrimary||e.button!==0||padContact||!['play','ready'].includes(game.phase))return;
  e.preventDefault();const r=controlPad.getBoundingClientRect();
  const dir=e.target.closest('[data-direction]')?.dataset.direction||padDirection(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  padContact={id:e.pointerId,x:e.clientX,y:e.clientY,dir,swiped:false};controlPad.setPointerCapture(e.pointerId);
  // Immediate tap response; a subsequent swipe supersedes the queued direction.
  sendPad(dir);
});
function padSwipe(e){
  if(!padContact||e.pointerId!==padContact.id)return;
  const dx=e.clientX-padContact.x,dy=e.clientY-padContact.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
  padContact.swiped=true;padContact.x=e.clientX;padContact.y=e.clientY;sendPad(padDirection(dx,dy));
}
controlPad.addEventListener('pointermove',padSwipe);
controlPad.addEventListener('pointerup',e=>{if(padContact?.id===e.pointerId){padSwipe(e);padContact=null;}});
for(const type of ['pointercancel','lostpointercapture'])controlPad.addEventListener(type,e=>{if(padContact?.id===e.pointerId)padContact=null;});
controlPad.addEventListener('click',e=>{if(e.detail===0){const dir=e.target.closest('[data-direction]')?.dataset.direction;if(dir)sendPad(dir);}});
const surface=$('surface'), swipeArea=cabinet.parentElement;
swipeArea.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!['play','ready'].includes(game.phase))return;
  if(e.target.closest('button,a,input,select,textarea'))return;
  if(touchLandscape ? e.pointerType!=='touch' : !surface.contains(e.target))return;
  contact={id:e.pointerId,x:e.clientX,y:e.clientY};
  swipeArea.setPointerCapture(e.pointerId);
});
function swipe(e) {
  if(!contact||e.pointerId!==contact.id)return;
  const dx=e.clientX-contact.x,dy=e.clientY-contact.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
  if(['play','ready'].includes(game.phase))game.input(padDirection(dx,dy));
  contact=null;
}
swipeArea.addEventListener('pointermove',swipe);
swipeArea.addEventListener('pointerup',e=>{
  if(contact?.id!==e.pointerId)return;
  swipe(e);
  contact=null;
});
for(const type of ['pointercancel','lostpointercapture']){
  swipeArea.addEventListener(type,e=>{if(contact?.id===e.pointerId)contact=null;});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);

function controllerConfirm() {
  if(game.phase==='paused') resume();
  else if(game.phase==='title'||game.phase==='over') start();
}
const pollController=controllerInput({
  steer(dir) {
    if(game.phase==='title'||game.phase==='over') {
      if(dir==='left'||dir==='right') {
        const style=dir==='left'?'man':'woman';
        document.querySelector('[data-style="'+style+'"]').click();
      }
    } else game.input(dir);
  },
  face(button){
    if(game.phase==='play')activatePerk(['teleport','fireball','freeze','cocoBomb'][button]);
    else if(button===0)controllerConfirm();
  },
  menu() {
    if(['title','over','paused'].includes(game.phase)) controllerConfirm();
    else pause();
  },
  disconnected:pause,
  status:message=>setText($('controllerStatus'),message)
});
function frame(now) {
  audio.syncTitle(game.phase==='title'&&!document.hidden);
  updateSoundControl();
  pollController();
  const active=!['title','over','paused'].includes(game.phase);
  if(lastTime!==null && active) debt+=Math.min(now-lastTime,250);
  lastTime=now;
  while(debt+1e-7>=1000/HZ){
    debt-=1000/HZ;const previousPhase=game.phase;game.step();
    if(previousPhase!==game.phase||game.events.includes('death')||game.events.includes('clear')||game.events.includes('perkSpawn')||game.events.includes('perkExpired')||game.events.includes('perkPickup')||game.events.includes('trapCatch')||now-lastSaved>=1000)saveNow();
    audio.sync(game);
    for(const event of game.events)audio.effect(event);
    dirty=true;
  }
  if(dirty){render(game,style,now);update();dirty=false;}
  requestAnimationFrame(frame);
}
wakeSound();
requestAnimationFrame(frame);
window.addEventListener('resize',syncViewport);
window.visualViewport?.addEventListener('resize',syncViewport);
window.visualViewport?.addEventListener('scroll',syncViewport);
screen.orientation?.addEventListener?.('change',syncViewport);
touchInput.addEventListener('change',syncViewport);
desktopCabinet.addEventListener('change',syncViewport);
if(typeof ResizeObserver!=='undefined'){
  const fitObserver=new ResizeObserver(scheduleFit);
  for(const node of [cabinet,cabinet.querySelector('.metal'),cabinet.querySelector('.hud'),cabinet.querySelector('.deck'),$('saveNotice'),$('fruitNotice'),$('powerTools')].filter(Boolean))fitObserver.observe(node);
}
syncViewport();
