import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runVisitors} from '../scripts/lib/visitor-load.mjs';
test('late actual arrivals retain the complete simultaneous hold rather than consume it',async()=>{
 let sleeps=0;const result=await runVisitors({users:2,rampMs:5,durationMs:60,rounds:[0,20],sleep:ms=>new Promise(r=>setTimeout(r,Math.max(0,ms)+(++sleeps<=2?25:0))),visit:async()=>{},request:async()=>{}});
 assert.equal(result.peakActive,2);assert.ok(result.allActiveDurationMs>=55);assert.ok(result.durationMs>=80);assert.equal(result.failures.length,0);
});
test('an early failure releases arrival waiters and drains users who have not arrived',{timeout:2000},async()=>{
 const result=await runVisitors({users:3,rampMs:30,durationMs:60,rounds:[0],visit:async user=>{if(user===0)throw Error('local-early-failure');},request:async()=>{}});assert.equal(result.failures.length,3);assert.ok(result.lifecycle.every(row=>row.error));
});
