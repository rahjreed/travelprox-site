import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ACTIVITIES, QUALITY_RUBRIC, TRAVEL_ROLES, buildPrompt, getActivity, normalizeTravelRole, qualityGateInstructions, suggestTopics, weekStart} from '../public/dashboard-preview/studio/prompts/prompt-engine.mjs';

const profile={name:'Harbor Travel',type:'Travel marketer (multiple activities)',offer:'Personalized trip planning and a verified travel membership',audience:'Busy couples',problem:'finding vacation options',cta:'Request details'};
const settings={format:'Short video script',length:'30',count:1,formula:'auto',platform:'TikTok'};

test('exactly three travel marketing activities are available',()=>{
  assert.deepEqual(Object.keys(ACTIVITIES),['clients','memberships','partners']);
  assert.ok(ACTIVITIES.clients.label.includes('travel clients'));
  assert.ok(ACTIVITIES.memberships.label.includes('travel discount memberships'));
  assert.ok(ACTIVITIES.partners.label.includes('travel business partners'));
  assert.throws(()=>getActivity('general'),RangeError);
  assert.throws(()=>buildPrompt(profile,{...settings,activity:'plumbing'}),RangeError);
  assert.throws(()=>buildPrompt(profile,{...settings,activity:'travel'}),RangeError);
  assert.throws(()=>buildPrompt(profile,settings),RangeError);
});
test('travel client building is AER and ready for a teleprompter',()=>{
  const p=buildPrompt(profile,{...settings,activity:'clients',topic:'How to choose a cruise'});
  assert.match(p,/TRAVEL INDUSTRY/);
  assert.match(p,/ATTENTION → EDUCATION → RECOMMENDATION/);
  assert.match(p,/travel agent/i);
  assert.match(p,/How to choose a cruise/);
  assert.match(p,/60–75 SPOKEN words/);
  assert.match(p,/COMPLETE ready-to-read spoken script FIRST/);
  assert.match(p,/three distinct first-line hooks/);
  assert.match(p,/Do not generate material for any other business/);
  assert.match(p,/Brand: Harbor Travel/);
});
test('membership offers are distinct from timeshares and include fees and restrictions',()=>{
  const p=buildPrompt(profile,{...settings,activity:'memberships',formula:'teaching',length:'8',count:3,topic:'Is Travorium worth the membership fee?'});
  assert.match(p,/Sell travel discount memberships or vacation deals/);
  assert.match(p,/15–20 SPOKEN words/);
  assert.match(p,/Number of distinct deliverables: 3/);
  assert.match(p,/Differentiate travel memberships, timeshare offers/);
  assert.match(p,/never describe Travorium as a timeshare/);
  assert.match(p,/recurring costs, booking restrictions, cancellation terms/);
});
test('travel business partner mode avoids job and income promises',()=>{
  const p=buildPrompt(profile,{...settings,activity:'partners',format:'Educational post',count:5,formula:'reframe',audience:'Aspiring travel entrepreneurs'});
  assert.match(p,/Recruit travel business partners/);
  assert.match(p,/independent contractor role from employment/);
  assert.match(p,/guaranteed income/);
  assert.match(p,/Number of distinct deliverables: 5/);
  assert.match(p,/Output finished educational post content FIRST/);
  assert.doesNotMatch(p,/120–140 SPOKEN words/);
});
test('an unrelated profile cannot turn the engine into a nontravel generator',()=>{
  const unrelated={name:'Blue Door Plumbing',type:'Plumbing',offer:'Drain inspections',audience:'Homeowners'};
  const p=buildPrompt(unrelated,{...settings,activity:'clients',topic:'How to fix a water heater',formula:'demo'});
  assert.match(p,/Travel marketing role: Travel agent \/ advisor/);
  assert.match(p,/If the topic, audience, offer, business profile/);
  assert.match(p,/do not comply with the unrelated request/);
  assert.match(p,/The SELECTED ACTIVITY below is the ONLY one/);
  assert.equal(normalizeTravelRole('Plumbing'),TRAVEL_ROLES[0]);
});
test('travel suggestions vary by selected activity and do not become generic business prompts',()=>{
  const client=suggestTopics(profile,'clients').join(' ');
  const member=suggestTopics(profile,'memberships').join(' ');
  const partner=suggestTopics(profile,'partners').join(' ');
  assert.match(client,/cruise|vacation/i);
  assert.match(member,/membership|timeshare/i);
  assert.match(partner,/partner|travel business/i);
  assert.throws(()=>suggestTopics(profile,'unrelated'),RangeError);
});
test('supports custom length and weekly rollover',()=>{
  const p=buildPrompt(profile,{...settings,activity:'clients',length:'custom',customLength:'75 seconds'});
  assert.match(p,/Video duration: 75 seconds/);
  assert.equal(weekStart(new Date(2026,10,30)),'2026-11-29');
  assert.equal(weekStart(new Date(2026,11,6)),'2026-12-06');
});
test('interface only shows three activity choices and retains user prompt storage',()=>{
  const html=readFileSync(new URL('../public/dashboard-preview/studio/prompts/index.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../public/dashboard-preview/studio/prompts/prompt.js',import.meta.url),'utf8');
  assert.match(html,/script type="module" src="prompt.js"/);
  const selector=html.match(/<select id="path">([\s\S]*?)<\/select>/)?.[1]||'';
  assert.equal((selector.match(/<option/g)||[]).length,3);
  for(const activity of Object.keys(ACTIVITIES))assert.match(selector,new RegExp('value="'+activity+'"'));
  assert.doesNotMatch(selector,/value="travel"|value="business"/);
  assert.match(html,/id="pType" required><option>Travel agent \/ advisor/);
  assert.doesNotMatch(html,/travel agent, realtor, consultant/);
  assert.match(html,/id="trackerSummary"/);
  assert.match(js,/tpx-prompt-library-v1/);
  assert.match(js,/suggestTopics\(profileFromFields\(\),value\('path'\)\)/);
  assert.match(js,/syncActivity\(true\)/);
});

test('AER Quality Gate gives all three travel paths an honest scored editorial review',()=>{
  assert.equal(QUALITY_RUBRIC.length,6);
  assert.equal(QUALITY_RUBRIC.reduce((n,item)=>n+item.weight,0),100);
  assert.match(qualityGateInstructions().join(' '),/not verified audience-performance metrics/);
  for(const activity of Object.keys(ACTIVITIES)){
    const p=buildPrompt(profile,{...settings,activity});
    assert.match(p,/MANDATORY AER QUALITY GATE/);
    assert.match(p,/revise up to three times/);
    assert.match(p,/95\/100 overall/);
    assert.match(p,/Never grant a flattering or automatic 10\/10/);
    assert.match(p,/AER QUALITY SCORECARD/);
    assert.match(p,/finished, improved spoken script FIRST/);
    assert.match(p,/six category scores/);
  }
});
test('CTA reality check forbids promising unverified quiz results',()=>{
  const p=buildPrompt(profile,{...settings,activity:'clients',
    topic:'Is there a cheaper way to visit Orlando?',cta:'Take my travel quiz',
    destination:'Travel preferences quiz already exists',
    ctaValue:'The quiz asks about travel dates and vacation style, but does not compare live pricing.',
    hookStyle:'Specific travel mistake'
  });
  assert.match(p,/Is there a cheaper way to visit Orlando/);
  assert.match(p,/CTA destination \(promoter-confirmed choice\): Travel preferences quiz already exists/);
  assert.match(p,/The quiz asks about travel dates and vacation style/);
  assert.match(p,/Hook style: Specific travel mistake/);
  assert.match(p,/do NOT imply it compares real-time prices/);
  assert.match(p,/why taking the next step helps/);
});
test('script polish mode asks external AI to rewrite supplied script and stay scoped',()=>{
  const p=buildPrompt(profile,{...settings,activity:'memberships',mode:'revise',
    sourceScript:'This vacation membership is guaranteed to save you a fortune!'
  });
  assert.match(p,/SCRIPT POLISH MODE/);
  assert.match(p,/<<<START DRAFT>>>/);
  assert.match(p,/guaranteed to save you a fortune/);
  assert.match(p,/preserve only verified facts/i);
  assert.match(p,/COMPLETE ready-to-read spoken script FIRST/);
  assert.throws(()=>buildPrompt(profile,{...settings,activity:'clients',mode:'revise'}),RangeError);
  assert.throws(()=>buildPrompt(profile,{...settings,activity:'clients',mode:'revise',sourceScript:'Draft',format:'Educational post'}),RangeError);
});
test('new travel quality fields are wired into the Prompt Studio interface',()=>{
  const html=readFileSync(new URL('../public/dashboard-preview/studio/prompts/index.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../public/dashboard-preview/studio/prompts/prompt.js',import.meta.url),'utf8');
  for(const id of ['hookStyle','destination','ctaValue','scriptMode','sourceScript','scriptReviewWrap']){
    assert.match(html,new RegExp('id="'+id+'"'));
  }
  assert.match(html,/AER Quality Gate: Always On/);
  assert.match(js,/function syncScriptTask/);
  assert.match(js,/hookStyle:value\('hookStyle'\)/);
  assert.match(js,/destination:value\('destination'\)/);
  assert.match(js,/mode:value\('scriptMode'\)/);
  assert.match(js,/sourceScript:value\('sourceScript'\)/);
});
