import {LEVELS,DESTINATIONS,COLS,BASE,GATE,SPAWN,TUNNEL,ORDER,OPPOSITE,VECTORS,wrap,neighbor,tileOf,index,squared,distancesFrom} from './maze.js';

export const HZ = 60;
// Scale every movement mode from the same base pace, in tiles per tick.
const FULL_SPEED = 7.25 / HZ;
const EPS = 1e-7;
export const ROLES = ['Manager','Supervisor','Executive','Director'];
const CORNERS = [{x:23,y:-2},{x:-1,y:-2},{x:23,y:24},{x:-1,y:24}];
const WAVES = Object.freeze([12,10,12,10,12,10,12,10].map(s=>s*HZ));
const BASE_PLAYER=.8;
const FIXED_RATES=Object.freeze({scared:.224,tunnel:.1792,scaredTunnel:.1792});
export const ACHIEVEMENTS=Object.freeze([[25,'Weekend Traveler'],[50,'Frequent Flyer'],[100,'World Traveler'],[200,'Global Explorer'],[300,'First Class Traveler'],[400,'Ultimate Escape Artist'],[500,'Coconut Escape Legend'],[1000,'Immortal Traveler']].map(Object.freeze));
export function achievementFor(cleared){return ACHIEVEMENTS.findLast(([level])=>cleared>=level)?.[1]||null;}
// Each 32-level wave rotates one boss per level, up for 16 steps and down for 16.
export function speedProfile(level){
  const step=Math.max(0,level-1),cycle=Math.floor(step/32),phase=step%32,ceiling=cycle===0?95:100;
  const bosses=Array.from({length:4},(_,id)=>phase<=16?
    Math.min(ceiling,42+15*Math.max(0,Math.floor((phase+3-id)/4))):
    Math.max(42,ceiling-15*Math.max(0,Math.floor((phase-16+3-id)/4))));
  const player=step<=16?100:Math.min(100,Math.max(...bosses)+5);
  return {player,bosses,cycle,phase};
}
function ratesFor(level){
  const profile=speedProfile(level);
  return Object.freeze({...FIXED_RATES,player:BASE_PLAYER*profile.player/100,powered:.9*profile.player/100,
    boss:BASE_PLAYER*profile.bosses[0]/100,bosses:Object.freeze(profile.bosses.map(n=>BASE_PLAYER*n/100))});
}
const POWER_TICKS = 10 * HZ;
export const POWER_WARNING_TICKS = 3 * HZ;
export const FRUITS=Object.freeze([
  {kind:'cherries',name:'Cherries',points:100},
  {kind:'strawberry',name:'Strawberry',points:300},
  {kind:'peach',name:'Peach',points:500},
  {kind:'pineapple',name:'Pineapple',points:700},
  {kind:'mango',name:'Mango',points:1000},
  {kind:'watermelon',name:'Watermelon',points:2000},
  {kind:'grapes',name:'Grapes',points:3000},
  {kind:'dragonfruit',name:'Dragon fruit',points:5000},
].map(Object.freeze));
const FRUIT_TICKS=12*HZ;
const FRUIT_TILE={x:11,y:17};
export function targetFor(id, player, manager, boss, scatter) {
  const tile = tileOf(player);
  if (scatter || (id===3 && squared(tileOf(boss),tile)<64)) return CORNERS[id];
  const [dx,dy] = VECTORS[player.dir];
  if (id===1) return {x:tile.x+4*dx,y:tile.y+4*dy};
  if (id===2) {
    const m = tileOf(manager);
    return {x:2*(tile.x+2*dx)-m.x,y:2*(tile.y+2*dy)-m.y};
  }
  return tile;
}

function actor(tile, dir) { return {...tile,dir,distance:0}; }
function atCenter(a) { return Math.abs(a.x-Math.round(a.x))<EPS && Math.abs(a.y-Math.round(a.y))<EPS; }
// Stop exactly at the next centre and spend any spare distance after deciding there.
function advance(a, budget, choose) {
  while (budget > EPS) {
    if (atCenter(a)) {
      a.x = wrap(Math.round(a.x)); a.y = Math.round(a.y);
      const dir = choose(tileOf(a));
      if (!dir) break;
      a.dir = dir;
    }
    const [dx,dy] = VECTORS[a.dir];
    const axis = dx ? a.x : a.y;
    const sign = dx || dy;
    const next = sign>0 ? Math.floor(axis+EPS)+1 : Math.ceil(axis-EPS)-1;
    const amount = Math.min(budget,Math.abs(next-axis));
    a.x += amount*dx; a.y += amount*dy;
    if (a.x < -.5) a.x += COLS;
    if (a.x >= COLS-.5) a.x -= COLS;
    a.distance += amount;
    budget -= amount;
  }
}

export class Game {
  constructor() { this.start(); this.phase='title'; }
  start() { this.score=0; this.lives=3; this.level=1; this.clearedLevel=0;this.lifeTicks=0;this.longestLifeTicks=0; this.loadLevel(); }
  loadLevel() {
    this.layout=LEVELS[(this.level-1)%LEVELS.length];
    this.destination=DESTINATIONS[(this.level-1)%DESTINATIONS.length];
    this.artStyle=((this.level-1+Math.floor((this.level-1)/LEVELS.length))%2===0)?'classic':'modern';
    this.homeDistance=distancesFrom(BASE,this.layout.rows);this.exitDistance=distancesFrom(GATE,this.layout.rows);
    this.items=new Map();
    this.layout.rows.forEach((row,y)=>[...row].forEach((item,x)=>{
      if (item==='.' || item==='o') this.items.set(index({x,y}),item);
    }));
    this.eaten=0;this.coconuts=0;this.totalCoconuts=[...this.items.values()].filter(item=>item==='.').length;
    this.fruit=null;this.fruitMilestones=0;this.fruitPending=0;
    this.rates=ratesFor(this.level); this.resetActors();
  }
  resetActors() {
    this.player={...actor(SPAWN,'left'),want:null,align:null,delay:0};
    this.bosses=[GATE,{x:11,y:11},{x:10,y:11},{x:12,y:11}].map((pos,id)=>({
      ...actor(pos,'left'),id,state:id===0?'active':'waiting',reverse:false,scared:false,
      release:[0,360,720,1080][id],dots:[0,0,18,42][id],
    }));
    this.phase='ready'; this.timer=90; this.age=0; this.power=0; this.combo=0;
    this.wave=0; this.waveTime=0; this.waves=WAVES;
    this.seed=1979; this.popup=null; this.captureFreeze=0; this.events=[];
  }
  get powerExpiring() { return this.power>0 && this.power<=POWER_WARNING_TICKS; }
  input(dir) {
    if ((this.phase==='ready'||this.phase==='play') && VECTORS[dir]) this.player.want=dir;
  }
  pause() {
    if (['play','ready','death','clear'].includes(this.phase)) {
      this.beforePause=this.phase; this.phase='paused';
    }
  }
  resume() { if(this.phase==='paused') this.phase=this.beforePause; }
  movePlayer() {
    const p=this.player;
    if(p.delay>0) {p.delay--; return;}
    const speed=FULL_SPEED*(this.power?this.rates.powered:this.rates.player);
    if (p.want===OPPOSITE[p.dir]) {p.dir=p.want; p.want=null;}
    const tile=tileOf(p), rows=this.layout.rows;
    if (!p.align && p.want && p.want!==p.dir && neighbor(tile,p.want,false,rows)) {
      const axis=VECTORS[p.dir][0]?'x':'y';
      let offset=tile[axis]-p[axis];
      if (axis==='x' && Math.abs(offset)>COLS/2) offset+=offset>0?-COLS:COLS;
      if(Math.abs(offset)<=.30) {
        p.dir=p.want; p.want=null;
        if(Math.abs(offset)>EPS) p.align={axis,goal:p[axis]+offset};
      }
    }
    if(p.align) {
      const {axis,goal}=p.align;
      const correction=goal-p[axis], step=Math.min(speed,Math.abs(correction));
      const [dx,dy]=VECTORS[p.dir];
      p[axis]+=Math.sign(correction)*step; p.x+=dx*step; p.y+=dy*step;
      p.distance+=step;
      if(Math.abs(goal-p[axis])>EPS) return;
      p[axis]=goal; p.align=null;
      advance(p,speed-step,choose);
    } else advance(p,speed,choose);
    function choose(t) {
      if(p.want && neighbor(t,p.want,false,rows)) {const dir=p.want; p.want=null; return dir;}
      return neighbor(t,p.dir,false,rows) && p.dir;
    }
  }
  signalReverse() { for(const b of this.bosses) if(b.state==='active') b.reverse=true; }
  collect() {
    const key=index(tileOf(this.player)), item=this.items.get(key);
    if(!item) return;
    this.items.delete(key); this.eaten++;if(item==='.')this.coconuts++; this.score+=item==='o'?50:10;
    this.player.delay=item==='o'?3:1;
    this.events.push(item==='o'?'drink':'nut');
    if(item==='o') {
      this.power=POWER_TICKS; this.combo=0; this.signalReverse();
      for(const b of this.bosses) b.scared=this.power>0 && b.state!=='returning' && b.state!=='held';
    }
  }
  updateFruit() {
    const thresholds=[.30,.70];
    while(this.fruitMilestones<2 && this.coconuts>=Math.ceil(this.totalCoconuts*thresholds[this.fruitMilestones])){
      this.fruitMilestones++;this.fruitPending++;
    }
    if(this.fruit){
      const f=this.fruit;
      if(index(tileOf(this.player))===index(f)){
        this.score+=f.points;this.popup={x:f.x,y:f.y,points:f.points,ticks:42};
        this.events.push('fruit');this.fruit=null;
      }else if(--f.ticks<=0)this.fruit=null;
    }
    if(!this.fruit&&this.fruitPending>0){
      this.fruitPending--;
      this.fruit={...FRUIT_TILE,...FRUITS[Math.min(this.level-1,FRUITS.length-1)],ticks:FRUIT_TICKS};
      this.events.push('fruitSpawn');
    }
  }
  clocks() {
    if(this.power>0) {
      if(--this.power===0) for(const b of this.bosses) b.scared=false;
    } else if(++this.waveTime>=this.waves[this.wave]) {
      this.waveTime=0; this.wave=(this.wave+1)%this.waves.length; this.signalReverse();
    }
  }
  routeField(target){
    let nearest=null,best=Infinity;
    for(let y=0;y<this.layout.rows.length;y++)for(let x=0;x<COLS;x++){
      if(!' .o'.includes(this.layout.rows[y][x]))continue;
      const d=squared({x,y},target);
      if(d<best){best=d;nearest={x,y};}
    }
    const queue=[nearest],field=new Map([[index(nearest),0]]);
    for(let i=0;i<queue.length;i++)for(const dir of ORDER){
      const next=neighbor(queue[i],dir,false,this.layout.rows);
      if(next&&!field.has(index(next))){field.set(index(next),field.get(index(queue[i]))+1);queue.push(next);}
    }
    return field;
  }
  bossDirection(b,tile) {
    if(b.state==='returning' && index(tile)===index(BASE)) {
      b.scared=false;
      if(this.power>0) {b.state='held';return null;}
      b.state='exiting';
    }
    if(b.state==='exiting' && index(tile)===index(GATE)) b.state='active';
    const inHouse=b.state!=='active';
    let options=ORDER.map(dir=>({dir,next:neighbor(tile,dir,inHouse,this.layout.rows)})).filter(o=>o.next);
    if(inHouse) {
      const field=b.state==='returning'?this.homeDistance:this.exitDistance;
      return options.sort((a,c)=>field.get(index(a.next))-field.get(index(c.next)))[0].dir;
    }
    const back=OPPOSITE[b.dir];
    if(b.reverse) {b.reverse=false; if(options.some(o=>o.dir===back)) return back;}
    if(options.length>1) options=options.filter(o=>o.dir!==back);
    if(b.scared) {
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      return options[Math.floor(this.seed/4294967296*options.length)].dir;
    }
    const target=targetFor(b.id,this.player,this.bosses[0],b,this.wave%2===0);
    if(this.level>=34&&this.wave%2!==0&&!(b.id===3&&squared(tile,tileOf(this.player))<64)){
      const field=this.routeField(target);
      return options.sort((a,c)=>field.get(index(a.next))-field.get(index(c.next))||squared(a.next,target)-squared(c.next,target))[0].dir;
    }
    return options.sort((a,c)=>squared(a.next,target)-squared(c.next,target))[0].dir;
  }
  moveBoss(b) {
    if(b.state==='held') {
      if(this.power>0) return;
      b.state='exiting';b.scared=false;
    }
    if(b.state==='waiting') {
      if(this.age<b.release || (this.eaten<b.dots && this.age<b.release+240)) return;
      b.state='exiting';
    }
    const tunnel=b.y===TUNNEL && (b.x<5||b.x>COLS-6);
    let rate=this.rates.bosses[b.id];
    if(b.state==='returning') rate=1.65;
    else if(tunnel) rate=b.scared?this.rates.scaredTunnel:this.rates.tunnel;
    else if(b.scared) rate=this.rates.scared;
    advance(b,FULL_SPEED*rate,t=>this.bossDirection(b,t));
  }
  contact(b) {
    if(b.state!=='active') return;
    const dx=Math.abs(this.player.x-b.x), dy=this.player.y-b.y;
    if(Math.min(dx,COLS-dx)**2+dy**2>.52**2) return;
    if(b.scared) {
      const points=200*2**Math.min(3,this.combo++);
      this.score+=points; this.captureFreeze=36; this.popup={x:b.x,y:b.y,points,ticks:42};
      b.state='returning'; b.scared=false; b.reverse=false; this.events.push('capture');
    } else {
      this.lives--; this.lifeTicks=0; this.phase='death'; this.timer=72; this.events.push('death');
    }
  }
  step() {
    this.events=[];
    if(['title','paused','over'].includes(this.phase)) return;
    if(this.phase!=='play') {
      if(--this.timer>0) return;
      if(this.phase==='ready') this.phase='play';
      else if(this.phase==='clear') { this.level++; this.loadLevel(); }
      else if(this.lives) this.resetActors();
      else this.phase='over';
      return;
    }
    if(this.captureFreeze>0) {this.captureFreeze--; return;}
    this.lifeTicks++;this.longestLifeTicks=Math.max(this.longestLifeTicks,this.lifeTicks);
    this.age++; this.clocks(); this.movePlayer(); this.collect();this.updateFruit();
    if(!this.items.size) {this.clearedLevel=this.level;this.phase='clear'; this.timer=108; this.events.push('clear'); return;}
    if(this.popup && --this.popup.ticks===0) this.popup=null;
    for(const boss of this.bosses) {
      this.moveBoss(boss); this.contact(boss);
      if(this.phase==='death') break;
    }
  }
}

