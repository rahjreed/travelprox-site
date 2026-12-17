import test from 'node:test';
import assert from 'node:assert/strict';
import {Game,HZ,speedProfile,achievementFor,targetFor} from '../public/dashboard-preview/studio/coconut-escape/engine.js';
import {LEVELS,MAZE,COLS,ROWS,SPAWN,BASE,GATE,ORDER,neighbor,index,distancesFrom} from '../public/dashboard-preview/studio/coconut-escape/maze.js';
import {createRenderer} from '../public/dashboard-preview/studio/coconut-escape/render.js';

test('20 distinct maze geometries preserve original, pen, wrap, and every collectible is reachable',()=>{
  assert.equal(LEVELS.length,20);assert.equal(new Set(LEVELS.map(m=>m.rows.join('\n'))).size,20);
  assert.deepEqual(LEVELS[0].rows,MAZE);
  for(const {rows,name} of LEVELS){
    assert.equal(rows.length,ROWS);assert.ok(rows.every(r=>r.length===COLS),name);
    assert.equal(rows[10][11],'=');assert.equal(rows[11][11],'H');
    assert.equal(rows[17][11],' ');assert.equal(rows[11][0],' ');assert.equal(rows[11][22],' ');
    assert.equal([...rows.join('')].filter(c=>c==='o').length,4);
    const queue=[SPAWN],seen=new Set([index(SPAWN)]),home=distancesFrom(BASE,rows);
    for(let i=0;i<queue.length;i++){
      const options=ORDER.map(d=>neighbor(queue[i],d,false,rows)).filter(Boolean);
      assert.ok(options.length>=2,name+' dead end');
      for(const next of options)if(!seen.has(index(next))){seen.add(index(next));queue.push(next);}
    }
    for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(' .o'.includes(rows[y][x])){
      assert.ok(seen.has(index({x,y})),name+' disconnected player lane');
      assert.ok(home.has(index({x,y})),name+' disconnected boss return');
    }
    assert.ok(home.has(index(GATE)));
  }
});
test('only one boss changes per stage; all speed peaks, valleys, and Kai advantage match the agreement',()=>{
  assert.deepEqual(speedProfile(1).bosses,[42,42,42,42]);
  assert.deepEqual(speedProfile(2).bosses,[45,42,42,42]);
  assert.deepEqual(speedProfile(5).bosses,[45,45,45,45]);
  assert.deepEqual(speedProfile(7).bosses,[48,48,45,45]);
  assert.deepEqual(speedProfile(73).bosses,[95,95,95,95]);
  assert.deepEqual(speedProfile(145).bosses,[42,42,42,42]);
  assert.equal(speedProfile(145).player,47);
  assert.deepEqual(speedProfile(225).bosses,[100,100,100,100]);
  assert.deepEqual(speedProfile(305).bosses,[42,42,42,42]);
  for(let n=2;n<=10000;n++){
    const prev=speedProfile(n-1),cur=speedProfile(n);
    assert.equal(cur.bosses.filter((v,i)=>v!==prev.bosses[i]).length,1);
    assert.ok(cur.bosses.every((v,i)=>v>=42&&v<=100&&Math.abs(v-prev.bosses[i])<=3));
    assert.ok(cur.player>=Math.max(...cur.bosses)&&cur.player<=100);
    if(n>73)assert.equal(cur.player,Math.min(100,Math.max(...cur.bosses)+5));
  }
});
test('actual active boss displacement obeys independent normal rates, fixed frightened and fixed tunnel speed',()=>{
  const game=new Game();
  for(const level of [1,2,5,17,33,34,49,65,200,500,1000,1001]){
    game.level=level;game.loadLevel();
    for(const boss of game.bosses){
      Object.assign(boss,{...SPAWN,state:'active',dir:'left',distance:0,scared:false,reverse:false});
      game.moveBoss(boss);
      const expected=5.8/HZ*speedProfile(level).bosses[boss.id]/100;
      assert.ok(Math.abs(boss.distance-expected)<1e-8,'normal at '+level);
      Object.assign(boss,{...SPAWN,state:'active',dir:'left',distance:0,scared:true,reverse:false});
      game.moveBoss(boss);
      assert.ok(Math.abs(boss.distance-5.8/HZ*.28)<1e-8,'frightened at '+level);
      Object.assign(boss,{x:1,y:11,state:'active',dir:'left',distance:0,scared:false,reverse:false});
      game.moveBoss(boss);
      assert.ok(Math.abs(boss.distance-5.8/HZ*.224)<1e-8,'tunnel at '+level);
    }
    Object.assign(game.player,{x:1,y:1,dir:'right'});game.items.set(index(game.player),'o');game.collect();
    assert.equal(game.power,10*HZ);
    for(let i=0;i<10*HZ;i++)game.clocks();
    assert.equal(game.power,0);assert.ok(game.bosses.every(b=>!b.scared));
  }
});
test('stages, visual styles, achievements, and life timers persist through level 1001 with no final cap',()=>{
  const g=new Game();g.start();
  for(let level=1;level<=1001;level++){
    assert.equal(g.level,level);assert.equal(g.layout,LEVELS[(level-1)%20]);
    assert.equal(g.artStyle,((level-1+Math.floor((level-1)/20))%2===0)?'classic':'modern');
    g.phase='play';g.items.clear();g.step();
    assert.equal(g.phase,'clear');assert.equal(g.clearedLevel,level);
    g.timer=1;g.step();
  }
  assert.equal(g.level,1002);assert.equal(achievementFor(24),null);assert.equal(achievementFor(500),'Coconut Escape Legend');assert.equal(achievementFor(1000),'Immortal Traveler');
  const before=g.longestLifeTicks;g.phase='play';g.bosses[0].state='active';Object.assign(g.bosses[0],{x:g.player.x,y:g.player.y,scared:false});g.contact(g.bosses[0]);
  assert.equal(g.lifeTicks,0);assert.equal(g.longestLifeTicks,before);
});
test('role targets remain distinct and path-aware AI finds route in all 20 advanced mazes',()=>{
  const g=new Game();for(let level=34;level<54;level++){
    g.level=level;g.loadLevel();g.wave=1;
    const targets=g.bosses.map(b=>targetFor(b.id,g.player,g.bosses[0],b,false));
    assert.notDeepEqual(targets[0],targets[1]);assert.notDeepEqual(targets[1],targets[2]);
    for(const b of g.bosses){Object.assign(b,{...SPAWN,state:'active',dir:'left',scared:false});assert.ok(neighbor(SPAWN,g.bossDirection(b,SPAWN),false,g.layout.rows));}
  }
});
test('deterministic replay and same level-one baseline behavior',()=>{
  const a=new Game(),b=new Game();a.start();b.start();let seed=123,ticks=0;
  while(a.phase!=='over'&&ticks<108000){
    if(ticks%40===0){seed=(seed*1664525+1013904223)>>>0;const d=['up','down','left','right'][seed%4];a.input(d);b.input(d);}
    a.step();b.step();ticks++;
  }
  assert.equal(a.phase,'over');assert.deepEqual([a.score,a.level,a.longestLifeTicks],[b.score,b.level,b.longestLifeTicks]);assert.equal(a.score,250);
});
test('both styles render on each of the 20 maps without exceptions',()=>{
  let fills=0;
  const context=new Proxy({fillRect(){fills++;}},{get(o,k){return o[k]??(()=>{});}});
  const makeCanvas=()=>({getContext:()=>context});
  globalThis.document={createElement:()=>makeCanvas()};
  try{
    const game=new Game(),render=createRenderer(makeCanvas());
    for(let level=1;level<=40;level++){game.level=level;game.loadLevel();render(game,'man',0);render(game,'woman',100);}
    game.phase='play';
    assert.ok(game.usePower('cocoBomb'));
    render(game,'man',200);
    assert.ok(fills>100000);
  }finally{delete globalThis.document;}
});
