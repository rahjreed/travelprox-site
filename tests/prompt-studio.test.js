import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const base = new URL('../public/dashboard-preview/studio/prompts/', import.meta.url);
const html = readFileSync(new URL('index.html', base), 'utf8');
const script = readFileSync(new URL('prompt.js', base), 'utf8');
const css = readFileSync(new URL('prompt.css', base), 'utf8');
const inputIds = ['path','goal','audience','platform','format','tone','length','topic','cta','details'];

function studioHarness() {
  class FakeOption { constructor(text, value = text) { this.text=text; this.value=value; } }
  class FakeElement {
    constructor(id) { this.id=id; this.value=''; this.options=[]; this.placeholder=''; this.hidden=true; this.textContent=''; this.listeners={}; this.children=[]; }
    replaceChildren(...children) { this.children=children; this.options=children; if(children.length && 'value' in children[0])this.value=children[0].value; }
    addEventListener(name, fn) { this.listeners[name]=fn; }
    scrollIntoView() {}
    focus() {}
    select() {}
    append(...items) {this.children.push(...items);}
  }
  const elements = new Map();
  const get = id => { if(!elements.has(id)) elements.set(id,new FakeElement(id));return elements.get(id); };
  for (const id of ['path','goal','audience','platform','format','tone','length']) {
    const section=html.match(new RegExp('<select id="'+id+'">([\\s\\S]*?)<\\/select>'))?.[1]||'';
    const options=[...section.matchAll(/<option(?: value="([^"]*)")?>([^<]*)<\/option>/g)].map(m=>new FakeOption(m[2],m[1]||m[2]));
    get(id).replaceChildren(...options);
  }
  get('topic').value='';
  const context = {
    document: {getElementById:get,createElement:()=>new FakeElement('node')},
    Option:FakeOption,
    localStorage:{getItem:()=>null,setItem:()=>{}},
    location:{search:''},URLSearchParams,console,
    navigator:{clipboard:{writeText:async()=>{}}}
  };
  vm.runInNewContext(script,context,{timeout:1000});
  return {get, submit(){get('promptForm').listeners.submit({preventDefault(){}});return get('output').value;}, selectPath(path){get('path').value=path;get('path').listeners.change();}};
}

test('the Orlando-script original form is restored with exactly the same ten fields',()=>{
  for (const id of inputIds) assert.match(html,new RegExp('id="'+id+'"'));
  assert.equal(inputIds.length,10);
  assert.equal((html.match(/<input /g)||[]).length,1);
  assert.equal((html.match(/<textarea /g)||[]).length,3); // topic, details and read-only output
  assert.doesNotMatch(html,/id="profileForm"|id="profilesPanel"|Save business profile|id="trackerSummary"|id="scriptMode"/i);
  assert.match(html,/Generate my prompt/);
  assert.match(html,/30 seconds \/ concise/);
  assert.match(html,/Budget-conscious travelers/);
  assert.match(html,/Generate quiz funnel leads/);
  assert.match(html,/script defer src="prompt.js"/);
  assert.doesNotMatch(html,/prompt-engine\.mjs/);
  assert.ok(css.length<1000,'original compact styling has been restored');
});
test('same marketing path field contains the three travel activities and no extra field',()=>{
  const selection=html.match(/<select id="path">([\s\S]*?)<\/select>/)?.[1]||'';
  assert.equal((selection.match(/<option /g)||[]).length,3);
  for(const path of ['travel','memberships','business'])assert.match(selection,new RegExp('value="'+path+'"'));
});
test('Orlando example generates the same original prompt fields plus a quiet improvement',()=>{
  const h=studioHarness();
  h.get('goal').value='Generate quiz funnel leads';
  h.get('audience').value='Budget-conscious travelers';
  h.get('platform').value='TikTok';
  h.get('tone').value='Conversational';
  h.get('length').value='30 seconds / concise';
  h.get('topic').value='Is there a cheaper way to go to Orlando?';
  h.get('cta').value='Invite interested viewers to take my travel quiz.';
  const prompt=h.submit();
  assert.match(prompt,/Act as an ethical travel marketing content strategist/);
  assert.match(prompt,/Marketing path: Travel customer building/);
  assert.match(prompt,/Objective: Generate quiz funnel leads/);
  assert.match(prompt,/Audience: Budget-conscious travelers/);
  assert.match(prompt,/Length: 30 seconds \/ concise/);
  assert.match(prompt,/Topic: Is there a cheaper way to go to Orlando\?/);
  assert.match(prompt,/A\.E\.R\. Method/);
  assert.match(prompt,/Quiet script improvement: Before answering/);
  assert.match(prompt,/one call to action follows naturally from what the viewer learned/);
  assert.match(prompt,/Do not reveal your checklist or a score/);
  assert.match(prompt,/Output: Provide a ready-to-read spoken script/);
  assert.doesNotMatch(prompt,/AER QUALITY SCORECARD|Save business profile/);
});
test('membership mode retains original fields and avoids fabricated travel savings',()=>{
  const h=studioHarness();
  h.selectPath('memberships');
  assert.match(h.get('goal').options.map(o=>o.text).join(' '),/travel membership/);
  assert.match(h.get('audience').options.map(o=>o.text).join(' '),/Budget-conscious travelers/);
  h.get('topic').value='Is a paid travel membership worth it?';
  const prompt=h.submit();
  assert.match(prompt,/Marketing path: Travel discount membership sales/);
  assert.match(prompt,/Travel membership safeguards:/);
  assert.match(prompt,/Do not invent prices, savings, fees/);
});
test('partner recruiting mode stays distinct from travel customers',()=>{
  const h=studioHarness();
  h.selectPath('business');
  assert.match(h.get('goal').options.map(o=>o.text).join(' '),/travel business partners/);
  const prompt=h.submit();
  assert.match(prompt,/Marketing path: Travel business partner recruiting/);
  assert.match(prompt,/Do not promise income/);
  assert.doesNotMatch(prompt,/Marketing path: Travel customer building/);
});
test('the existing saved-prompts mechanism is preserved',()=>{
  assert.match(script,/tpx-prompt-library-v1/);
  assert.match(script,/\$\('savePrompt'\)\.onclick/);
  assert.match(script,/\$\('copyPrompt'\)\.onclick/);
  assert.doesNotMatch(script,/profileForm|weeklyGoal|tpx-prompt-profiles-v1/);
});
