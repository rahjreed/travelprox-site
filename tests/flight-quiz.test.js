import test from 'node:test';
import assert from 'node:assert/strict';
import {flightQuestions,recommendFlight} from '../src/config/flightQuiz.js';
import {plans,teamPartner} from '../src/config/plans.js';

test('ten approved questions, four choices each, five all-of-the-above choices',()=>{
  assert.equal(flightQuestions.length,10);
  for(const q of flightQuestions)assert.equal(q.options.length,4);
  assert.deepEqual(flightQuestions.map((q,i)=>q.options[3].label==='All of the above.'?i+1:null).filter(Boolean),[2,3,4,8,9]);
  assert.doesNotMatch(JSON.stringify(flightQuestions),/TPX branding|Travel Pro X branding/i);
});
test('each of 4^10 answer combinations returns a needs-based recommendation',()=>{
  const ids=['launch','economy','business','first'];
  let count=0;
  for(let n=0;n<4**10;n++){
    const a=Array.from({length:10},(_,i)=>(n>>>(i*2))&3);
    const r=recommendFlight(a);
    const tier=Math.max(a[3]===0?0:1,[0,1,2,2][a[5]],a[6],a[8]>=2?1:0);
    if(a[9]===3){
      assert.equal(r.id,'team');
      assert.equal(r.href,'#private-jet');
      assert.equal(r.monthlyCents,teamPartner.monthlyCents);
      if(tier>1)assert.match(r.description,/Standard seats include Economy/);
    }else{
      const id=ids[tier];
      assert.equal(r.id,id);
      assert.equal(r.href,'/register/?plan='+id);
      assert.equal(r.monthlyCents,plans[id].monthlyCents);
      assert.equal(r.trialDays,plans[id].trialDays);
    }
    count++;
  }
  assert.equal(count,1048576);
});
test('ambition, experience and all-of-the-above choices do not force an unnecessary upgrade',()=>{
  assert.equal(recommendFlight([2,3,3,0,3,0,0,3,1,2]).id,'launch');
  assert.equal(recommendFlight([0,3,3,3,0,1,1,3,3,1]).id,'economy');
  assert.equal(recommendFlight([0,0,0,0,0,2,0,0,0,0]).id,'business');
  assert.equal(recommendFlight([0,0,0,0,0,0,3,0,0,0]).id,'first');
  assert.equal(recommendFlight([0,0,0,0,0,0,0,0,0,3]).id,'team');
});
test('incomplete or invalid responses are rejected',()=>{
  for(const a of [null,[],Array(10),[0,0,0,0,0,0,0,0,0,4],[0,0,0,0,0,0,0,0,0,'0']])assert.throws(()=>recommendFlight(a),TypeError);
});
