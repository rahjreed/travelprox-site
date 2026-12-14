// Instrument the original engine without editing its mechanics or controller code.
import {Game} from './engine.js';
const original={start:Game.prototype.start,input:Game.prototype.input,step:Game.prototype.step};
let armed=false,ticks=0,inputs=[],tracking=false,finished=false;
const send=data=>parent.postMessage({channel:'tpx-coconut-engine',...data},location.origin);
Game.prototype.start=function(...args){const result=original.start.apply(this,args);if(armed){ticks=0;inputs=[];finished=false;tracking=true;send({type:'start',traveler:document.querySelector('[data-style="woman"]')?.getAttribute('aria-pressed')==='true'?'maya':'kai'});}return result;};
Game.prototype.input=function(direction){if(tracking&&['play','ready'].includes(this.phase)&&this.player.want!==direction&&inputs.length<6000)inputs.push({tick:ticks,direction});return original.input.call(this,direction);};
Game.prototype.step=function(){const count=tracking&&!['title','paused','over'].includes(this.phase);const result=original.step.call(this);if(count)ticks++;if(tracking&&this.phase==='over'&&!finished){finished=true;tracking=false;send({type:'finish',ticks,inputs,score:this.score,level:this.level});}return result;};
await import('./game.js');armed=true;
const chosen=new URLSearchParams(location.search).get('traveler');document.querySelector('[data-style="'+(chosen==='maya'?'woman':'man')+'"]').click();
