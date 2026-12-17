import {controllerInput} from './gamepad.js';
import {Game,HZ,achievementFor} from './engine.js';
import {createRenderer} from './render.js';
import {palm,coconut,drink,fruit} from './sprites.js';
import {CHARACTER_SIZE,person} from './characters.js';
import {ArcadeAudio} from './audio.js';

const $=id=>document.getElementById(id);
const game=new Game(), audio=new ArcadeAudio(), canvas=$('maze'), render=createRenderer(canvas);
const bestKey='tpx-coconut-best-v1';
let best=0, style='man', lastTime=null, debt=0, dirty=true;
try {best=Math.max(0,parseInt(localStorage.getItem(bestKey),10)||0);} catch {}
const recordsKey=bestKey+'-records-v2';
let records={level:0,cleared:0,lifeSeconds:0};
try{const saved=JSON.parse(localStorage.getItem(recordsKey)||'null');if(saved)for(const k of Object.keys(records))if(Number.isSafeInteger(saved[k])&&saved[k]>=0)records[k]=saved[k];}catch{}
const timeLabel=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const pad=(n,len)=>String(n).padStart(len,'0');
function headshot(canvas,options) {
  const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
  const scale=Math.min(canvas.width/CHARACTER_SIZE.width,canvas.height/CHARACTER_SIZE.height);
  c.save();c.translate(canvas.width/2,canvas.height/2+scale);c.scale(scale,scale);
  person(c,0,0,options);c.restore();
}
for(const b of document.querySelectorAll('[data-style]')) {
  headshot(b.querySelector('canvas'),{style:b.dataset.style});
  b.onclick=()=>{
    style=b.dataset.style;
    document.querySelectorAll('[data-style]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));
    headshot($('head'),{style});dirty=true;
  };
}
for(const el of document.querySelectorAll('[data-boss]')) {
  el.width=CHARACTER_SIZE.width;el.height=CHARACTER_SIZE.height;el.setAttribute('aria-hidden','true');
  headshot(el,{id:Number(el.dataset.boss)});
}
for(const el of document.querySelectorAll('[data-item]')) {
  (el.dataset.item==='nut'?coconut:el.dataset.item==='fruit'?fruit:drink)(el.getContext('2d'),9,8);
}
headshot($('head'),{style});
const logo=$('mark').getContext('2d');
for(let y=0;y<26;y++){
  const r=Math.round(Math.sqrt(Math.max(0,13**2-(y-13)**2)));
  if(y<15||y%4!==0){logo.fillStyle=y<9?'#ffe2a0':y<17?'#ffb582':'#f88783';logo.fillRect(24-r,y+1,r*2,1);}
}
palm(logo,8,31,.88);logo.fillStyle='#65bca9';logo.fillRect(1,31,33,2);

function update() {
  if(game.phase!=='title'){
    const next={level:Math.max(records.level,game.level),cleared:Math.max(records.cleared,game.clearedLevel),lifeSeconds:Math.max(records.lifeSeconds,Math.floor(game.longestLifeTicks/HZ))};
    if(Object.keys(next).some(k=>next[k]!==records[k])){records=next;try{localStorage.setItem(recordsKey,JSON.stringify(records));}catch{}}
  }
  setText($('recordLevel'),String(records.level));setText($('recordLife'),timeLabel(records.lifeSeconds));
  setText($('recordRank'),achievementFor(records.cleared)||'Clear level 25 to earn your first title');
  setText($('score'),pad(game.score,6));
  if(game.score>best) {
    best=game.score;try{localStorage.setItem(bestKey,String(best));}catch{}
  }
  setText($('best'),pad(best,6));setText($('level'),pad(game.level,2));setText($('lives'),String(game.lives));
  setText($('islandName'),game.destination.toUpperCase());
  setText($('titleIslandName'),game.destination.toUpperCase());
  canvas.setAttribute('aria-label',game.destination+' maze. Steer with a controller, keyboard, swipe or the arcade touch pad.');
  const phase=game.phase, title=phase==='title',over=phase==='over',paused=phase==='paused';
  document.documentElement.classList.toggle('playing',phase==='play'||phase==='ready');
  $('titles').hidden=!title&&!over;
  $('travelerSelect').hidden=!title&&!over;
  $('padDeck').hidden=title||over;
  if(!['play','ready'].includes(phase))resetPad();
  const banner={ready:'Ready!',paused:'Game paused',clear:achievementFor(game.level)&&[25,50,100,200,300,400,500,1000].includes(game.level)?'Milestone unlocked!':'Island cleared!',over:'Vacation over',death:game.lives?'Caught!':'Last life lost'}[phase];
  $('banner').hidden=!banner;
  if(banner)setText($('banner'),banner);
  $('action').hidden=!title&&!over&&!paused;
  setText($('action').querySelector('b'),paused?'Resume':over?'Play again':'Start game');
  $('restart').hidden=!paused;
  $('pause').disabled=title||over;setText($('pause'),paused?'Resume':'Pause');
  const messages={title:'Ready to play',over:'Final score '+game.score,paused:'On a break',ready:matchMedia('(pointer:coarse)').matches?'Tap or swipe the pad':'Arrows or WASD to steer',clear:'Next: new island',death:'Caught by a boss'};
  setText($('status'),messages[phase] || (game.power?'Drink power  '+(game.power/HZ).toFixed(1)+' s':game.items.size+' left'));
  const notice=$('fruitNotice');notice.hidden=!game.fruit||title||over;
  if(game.fruit)setText(notice,game.fruit.name+' +'+game.fruit.points+' · below the boss house · '+Math.ceil(game.fruit.ticks/HZ)+'s');
}
function resetClock(){lastTime=null;debt=0;dirty=true;}
function pause() {game.pause();audio.stop();resetClock();update();}
function resume() {
  game.resume();resetClock();canvas.focus({preventScroll:true});update();
  audio.enable().then(()=>audio.sync(game));
}
function start() {
  audio.stop();game.start();resetClock();canvas.focus({preventScroll:true});update();
  audio.enable();
}
$('action').onclick=()=>game.phase==='paused'?resume():start();
$('restart').onclick=start;
$('pause').onclick=()=>game.phase==='paused'?resume():pause();
const sound=$('sound');
sound.onclick=()=>{
  audio.sound=!audio.sound;
  sound.setAttribute('aria-pressed',String(audio.sound));
  setText(sound.querySelector('b'),audio.sound?'on':'off');
  if(audio.sound) audio.enable().then(()=>audio.sync(game));
  else audio.stop();
};
const keys={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down'};
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const dir=keys[e.key.toLowerCase()];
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
  if(!['play','ready'].includes(game.phase))return;
  game.input(dir);controlPad.dataset.active=dir;
  clearTimeout(highlightTimer);highlightTimer=setTimeout(()=>delete controlPad.dataset.active,160);
}
controlPad.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||padContact||!['play','ready'].includes(game.phase))return;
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
const surface=$('surface');
surface.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!['play','ready'].includes(game.phase))return;
  contact={id:e.pointerId,x:e.clientX,y:e.clientY};surface.setPointerCapture(e.pointerId);
});
function swipe(e) {
  if(!contact||e.pointerId!==contact.id)return;
  const dx=e.clientX-contact.x,dy=e.clientY-contact.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))<12)return;
  game.input(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'));
  contact=null;
}
surface.addEventListener('pointermove',swipe);
surface.addEventListener('pointerup',e=>{swipe(e);contact=null;});
surface.addEventListener('lostpointercapture',()=>{contact=null;});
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
  confirm:controllerConfirm,
  menu() {
    if(['title','over','paused'].includes(game.phase)) controllerConfirm();
    else pause();
  },
  disconnected:pause,
  status:message=>setText($('controllerStatus'),message)
});
function frame(now) {
  pollController();
  const active=!['title','over','paused'].includes(game.phase);
  if(lastTime!==null && active) debt+=Math.min(now-lastTime,250);
  lastTime=now;
  while(debt+1e-7>=1000/HZ){
    debt-=1000/HZ;game.step();
    audio.sync(game);
    for(const event of game.events)audio.effect(event);
    dirty=true;
  }
  if(dirty){render(game,style,now);update();dirty=false;}
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

