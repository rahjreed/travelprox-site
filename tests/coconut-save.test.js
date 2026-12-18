import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,readSaveSlot,writeSaveSlot,preserveSaveSlot,HZ,PERK_PICKUP_TICKS,checkpointSlot,retryLevel,retrySupplies,attemptLabel} from '../public/dashboard-preview/studio/coconut-escape/engine.js';
import {index} from '../public/dashboard-preview/studio/coconut-escape/maze.js';
import {createDrinkEffects} from '../public/dashboard-preview/studio/coconut-escape/render.js';
const clone=x=>JSON.parse(JSON.stringify(x));
test('save captures exact actor positions, collectibles, timers, fruit, lives, score and seed; resume advances identically',()=>{
  const a=new Game();a.start(49);
  for(let i=0;i<120;i++){if(i%15===0)a.input(['left','up','right','down'][i/15%4]);a.step();}
  a.pause();
  const snap=a.snapshot();assert.ok(snap);
  const b=new Game();b.restoreState(clone(snap));assert.equal(b.phase,'paused');assert.deepEqual(b.snapshot(),snap);
  a.resume();b.resume();
  for(let i=0;i<300;i++){if(i%40===0){let dir=['up','right','down','left'][i/40%4];a.input(dir);b.input(dir);}a.step();b.step();assert.deepEqual(b.snapshot(),a.snapshot());if(a.phase==='over')break;}
});
test('power drink timer does not run while saved/paused, and expiry matches uninterrupted simulation',()=>{
  const g=new Game();g.start();g.phase='play';
  let [tile]=[...g.items].find(([i,v])=>v==='o');g.player.x=tile%23;g.player.y=Math.floor(tile/23);g.collect();
  assert.equal(g.power,10*HZ);g.clocks();g.clocks();g.pause();
  const b=new Game();b.restoreState(g.snapshot());for(let i=0;i<1000;i++)b.step();
  assert.equal(b.power,10*HZ-2);b.resume();for(let i=0;i<10*HZ-2;i++)b.clocks();assert.equal(b.power,0);
});
test('life loss and level retry are preserved, including zero lives during the death animation',()=>{
  const g=new Game();g.start(200);g.phase='play';g.lives=1;const boss=g.bosses[0];Object.assign(boss,{x:g.player.x,y:g.player.y,state:'active',scared:false});g.contact(boss);
  assert.equal(g.lives,0);assert.equal(g.phase,'death');const b=new Game();b.restoreState(g.snapshot());b.resume();for(let i=0;i<72;i++)b.step();assert.equal(b.phase,'over');assert.equal(b.snapshot(),null);
  b.start(200);assert.equal(b.level,200);assert.equal(b.score,0);assert.equal(b.lives,3);assert.equal(b.clearedLevel,199);b.start();assert.equal(b.level,1);
});
test('all genuine snapshots across many simulation ticks and late levels can be restored',()=>{
  for(const level of [1,17,33,49,200,500,1000]){
    const g=new Game(),b=new Game();g.start(level);let seed=42;
    for(let tick=0;tick<5000;tick++){
      if(tick%31===0){seed=(Math.imul(seed,1664525)+1013904223)>>>0;g.input(['up','left','down','right'][seed%4]);}
      g.step();if(g.phase==='over')break;
      if(tick%37===0){const save=g.snapshot();b.restoreState(save);assert.deepEqual(b.snapshot(),save);}
    }
  }
});
test('invalid or incompatible snapshots are rejected without mutating the active run',()=>{
  const g=new Game();g.start(3);const before=g.snapshot();
  for(const patch of [{version:999},{level:-1},{score:-1},{player:null},{items:[[-1,'.']]},{seed:-1},{bosses:[]},{lives:0}]){
    assert.throws(()=>g.restoreState({...before,...patch}),/invalid|incompatible/);assert.deepEqual(g.snapshot(),before);
  }
});
test('local mode slots are independent, and stale writes or storage clearing cannot restore an older slot',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const a='campaign-a:adventure',c='campaign-a:classic',other='campaign-b:adventure';
  const g=new Game();g.start(200);let x=readSaveSlot(storage,a);
  const state={version:1,unlocked:200,active:{style:'woman',state:g.snapshot()}};
  const raw=writeSaveSlot(storage,a,x.raw,state);assert.equal(readSaveSlot(storage,a).slot.unlocked,200);
  assert.equal(readSaveSlot(storage,c).slot.unlocked,1);assert.equal(readSaveSlot(storage,other).slot.active,null);
  const next=writeSaveSlot(storage,a,raw,state);assert.notEqual(raw,next);
  assert.throws(()=>writeSaveSlot(storage,a,raw,state),/another tab/);
  data.clear();assert.equal(readSaveSlot(storage,a).slot.active,null);
  assert.throws(()=>writeSaveSlot(storage,a,next,state),/another tab/);
});

test('a game update preserves both mode slots and can restore the last exact validated checkpoint from its backup',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const a='adventure',c='classic',g=new Game();g.start(200);g.score=32500;g.lives=2;g.step();
  const saved=g.snapshot(),slot={version:1,unlocked:200,active:{style:'man',state:saved}};
  const old=JSON.stringify({...slot,revision:4});data.set(a,old);preserveSaveSlot(storage,a); // upgrade from old single-copy format
  const classic=new Game();classic.start(4);writeSaveSlot(storage,c,null,{version:1,unlocked:1,active:{style:'woman',state:classic.snapshot()}});
  // Reload after an update: no engine version or storage-key change.
  let loaded=readSaveSlot(storage,a);assert.deepEqual(loaded.slot.active.state,saved);
  data.set(a,'damaged');loaded=readSaveSlot(storage,a);assert.equal(loaded.recovered,true);
  const restored=new Game();restored.restoreState(loaded.slot.active.state);assert.deepEqual(restored.snapshot(),saved);
  const next=writeSaveSlot(storage,a,loaded.raw,slot);assert.equal(JSON.parse(next).revision,5);
  data.delete(a);assert.equal(readSaveSlot(storage,a).slot.active.state.level,200);
  assert.equal(readSaveSlot(storage,c).slot.active.state.level,4);
  data.set(a,JSON.stringify({...slot,version:99}));assert.equal(readSaveSlot(storage,a).invalid,true);
  data.set(a,next);const ended=writeSaveSlot(storage,a,next,{version:1,unlocked:200,active:null});data.delete(a);
  assert.equal(readSaveSlot(storage,a).slot.active,null);assert.equal(readSaveSlot(storage,a).slot.unlocked,200);
  data.clear();assert.equal(readSaveSlot(storage,a).slot.unlocked,1);assert.equal(readSaveSlot(storage,c).slot.active,null);
});

test('drink effect is visual only, follows actual recent positions, and disappears at expiry',()=>{
  let draws=[];const c={save(){},restore(){},createRadialGradient(){draws.push('glow');return {addColorStop(){}}},fillRect(){draws.push('spark')}};
  const draw=createDrinkEffects(),game={power:0,level:1,age:1,player:{x:5,y:5}};
  draw(c,game,'play');assert.equal(draws.length,0);
  game.power=600;const initial=clone(game);draw(c,game,'play');assert(draws.includes('glow'));assert.deepEqual(game,initial);const first=draws.length;
  game.age+=6;game.player.x+=1;draws=[];draw(c,game,'play');assert(draws.length>first);
  const paused=clone(game);draw(c,game,'play');assert.deepEqual(game,paused);
  draws=[];game.power=0;draw(c,game,'play');assert.equal(draws.length,0);
  game.power=12;draw(c,game,'death');assert.equal(draws.length,0);
});

test('starter inventory stacks, pickups occur once per level, and retries do not refill',()=>{
  const g=new Game();g.start(1);assert.deepEqual(g.supplies.inventory,{teleport:1,fireball:1,freeze:1,cocoBomb:1});
  g.phase='play';assert(g.usePower('freeze'));assert.equal(g.supplies.inventory.freeze,0);
  g.coconuts=Math.ceil(g.totalCoconuts*.5)-1;g.updatePerks();assert.equal(g.perkPickup,null);g.coconuts++;g.updatePerks();assert(g.perkPickup);
  const prize={...g.perkPickup},before=g.supplies.inventory[prize.kind];Object.assign(g.player,prize);g.updatePerks();assert.equal(g.supplies.inventory[prize.kind],before+1);assert.equal(g.perkPickup,null);assert.deepEqual(g.supplies.claimed,[1]);
  g.start(1);g.coconuts=g.totalCoconuts;g.updatePerks();assert.equal(g.perkPickup,null);assert.equal(g.supplies.inventory[prize.kind],before+1);
  g.start(2);g.coconuts=g.totalCoconuts;g.updatePerks();assert(g.perkPickup);
  const inv=JSON.parse(JSON.stringify(g.supplies));g.start(1,inv);assert.deepEqual(g.supplies,inv);
});
test('freeze stops bosses and prevents contact damage for 300 active ticks; pause does not consume it',()=>{
  const g=new Game();g.start();g.phase='play';assert(g.usePower('freeze'));assert.equal(g.freezeTicks,300);
  assert(!g.usePower('freeze'));const boss=g.bosses[0];Object.assign(boss,{x:g.player.x,y:g.player.y,state:'active'});g.contact(boss);assert.equal(g.lives,3);
  g.pause();for(let i=0;i<60;i++)g.step();assert.equal(g.freezeTicks,300);g.resume();
  const start={x:boss.x,y:boss.y};for(let i=0;i<299;i++)g.step();assert.equal(g.freezeTicks,1);assert.equal(g.bosses[0].x,start.x);assert.equal(g.bosses[0].y,start.y);g.step();assert.equal(g.freezeTicks,0);
});
test('teleport chooses a distant traversable tile and consumes one charge; Black Hole catches one boss in its tile',()=>{
  const g=new Game();g.start();g.phase='play';const old={...g.player};assert(g.usePower('teleport'));assert.equal(g.supplies.inventory.teleport,0);assert(' .o'.includes(g.layout.rows[g.player.y][g.player.x]));assert((g.player.x-old.x)**2+(g.player.y-old.y)**2>=25);
  Object.assign(g.player,{x:1,y:1,dir:'right'});
  assert(g.usePower('fireball'));
  assert.deepEqual(g.trap,{x:1,y:1});
  assert.equal(g.supplies.inventory.fireball,0);
  g.supplies.inventory.fireball=1;assert.equal(g.usePower('fireball'),false);
  Object.assign(g.bosses[0],{x:2,y:1,state:'active',scared:false});
  assert.equal(g.triggerTrap(g.bosses[0]),undefined);
  Object.assign(g.bosses[0],{x:1,y:1});
  assert.equal(g.triggerTrap(g.bosses[0]),true);
  assert.equal(g.bosses[0].state,'held');assert.equal(g.respawnTicks[0],5*HZ);assert.equal(g.trap,null);assert.equal(g.score,0);
  Object.assign(g.bosses[1],{x:1,y:1,state:'active'});
  assert.equal(g.triggerTrap(g.bosses[1]),undefined);assert.equal(g.bosses[1].state,'active');
});
test('Black Hole outlasts its former timer and stays through a life loss until a boss enters',()=>{
  const g=new Game();g.start();g.phase='play';
  Object.assign(g.player,{x:3,y:1,dir:'right'});
  g.moveBoss=()=>{};
  assert(g.usePower('fireball'));
  const tile={x:3,y:1};
  Object.assign(g.player,{x:2,y:1});
  for(let i=0;i<10*HZ;i++)g.step();
  assert(g.player.x>tile.x);
  assert.equal(g.lives,3);
  assert.deepEqual(g.trap,tile);

  g.movePlayer=()=>{};
  Object.assign(g.bosses[0],{x:g.player.x,y:g.player.y,state:'active',scared:false});
  g.step();assert.equal(g.lives,2);
  for(let i=0;i<3*HZ;i++)g.step();
  assert.equal(g.phase,'play');
  assert.deepEqual(g.trap,tile);

  Object.assign(g.player,tile);
  Object.assign(g.bosses[0],tile,{state:'active'});
  g.step();assert.equal(g.lives,2);assert.equal(g.bosses[0].state,'held');
  assert(g.events.includes('trapCatch'));assert.equal(g.trap,null);
});
test('an older timed Black Hole becomes permanent when the saved maze resumes',()=>{
  const g=new Game();g.start();g.phase='play';
  assert(g.usePower('fireball'));
  const saved=g.snapshot();saved.trap.ticks=1;
  const restored=new Game();restored.restoreState(saved);restored.resume();restored.step();
  assert.deepEqual(restored.trap,g.trap);
  assert.equal(restored.supplies.inventory.fireball,0);
  restored.level++;restored.loadLevel();assert.equal(restored.trap,null);
});
test('power inventory and timers restore exactly; legacy snapshots migrate without resetting level or score',()=>{
  const g=new Game();g.start(200);g.phase='play';g.score=42000;g.usePower('freeze');g.usePower('teleport');g.usePower('fireball');g.step();const saved=g.snapshot();const restored=new Game();restored.restoreState(saved);assert.deepEqual(restored.snapshot(),saved);
  const legacy={...saved};for(const k of ['supplies','perkPickup','freezeTicks','teleportTicks','trap','respawnTicks'])delete legacy[k];
  const migrated=new Game();migrated.restoreState(legacy);assert.equal(migrated.level,200);assert.equal(migrated.score,saved.score);assert.deepEqual(migrated.supplies.inventory,{teleport:1,fireball:1,freeze:1,cocoBomb:1});
});
test('an old save with a Fireball in flight refunds the slot as one Black Hole charge',()=>{
  const g=new Game();g.start();g.phase='play';
  const saved=g.snapshot();delete saved.trap;saved.supplies.inventory.fireball=0;
  saved.shot={x:1,y:1,dir:'right',distance:0,remaining:30};
  const restored=new Game();restored.restoreState(saved);
  assert.equal(restored.supplies.inventory.fireball,1);assert.equal(restored.trap,null);
  restored.restoreState(restored.snapshot());assert.equal(restored.supplies.inventory.fireball,1);
});

test('power-up lasts 15 active seconds, cannot respawn, and remains spent on retry',()=>{
  const g=new Game();g.start(7);g.phase='play';
  g.coconuts=Math.ceil(g.totalCoconuts*.5);g.updatePerks();
  const original=clone(g.perkPickup);assert.equal(original.ticks,PERK_PICKUP_TICKS);
  assert.deepEqual(g.supplies.claimed,[7]);const inventory=clone(g.supplies.inventory);
  g.pause();for(let i=0;i<120;i++)g.step();assert.equal(g.perkPickup.ticks,PERK_PICKUP_TICKS);g.resume();
  for(let i=0;i<PERK_PICKUP_TICKS-1;i++)g.updatePerks();
  assert.equal(g.perkPickup.ticks,1);g.updatePerks();assert.equal(g.perkPickup,null);
  for(let i=0;i<100;i++)g.updatePerks();assert.equal(g.perkPickup,null);assert.deepEqual(g.supplies.inventory,inventory);
  g.start(7);g.coconuts=g.totalCoconuts;g.updatePerks();assert.equal(g.perkPickup,null);
});
test('a live power-up retains its timer across saves; legacy pickup migrates exactly once',()=>{
  const g=new Game();g.start(7);g.phase='play';
  for(const [i,item] of [...g.items]){if(item==='.'&&g.coconuts<Math.ceil(g.totalCoconuts*.5)){g.items.delete(i);g.eaten++;g.coconuts++;}}
  g.updatePerks();for(let i=0;i<180;i++)g.updatePerks();
  const saved=g.snapshot(),restored=new Game();restored.restoreState(saved);
  assert.deepEqual(restored.snapshot(),saved);assert.equal(restored.perkPickup.ticks,720);
  const legacy=clone(saved);delete legacy.perkPickup.ticks;legacy.supplies.claimed=[];
  const migrated=new Game();migrated.restoreState(legacy);assert.equal(migrated.perkPickup.ticks,900);assert.deepEqual(migrated.supplies.claimed,[7]);
  migrated.start(7);migrated.coconuts=migrated.totalCoconuts;migrated.updatePerks();assert.equal(migrated.perkPickup,null);
});

test('game over writes an explicit Adventure continuation, reopens last level with three lives and no refill; Classic starts clean with starter inventory',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  for(const mode of ['adventure','classic']){
    const g=new Game();g.start(7);g.phase='play';g.usePower('freeze');g.supplies.inventory.fireball=4;g.supplies.claimed=[1,2];g.lives=1;
    Object.assign(g.bosses[0],{x:g.player.x,y:g.player.y,state:'active',scared:false});
    g.freezeTicks=0;g.contact(g.bosses[0]);for(let i=0;i<72;i++)g.step();assert.equal(g.phase,'over');
    const before=readSaveSlot(storage,mode);const slot=checkpointSlot(g,mode,before.slot,'man');
    writeSaveSlot(storage,mode,before.raw,slot);const resumed=readSaveSlot(storage,mode).slot;
    assert.equal(resumed.active,null);assert.equal(resumed.supplies.inventory.freeze,mode==='adventure'?0:1);
    assert.equal(attemptLabel(mode,resumed,true),mode==='adventure'?'Continue level 7':'Play again · Level 1');
    const fresh=new Game();fresh.start(retryLevel(mode,resumed),retrySupplies(mode,resumed));
    assert.equal(fresh.level,mode==='adventure'?7:1);assert.equal(fresh.lives,3);assert.equal(fresh.supplies.inventory.freeze,mode==='adventure'?0:1);assert.equal(fresh.supplies.inventory.fireball,mode==='adventure'?4:1);assert.deepEqual(fresh.supplies.claimed,mode==='adventure'?[1,2]:[]);
  }
});

test('Classic preserves active save inventory, but fresh attempts discard even legacy carryover',()=>{
  const g=new Game();g.start(3);g.phase='play';g.usePower('freeze');g.supplies.inventory.fireball=4;g.supplies.claimed=[1,2];
  const slot=checkpointSlot(g,'classic',{unlocked:1},'woman');
  const resumed=new Game();resumed.restoreState(slot.active.state);assert.deepEqual(resumed.supplies,g.supplies);
  const legacy={version:1,unlocked:1,active:null,supplies:clone(g.supplies)};
  assert.deepEqual(retrySupplies('classic',legacy),{inventory:{teleport:1,fireball:1,freeze:1,cocoBomb:1},claimed:[],seed:1979});
  assert.deepEqual(retrySupplies('classic',slot),retrySupplies('classic',legacy));
  assert.deepEqual(retrySupplies('adventure',legacy),g.supplies);
});

test('Coco-Bomb pickups appear only at seven-level milestones',()=>{
  const game=new Game();
  for(let level=1;level<=21;level++){
    game.start(level);
    game.coconuts=Math.ceil(game.totalCoconuts/2);
    game.updatePerks();
    assert.equal(game.perkPickup.kind==='cocoBomb',level%7===0);
    assert.equal(game.perkPickup.ticks,15*HZ);
  }
});

test('Coco-Bomb clears active bosses in order without scoring or granting protection',()=>{
  const game=new Game();game.start(7);game.phase='play';
  game.bosses[1].state='active';
  assert.equal(game.usePower('cocoBomb'),true);
  assert.deepEqual(game.bosses.map(boss=>boss.state),['held','held','waiting','waiting']);
  assert.deepEqual(game.respawnTicks,[180,192,0,0]);
  assert.equal(game.supplies.inventory.cocoBomb,0);
  assert.equal(game.score,0);
  assert.equal(game.power,0);
  assert.equal(game.freezeTicks,0);
  assert.ok(game.bombWave);
  const saved=game.snapshot(),restored=new Game();restored.restoreState(saved);
  assert.equal(restored.supplies.inventory.cocoBomb,0);
  assert.deepEqual(restored.respawnTicks,[180,192,0,0]);
  delete saved.supplies.inventory.cocoBomb;
  restored.restoreState(saved);
  assert.equal(restored.supplies.inventory.cocoBomb,1);
});
