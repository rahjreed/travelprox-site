import {LEVELS,DESTINATIONS,COLS,BASE,GATE,SPAWN,TUNNEL,ORDER,OPPOSITE,VECTORS,wrap,neighbor,tileOf,index,squared,distancesFrom} from './maze.js';

export const HZ = 60;
export const TIME_BONUS_SECONDS = 120;
export const TIME_BONUS_POINTS = 500;
export const SCORING_VERSION = 4;
// Replay existing runs using the bonus window and capture pause they started with.
const BONUS_SECONDS_BY_VERSION = new Map([[2,75],[3,120],[SCORING_VERSION,TIME_BONUS_SECONDS]]);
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
// One boss changes by three percentage points per level, manager first.
// The first full climb/decline uses 95%; later cycles use 100%.
const BOSS_STEP=3, BOSS_FLOOR=42;
const halfWave=ceiling=>4*Math.ceil((ceiling-BOSS_FLOOR)/BOSS_STEP);
const FIRST_HALF=halfWave(95), FIRST_CYCLE=2*FIRST_HALF, LATER_HALF=halfWave(100);
export function speedProfile(level){
  const step=Math.max(0,level-1),first=step<FIRST_CYCLE,after=step-FIRST_CYCLE;
  const ceiling=first?95:100,half=first?FIRST_HALF:LATER_HALF;
  const cycle=first?0:1+Math.floor(after/(2*half)),phase=first?step:after%(2*half);
  const bosses=Array.from({length:4},(_,id)=>phase<=half?
    Math.min(ceiling,BOSS_FLOOR+BOSS_STEP*Math.max(0,Math.floor((phase+3-id)/4))):
    Math.max(BOSS_FLOOR,ceiling-BOSS_STEP*Math.max(0,Math.floor((phase-half+3-id)/4))));
  const player=step<=FIRST_HALF?100:Math.min(100,Math.max(...bosses)+5);
  return {player,bosses,cycle,phase};
}
function ratesFor(level){
  const profile=speedProfile(level);
  return Object.freeze({...FIXED_RATES,player:BASE_PLAYER*profile.player/100,powered:.9*profile.player/100,
    boss:BASE_PLAYER*profile.bosses[0]/100,bosses:Object.freeze(profile.bosses.map(n=>BASE_PLAYER*n/100))});
}
export const POWER_TICKS = 10 * HZ;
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
// The fireball ID is retained for existing inventories and input logs.
const STANDARD_PERKS=['teleport','fireball','freeze'];
export const PERKS=Object.freeze([...STANDARD_PERKS,'cocoBomb']);
export const BOMB_WAVE_TICKS=42;
const BOMB_HOLD_TICKS=3*HZ;
const BOMB_RELEASE_GAP=12;
export const FREEZE_TICKS=5*HZ;
export const PERK_PICKUP_TICKS=15*HZ;
const RESPAWN_TICKS=5*HZ;
export const starterSupplies=()=>({inventory:{teleport:1,fireball:1,freeze:1,cocoBomb:1},claimed:[],seed:1979});
function validSupplies(s){
  return !!s&&!!s.inventory&&PERKS.every(k=>(k==='cocoBomb'&&s.inventory[k]===undefined)||(Number.isSafeInteger(s.inventory[k])&&s.inventory[k]>=0))&&Array.isArray(s.claimed)&&s.claimed.every(n=>Number.isSafeInteger(n)&&n>=1)&&new Set(s.claimed).size===s.claimed.length&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff;
}
const copySupplies=s=>({...s,inventory:{cocoBomb:1,...s.inventory},claimed:[...s.claimed]});
function powerTiles(rows){
  const tiles=[];rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(' .o'.includes(v)&&ORDER.some(d=>neighbor({x,y},d,false,rows)))tiles.push({x,y});}));return tiles;
}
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
  constructor({scoringVersion=SCORING_VERSION}={}) {
    this.stageBonusTicks=(BONUS_SECONDS_BY_VERSION.get(scoringVersion)??0)*HZ;
    this.captureFreezeTicks=scoringVersion<=3?36:0;
    this.start();
    this.phase='title';
  }
  get bonusSecondsLeft(){return Math.ceil(this.bonusTicksLeft/HZ);}
  get stageTimeBonus(){return this.bonusTicksLeft>0?TIME_BONUS_POINTS:0;}
  start(level=1,supplies=this.supplies??starterSupplies()) { if(!Number.isSafeInteger(level)||level<1||!validSupplies(supplies))throw Error('Invalid starting level or inventory');this.supplies=copySupplies(supplies);this.score=0; this.lives=3; this.level=level; this.clearedLevel=level-1;this.lifeTicks=0;this.longestLifeTicks=0; this.loadLevel(); }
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
    this.fruit=null;this.fruitMilestones=0;this.fruitPending=0;this.perkPickup=null;
    this.bonusTicksLeft=this.stageBonusTicks;
    this.rates=ratesFor(this.level); this.trap=null; this.resetActors();
  }
  resetActors() {
    this.player={...actor(SPAWN,'left'),want:null,align:null,delay:0};
    this.bosses=[GATE,{x:11,y:11},{x:10,y:11},{x:12,y:11}].map((pos,id)=>({
      ...actor(pos,'left'),id,state:id===0?'active':'waiting',reverse:false,scared:false,
      release:[0,360,720,1080][id],dots:[0,0,18,42][id],
    }));
    this.phase='ready'; this.timer=90; this.age=0; this.power=0; this.combo=0;
    this.wave=0; this.waveTime=0; this.waves=WAVES;
    this.seed=1979; this.popup=null; this.captureFreeze=0; this.freezeTicks=0;this.teleportTicks=0;this.bombWave=null;this.respawnTicks=[0,0,0,0];this.events=[];
  }
  // Local snapshots contain only deterministic mutable game state, not derived maze/rate data.
  snapshot(){
    const phase=this.phase==='paused'?this.beforePause:this.phase;
    if(!['ready','play','death','clear'].includes(phase))return null;
    const {level,lives,score,clearedLevel,bonusTicksLeft,lifeTicks,longestLifeTicks,player,bosses,eaten,coconuts,fruit,fruitMilestones,fruitPending,timer,age,power,combo,wave,waveTime,seed,popup,captureFreeze,supplies,perkPickup,freezeTicks,teleportTicks,trap,respawnTicks}=this;
    return JSON.parse(JSON.stringify({version:1,phase,level,lives,score,clearedLevel,bonusTicksLeft,lifeTicks,longestLifeTicks,player,bosses,items:[...this.items],eaten,coconuts,fruit,fruitMilestones,fruitPending,timer,age,power,combo,wave,waveTime,seed,popup,captureFreeze,supplies,perkPickup,freezeTicks,teleportTicks,trap,respawnTicks}));
  }
  restoreState(data){
    // Reject malformed/incompatible saves before touching the current game. Local saves
    // are never evidence for a server-verified score.
    const fail=()=>{throw Error('Saved game is invalid or incompatible');};
    const int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
    const dir=d=>Object.hasOwn(VECTORS,d);
    const pos=a=>a&&Number.isFinite(a.x)&&a.x>=-1&&a.x<COLS&&Number.isFinite(a.y)&&a.y>=-1&&a.y<this.layout.rows.length&&dir(a.dir)&&Number.isFinite(a.distance)&&a.distance>=0;
    if(!data||data.version!==1||!['ready','play','death','clear'].includes(data.phase)||!int(data.level)||data.level<1||!int(data.lives,3)||(!data.lives&&data.phase!=='death')||!int(data.score)||!int(data.clearedLevel,data.level)||!int(data.lifeTicks)||!int(data.longestLifeTicks)||data.lifeTicks>data.longestLifeTicks)fail();
    if(!pos(data.player)||!int(data.player.delay,3)||!(data.player.want===null||dir(data.player.want))||
      !(data.player.align===null||(data.player.align&&['x','y'].includes(data.player.align.axis)&&Number.isFinite(data.player.align.goal)&&data.player.align.goal>=-1&&data.player.align.goal<=COLS)))fail();
    if(!Array.isArray(data.bosses)||data.bosses.length!==4||data.bosses.some((b,id)=>!pos(b)||b.id!==id||!['active','waiting','returning','held','exiting'].includes(b.state)||typeof b.reverse!=='boolean'||typeof b.scared!=='boolean'||!int(b.release,1080)||!int(b.dots,42)))fail();
    if(!int(data.timer,108)||!int(data.age)||!int(data.power,POWER_TICKS)||!int(data.combo,4)||!int(data.wave,WAVES.length-1)||!int(data.waveTime,WAVES[data.wave])||!int(data.seed,0xffffffff)||!int(data.captureFreeze,36)||!int(data.fruitMilestones,2)||!int(data.fruitPending,2))fail();
    const rows=LEVELS[(data.level-1)%LEVELS.length].rows,initial=new Map();
    rows.forEach((row,y)=>[...row].forEach((v,x)=>{if(v==='.'||v==='o')initial.set(index({x,y}),v);}));
    if(!Array.isArray(data.items)||data.items.length>initial.size||data.items.some(e=>!Array.isArray(e)||e.length!==2||initial.get(e[0])!==e[1])||new Set(data.items.map(e=>e[0])).size!==data.items.length||!int(data.eaten)||data.eaten!==initial.size-data.items.length||!int(data.coconuts)||data.coconuts!==[...initial.values()].filter(v=>v==='.').length-data.items.filter(e=>e[1]==='.').length)fail();
    const expectedFruit=FRUITS[Math.min(data.level-1,FRUITS.length-1)];
    if(data.fruit!==null&&(!data.fruit||data.fruit.x!==FRUIT_TILE.x||data.fruit.y!==FRUIT_TILE.y||data.fruit.kind!==expectedFruit.kind||data.fruit.name!==expectedFruit.name||data.fruit.points!==expectedFruit.points||!int(data.fruit.ticks,FRUIT_TICKS)||data.fruit.ticks===0))fail();
    if(data.popup!==null&&(!data.popup||!Number.isFinite(data.popup.x)||!Number.isFinite(data.popup.y)||!int(data.popup.points)||!int(data.popup.ticks,42)||data.popup.ticks===0))fail();
    // Additive fields keep the original v1 saves compatible. Existing players
    // receive their starter inventory once on migration.
    const supplies=data.supplies===undefined?starterSupplies():data.supplies;
    const trap=data.trap==null?null:{x:data.trap.x,y:data.trap.y};
    const pickup=data.perkPickup?{...data.perkPickup,ticks:data.perkPickup.ticks??PERK_PICKUP_TICKS}:null,freeze=data.freezeTicks??0,teleport=data.teleportTicks??0,respawn=data.respawnTicks??[0,0,0,0];
    if(!validSupplies(supplies)||!int(freeze,FREEZE_TICKS)||!int(teleport,18)||!Array.isArray(respawn)||respawn.length!==4||respawn.some(n=>!int(n,RESPAWN_TICKS)))fail();
    if(pickup!==null&&(!PERKS.includes(pickup.kind)||!Number.isInteger(pickup.x)||!Number.isInteger(pickup.y)||!powerTiles(rows).some(t=>t.x===pickup.x&&t.y===pickup.y)||!int(pickup.ticks,PERK_PICKUP_TICKS)||pickup.ticks===0))fail();
    if(trap!==null&&(!Number.isInteger(trap.x)||!Number.isInteger(trap.y)||!'.o '.includes(rows[trap.y]?.[trap.x]??'#')))fail();
    const bonusTicksLeft=data.bonusTicksLeft===undefined?0:data.bonusTicksLeft;
    if(!int(bonusTicksLeft,TIME_BONUS_SECONDS*HZ))fail();
    const copy=JSON.parse(JSON.stringify({...data,supplies,perkPickup:pickup,freezeTicks:freeze,teleportTicks:teleport,trap,respawnTicks:respawn}));
    this.level=copy.level;this.supplies=copySupplies(copy.supplies);
    // Refund a projectile that was still in flight in an older save.
    if(!Object.hasOwn(data,'trap')&&data.shot&&pos(data.shot)&&int(data.shot.remaining,120)&&data.shot.remaining>0)this.supplies.inventory.fireball++;
    if(pickup&&!this.supplies.claimed.includes(this.level))this.supplies.claimed.push(this.level);
    this.loadLevel();
    for(const k of ['lives','score','clearedLevel','lifeTicks','longestLifeTicks','player','bosses','eaten','coconuts','fruit','fruitMilestones','fruitPending','timer','age','power','combo','wave','waveTime','seed','popup','captureFreeze','perkPickup','freezeTicks','teleportTicks','trap','respawnTicks'])this[k]=copy[k];
    // Local saves migrate to current gameplay; legacy ranked replays still use
    // their original rules via the scoring version on the server.
    this.captureFreeze=Math.min(this.captureFreeze,this.captureFreezeTicks);
    this.bonusTicksLeft=Math.min(bonusTicksLeft,this.stageBonusTicks);
    this.items=new Map(copy.items);this.events=[];this.beforePause=copy.phase;this.phase='paused';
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
  updatePerks(){
    const existing=this.perkPickup;
    if(!existing&&!this.supplies.claimed.includes(this.level)&&this.coconuts>=Math.ceil(this.totalCoconuts*.5)){
      // One opportunity per level, even if it expires or the attempt ends.
      const hash=(Math.imul(this.level,2654435761)>>>0);
      const tiles=powerTiles(this.layout.rows).filter(t=>index(t)!==index(SPAWN)&&index(t)!==index(FRUIT_TILE));
      if(tiles.length){
        this.perkPickup={...tiles[(hash>>>8)%tiles.length],kind:this.level%7===0?'cocoBomb':STANDARD_PERKS[hash%STANDARD_PERKS.length],ticks:PERK_PICKUP_TICKS};
        this.supplies.claimed.push(this.level);this.events.push('perkSpawn');
      }
    }
    if(this.perkPickup&&index(tileOf(this.player))===index(this.perkPickup)){
      this.supplies.inventory[this.perkPickup.kind]++;
      this.perkPickup=null;this.events.push('perkPickup');
    }else if(existing&&--existing.ticks<=0){
      this.perkPickup=null;this.events.push('perkExpired');
    }
  }
  usePower(kind){
    if(this.phase!=='play'||!PERKS.includes(kind)||this.supplies.inventory[kind]<=0||kind==='fireball'&&this.trap||kind==='freeze'&&this.freezeTicks>0)return false;
    if(kind==='teleport'){
      const old=tileOf(this.player),tiles=powerTiles(this.layout.rows).filter(t=>squared(t,old)>=25);
      if(!tiles.length)return false;
      this.supplies.seed=(Math.imul(this.supplies.seed,1664525)+1013904223)>>>0;
      const t=tiles[Math.floor(this.supplies.seed/4294967296*tiles.length)];
      Object.assign(this.player,t,{align:null,want:null,delay:0});this.teleportTicks=18;
      if(!neighbor(t,this.player.dir,false,this.layout.rows))this.player.dir=ORDER.find(d=>neighbor(t,d,false,this.layout.rows));
    }else if(kind==='freeze')this.freezeTicks=FREEZE_TICKS;
    else if(kind==='cocoBomb'){
      const targets=this.bosses.filter(boss=>boss.state==='active');
      if(!targets.length)return false;
      targets.forEach((boss,order)=>{
        Object.assign(boss,BASE,{state:'held',scared:false,reverse:false});
        this.respawnTicks[boss.id]=BOMB_HOLD_TICKS+order*BOMB_RELEASE_GAP;
      });
      const {x,y}=this.player;
      this.bombWave={x,y,ticks:BOMB_WAVE_TICKS};
    }else{
      const tile=tileOf(this.player);
      if(!'.o '.includes(this.layout.rows[tile.y]?.[tile.x]??'#'))return false;
      this.trap=tile;
    }
    this.supplies.inventory[kind]--;return true;
  }
  triggerTrap(boss){
    if(!this.trap||boss.state!=='active')return;
    const {x,y}=tileOf(boss);
    if(x!==this.trap.x||y!==this.trap.y)return;
    Object.assign(boss,BASE,{state:'held',scared:false,reverse:false});
    this.respawnTicks[boss.id]=RESPAWN_TICKS;
    this.trap=null;
    this.events.push('trapCatch');
    return true;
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
    if(this.level>FIRST_CYCLE+1&&this.wave%2!==0&&!(b.id===3&&squared(tile,tileOf(this.player))<64)){
      const field=this.routeField(target);
      return options.sort((a,c)=>field.get(index(a.next))-field.get(index(c.next))||squared(a.next,target)-squared(c.next,target))[0].dir;
    }
    return options.sort((a,c)=>squared(a.next,target)-squared(c.next,target))[0].dir;
  }
  moveBoss(b) {
    if(b.state==='held') {
      if(this.power>0||this.respawnTicks[b.id]>0) return;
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
      this.score+=points; this.captureFreeze=this.captureFreezeTicks; this.popup={x:b.x,y:b.y,points,ticks:42};
      b.state='returning'; b.scared=false; b.reverse=false; this.events.push('capture');
    } else if(!this.freezeTicks) {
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
    this.age++; this.clocks(); this.movePlayer(); this.collect();this.updateFruit();this.updatePerks();
    this.respawnTicks=this.respawnTicks.map(n=>Math.max(0,n-1));
    if(this.bombWave&&--this.bombWave.ticks<=0)this.bombWave=null;
    if(!this.items.size) {
      this.score+=this.stageTimeBonus;
      this.clearedLevel=this.level;
      this.phase='clear';
      this.timer=108;
      this.events.push('clear');
      return;
    }
    if(this.bonusTicksLeft>0)this.bonusTicksLeft--;
    if(this.popup && --this.popup.ticks===0) this.popup=null;
    for(const boss of this.bosses) {
      if(this.triggerTrap(boss))continue;
      if(!this.freezeTicks)this.moveBoss(boss);
      this.triggerTrap(boss);
      this.contact(boss);
      if(this.phase==='death') break;
    }
    if(this.freezeTicks>0)this.freezeTicks--;if(this.teleportTicks>0)this.teleportTicks--;
  }
}


// One versioned save slot per mode and campaign; compare the exact previous stored
// value before replacing it so another open tab cannot overwrite a newer revision.
export const SAVE_VERSION=1;
// The same policy drives the menu label and actual retry starting level.
export const retryLevel=(mode,slot)=>mode==='adventure'?slot.unlocked:1;
// New Classic attempts are independent; only restoring an active save retains its inventory.
export const retrySupplies=(mode,slot)=>mode==='classic'?starterSupplies():
  copySupplies(slot.supplies??slot.active?.state?.supplies??starterSupplies());
export function attemptLabel(mode,slot,over=false){
  if(slot.active)return 'Continue level '+slot.active.state.level;
  if(mode==='adventure'&&(over||slot.unlocked>1||slot.supplies))return 'Continue level '+retryLevel(mode,slot);
  return over?'Play again · Level 1':'Start game';
}
export function checkpointSlot(game,mode,previous,style){
  const state=game.snapshot();
  const unlocked=mode==='adventure'?Math.max(previous.unlocked,game.level,game.clearedLevel+1):1;
  return {version:SAVE_VERSION,unlocked,supplies:!state&&mode==='classic'?starterSupplies():copySupplies(game.supplies),active:state?{style,state}:null};
}
const emptySlot=()=>({version:SAVE_VERSION,unlocked:1,active:null});
const backupKey=key=>key+':backup';
function parseSlot(raw){
  if(raw===null)return null;
  try{return JSON.parse(raw);}catch{return null;}
}
function validSlot(slot){
  return !!slot&&slot.version===SAVE_VERSION&&Number.isSafeInteger(slot.unlocked)&&slot.unlocked>=1&&(slot.supplies===undefined||validSupplies(slot.supplies))&&
    (slot.active===null||(slot.active&&['man','woman'].includes(slot.active.style)&&slot.active.state?.version===1&&Number.isSafeInteger(slot.active.state.level)&&slot.active.state.level>=1));
}
export function readSaveSlot(storage,key){
  const raw=storage.getItem(key),slot=parseSlot(raw);
  if(validSlot(slot))return {raw,slot,invalid:false};
  // Never downgrade a newer schema. If this version's primary copy is
  // missing or unreadable, use its last committed backup on the same device.
  if(slot&&slot.version!==SAVE_VERSION)return {raw,slot:emptySlot(),invalid:true};
  const backup=parseSlot(storage.getItem(backupKey(key)));
  if(validSlot(backup))return {raw,slot:backup,invalid:false,recovered:true};
  return {raw,slot:emptySlot(),invalid:raw!==null};
}
export function preserveSaveSlot(storage,key){
  const raw=storage.getItem(key);
  if(validSlot(parseSlot(raw))){
    // Mirror only the currently stored revision, never overwrite a new save.
    if(storage.getItem(key)!==raw)throw Error('This save changed in another tab');
    storage.setItem(backupKey(key),raw);
    if(storage.getItem(backupKey(key))!==raw)throw Error('Unable to confirm the saved game backup');
  }
}
export function writeSaveSlot(storage,key,expectedRaw,slot){
  if(storage.getItem(key)!==expectedRaw)throw Error('This save changed in another tab');
  const current=parseSlot(expectedRaw),backup=parseSlot(storage.getItem(backupKey(key)));
  const revision=Math.max(validSlot(current)&&Number.isSafeInteger(current.revision)?current.revision:0,validSlot(backup)&&Number.isSafeInteger(backup.revision)?backup.revision:0);
  const raw=JSON.stringify({...slot,version:SAVE_VERSION,revision:revision+1});
  storage.setItem(key,raw);
  if(storage.getItem(key)!==raw)throw Error('Unable to confirm the saved game');
  // Backup is best effort during gameplay; the independently verified primary
  // remains the authoritative save, including completed/cleared attempts.
  try{preserveSaveSlot(storage,key);}catch{}
  return raw;
}
