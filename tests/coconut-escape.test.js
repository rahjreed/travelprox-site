import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,HZ,targetFor,speedProfile,TIME_BONUS_POINTS,TIME_BONUS_SECONDS} from '../public/dashboard-preview/studio/coconut-escape/engine.js';
import {LEVELS,DESTINATIONS,COLS,MAZE,SPAWN,TUNNEL,BASE,ORDER,neighbor,tileOf,index} from '../public/dashboard-preview/studio/coconut-escape/maze.js';

const play=()=>{const g=new Game();g.start();for(let i=0;i<90;i++)g.step();return g;};
test('every collectible, tunnel and public lane belongs to a connected loop',()=>{
  const queue=[SPAWN], seen=new Set([index(SPAWN)]);
  for(const t of queue){
    const next=ORDER.map(d=>neighbor(t,d)).filter(Boolean);
    assert.ok(next.length>=2,`dead end at ${JSON.stringify(t)}`);
    for(const n of next) if(!seen.has(index(n))){seen.add(index(n));queue.push(n);}
  }
  MAZE.forEach((row,y)=>{assert.equal(row.length,COLS);[...row].forEach((c,x)=>{
    assert.equal(seen.has(index({x,y})),'.o '.includes(c));
  });});
  assert.equal(neighbor({x:0,y:TUNNEL},'left').x,COLS-1);
  assert.equal(neighbor({x:11,y:9},'down'),null);
});
test('continuous travel, buffered early corner, late corner, instant reversal and tunnel wrap',()=>{
  const g=play();const p=g.player;
  g.movePlayer();assert.ok(Math.abs((11-p.x)*HZ-5.8)<1e-7);
  g.input('right');g.movePlayer();assert.equal(p.dir,'right');assert.equal(p.x,11);
  Object.assign(p,{x:8.5,y:17,dir:'right',want:null});g.input('up');
  g.movePlayer();assert.equal(p.want,'up');
  for(let i=0;i<4&&p.want;i++)g.movePlayer();
  assert.ok(p.x<9 && p.y<17 && p.align);
  for(let i=0;i<5;i++)g.movePlayer();assert.equal(p.x,9);
  Object.assign(p,{x:9.2,y:17,dir:'right'});g.input('up');g.movePlayer();assert.ok(p.x<9.2&&p.y<17);
  Object.assign(p,{x:0,y:TUNNEL,dir:'left',want:null,align:null});
  for(let i=0;i<10;i++)g.movePlayer();assert.equal(tileOf(p).x,COLS-1);
});
test('pickups apply one and three frames of hit stop',()=>{
  const g=play(),p=g.player;Object.assign(p,{x:2,y:1});g.collect();assert.equal(g.score,10);
  g.movePlayer();assert.equal(p.x,2);g.movePlayer();assert.ok(p.x<2);
  Object.assign(p,{x:1,y:1});g.collect();assert.equal(g.score,60);assert.equal(p.delay,3);
  for(let i=0;i<3;i++){g.movePlayer();assert.equal(p.x,1);}
});
test('levels use progressive normal pace with fixed opening schedule, releases and power duration',()=>{
  const g=play();
  for(const level of [1,5,9,21,73,145,225]) {
    g.level=level;
    g.loadLevel();
    assert.deepEqual(g.waves,[12,10,12,10,12,10,12,10].map(s=>s*HZ));
    assert.deepEqual(g.bosses.map(({release,dots})=>[release,dots]),[[0,0],[360,0],[720,18],[1080,42]]);
    g.movePlayer();
    assert.ok(Math.abs(g.player.distance*HZ-5.8*speedProfile(level).player/100)<1e-7);
    for(const items of [g.items,new Map([[index({x:1,y:1}),'o']])]) {
      g.items=items;
      for(const b of g.bosses) {
        Object.assign(b,{x:5.4,y:3,dir:'right',state:'active',distance:0});
        g.moveBoss(b);
        assert.ok(Math.abs(b.distance*HZ-5.8*speedProfile(level).bosses[b.id]/100)<1e-7);
        Object.assign(b,{x:.2,y:TUNNEL,dir:'right',distance:0});
        g.moveBoss(b);
        assert.ok(Math.abs(b.distance*HZ-7.25*.1792)<1e-7);
        Object.assign(b,{x:5.4,y:3,dir:'right',distance:0,scared:true});
        g.moveBoss(b);
        assert.ok(Math.abs(b.distance*HZ-7.25*.224)<1e-7);
        b.scared=false;
      }
    }
    Object.assign(g.player,{x:1,y:1});g.collect();
    assert.equal(g.power,10*HZ);
  }
});
test('four chase targets, eight-tile boundary, scatter corners and deterministic tie order',()=>{
  const p={x:5,y:7,dir:'right'},m={x:2,y:4},near={x:12,y:7},far={x:13,y:7};
  assert.deepEqual(targetFor(0,p,m,far,false),{x:5,y:7});
  assert.deepEqual(targetFor(1,p,m,far,false),{x:9,y:7});
  assert.deepEqual(targetFor(2,p,m,far,false),{x:12,y:10});
  assert.deepEqual(targetFor(3,p,m,far,false),{x:5,y:7});
  assert.deepEqual(targetFor(3,p,m,near,false),targetFor(3,p,m,far,true));
  assert.equal(new Set([0,1,2,3].map(id=>JSON.stringify(targetFor(id,p,m,far,true)))).size,4);
  const g=play(),b=g.bosses[0];g.wave=1;Object.assign(b,{x:5,y:3,dir:'up'});
  Object.assign(g.player,{x:4,y:2});assert.equal(g.bossDirection(b,b),'up');
});
test('schedule, reversals, frightened expiry and clock suspension',()=>{
  const g=play(), b=g.bosses[0];
  for(let wave=0;wave<7;wave++){
    for(let i=0;i<g.waves[wave]-1;i++)g.clocks();
    assert.equal(g.wave,wave);g.clocks();assert.equal(g.wave,wave+1);assert.equal(b.reverse,true);
    b.reverse=false;
  }
  g.wave=1;g.waveTime=83;Object.assign(g.player,{x:1,y:1});g.collect();assert.ok(b.scared&&b.reverse);
  b.reverse=false;
  for(let i=0;i<7*HZ-1;i++)g.clocks();
  assert.equal(g.power,3*HZ+1);assert.equal(g.powerExpiring,false);
  g.clocks();assert.equal(g.powerExpiring,true);
  for(let i=0;i<3*HZ;i++)g.clocks();
  assert.equal(g.powerExpiring,false);
  assert.equal(g.waveTime,83);assert.ok(!b.scared&&!b.reverse);g.clocks();assert.equal(g.waveTime,84);
});
test('release, captures and uncapturable return to the resort',()=>{
  const g=play();
  for(const [id,b] of g.bosses.entries()){
    if(id===0)continue;
    assert.equal(b.state,'waiting');g.eaten=60;g.age=b.release-1;g.moveBoss(b);assert.equal(b.state,'waiting');
    g.age++;g.moveBoss(b);assert.equal(b.state,'exiting');
  }
  Object.assign(g.player,{x:1,y:1});g.collect();
  for(const [id,b] of g.bosses.entries()){
    Object.assign(b,{x:1,y:1,state:'active',scared:true,dir:'right'});const old=g.score;g.contact(b);
    assert.equal(g.score-old,[200,400,800,1600][id]);assert.equal(b.state,'returning');
    g.contact(b);assert.equal(g.lives,3);
    let home=false;
    for(let i=0;i<1200&&b.state!=='held';i++){
      g.moveBoss(b);if(index(tileOf(b))===index(BASE))home=true;
    }
    assert.ok(home);assert.equal(b.state,'held');assert.ok(!b.scared);
  }
});
test('captured bosses remain in the holding tank until all drink power expires',()=>{
  const g=play(),b=g.bosses[0];
  g.power=10*HZ;
  Object.assign(b,BASE,{state:'returning',scared:false,reverse:false});
  g.moveBoss(b);
  assert.equal(b.state,'held');
  const position={x:b.x,y:b.y,distance:b.distance};
  for(let i=0;i<120;i++){g.clocks();g.moveBoss(b);}
  assert.equal(b.state,'held');
  assert.deepEqual({x:b.x,y:b.y,distance:b.distance},position);
  Object.assign(g.player,{x:1,y:1});g.collect();
  assert.equal(g.power,10*HZ);assert.equal(b.scared,false);
  for(let i=0;i<10*HZ-1;i++){g.clocks();g.moveBoss(b);}
  assert.equal(b.state,'held');
  g.clocks();g.moveBoss(b);
  assert.equal(b.state,'exiting');assert.equal(b.scared,false);
  for(let i=0;i<1200&&b.state!=='active';i++)g.moveBoss(b);
  assert.equal(b.state,'active');
  // If the drink expires before a captured boss gets home, it may exit normally.
  Object.assign(b,BASE,{state:'returning',scared:false});
  g.moveBoss(b);assert.equal(b.state,'exiting');
});
test('capturing a boss awards points without interrupting movement or the power clock',()=>{
  const g=play(),b=g.bosses[0];
  g.power=10*HZ;g.player.delay=0;
  Object.assign(b,{x:g.player.x,y:g.player.y,state:'active',scared:true});
  const score=g.score,age=g.age,power=g.power,position={x:g.player.x,y:g.player.y};
  g.contact(b);
  assert.equal(g.score-score,200);assert.equal(b.state,'returning');
  assert.equal(g.captureFreeze,0);assert.equal(g.popup.points,200);
  g.step();
  assert.equal(g.age,age+1);assert.equal(g.power,power-1);
  assert.notDeepEqual({x:g.player.x,y:g.player.y},position);
  assert.equal(g.phase,'play');assert.equal(g.lives,3);
});
test('legacy ranked replays keep the capture freeze, while local saves migrate without losing progress',()=>{
  for(const scoringVersion of [1,2,3]){
    const legacy=new Game({scoringVersion});legacy.start();for(let i=0;i<90;i++)legacy.step();
    legacy.power=10*HZ;
    const b=legacy.bosses[0];Object.assign(b,{x:legacy.player.x,y:legacy.player.y,state:'active',scared:true});
    legacy.contact(b);assert.equal(legacy.captureFreeze,36);
    const power=legacy.power,age=legacy.age;
    legacy.step();assert.equal(legacy.captureFreeze,35);assert.equal(legacy.power,power);assert.equal(legacy.age,age);
    const restored=new Game();restored.restoreState(legacy.snapshot());restored.resume();
    assert.equal(restored.captureFreeze,0);assert.equal(restored.score,legacy.score);assert.equal(restored.power,power);
    restored.step();assert.equal(restored.power,power-1);assert.equal(restored.age,age+1);
  }
  assert.equal(new Game({scoringVersion:3}).bonusSecondsLeft,120);
});
test('collisions, life restart, game over, level clear and pause',()=>{
  const g=play(),p=g.player;
  for(let life=3;life>0;life--){
    Object.assign(g.bosses[0],{x:g.player.x+.7,y:g.player.y});g.contact(g.bosses[0]);assert.equal(g.lives,life);
    Object.assign(g.bosses[0],{x:g.player.x+.49});g.contact(g.bosses[0]);assert.equal(g.phase,'death');
    g.pause();let t=g.timer;g.step();assert.equal(g.timer,t);g.resume();
    while(g.phase==='death'||g.phase==='ready')g.step();
  }
  assert.equal(g.phase,'over');g.start();g.phase='play';
  const startItems=g.items.size;
  g.items=new Map([[index(SPAWN),'.']]);g.step();assert.equal(g.phase,'clear');
  while(g.phase==='clear')g.step();assert.equal(g.level,2);assert.equal(g.layout,LEVELS[1]);assert.equal(g.items.size,g.layout.rows.join('').split('').filter(c=>c==='.'||c==='o').length);
  assert.equal(g.score,10+TIME_BONUS_POINTS);assert.equal(g.lives,3);
});

test('all twenty mazes are distinct, connected, and keep the boss house and tunnel usable',()=>{
  assert.equal(LEVELS.length,20);assert.equal(new Set(LEVELS.map(l=>l.rows.join(''))).size,20);
  const g=play();for(let level=1;level<=40;level++){
    g.level=level;g.loadLevel();const rows=g.layout.rows;assert.equal(g.layout,LEVELS[(level-1)%LEVELS.length]);
    const q=[SPAWN],seen=new Set([index(SPAWN)]);for(const tile of q){const ns=ORDER.map(d=>neighbor(tile,d,false,rows)).filter(Boolean);assert.ok(ns.length>=2);for(const n of ns)if(!seen.has(index(n))){seen.add(index(n));q.push(n);}}
    assert.equal(rows.length,23);rows.forEach((row,y)=>{assert.equal(row.length,COLS);[...row].forEach((c,x)=>{if('.o '.includes(c)){assert.ok(seen.has(index({x,y})));assert.ok(g.homeDistance.has(index({x,y})));}});});
    assert.equal(rows.join('').split('o').length-1,4);assert.equal(neighbor({x:0,y:TUNNEL},'left',false,rows).x,COLS-1);assert.equal(g.exitDistance.get(index(BASE)),2);
  }
});

test('fruit milestones, points, timeout, optional pickup and level reset',()=>{
  const g=play();const total=g.totalCoconuts;
  g.coconuts=Math.ceil(total*.30)-1;g.updateFruit();assert.equal(g.fruit,null);
  g.coconuts++;g.updateFruit();assert.equal(g.fruit.kind,'cherries');assert.equal(g.fruit.ticks,12*HZ);
  const items=g.items.size,score=g.score;Object.assign(g.player,{x:g.fruit.x,y:g.fruit.y});
  g.updateFruit();assert.equal(g.score,score+100);assert.equal(g.items.size,items);assert.equal(g.fruit,null);assert.ok(g.events.includes('fruit'));
  g.updateFruit();assert.equal(g.fruit,null);
  g.coconuts=Math.ceil(total*.70);g.updateFruit();assert.ok(g.fruit);Object.assign(g.player,{x:1,y:1});
  for(let i=0;i<12*HZ;i++)g.updateFruit();
  assert.equal(g.fruit,null);assert.equal(g.fruitMilestones,2);
  g.level=2;g.loadLevel();assert.equal(g.fruitMilestones,0);g.coconuts=Math.ceil(g.totalCoconuts*.30);g.updateFruit();assert.equal(g.fruit.kind,'strawberry');assert.equal(g.fruit.points,300);
  g.level=3;g.loadLevel();g.coconuts=Math.ceil(g.totalCoconuts*.30);g.updateFruit();assert.equal(g.fruit.kind,'peach');assert.equal(g.fruit.points,500);
  const fruit=g.fruit;g.resetActors();assert.equal(g.fruit,fruit);assert.equal(g.fruitMilestones,1);
});

test('twenty vacation destinations rotate with the expanded maze roster',()=>{
  const g=play();
  assert.deepEqual(DESTINATIONS,['Aruba','Jamaica','Bermuda','Bahama','Key Largo','Montego','Kokomo','Florida Keys','Sunset Key','Coral Cove','Palm Panic','Resort Run','Cruise Craze','Midnight Marina','Lagoon Loop','Island Harbour','Mango Bay','Tiki Trails','Golden Palms','Paradise Point']);
  for(let level=1;level<=29;level++){
    g.level=level;g.loadLevel();
    assert.equal(g.destination,DESTINATIONS[(level-1)%DESTINATIONS.length]);
    assert.equal(g.layout,LEVELS[(level-1)%LEVELS.length]);
  }
  g.start();assert.equal(g.destination,'Aruba');
});


test('last eligible tick awards the bonus once and starts a fresh clock on the next stage',()=>{
  const g=new Game();
  assert.equal(g.bonusSecondsLeft,120);
  assert.equal(new Game({scoringVersion:2}).bonusSecondsLeft,75);
  g.phase='play';
  g.bonusTicksLeft=1;
  g.items.clear();
  g.step();
  assert.equal(g.phase,'clear');
  assert.equal(g.score,TIME_BONUS_POINTS);
  for(let i=0;i<108;i++)g.step();
  assert.equal(g.level,2);
  assert.equal(g.score,TIME_BONUS_POINTS);
  assert.equal(g.bonusSecondsLeft,TIME_BONUS_SECONDS);
});

test('a missed bonus keeps the game running and the stage still clears',()=>{
  const g=new Game();
  g.phase='play';
  g.bonusTicksLeft=1;
  g.step();
  assert.equal(g.phase,'play');
  assert.equal(g.bonusSecondsLeft,0);
  g.items.clear();
  const score=g.score;
  g.step();
  assert.equal(g.phase,'clear');
  assert.equal(g.score,score);
});

test('clock survives pause, a lost life and save/continue, while legacy stages remain valid',()=>{
  const g=new Game();
  g.phase='play';
  g.bonusTicksLeft=20*HZ;
  g.resetActors();
  assert.equal(g.bonusSecondsLeft,20);
  const saved=g.snapshot();
  const resumed=new Game();
  resumed.restoreState(saved);
  resumed.step();
  assert.equal(resumed.bonusSecondsLeft,20);
  delete saved.bonusTicksLeft;
  resumed.restoreState(saved);
  assert.equal(resumed.bonusSecondsLeft,0);
  const oldReplay=new Game({scoringVersion:1});
  oldReplay.phase='play';
  oldReplay.items.clear();
  oldReplay.step();
  assert.equal(oldReplay.score,0);
});
