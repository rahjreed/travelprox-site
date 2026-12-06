// Short original plucked tones, synthesised only after a user gesture.
export class ArcadeAudio {
  sound=false; music=false; beat=0; lastBeat=-1;
  enable() {
    try {
      this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume().catch(()=>{});
    } catch { /* Gameplay also works on devices without Web Audio. */ }
  }
  tone(hz,length,type='triangle',delay=0,volume=.045,end=hz) {
    if(!this.ctx || this.ctx.state!=='running') return;
    const at=this.ctx.currentTime+delay, osc=this.ctx.createOscillator(), gain=this.ctx.createGain();
    osc.type=type;osc.frequency.setValueAtTime(hz,at);osc.frequency.exponentialRampToValueAtTime(end,at+length);
    gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(volume,at+.006);
    gain.gain.exponentialRampToValueAtTime(.0001,at+length);
    osc.connect(gain);gain.connect(this.ctx.destination);osc.start(at);osc.stop(at+length);
  }
  effect(event) {
    if(!this.sound) return;
    if(event==='nut') this.tone(520,.055,'triangle',0,.045,310);
    if(event==='death') this.tone(349,.42,'sawtooth',0,.028,65);
    const notes={drink:[440,660,990],capture:[554,740,1109],clear:[392,494,587,784],start:[392,523,659]};
    notes[event]?.forEach((hz,i)=>this.tone(hz,.12,'square',i*.07,.023));
  }
  tick(game) {
    if(!this.music || game.phase!=='play' || game.age%15 || this.lastBeat===game.age) return;
    this.lastBeat=game.age;
    const melody=[392,0,523,659,0,587,523,0,330,392,0,494,0,440,392,0];
    const n=this.beat++%16;
    if(melody[n]) this.tone(melody[n],.16,'triangle',0,.036);
    if(n%4===0) this.tone(n<8?131:110,.23,'sine',0,.05);
  }
}
