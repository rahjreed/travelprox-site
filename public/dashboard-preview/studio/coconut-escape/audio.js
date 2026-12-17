// Each cue uses one synthesizer voice. Notes are [start Hz, end Hz, seconds].
const CUES = {
  cocoBomb:{priority:3,wave:'triangle',volume:.14,notes:[[155,47,.22],[47,31,.20]]},
  perkPickup:{priority:2,wave:'triangle',volume:.1,notes:[[520,730,.055],[880,1200,.07]]},
  teleport:{priority:2,wave:'triangle',volume:.1,notes:[[350,1050,.09],[900,380,.10]]},
  fireball:{priority:2,wave:'sawtooth',volume:.045,notes:[[480,125,.13]]},
  fireballHit:{priority:2,wave:'square',volume:.05,notes:[[150,55,.12]]},
  freeze:{priority:2,wave:'triangle',volume:.1,notes:[[960,760,.06],[760,540,.1],[540,1080,.08]]},
  nut: {priority:0, wave:'triangle', volume:.11, notes:[[580,390,.025],[810,530,.040]]},
  drink: {priority:1, wave:'square', volume:.060, notes:[[304,440,.065],[525,670,.065],[920,1310,.12]]},
  fruit: {priority:2, wave:'triangle', volume:.12, notes:[[440,660,.055],[660,880,.055],[880,1320,.14]]},
  capture: {priority:2, wave:'square', volume:.075, notes:[[730,400,.055],[670,960,.055],[1210,910,.095]]},
  death: {priority:3, wave:'sawtooth', volume:.060, notes:[[390,235,.10],[210,134,.095],[127,52,.19]]},
  clear: {priority:3, wave:'triangle', volume:.13, notes:[[370,370,.080],[554,554,.080],[740,740,.080],[988,1047,.19]]},
};

export class ArcadeAudio {
  sound=true;
  cue=null;
  siren=null;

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
    this.cue.osc.stop();
    this.cue=null;
  }

  effect(event) {
    const cue=CUES[event];
    if(!this.sound || this.ctx?.state!=='running' || !cue) return;
    const {currentTime:now}=this.ctx;
    if(this.cue && now<this.cue.end && cue.priority<this.cue.priority) return;
    this.stopCue();

    const osc=this.ctx.createOscillator(), gain=this.ctx.createGain();
    osc.type=cue.wave;
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    let at=now;
    for(const [from,to,length] of cue.notes) {
      osc.frequency.setValueAtTime(from,at);
      osc.frequency.exponentialRampToValueAtTime(to,at+length);
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(cue.volume,at+.004);
      gain.gain.exponentialRampToValueAtTime(.0001,at+length);
      at+=length+.008;
    }
    const voice={osc,gain,end:at,priority:cue.priority};
    this.cue=voice;
    osc.onended=()=>{
      osc.disconnect();
      gain.disconnect();
      if(this.cue===voice) this.cue=null;
    };
    osc.start(now);
    osc.stop(at);
  }

  stopSiren() {
    if(!this.siren) return;
    const {carrier,pulse,depth,gain}=this.siren;
    gain.disconnect();
    pulse.stop();
    carrier.stop();
    pulse.disconnect();
    depth.disconnect();
    carrier.disconnect();
    this.siren=null;
  }

  stop() {
    this.stopCue();
    this.stopSiren();
  }

  sync(game) {
    if(!this.sound || this.ctx?.state!=='running' || game.phase!=='play' || !game.power) {
      this.stopSiren();
      return;
    }
    const {currentTime:now}=this.ctx;
    if(!this.siren) {
      const carrier=this.ctx.createOscillator(), pulse=this.ctx.createOscillator();
      const depth=this.ctx.createGain(), gain=this.ctx.createGain();
      carrier.type='triangle';
      pulse.type='triangle';
      carrier.frequency.value=315;
      depth.gain.value=88;
      gain.gain.value=.032;
      pulse.connect(depth);
      depth.connect(carrier.frequency);
      carrier.connect(gain);
      gain.connect(this.ctx.destination);
      carrier.start(now);
      pulse.start(now);
      this.siren={carrier,pulse,depth,gain,warning:null};
    }
    if(this.siren.warning!==game.powerExpiring) {
      this.siren.warning=game.powerExpiring;
      this.siren.pulse.frequency.setValueAtTime(game.powerExpiring?8:3,now);
    }
  }
}

