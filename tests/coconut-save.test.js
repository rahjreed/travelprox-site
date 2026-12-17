import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,readSaveSlot,writeSaveSlot,HZ} from '../public/dashboard-preview/studio/coconut-escape/engine.js';
import {index} from '../public/dashboard-preview/studio/coconut-escape/maze.js';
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
