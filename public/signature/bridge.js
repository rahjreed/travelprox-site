// Instrument the original engine without editing its mechanics or controller code.
import {Game} from './engine.js';
const original={start:Game.prototype.start,input:Game.prototype.input,step:Game.prototype.step,restoreState:Game.prototype.restoreState,usePower:Game.prototype.usePower};
let armed=false,ticks=0,inputs=[],tracking=false,playing=false,finished=false,starterInventory=false;
const send=data=>parent.postMessage({channel:'tpx-coconut-engine',...data},location.origin);
Game.prototype.start=function(...args){const result=original.start.apply(this,args);if(armed){ticks=0;inputs=[];finished=false;playing=true;tracking=this.mode==='classic'&&this.level===1;starterInventory=this.supplies.seed===1979&&this.supplies.claimed.length===0&&Object.values(this.supplies.inventory).every(n=>n===1);send({type:'start',eligible:tracking,mode:this.mode,traveler:document.querySelector('[data-style="woman"]')?.getAttribute('aria-pressed')==='true'?'maya':'kai'});}return result;};
Game.prototype.restoreState=function(...args){const result=original.restoreState.apply(this,args);if(armed){ticks=0;inputs=[];finished=false;playing=true;tracking=false;send({type:'restored',mode:this.mode});}return result;};
Game.prototype.input=function(direction){if(tracking&&['play','ready'].includes(this.phase)&&this.player.want!==direction&&inputs.length<6000)inputs.push({tick:ticks,direction});return original.input.call(this,direction);};
Game.prototype.usePower=function(kind){const used=original.usePower.call(this,kind);if(used&&tracking){if(starterInventory&&inputs.length<6000)inputs.push({tick:ticks,direction:kind});else{tracking=false;send({type:'local-perks'});}}return used;};
Game.prototype.step=function(){const count=tracking&&!['title','paused','over'].includes(this.phase);const result=original.step.call(this);if(count)ticks++;if(playing&&this.phase==='over'&&!finished){finished=true;playing=false;const eligible=tracking;tracking=false;send({type:'finish',eligible,mode:this.mode,ticks,inputs,score:this.score,level:this.level});}return result;};
await import('./game.js');armed=true;
const chosen=new URLSearchParams(location.search).get('traveler');
if(chosen==='kai'||chosen==='maya')document.querySelector('[data-style="'+(chosen==='maya'?'woman':'man')+'"]').click();


// This link exists only on the engine's menu; active players save and exit first.
const back=document.querySelector('.topbar .back');
if(back){const link=document.createElement('a');link.className='back';link.href='#';link.textContent='← Back to your host';link.addEventListener('click',event=>{event.preventDefault();send({type:'menu-exit'});});back.replaceWith(link);}
