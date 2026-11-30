import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPrompt, suggestTopics, weekStart} from '../public/dashboard-preview/studio/prompts/prompt-engine.mjs';

const profile = {name:'Harbor Travel',type:'Independent travel agency',offer:'Personalized trip planning',audience:'Busy couples',problem:'finding vacation time',goal:'Qualified travel leads',cta:'Request a consultation'};

test('AER engine produces a provider-neutral, teleprompter-ready video prompt',()=>{
  const text=buildPrompt(profile,{format:'Short video script',length:'30',count:'1',goal:'Build trust',topic:'How to choose a cruise',formula:'auto'});
  assert.match(text,/ATTENTION → EDUCATION → RECOMMENDATION/);
  assert.match(text,/60–75 SPOKEN words/);
  assert.match(text,/three genuinely different alternative first-line hooks/);
  assert.match(text,/COMPLETE spoken script first/);
  assert.match(text,/Do not invent verified proof/);
  assert.match(text,/Harbor Travel/);
});
test('works for industries other than travel and does not assume quizzes or invented product promises',()=>{
  const text=buildPrompt({name:'Blue Door Plumbing',type:'Plumbing',offer:'Drain inspections',audience:'Homeowners'}, {format:'Short video script',length:'8',count:3,formula:'demo'});
  assert.match(text,/Blue Door Plumbing/);
  assert.match(text,/15–20 SPOKEN words/);
  assert.match(text,/Number of distinct deliverables: 3/);
  assert.match(text,/Problem → Demonstration → Practical Benefit/);
  assert.match(text,/A quiz is an option only if a relevant quiz exists/);
  assert.doesNotMatch(text,/my independent travel business/);
});
test('supports a longer content format, separate audience, and optional custom duration',()=>{
  const text=buildPrompt(profile,{format:'Educational post',length:'60',count:5,audience:'Parents',formula:'reframe'});
  assert.match(text,/Audience for this content: Parents/);
  assert.match(text,/Number of distinct deliverables: 5/);
  assert.match(text,/Output finished educational post content FIRST/);
  assert.doesNotMatch(text,/120–140 SPOKEN words/);
  const custom=buildPrompt(profile,{format:'Short video script',length:'custom',customLength:'75 seconds'});
  assert.match(custom,/Video duration: 75 seconds/);
});
test('topics use profile data and weekly tracking rolls over Sundays',()=>{
  const ideas=suggestTopics(profile);
  assert.ok(ideas.length>=5);
  assert.ok(ideas.some(x=>x.includes('Busy couples')));
  assert.equal(weekStart(new Date(2026,10,30)),'2026-11-29');
  assert.equal(weekStart(new Date(2026,11,6)),'2026-12-06');
});
test('studio preserves existing prompt library storage and uses module-driven form',()=>{
  const html=readFileSync(new URL('../public/dashboard-preview/studio/prompts/index.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../public/dashboard-preview/studio/prompts/prompt.js',import.meta.url),'utf8');
  assert.match(html,/script type="module" src="prompt.js"/);
  assert.match(html,/id="pName"/);
  assert.match(html,/id="formula"/);
  assert.match(html,/id="trackerSummary"/);
  assert.match(js,/tpx-prompt-library-v1/);
  assert.match(js,/incrementTracker\('prompts',1\)/);
  assert.match(js,/incrementTracker\(type,count\)/);
});
