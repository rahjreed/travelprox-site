import test from 'node:test';
import assert from 'node:assert/strict';
import {ArcadeAudio} from '../public/dashboard-preview/studio/coconut-escape/audio.js';

const param=()=>({value:0,events:[],setValueAtTime(v,t){this.events.push([v,t]);},exponentialRampToValueAtTime(v,t){this.events.push([v,t]);}});
const node=()=>({connect(){},disconnect(){this.disconnected=true;}});
const source=()=>({...node(),frequency:param(),start(at){this.started=at;},stop(at){this.stopped=true;this.stopAt=at;}});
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
const game={phase:'play',power:300,powerExpiring:false};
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

test('electric power aura is continuous, cached and switches to faster flutter only at warning',()=>{
  const audio=setup();
  audio.sync(game);
  const normal=audio.powerLoop;
  assert.equal(normal.source.loop,true);
  verifyBuffer(normal.source.buffer);
  assert.equal(normal.source.buffer.duration,1);
  const normalSamples=normal.source.buffer.getChannelData(0);
  // Unlike a series of chimes, the aura has audible energy in every interior window.
  for(let offset=220;offset<normalSamples.length-441;offset+=441){
    const window=normalSamples.slice(offset,offset+441);
    const rms=Math.sqrt(window.reduce((sum,x)=>sum+x*x,0)/window.length);
    assert.ok(rms>.06);
  }
  audio.sync(game);
  assert.equal(audio.powerLoop,normal);
  audio.sync({...game,powerExpiring:true});
  const fast=audio.powerLoop;
  assert.ok(normal.source.stopped&&normal.gain.disconnected);
  assert.equal(fast.source.buffer.duration,1);
  verifyBuffer(fast.source.buffer);
  // The separately synthesized warning changes the flutter, not playback speed.
  assert.notDeepEqual(fast.source.buffer.getChannelData(0).slice(0,1000),
    normal.source.buffer.getChannelData(0).slice(0,1000));
  audio.sync(game);
  assert.equal(audio.powerLoop.source.buffer,normal.source.buffer);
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
