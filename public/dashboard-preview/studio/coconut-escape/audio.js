import {HZ,POWER_TICKS,POWER_WARNING_TICKS} from './engine.js';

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

// Original ten-second percussion cue: Jamaican-inspired syncopation,
// rising tempo over the existing three-second warning interval.
function makePowerMusic(ctx){
  const rate=POWER_RATE,duration=POWER_TICKS/HZ,tau=TAU;
  const buffer=ctx.createBuffer(1,Math.round(rate*duration),rate);
  const samples=buffer.getChannelData(0);
  let seed=919173;
  function noise(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  // Convert musical beats into exact seconds: steady 104 BPM until 7s,
  // then progressively accelerate to 176 BPM at the end, without pitch changes.
  const initial=104/60,final=176/60,warning=duration-POWER_WARNING_TICKS/HZ,accel=(final-initial)/(duration-warning);
  const warningBeat=initial*warning;
  function atBeat(beat){
    if(beat<=warningBeat)return beat/initial;
    const elapsed=beat-warningBeat;
    return warning+2*elapsed/(initial+Math.sqrt(initial*initial+2*accel*elapsed));
  }
  function mix(at,length,amp,wave,attack=.002,release=.018){
    const start=Math.round(at*rate);
    const count=Math.min(Math.round(length*rate),samples.length-start);
    for(let i=0;i<count;i++){
      const t=i/rate;
      const env=Math.min(1,t/attack,(count-1-i)/(rate*release));
      samples[start+i]+=amp*env*wave(t);
    }
  }
  function kick(at,amp){
    mix(at,.26,amp,t=>{
      const p=tau*(45*t+2.8*(1-Math.exp(-38*t)));
      return (Math.sin(p)+.20*Math.sin(2*p))*Math.exp(-t*21)+.105*noise()*Math.exp(-t*145);
    },.001,.020);
  }
  function rim(at,amp){
    mix(at,.12,amp,t=>(.47*Math.sin(tau*882*t)+.26*Math.sin(tau*1479*t)+.40*noise())*Math.exp(-t*49),.001,.014);
  }
  function clap(at,amp){
    let prev=0;
    mix(at,.15,amp,t=>{
      const n=noise(),bright=n-prev*.72;prev=n;
      const burst=Math.exp(-t*34)+.55*Math.exp(-Math.abs(t-.018)*135)+.34*Math.exp(-Math.abs(t-.036)*150);
      return .51*bright*burst+.19*Math.sin(tau*184*t)*Math.exp(-t*43);
    },.001,.022);
  }
  function hat(at,amp,open=false){
    let prev=0;
    mix(at,open?.11:.047,amp,t=>{
      const n=noise(),bright=n-prev*.88;prev=n;
      return .57*bright*Math.exp(-t*(open?35:87));
    },.001,.010);
  }
  function handDrum(at,amp,high){
    const hz=high?202:112;
    mix(at,high?.145:.205,amp,t=>{
      // An initial slap with a short skin resonance, never a pitched melody.
      const p=tau*(hz*t+.42*(1-Math.exp(-t*72)));
      return (.61*Math.sin(p)+.25*Math.sin(p*1.78)+.13*Math.sin(p*2.65))*Math.exp(-t*(high?26:19))
        +.21*noise()*Math.exp(-t*120);
    },.001,.021);
  }
  const endBeat=warningBeat+initial*(duration-warning)+.5*accel*(duration-warning)**2;
  function fire(beat,fn,...args){
    const at=atBeat(beat);
    if(at<duration-.025)fn(at,...args);
  }
  for(let bar=0;bar<Math.ceil(endBeat/4);bar++){
    const start=bar*4;
    for(const [offset,amp] of [[0,.76],[1.5,.57],[2.75,.64],[3.5,.46]])fire(start+offset,kick,amp);
    fire(start+1,rim,.29);
    fire(start+2.5,clap,.42);
    fire(start+3,rim,.25);
    for(const off of [.5,1.5,2.5,3.5])fire(start+off,hat,.12,true);
    for(const off of [0,.25,1,1.25,2,2.25,3,3.25])fire(start+off,hat,.077);
    for(const [off,amp,high] of [[.5,.34,false],[.75,.23,true],[1.25,.27,true],[2,.41,false],[2.25,.27,true],[3.25,.31,true],[3.75,.37,false]]){
      fire(start+off,handDrum,amp,high);
    }
    if(bar%2===1)fire(start+3.75,rim,.20);
  }
  // A rapid last-second drum flourish is a recognizable final warning.
  for(let b=Math.ceil(warningBeat*4)/4;b<endBeat;b+=.25){
    const at=atBeat(b);
    if(at>=duration-1&&at<duration-.22)handDrum(at,.17,(Math.round(b*4)%2)===0);
  }
  kick(duration-.20,.72);rim(duration-.20,.32);
  let peak=0;
  for(let i=0;i<samples.length;i++){
    samples[i]=Math.tanh(samples[i]*1.28)*Math.min(1,i/(rate*.004),(samples.length-1-i)/(rate*.035));
    peak=Math.max(peak,Math.abs(samples[i]));
  }
  const gain=.90/peak;
  for(let i=0;i<samples.length;i++)samples[i]*=gain;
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

