import test from 'node:test';
import assert from 'node:assert/strict';
import {flightQuestions,recommendFlight} from '../src/config/flightQuiz.js';
import {plans,teamPartner} from '../src/config/plans.js';

test('flight quiz has five questions with four options each',()=>{
  assert.equal(flightQuestions.length,5);
  for(const q of flightQuestions)assert.equal(q.options.length,4);
});
test('recommends the least eligible individual tier and exact registration URL',()=>{
  const ids=['launch','economy','business','first'];
  let count=0;
  for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++)for(let d=0;d<4;d++)for(let e=0;e<4;e++){
    const answers=[a,b,c,d,e];
    const r=recommendFlight(answers);
    if(e===3){
      assert.equal(r.id,'team');
      assert.equal(r.href,'#private-jet');
      assert.equal(r.monthlyCents,teamPartner.monthlyCents);
      if(b===3||c>=2||d>=2)assert.match(r.description,/Standard seats include Economy/);
    }else{
      const tier=Math.max(a>=2?1:0,[0,1,1,2][b],c,[0,1,2,2][d],[0,1,3][e]);
      const id=ids[tier];
      assert.equal(r.id,id);
      assert.equal(r.href,'/register/?plan='+id);
      assert.equal(r.monthlyCents,plans[id].monthlyCents);
      assert.equal(r.trialDays,plans[id].trialDays);
    }
    count++;
  }
  assert.equal(count,1024);
});
test('incomplete or invalid responses are rejected',()=>{
  for(const a of [null,[],[0,0,0,0,4],[0,0,0,0,'0'],Array(5)])assert.throws(()=>recommendFlight(a),TypeError);
});
