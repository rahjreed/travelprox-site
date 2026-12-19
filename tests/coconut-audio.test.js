import test from 'node:test';
import assert from 'node:assert/strict';
import {ArcadeAudio} from '../public/dashboard-preview/studio/coconut-escape/audio.js';
import {Game,HZ,POWER_TICKS,POWER_WARNING_TICKS} from '../public/dashboard-preview/studio/coconut-escape/engine.js';

const param=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push([v,t]);},exponentialRampToValueAtTime(v,t){this.events.push([v,t]);},linearRampToValueAtTime(v,t){this.events.push([v,t]);}});
const node=()=>({connect(){},disconnect(){this.disconnected=true;}});
const source=()=>({...node(),frequency:param(),start(at,offset=0){this.started=at;this.offset=offset;},stop(at){this.stopped=true;this.stopAt=at;}});
function setup(){
  const audio=new ArcadeAudio();
  audio.ctx={
    state:'running',currentTime:1,destination:{},
    createGain:()=>({...node(),gain:param()}),
    createOscillator:source,createBufferSource:source,
    createBuffer(channels,length,rate){
      assert.equal(channels,1);
      const samples=new Float32Array(length);
      return {duration:length/rate,getChannelData:()=>samples};
    }
  };
  return audio;
}
const game={phase:'play',power:POWER_TICKS,powerExpiring:false};
function verifyBuffer(buffer){
  const samples=buffer.getChannelData(0);
  assert.ok(samples.every(Number.isFinite));
  assert.ok(samples.some(x=>Math.abs(x)>.1));
  assert.ok(samples.every(x=>Math.abs(x)<=1));
  assert.equal(Math.abs(samples[0]),0);
  assert.equal(Math.abs(samples.at(-1)),0);
}

test('original coconut pickup retains its exact two triangle pitch sweeps',()=>{
  const audio=setup();
  audio.effect('nut');
  const voice=audio.cue;
  assert.equal(voice.source.type,'triangle');
  assert.equal(voice.priority,0);
  assert.deepEqual(voice.source.frequency.events.map(([v])=>v),[580,390,810,530]);
  assert.equal(voice.gain.gain.events[1][0],.11);
});

test('power drink uses a bounded original fizzy pop and chime, preserving cue priority',()=>{
  const audio=setup();
  audio.effect('drink');
  const drink=audio.cue,buffer=drink.source.buffer;
  verifyBuffer(buffer);
  assert.ok(Math.abs(buffer.duration-.34)<.001);
  assert.equal(drink.priority,1);
  audio.effect('nut');
  assert.equal(audio.cue,drink);
  audio.effect('capture');
  assert.equal(audio.cue.source.type,'square');
  assert.ok(drink.source.stopped&&drink.gain.disconnected);
  drink.source.onended();
  assert.equal(audio.cue.priority,2);
  audio.stop();
  audio.effect('drink');
  assert.equal(audio.cue.source.buffer,buffer);
});

test('the accelerating percussion cue plays once for the exact drink duration, without restarting at warning',()=>{
  const audio=setup();
  audio.sync(game);
  const normal=audio.powerLoop;
  assert.equal(normal.source.loop,false);
  verifyBuffer(normal.source.buffer);
  assert.equal(normal.source.buffer.duration,POWER_TICKS/HZ);
  assert.equal(normal.source.offset,0);
  audio.ctx.currentTime+=(POWER_TICKS-POWER_WARNING_TICKS)/HZ;
  audio.sync({...game,power:POWER_WARNING_TICKS,powerExpiring:true});
  assert.equal(audio.powerLoop,normal);
  // A second drink always starts the same song from its first note.
  audio.sync(game);
  assert.ok(normal.source.stopped&&normal.gain.disconnected);
  assert.equal(audio.powerLoop.source.buffer,normal.source.buffer);
  assert.equal(audio.powerLoop.source.offset,0);
});

test('the percussion cue resumes from the exact remaining power time after capture freeze or pause',()=>{
  const audio=setup();
  const partial={...game,power:POWER_TICKS-2*HZ};
  audio.sync(partial);
  const initial=audio.powerLoop;
  assert.equal(initial.source.offset,2);
  audio.sync({...partial,captureFreeze:36});
  assert.ok(initial.source.stopped);
  assert.equal(audio.powerLoop,null);
  audio.ctx.currentTime+=.6;
  audio.sync(partial);
  assert.equal(audio.powerLoop.source.offset,2);
  audio.sync({...partial,phase:'paused'});
  audio.ctx.currentTime+=30;
  audio.sync(partial);
  assert.equal(audio.powerLoop.source.offset,2);
  audio.ctx.currentTime+=1;
  audio.sync(partial);
  assert.equal(audio.powerLoop.source.offset,2);
  assert.equal(audio.powerLoop.source.started,audio.ctx.currentTime);
});

test('capturing a boss in a current game leaves percussion playing without restarting',()=>{
  const audio=setup(),game=new Game();
  game.start();for(let i=0;i<90;i++)game.step();
  game.power=POWER_TICKS;
  audio.sync(game);const track=audio.powerLoop;
  const boss=game.bosses[0];Object.assign(boss,{x:game.player.x,y:game.player.y,state:'active',scared:true});
  game.contact(boss);audio.effect('capture');audio.sync(game);
  assert.equal(audio.powerLoop,track);assert.ok(!track.source.stopped);
  game.step();audio.ctx.currentTime+=1/HZ;audio.sync(game);
  assert.equal(game.power,POWER_TICKS-1);assert.equal(audio.powerLoop,track);
  assert.equal(audio.cue.source.type,'square');
});

test('power rhythm stops on pause, expiry, mute and stop, and resumes without stacking',()=>{
  const audio=setup();
  audio.sync(game);
  let active=audio.powerLoop;
  audio.sync({...game,phase:'paused'});
  assert.ok(active.source.stopped&&active.gain.disconnected);
  assert.equal(audio.powerLoop,null);
  audio.sync(game);
  active=audio.powerLoop;
  audio.sync({...game,power:0});
  assert.ok(active.source.stopped);
  assert.equal(audio.powerLoop,null);
  audio.sync(game);
  active=audio.powerLoop;
  audio.sound=false;
  audio.sync(game);
  assert.ok(active.source.stopped);
  assert.equal(audio.powerLoop,null);
  audio.sound=true;
  audio.ctx.state='suspended';
  audio.sync(game);
  assert.equal(audio.powerLoop,null);
  audio.ctx.state='running';
  audio.sync(game);
  active=audio.powerLoop;
  audio.effect('drink');
  audio.stop();
  assert.ok(active.source.stopped);
  assert.equal(audio.powerLoop,null);
  assert.equal(audio.cue,null);
});
