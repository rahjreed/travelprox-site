import test from 'node:test';
import assert from 'node:assert/strict';
import {person} from '../public/dashboard-preview/studio/coconut-escape/characters.js';

test('returning bosses are compact, color-coded glowing masks with downturned mouths',()=>{
  let creates=0;
  const previousDocument=globalThis.document;
  globalThis.document={createElement(){
    creates++;
    const fills=[];
    const c={fillStyle:'',globalAlpha:1,translate(){},
      fillRect(x,y,w,h){fills.push({color:this.fillStyle,alpha:this.globalAlpha,x,y,w,h});}};
    return {width:0,height:0,fills,getContext:()=>c};
  }};
  try{
    const draws=[];
    let center,rotation;
    const c={save(){},restore(){},translate(x,y){center=[x,y];},rotate(angle){rotation=angle;},drawImage(sprite,x,y){draws.push({sprite,x,y,center,rotation});}};
    for(let id=0;id<4;id++)person(c,32,48,{id,returning:true,frame:0});
    assert.equal(creates,4);
    const glows=new Set();
    for(const {sprite,x,y,center,rotation} of draws){
      assert.equal(sprite.width,20);assert.equal(sprite.height,20);
      assert.equal(x,-10);assert.equal(y,-10);assert.deepEqual(center,[32,48]);assert.equal(rotation,0);
      const halo=sprite.fills.find(f=>f.alpha<1);
      assert.ok(halo);glows.add(halo.color);
      const mouth=(x,y,w)=>sprite.fills.some(f=>f.color==='#120e20'&&f.x===x&&f.y===y&&f.w===w&&f.h===1);
      assert.ok(mouth(-2,2,4)&&mouth(-3,3,1)&&mouth(2,3,1),'visible downturned mouth');
    }
    assert.equal(glows.size,4);
    const original=draws[0].sprite;
    person(c,50,60,{id:0,returning:true,frame:0,dir:'left'});
    assert.equal(draws.at(-1).sprite,original);assert.equal(creates,4);
    person(c,50,60,{id:0,returning:true,frame:2,dir:'up'});
    const brighter=draws.at(-1).sprite;
    assert.ok(brighter.fills.find(f=>f.alpha<1).alpha>original.fills.find(f=>f.alpha<1).alpha);
    assert.equal(creates,5);
    // Wobble is bounded, alternates direction, and stays perpendicular to flight.
    person(c,32,48,{id:0,returning:true,dir:'up',floatPhase:Math.PI/2});
    assert.deepEqual(draws.at(-1).center,[33.25,48]);assert.equal(draws.at(-1).rotation,.11);
    person(c,32,48,{id:0,returning:true,dir:'left',floatPhase:3*Math.PI/2});
    assert.deepEqual(draws.at(-1).center,[32,46.75]);assert.equal(draws.at(-1).rotation,-.11);
    assert.equal(creates,5);
  }finally{
    if(previousDocument===undefined)delete globalThis.document;
    else globalThis.document=previousDocument;
  }
});
