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
      assert.equal(r.id,'first');
      assert.equal(r.href,'/register/?plan=first');
      assert.equal(r.monthlyCents,plans.first.monthlyCents);
      assert.equal(r.trialDays,plans.first.trialDays);
      assert.equal(r.privateJet.href,'#private-jet');
      assert.equal(r.privateJet.monthlyCents,teamPartner.monthlyCents);
      assert.equal(r.privateJet.seats,teamPartner.seats);
      assert.match(r.privateJet.description,/Standard seats include Economy/);
      assert.match(r.privateJet.description,/First Class is not required/);
    }else{
      const id=ids[tier];
      assert.equal(r.id,id);
      assert.equal(r.privateJet,undefined);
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
  assert.equal(recommendFlight([0,0,0,0,0,0,0,0,0,3]).id,'first');
  assert.ok(recommendFlight([0,0,0,0,0,0,0,0,0,3]).privateJet);
});
test('incomplete or invalid responses are rejected',()=>{
  for(const a of [null,[],Array(10),[0,0,0,0,0,0,0,0,0,4],[0,0,0,0,0,0,0,0,0,'0']])assert.throws(()=>recommendFlight(a),TypeError);
});
