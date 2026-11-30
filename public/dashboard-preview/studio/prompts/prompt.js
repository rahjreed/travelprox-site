import { ACTIVITIES, buildPrompt, clean, normalizeTravelRole, suggestTopics, weekStart } from './prompt-engine.mjs';

const $ = id => document.getElementById(id);
const value = id => $(id).value.trim();
const PROFILE_KEY = 'tpx-prompt-profiles-v1';
const SAVED_KEY = 'tpx-prompt-library-v1'; // Preserve existing saved prompts.
const TRACKER_KEY = 'tpx-prompt-tracker-v1';
const GOALS_KEY = 'tpx-prompt-goals-v1';

function readJSON(key, fallback) {
  try { const result = JSON.parse(localStorage.getItem(key)); return result ?? fallback; }
  catch { return fallback; }
}
function writeJSON(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); return true; }
  catch { return false; }
}
function status(id, message) { $(id).textContent = message; }
function option(value, label) { return new Option(label, value); }

const fields = {
  name:'pName', type:'pType', offer:'pOffer', audience:'pAudience',
  problem:'pProblem', outcome:'pOutcome', goal:'pGoal',
  voice:'pVoice', location:'pLocation', cta:'pCta'
};

let profiles = readJSON(PROFILE_KEY, []);
if (!Array.isArray(profiles)) profiles=[];
profiles=profiles.filter(p=>p && typeof p.id==='string' && typeof p.name==='string').slice(0,15);
let activeId = profiles[0]?.id || '';
let saved = readJSON(SAVED_KEY, []);
if (!Array.isArray(saved)) saved=[];
saved=saved.filter(p=>p && typeof p.prompt==='string' && typeof p.title==='string').slice(0,30);
let tracker = readJSON(TRACKER_KEY, {});
if (!tracker || typeof tracker!=='object' || Array.isArray(tracker)) tracker={};
let goals = readJSON(GOALS_KEY, {});
if (!goals || typeof goals!=='object' || Array.isArray(goals)) goals={};

function profileFromFields() {
  const p={};
  for (const [prop,id] of Object.entries(fields)) p[prop]=clean(value(id), prop==='offer'?500:400);
  return p;
}
function setProfileFields(profile={}) {
  for (const [prop,id] of Object.entries(fields)) $(id).value=prop==='type'?normalizeTravelRole(profile[prop]):profile[prop]||'';
  showTopics();
  renderTracker();
}
function renderProfilePicker() {
  $('profileSelect').replaceChildren(option('','New / unsaved business'),...profiles.map(p=>option(p.id,p.name)));
  $('profileSelect').value=activeId;
  $('deleteProfile').disabled=!activeId;
}
function activate(id) {
  activeId=profiles.some(p=>p.id===id)?id:'';
  renderProfilePicker();
  setProfileFields(profiles.find(p=>p.id===activeId)||{});
  status('profileStatus', activeId?'Profile loaded. Changes are saved when you select Save business profile.':'Add your business details, then save to reuse them.');
}
function showTopics() {
  const suggestions = suggestTopics(profileFromFields(),value('path'));
  $('topicSuggestions').replaceChildren(option('','Choose a travel topic'),...suggestions.map(t=>option(t,t)));
}
$('profileSelect').addEventListener('change',()=>activate(value('profileSelect')));
$('newProfile').addEventListener('click',()=>{
  activate('');
  $('pName').focus();
});
$('profileForm').addEventListener('input',()=>{
  showTopics();
  renderTracker();
});
$('profileForm').addEventListener('submit', e=>{
  e.preventDefault();
  const profile = profileFromFields();
  if (!profile.name||!profile.type||!profile.offer||!profile.audience) {
    $('profileForm').reportValidity();
    return;
  }
  const id = activeId || ('brand-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7));
  const record={...profile,id};
  const index=profiles.findIndex(p=>p.id===id);
  if(index>=0) profiles[index]=record;
  else if(profiles.length<15) profiles.push(record);
  else { status('profileStatus','Maximum 15 brand profiles per browser. Remove one before adding another.'); return; }
  activeId=id;
  const ok=writeJSON(PROFILE_KEY, profiles);
  renderProfilePicker();
  showTopics();
  renderTracker();
  status('profileStatus',ok?'Business profile saved in this browser.':'Browser storage is unavailable. Profile is only available for this session.');
});
$('deleteProfile').addEventListener('click',()=>{
  if(!activeId) return;
  const current=profiles.find(p=>p.id===activeId);
  if(!window.confirm('Delete the saved business profile '+(current?.name||'')+'? Existing saved prompts will remain.')) return;
  profiles=profiles.filter(p=>p.id!==activeId);
  writeJSON(PROFILE_KEY,profiles);
  activate(profiles[0]?.id||'');
});
$('surprise').addEventListener('click',()=>{
  const topics=suggestTopics(profileFromFields(),value('path'));
  const current=value('topic');
  const others=topics.filter(t=>t!==current);
  $('topic').value=others[Math.floor(Math.random()*others.length)]||topics[0];
});
$('topicSuggestions').addEventListener('change',()=>{
  if(value('topicSuggestions')) $('topic').value=value('topicSuggestions');
});
$('length').addEventListener('change',()=>{
  $('customLengthWrap').hidden=value('length')!=='custom';
});
function syncScriptTask(){
  const video=value('format')==='Short video script';
  $('length').closest('div').hidden=!video;
  $('customLengthWrap').hidden=!video||value('length')!=='custom';
  $('scriptMode').disabled=!video;
  if(!video) $('scriptMode').value='create';
  const revising=video&&value('scriptMode')==='revise';
  $('scriptReviewWrap').hidden=!revising;
  $('sourceScript').required=revising;
}
$('format').addEventListener('change',syncScriptTask);
$('scriptMode').addEventListener('change',syncScriptTask);
syncScriptTask();
const GOALS_BY_ACTIVITY={
  clients:['Attract vacation-planning inquiries','Teach travelers about vacation options','Build trust as a travel agent','Start travel booking conversations','Follow up with interested travelers'],
  memberships:['Attract travel membership prospects','Explain verified membership benefits','Educate about membership costs and restrictions','Compare membership versus nonmembership bookings','Follow up with travel discount shoppers'],
  partners:['Attract qualified travel business partners','Explain the travel business opportunity honestly','Teach what independent travel partners do','Discuss partner responsibilities and costs','Follow up with prospective travel partners']
};
function syncActivity(reset=false){
  const id=value('path');
  const activity=ACTIVITIES[id];
  if(!activity) return;
  $('goal').replaceChildren(...GOALS_BY_ACTIVITY[id].map(x=>option(x,x)));
  $('activityDescription').textContent=activity.focus;
  $('audience').placeholder=activity.sampleAudience;
  $('cta').placeholder=activity.cta;
  $('topic').placeholder='Example: '+suggestTopics(profileFromFields(),id)[0];
  const ctaDestinations={
    clients:[
      ['Unspecified — no destination verified','Not specified yet'],
      ['Travel preferences quiz already exists','A travel preferences quiz I already have'],
      ['Travel consultation or booking option already exists','My travel consultation / booking option'],
      ['Direct message or personal conversation','A direct message or conversation']
    ],
    memberships:[
      ['Unspecified — no destination verified','Not specified yet'],
      ['Travel preferences quiz already exists','A travel preferences quiz I already have'],
      ['Direct message or personal conversation','A direct message or conversation'],
      ['Verified travel membership or offer details page','My verified travel offer details page']
    ],
    partners:[
      ['Unspecified — no destination verified','Not specified yet'],
      ['Travel partner qualification quiz already exists','A travel partner quiz I already have'],
      ['Direct message or personal conversation','A direct message or conversation'],
      ['Verified travel business opportunity information page','My verified partner opportunity page']
    ]
  };
  $('destination').replaceChildren(...ctaDestinations[id].map(([v,label])=>option(v,label)));
  if(reset){
    $('topic').value='';
    $('audience').value='';
    $('cta').value='';
    $('details').value='';
    $('ctaValue').value='';
  }
  showTopics();
}
$('path').addEventListener('change',()=>syncActivity(true));
const queryPath=new URLSearchParams(location.search).get('path');
if(queryPath==='business') $('path').value='partners'; // Legacy links
else if(queryPath==='travel') $('path').value='clients';
else if(Object.prototype.hasOwnProperty.call(ACTIVITIES,queryPath)) $('path').value=queryPath;
syncActivity();

function renderSaved() {
  const el=$('saved'); el.replaceChildren();
  if(!saved.length){ el.textContent='No saved prompts yet.'; return; }
  saved.forEach((item,i)=>{
    const row=document.createElement('div'); row.className='saved-row';
    const title=document.createElement('strong'); title.textContent=item.title;
    const open=document.createElement('button'); open.type='button';open.textContent='Open';
    open.onclick=()=>showPrompt(item.prompt);
    const remove=document.createElement('button'); remove.type='button';remove.className='secondary';remove.textContent='Remove';
    remove.onclick=()=>{
      saved.splice(i,1);
      const ok=writeJSON(SAVED_KEY,saved);
      renderSaved();
      if(!ok) status('status','Browser storage unavailable; change is only for this session.');
    };
    row.append(title,open,remove);el.append(row);
  });
}
function showPrompt(prompt) {
  $('output').value=prompt;
  $('result').hidden=false;
  status('status','');
  $('result').scrollIntoView({behavior:'smooth',block:'start'});
}

function trackingId() {
  return activeId || ('unsaved:'+clean(value('pName'),100));
}
function dataForCurrentWeek() {
  const week=weekStart();
  if(!tracker[week] || typeof tracker[week]!=='object') tracker[week]={};
  const id=trackingId();
  if(!tracker[week][id] || typeof tracker[week][id]!=='object'){
    tracker[week][id]={prompts:0,scripts:0,recorded:0,published:0};
  }
  return tracker[week][id];
}
function renderTracker() {
  const week=weekStart();
  const id=trackingId();
  const values=(tracker[week]||{})[id]||{};
  const goal=Number(goals[id])||5;
  $('weeklyGoal').value=String(goal);
  const area=$('trackerSummary');
  area.replaceChildren();
  const heading=document.createElement('p');
  heading.textContent=(clean(value('pName'),100)||'Your business')+' · Week starting '+week;
  const metrics=document.createElement('div'); metrics.className='metric-grid';
  for(const [label,key] of [['Prompts built','prompts'],['Scripts from AI','scripts'],['Recorded','recorded'],['Published','published']]) {
    const box=document.createElement('div');box.className='metric';
    const number=document.createElement('strong');
    number.textContent=String(Number(values[key])||0);
    const caption=document.createElement('span');caption.textContent=label;
    box.append(number,caption);metrics.append(box);
  }
  const progress=document.createElement('p');
  progress.textContent='Weekly publishing goal: '+(Number(values.published)||0)+' / '+goal;
  area.append(heading,metrics,progress);
}
function incrementTracker(metric, amount) {
  const current=dataForCurrentWeek();
  current[metric]=(Number(current[metric])||0)+amount;
  const ok=writeJSON(TRACKER_KEY,tracker);
  renderTracker();
  return ok;
}
$('promptForm').addEventListener('submit',e=>{
  e.preventDefault();
  if(!$('profileForm').checkValidity()) {
    $('profileForm').reportValidity();
    status('profileStatus','Add your business details above to personalize this prompt.');
    $('profilesPanel').scrollIntoView({behavior:'smooth'});
    return;
  }
  const profile=profileFromFields();
  const settings={
    activity:value('path'),goal:value('goal'),platform:value('platform'),
    format:value('format'),tone:value('tone'),formula:value('formula'),
    length:value('length'),customLength:value('customLength'),
    topic:value('topic'),audience:value('audience'),cta:value('cta'),
    details:value('details'),count:value('count'),
    hookStyle:value('hookStyle'),destination:value('destination'),ctaValue:value('ctaValue'),
    mode:value('scriptMode'),sourceScript:value('sourceScript')
  };
  if(settings.mode==='revise'&&!settings.sourceScript) {
    status('profileStatus','Paste an existing script in the Script task section to build an improvement prompt.');
    $('sourceScript').focus();
    return;
  }
  try { showPrompt(buildPrompt(profile,settings)); }
  catch (error) {
    status('profileStatus',error instanceof RangeError?error.message:'Unable to build this prompt. Check the travel activity and script settings.');
    return;
  }
  const ok=incrementTracker('prompts',1);
  if(!ok) status('status','Prompt ready. Browser storage is unavailable; tracking is session-only.');
});
$('copyPrompt').addEventListener('click',async()=>{
  try {
    await navigator.clipboard.writeText(value('output'));
    status('status','Prompt copied. Paste it into ChatGPT, Claude, or Gemini.');
  } catch {
    $('output').focus();$('output').select();
    status('status','Select and copy the highlighted prompt manually.');
  }
});
$('savePrompt').addEventListener('click',()=>{
  const prompt=value('output');if(!prompt)return;
  if(saved.some(p=>p.prompt===prompt)){status('status','Already saved.');return;}
  if(saved.length>=30){status('status','Remove a saved prompt first (maximum 30).');return;}
  saved.unshift({title:(clean(value('pName'),35)+' · '+(clean(value('topic'),65)||'New idea')).slice(0,100),prompt});
  const ok=writeJSON(SAVED_KEY,saved);
  renderSaved();
  status('status',ok?'Saved to this browser.':'Browser storage unavailable; saved for this session only.');
});
$('logActivity').addEventListener('click',()=>{
  if(!clean(value('pName'))) {status('trackerStatus','Enter a business name first.');return;}
  const type=value('logType');
  const count=Number(value('logCount'));
  if(!['scripts','recorded','published'].includes(type)||![1,2,3,5,10].includes(count))return;
  const ok=incrementTracker(type,count);
  status('trackerStatus',ok?('Logged '+count+' '+type+' for this week. Counts are manual and can include previous activity.'):
    'Activity added for this session only; browser storage is unavailable.');
});
$('saveWeeklyGoal').addEventListener('click',()=>{
  const n=Number(value('weeklyGoal'));
  if(!Number.isInteger(n)||n<1||n>100){status('trackerStatus','Choose a weekly goal between 1 and 100.');return;}
  goals[trackingId()]=n;
  const ok=writeJSON(GOALS_KEY,goals);
  renderTracker();
  status('trackerStatus',ok?'Weekly goal saved for this brand in this browser.':'Browser storage unavailable; goal is session-only.');
});

renderSaved();
activate(activeId);
