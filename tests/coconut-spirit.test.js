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
    const c={save(){},restore(){},drawImage(sprite,x,y){draws.push({sprite,x,y});}};
    for(let id=0;id<4;id++)person(c,32,48,{id,returning:true,frame:0});
    assert.equal(creates,4);
    const glows=new Set();
    for(const {sprite,x,y} of draws){
      assert.equal(sprite.width,20);assert.equal(sprite.height,20);
      assert.equal(x,22);assert.equal(y,38);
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
  }finally{
    if(previousDocument===undefined)delete globalThis.document;
    else globalThis.document=previousDocument;
  }
});
