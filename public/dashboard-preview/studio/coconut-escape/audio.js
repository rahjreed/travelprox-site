import {HZ,POWER_TICKS} from './engine.js';

// Each cue uses one voice: generated audio or oscillator notes [start Hz, end Hz, seconds].
const CUES = {
  cocoBomb:{priority:3,wave:'triangle',volume:.14,notes:[[155,47,.22],[47,31,.20]]},
  perkPickup:{priority:2,wave:'triangle',volume:.1,notes:[[520,730,.055],[880,1200,.07]]},
  teleport:{priority:2,wave:'triangle',volume:.1,notes:[[350,1050,.09],[900,380,.10]]},
  fireball:{priority:2,wave:'sine',volume:.10,notes:[[510,210,.10],[185,72,.18]]},
  trapCatch:{priority:2,wave:'triangle',volume:.12,notes:[[410,105,.13],[105,47,.16]]},
  freeze:{priority:2,wave:'triangle',volume:.1,notes:[[960,760,.06],[760,540,.1],[540,1080,.08]]},
  nut: {priority:0, wave:'triangle', volume:.11, notes:[[580,390,.025],[810,530,.040]]},
  drink: {priority:1, sample:'drink', volume:.13},
  fruit: {priority:2, wave:'triangle', volume:.12, notes:[[440,660,.055],[660,880,.055],[880,1320,.14]]},
  capture: {priority:2, wave:'square', volume:.075, notes:[[730,400,.055],[670,960,.055],[1210,910,.095]]},
  death: {priority:3, wave:'sawtooth', volume:.060, notes:[[390,235,.10],[210,134,.095],[127,52,.19]]},
  clear: {priority:3, wave:'triangle', volume:.13, notes:[[370,370,.080],[554,554,.080],[740,740,.080],[988,1047,.19]]},
};

// Original steel-pan-style percussion. Damped resonant modes ring after a
// quick attack, rather than a continuous frequency sweep.
const POWER_RATE=22050, TAU=2*Math.PI;
function mixPan(samples,at,midi,amp,length=.17){
  const start=Math.round(at*POWER_RATE), count=Math.min(Math.round(length*POWER_RATE),samples.length-start);
  const hz=440*2**((midi-69)/12);
  for(let i=0;i<count;i++){
    const t=i/POWER_RATE,p=TAU*hz*t;
    const edge=Math.min(1,t/.003,(count-1-i)/(POWER_RATE*.012));
    const tone=.56*Math.sin(p)*Math.exp(-t*17)
      +.24*Math.sin(p*2.01)*Math.exp(-t*29)
      +.13*Math.sin(p*2.99)*Math.exp(-t*45)
      +.07*Math.sin(p*4.16)*Math.exp(-t*65);
    samples[start+i]+=amp*edge*tone;
  }
}

function makeDrinkCue(ctx){
  const buffer=ctx.createBuffer(1,Math.round(POWER_RATE*.34),POWER_RATE);
  const samples=buffer.getChannelData(0);
  let seed=76281,previous=0;
  for(let i=0;i<Math.round(.11*POWER_RATE);i++){
    const t=i/POWER_RATE;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/2147483648-1;
    const fizz=(noise-previous*.75)*.27*Math.exp(-t*35);
    previous=noise;
    const pop=.42*Math.sin(TAU*(220*t+2*(1-Math.exp(-t*65))))*Math.exp(-t*75);
    samples[i]=(pop+fizz)*Math.min(1,t/.0015,(.11-t)/.01);
  }
  mixPan(samples,.035,72,.65);
  mixPan(samples,.105,76,.66);
  mixPan(samples,.175,81,.72,.16);
  return buffer;
}

// Eight bars of an original island-pop arcade jingle, timed to one drink.
// The final two bars have a recognizable rising turn and descending cadence.
const ISLAND_BARS=[
  {chord:[62,66,69],bass:[38,45,50,45],lead:[[0,74,.65],[.75,78,.4],[1.25,81,.65],[2,83,.43],[2.5,81,.42],[3,76,.8]]},
  {chord:[62,67,71],bass:[43,50,55,50],lead:[[0,79,.65],[.75,83,.4],[1.25,81,.65],[2,79,.42],[2.5,78,.42],[3,74,.8]]},
  {chord:[62,66,71],bass:[47,42,59,42],lead:[[0,78,.65],[.75,81,.4],[1.25,83,.65],[2,86,.43],[2.5,83,.42],[3,81,.8]]},
  {chord:[61,64,69],bass:[45,40,57,40],lead:[[0,76,.65],[.75,81,.4],[1.25,79,.65],[2,76,.43],[2.5,73,.42],[3,76,.8]]},
  {chord:[62,66,69],bass:[38,45,50,45],lead:[[0,74,.65],[.75,78,.4],[1.25,81,.65],[2,83,.43],[2.5,81,.42],[3,78,.8]]},
  {chord:[62,67,71],bass:[43,50,55,50],lead:[[0,79,.65],[.75,83,.4],[1.25,86,.65],[2,83,.42],[2.5,81,.42],[3,79,.8]]},
  {chord:[61,64,69],bass:[45,40,57,40],lead:[[0,76,.44],[.5,79,.44],[1,81,.44],[1.5,83,.44],[2,85,.75],[3,81,.8]]},
  {chord:[62,66,69],bass:[38,45,50,38],lead:[[0,81,.44],[.5,78,.44],[1,76,.85],[2,74,1.9]]}
];
function makePowerMusic(ctx){
  const duration=POWER_TICKS/HZ, beat=duration/(4*ISLAND_BARS.length);
  const buffer=ctx.createBuffer(1,Math.round(POWER_RATE*duration),POWER_RATE);
  const samples=buffer.getChannelData(0);
  let seed=521987;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  function mix(at,length,amp,wave){
    const start=Math.round(at*beat*POWER_RATE);
    const count=Math.min(Math.round(length*beat*POWER_RATE),samples.length-start);
    for(let i=0;i<count;i++){
      const t=i/POWER_RATE,edge=Math.min(1,t/.004,(count-1-i)/(POWER_RATE*.018));
      samples[start+i]+=amp*edge*wave(t);
    }
  }
  function note(at,midi,length,amp,voice){
    const hz=440*2**((midi-69)/12);
    mix(at,length,amp,t=>{
      const p=TAU*hz*t;
      if(voice==='bass')return (.76*Math.sin(p)+.24*Math.sin(p*2))*Math.exp(-t*4);
      if(voice==='keys')return (.62*Math.sin(p)+.25*Math.sin(p*2)+.13*Math.sin(p*3))*Math.exp(-t*15);
      const q=p+.06*Math.sin(TAU*6*t);
      return (.75*Math.sin(q)+.18*Math.sin(2*q)+.07*Math.sin(3*q))*Math.exp(-t*1.9);
    });
  }
  ISLAND_BARS.forEach(({chord,bass,lead},bar)=>{
    const start=bar*4;
    for(let i=0;i<4;i++){
      note(start+[0,1.25,2,3.25][i],bass[i],.61,.20,'bass');
      for(const midi of chord)note(start+i+.5,midi,.45,.064,'keys');
      mix(start+i,.44,.12,t=>Math.sin(TAU*(52*t+2*(1-Math.exp(-32*t))))*Math.exp(-t*22));
      mix(start+i+.5,.20,.047,t=>noise()*Math.exp(-t*55));
      if(i%2)mix(start+i,.28,.09,t=>(noise()*.75+Math.sin(TAU*610*t)*.25)*Math.exp(-t*37));
    }
    for(const [offset,midi,length] of lead)note(start+offset,midi,length,.30,'lead');
  });
  // Bound peak level and taper the full song to silence at the exact endpoint.
  let peak=0;
  for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
  const scale=peak>.82?.82/peak:1;
  for(let i=0;i<samples.length;i++)samples[i]*=scale*Math.min(1,i/(POWER_RATE*.006),(samples.length-1-i)/(POWER_RATE*.025));
  return buffer;
}

// Original title cue: eight bars of offbeat keys, syncopated bass and a plucked hook.
const TITLE_BPM=122;
const TITLE_BARS=[
  {chord:[60,64,67],bass:[36,43,48,43],hook:[[.5,76],[1.5,79],[2.5,81],[3,79]]},
  {chord:[59,62,67],bass:[43,38,47,38],hook:[[0,74],[1,71],[2.5,74],[3.5,79]]},
  {chord:[60,64,69],bass:[45,40,48,40],hook:[[.5,76],[1.5,81],[2,84],[3.5,81]]},
  {chord:[60,65,69],bass:[41,48,45,48],hook:[[0,77],[1.5,76],[2.5,72],[3.5,74]]},
  {chord:[60,64,67],bass:[36,43,48,40],hook:[[.5,76],[1,79],[2,84],[3,79]]},
  {chord:[59,62,67],bass:[43,38,47,38],hook:[[.5,83],[1.5,79],[2.5,74],[3.5,71]]},
  {chord:[60,64,69],bass:[45,40,48,40],hook:[[0,72],[1,76],[1.75,81],[2.5,79],[3.5,76]]},
  {chord:[60,65,69],bass:[41,48,45,43],hook:[[0,77],[1,76],[2,72],[3,74],[3.5,76]]}
];
function makeTitleLoop(ctx){
  const rate=22050, beat=60/TITLE_BPM, tau=2*Math.PI;
  const buffer=ctx.createBuffer(1,Math.round(rate*beat*4*TITLE_BARS.length),rate);
  const samples=buffer.getChannelData(0);
  function mix(at,length,amp,wave){
    const start=Math.round(at*beat*rate), count=Math.min(Math.floor(length*rate),samples.length-start);
    for(let i=0;i<count;i++){
      const t=i/rate, envelope=Math.min(1,t/.006)*Math.min(1,(count-i)/(rate*.025));
      samples[start+i]+=amp*envelope*wave(t);
    }
  }
  function note(at,midi,length,amp,voice){
    const hz=440*2**((midi-69)/12);
    mix(at,length,amp,t=>{
      const phase=tau*hz*t, fundamental=Math.sin(phase);
      if(voice==='bass')return (fundamental+.23*Math.sin(phase*2))*Math.exp(-t*3.5);
      if(voice==='keys')return (fundamental+.44*Math.sin(phase*2)+.2*Math.sin(phase*3))*Math.exp(-t*20);
      return (fundamental+.36*Math.sin(phase*2)+.12*Math.sin(phase*5))*Math.exp(-t*8);
    });
  }
  let seed=84219;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  TITLE_BARS.forEach(({chord,bass,hook},bar)=>{
    const start=bar*4;
    for(let i=0;i<4;i++){
      for(const midi of chord)note(start+i+.5,midi,.145,.035,'keys');
      note(start+[0,1.25,2.25,3.25][i],bass[i],.32,.13,'bass');
      mix(start+i+.5,.049,.038,t=>noise()*Math.exp(-t*66));
    }
    mix(start+2,.19,.19,t=>Math.sin(tau*(46*t+2*(1-Math.exp(-29*t))))*Math.exp(-t*19));
    mix(start+2,.105,.085,t=>(noise()*.55+Math.sin(tau*760*t)*.45)*Math.exp(-t*48));
    for(const [offset,midi] of hook)note(start+offset,midi,.255,.09,'lead');
  });
  return buffer;
}

export class ArcadeAudio {
  sound=true;
  cue=null;
  powerLoop=null;
  titleSource=null;

  syncTitle(isVisibleTitle){
    if(!isVisibleTitle||!this.sound||this.ctx?.state!=='running'){
      this.stopTitle();
      return;
    }
    if(this.titleSource)return;
    this.titleBuffer??=makeTitleLoop(this.ctx);
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
    source.buffer=this.titleBuffer;
    source.loop=true;
    gain.gain.value=.55;
    source.connect(gain);
    gain.connect(this.ctx.destination);
    source.start();
    this.titleSource={source,gain};
  }

  stopTitle(){
    if(!this.titleSource)return;
    const {source,gain}=this.titleSource;
    this.titleSource=null;
    source.stop();
    source.disconnect();
    gain.disconnect();
  }

  async enable() {
    if(!this.sound) return;
    try {
      const AudioContext=window.AudioContext||window.webkitAudioContext;
      if(!AudioContext)return;
      if(!this.ctx||this.ctx.state==='closed')this.ctx=new AudioContext();
      if(this.ctx.state!=='running')await this.ctx.resume();
    } catch { /* Gameplay also works on devices without Web Audio. */ }
  }

  stopCue() {
    if(!this.cue) return;
    this.cue.gain.disconnect();
    this.cue.source.stop();
    this.cue=null;
  }

  effect(event) {
    const cue=CUES[event];
    if(!this.sound || this.ctx?.state!=='running' || !cue) return;
    const {currentTime:now}=this.ctx;
    if(this.cue && now<this.cue.end && cue.priority<this.cue.priority) return;
    this.stopCue();

    const gain=this.ctx.createGain();
    let source,at=now;
    if(cue.sample==='drink'){
      this.drinkBuffer??=makeDrinkCue(this.ctx);
      source=this.ctx.createBufferSource();
      source.buffer=this.drinkBuffer;
      gain.gain.value=cue.volume;
      at+=source.buffer.duration;
    }else{
      source=this.ctx.createOscillator();
      source.type=cue.wave;
      for(const [from,to,length] of cue.notes) {
        source.frequency.setValueAtTime(from,at);
        source.frequency.exponentialRampToValueAtTime(to,at+length);
        gain.gain.setValueAtTime(.0001,at);
        gain.gain.exponentialRampToValueAtTime(cue.volume,at+.004);
        gain.gain.exponentialRampToValueAtTime(.0001,at+length);
        at+=length+.008;
      }
    }
    source.connect(gain);
    gain.connect(this.ctx.destination);
    const voice={source,gain,end:at,priority:cue.priority};
    this.cue=voice;
    source.onended=()=>{
      source.disconnect();
      gain.disconnect();
      if(this.cue===voice) this.cue=null;
    };
    source.start(now);
    source.stop(at);
  }

  stopPowerLoop() {
    if(!this.powerLoop) return;
    const {source,gain}=this.powerLoop;
    this.powerLoop=null;
    gain.disconnect();
    source.stop();
    source.disconnect();
  }

  stop() {
    this.stopTitle();
    this.stopCue();
    this.stopPowerLoop();
  }

  sync(game) {
    if(!this.sound || this.ctx?.state!=='running' || game.phase!=='play' || !game.power || game.captureFreeze>0) {
      this.stopPowerLoop();
      return;
    }
    const now=this.ctx.currentTime,offset=Math.max(0,Math.min((POWER_TICKS-1)/HZ,(POWER_TICKS-game.power)/HZ));
    const current=this.powerLoop;
    // Restart on a fresh drink. If a slow frame or interruption shifts the game
    // clock, seek to its current position instead of playing an early ending.
    if(current&&game.power<=current.lastPower&&Math.abs(current.offset+now-current.startedAt-offset)<.18){
      current.lastPower=game.power;
      return;
    }
    this.stopPowerLoop();
    this.powerBuffer??=makePowerMusic(this.ctx);
    const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();
    source.buffer=this.powerBuffer;
    source.loop=false;
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.22,now+.008);
    source.connect(gain);
    gain.connect(this.ctx.destination);
    const voice={source,gain,lastPower:game.power,startedAt:now,offset};
    this.powerLoop=voice;
    source.onended=()=>{
      source.disconnect();
      gain.disconnect();
      if(this.powerLoop===voice)this.powerLoop=null;
    };
    source.start(now,offset);
  }
}

