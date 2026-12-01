import {test} from 'node:test';
import assert from 'node:assert/strict';
import {destination,passport,achievementCopy,currentTool,missions} from '../public/member/itinerary-model.js';
test('itinerary Continue routes to each actual tool and publishing prerequisite',()=>{
  const eligible=Object.keys(missions);
  for(const next of eligible)assert.equal(destination({eligible,next}),next==='record'?'/prompterson/?itinerary=1':'/dashboard/'+missions[next].route);
  assert.equal(destination({eligible,next:'publish',publication:{connected:true,quizLive:false}}),'/dashboard/business/funnels/');
  assert.equal(destination({eligible,next:'publish',publication:{connected:true,quizLive:true}}),'/dashboard/business/website/');
  assert.equal(destination({eligible:['brief','script','record'],next:'quiz'}),'/dashboard/');
  assert.equal(destination({eligible,next:null}),'/dashboard/');
  assert.equal(currentTool('/dashboard/business/funnels/'),'quiz');assert.equal(currentTool('/prompterson/'),'record');
});
test('itinerary Passport thresholds, rank transitions and maximum rank are consistent',()=>{
  assert.equal(passport(0).name,'Rookie Explorer');assert.equal(passport(250).percent,50);
  assert.equal(passport(499).name,'Rookie Explorer');assert.equal(passport(500).name,'Content Creator');assert.equal(passport(500).percent,0);
  assert.equal(passport(1000).percent,50);assert.equal(passport(1500).name,'Frequent Flyer');assert.equal(passport(3000).name,'Business Class');
  assert.equal(passport(5000).name,'Travel Marketing Captain');assert.equal(passport(9999).percent,100);assert.equal(passport(9999).next,null);
});
test('itinerary achievement messaging describes confirmed accomplishments and daily activity',()=>{
  assert.match(achievementCopy({missions:['publish'],achievements:['sitePublished']}).message,/live/);
  assert.equal(achievementCopy({missions:[],achievements:[],kind:'script'}).title,'Prompt Studio');
  assert.match(achievementCopy({missions:[],achievements:['quizPublished']}).message,/connected website/);
});
