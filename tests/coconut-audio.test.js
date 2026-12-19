import test from 'node:test';
import assert from 'node:assert/strict';
import {ArcadeAudio} from '../public/dashboard-preview/studio/coconut-escape/audio.js';

const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
const node=()=>({connect(){},disconnect(){this.disconnected=true;}});
const source=()=>({...node(),frequency:param(),start(at){this.started=at;},stop(at){this.stopped=at;}});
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

test('coconut pickup is one dry, bounded, decaying original percussion sample',()=>{
  const audio=setup();
  audio.effect('nut');
  const {source,gain,end,priority}=audio.cue;
  const buffer=source.buffer,samples=buffer.getChannelData(0);
  assert.ok(buffer.duration>=.060&&buffer.duration<=.070);
  assert.equal(Math.abs(samples[0]),0);
  assert.equal(Math.abs(samples.at(-1)),0);
  assert.ok(samples.every(Number.isFinite));
  assert.ok(Math.max(...samples.map(Math.abs))<1);
  const rms=values=>Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length);
  assert.ok(rms(samples.slice(0,220))>10*rms(samples.slice(-220)));
  assert.equal(priority,0);
  assert.equal(source.started,1);
  assert.equal(source.stopped,end);
  assert.equal(gain.gain.value,.15);
});

test('rapid pickups reuse the sample and higher priority cues still interrupt',()=>{
  const audio=setup();
  audio.effect('nut');
  const first=audio.cue;
  audio.ctx.currentTime+=.03;
  audio.effect('nut');
  assert.equal(audio.cue.source.buffer,first.source.buffer);
  assert.ok(first.gain.disconnected);
  const second=audio.cue;
  first.source.onended();
  assert.equal(audio.cue,second);
  audio.effect('drink');
  const drink=audio.cue;
  assert.equal(drink.source.type,'square');
  assert.ok(second.gain.disconnected);
  audio.effect('nut');
  assert.equal(audio.cue,drink);
  audio.stop();
  assert.equal(audio.cue,null);
  assert.ok(drink.gain.disconnected);
});

test('muting, suspended audio and stopping retain the existing behavior',()=>{
  const audio=setup();
  audio.sound=false;
  audio.effect('nut');
  assert.equal(audio.cue,null);
  audio.sound=true;
  audio.ctx.state='suspended';
  audio.effect('nut');
  assert.equal(audio.cue,null);
  audio.ctx.state='running';
  audio.effect('nut');
  const voice=audio.cue;
  voice.source.onended();
  assert.equal(audio.cue,null);
  audio.effect('nut');
  audio.stop();
  assert.equal(audio.cue,null);
});
