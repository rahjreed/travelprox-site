import {randomUUID,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {HttpError} from './http.js';
import {memberContext} from './member.js';
import {effectiveEntitlements} from './accounts.js';
import {publicWriteBudget} from './public-rate-limit.js';
import {prepareKitLead} from './kit-queue.js';
import {publicContext} from './public-marketing.js';
import {SCORING_VERSION, Game,HZ,PERKS} from '../public/dashboard-preview/studio/coconut-escape/engine.js';
const hash=v=>createHash('sha256').update(v).digest('hex');
const check=(ok,code='invalid-arcade-request',status=400)=>{if(!ok)throw new HttpError(status,code);};
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
const slug=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const stamp=ms=>new Date(ms).toISOString();
const week=ms=>{const d=new Date(ms);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);};
const strings={brand:100,offer:140,cta:80,description:500,image:2048,video:2048,offerUrl:2048,quizId:120};
export function validateCampaign(value){
 check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>Object.hasOwn(strings,k)||['leaderboard','sharing'].includes(k)));
 const data={};for(const [k,max]of Object.entries(strings)){const v=value[k]??'';check(typeof v==='string'&&v.length<=max&&!/[<>\x00-\x1f]/.test(v),'invalid-campaign-'+k);data[k]=v.trim();}
 check(data.brand&&data.offer&&data.cta,'campaign-fields-required');
 for(const k of ['image','video','offerUrl'])if(data[k]){let u;try{u=new URL(data[k]);}catch{}check(u&&u.protocol==='https:'&&!u.username&&!u.password&&!['localhost','127.0.0.1','::1'].includes(u.hostname),'invalid-campaign-'+k);if(k==='video')check((u.hostname==='www.youtube-nocookie.com'&&/^\/embed\/[\w-]{11}$/.test(u.pathname))||(u.hostname==='player.vimeo.com'&&/^\/video\/\d+$/.test(u.pathname)),'invalid-campaign-video');}
 if(data.quizId)check(id(data.quizId),'invalid-campaign-quizId');
 for(const k of ['leaderboard','sharing']){check(typeof value[k]==='boolean');data[k]=value[k];}return data;
}
async function owner(tx,uid){const ctx=await memberContext(tx,uid),admin=await tx.get('platformAdmins/'+uid);check(ctx.entitlements.arcadePlus||admin?.active===true&&admin.role==='super-admin','arcade-membership-required',403);return ctx;}
async function quiz(tx,ctx,data){if(!data.quizId)return;const q=await publicContext(tx,data.quizId);check(q.workspaceId===ctx.workspaceId&&q.asset.type==='quiz'&&q.asset.data.type==='travel','campaign-quiz-unavailable',403);}
async function websiteSlots(tx,ctx,manifest){if(manifest)return manifest.publishedIds?.length||0;const legacy=await tx.get('published/'+ctx.workspaceId+'_site');return legacy&&(legacy.ownerUid===ctx.profile?.uid||legacy.ownerUid===ctx.ownerUid)?1:0;}
const campaignPath=(ctx,key)=>ctx.path+'/arcadeCampaigns/'+key;
const routes=key=>({hub:'/arcade/'+key+'/',game:'/arcade/'+key+'/coconut-escape/'});
export async function arcadeStudio(db,uid){return db.runTransaction(async tx=>{const ctx=await owner(tx,uid),rows=await tx.list(ctx.path+'/arcadeCampaigns',{limit:26}),slots=await tx.get(ctx.path+'/state/arcadeSlots'),funnels=await tx.get(ctx.path+'/publishing/current');return {items:rows.map(r=>({...r.data,id:r.id,urls:routes(r.id)})),limit:ctx.entitlements.funnels,used:(await websiteSlots(tx,ctx,funnels))+(slots?.ids?.length||0)};});}
export async function arcadeCampaignAction(db,uid,input){
 check(input&&['create','save','publish','unpublish'].includes(input.operation));
 check(Object.keys(input).every(k=>['operation','id','revision','data','requestId'].includes(k)));check(id(input.requestId));
 if(input.operation!=='create')check(slug(input.id)&&Number.isSafeInteger(input.revision));
 const key=randomBytes(16).toString('hex'),fp=hash(JSON.stringify(input));
 return db.runTransaction(async tx=>{
  const ctx=await owner(tx,uid),receiptPath=ctx.path+'/arcadeOperations/'+input.requestId,receipt=await tx.get(receiptPath);
  if(receipt){check(receipt.fingerprint===fp,'arcade-operation-conflict',409);return receipt.result;}
  const cid=input.operation==='create'?key:input.id,p=campaignPath(ctx,cid),current=await tx.get(p),rows=input.operation==='create'?await tx.list(ctx.path+'/arcadeCampaigns',{limit:26}):null;
  const slots=await tx.get(ctx.path+'/state/arcadeSlots')||{ids:[]},funnels=await tx.get(ctx.path+'/publishing/current');
  if(input.operation==='create')check(rows.length<25,'arcade-draft-limit',409);else {check(current?.ownerUid===uid&&current.workspaceId===ctx.workspaceId,'campaign-not-found',404);check(current.revision===input.revision,'save-conflict',409);}
  const websiteCount=await websiteSlots(tx,ctx,funnels);
  const data=['create','save'].includes(input.operation)?validateCampaign(input.data):current.data;
  if(input.operation!=='unpublish')await quiz(tx,ctx,data);
  const published=input.operation==='publish';
  // A campaign (hub + its game) consumes one existing funnel slot. New drafts never evict existing websites.
  if(published&&!slots.ids.includes(cid))check(slots.ids.length+websiteCount<ctx.entitlements.funnels,'funnel-publishing-limit',409);
  const next={ownerUid:uid,workspaceId:ctx.workspaceId,data,revision:(current?.revision||0)+1,status:input.operation==='unpublish'?'draft':current?.status||'draft',createdAt:current?.createdAt||stamp(Date.now()),updatedAt:stamp(Date.now())};
  if(input.operation==='publish')next.status='published';
  let ids=slots.ids;if(input.operation==='publish'&&!ids.includes(cid))ids=[...ids,cid];if(input.operation==='unpublish')ids=ids.filter(v=>v!==cid);
  tx.set(p,next);tx.set(ctx.path+'/state/arcadeSlots',{ids});
  if(input.operation==='publish')tx.set('arcadePublic/'+cid,{workspaceId:ctx.workspaceId,ownerUid:uid,campaignId:cid});
  if(published)tx.set(p+'/publication/current',{data,revision:next.revision});
  const result={id:cid,revision:next.revision,status:next.status,urls:routes(cid)};
  tx.set(receiptPath,{fingerprint:fp,result,at:stamp(Date.now())},true);return result;
 });
}
async function context(tx,key){
 check(slug(key),'campaign-unavailable',404);const binding=await tx.get('arcadePublic/'+key);check(binding&&binding.campaignId===key,'campaign-unavailable',404);
 let entitlements;try{entitlements=await effectiveEntitlements(tx,binding.ownerUid,binding.workspaceId);}catch(e){if(e.status>=500)throw e;throw new HttpError(404,'campaign-unavailable');}
 const ctx={...binding,path:'workspaces/'+binding.workspaceId,entitlements};
 const [profile,admin,campaign,publication,slots,funnels]=await Promise.all([tx.get('users/'+binding.ownerUid),tx.get('platformAdmins/'+binding.ownerUid),tx.get(campaignPath(ctx,key)),tx.get(campaignPath(ctx,key)+'/publication/current'),tx.get(ctx.path+'/state/arcadeSlots'),tx.get(ctx.path+'/publishing/current')]);
 const websiteCount=await websiteSlots(tx,ctx,funnels);
 check(profile?.personalWorkspaceId===binding.workspaceId&&entitlements.active&&(entitlements.arcadePlus||admin?.active&&admin.role==='super-admin')&&campaign?.ownerUid===binding.ownerUid&&campaign.workspaceId===binding.workspaceId&&campaign.status==='published'&&publication&&slots?.ids?.slice(0,Math.max(0,entitlements.funnels-websiteCount)).includes(key),'campaign-unavailable',404);
 return {...ctx,campaign,data:publication.data,revision:publication.revision};
}
export async function arcadePublic(db,key,period='week',now=Date.now()){
 check(['week','all'].includes(period));return db.runTransaction(async tx=>{const ctx=await context(tx,key),board=ctx.data.leaderboard?await tx.get(campaignPath(ctx,key)+'/boards/'+(period==='week'?week(now):'all')):null;
 return {gameId:'coconut-escape',data:ctx.data,revision:ctx.revision,urls:routes(key),leaderboard:publicBoard(board?.entries),leaderboards:{score:publicBoard(board?.entries),level:publicBoard(board?.levels||rankBoard(board?.entries||[],'level')),life:publicBoard(board?.lives)},verification:'original-engine-replay',privacy:'Your inquiry goes to this campaign’s host. Marketing updates are optional. Nicknames and verified scores are public; contact details are private.'};});
}
export function arcadeManifest(key,hub=false){check(slug(key),'campaign-unavailable',404);const url=routes(key)[hub?'hub':'game'];return {id:url,start_url:url,scope:hub?routes(key).hub:routes(key).game,name:hub?'TPX Arcade':'Coconut Escape',short_name:hub?'TPX Arcade':'Coconut Escape',display:'standalone',...(hub?{}:{orientation:'any'}),background_color:'#081725',theme_color:'#081725',icons:[{src:'/signature/icons/icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/signature/icons/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/signature/icons/icon-maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]};}
export function verifyReplay(input,run,now){
 check(Number.isInteger(input.ticks)&&input.ticks>0&&input.ticks<=108000,'invalid-replay');check(Array.isArray(input.inputs)&&input.inputs.length<=6000,'invalid-replay');
 check(now-run.startedAt+5000>=input.ticks/HZ*1000&&now-run.startedAt<86400000,'invalid-run-duration');
 const game=new Game({scoringVersion:run.scoringVersion??1});game.start();let index=0,last=-1;
 for(const row of input.inputs){check(row&&Object.keys(row).length===2&&Number.isInteger(row.tick)&&row.tick>=last&&row.tick>=0&&row.tick<input.ticks&&['up','down','left','right',...PERKS].includes(row.direction),'invalid-replay');last=row.tick;}
 for(let t=0;t<input.ticks;t++){while(index<input.inputs.length&&input.inputs[index].tick===t){const action=input.inputs[index++].direction;if(PERKS.includes(action))check(game.usePower(action),'invalid-power-replay');else game.input(action);}check(game.phase!=='over','invalid-replay');game.step();}
 check(game.phase==='over'&&input.score===game.score&&input.level===game.level,'score-verification-failed');return {score:game.score,level:game.level,longestLifeTicks:game.longestLifeTicks};
}
function nickname(v){check(typeof v==='string'&&/^[\p{L}\p{N} _-]{2,24}$/u.test(v)&&!/(admin|moderator|fuck|shit|nigger|nazi)/i.test(v),'nickname-not-allowed');return v.trim();}
// Keep three independent top-100 lists; prior score entries remain intact.
const rankBoard=(entries,metric)=>entries.filter(e=>metric!=='life'||Number.isSafeInteger(e.longestLifeTicks)).sort((a,b)=>
 (metric==='level'?b.level-a.level:metric==='life'?b.longestLifeTicks-a.longestLifeTicks:0)||
 b.score-a.score||b.level-a.level||a.at.localeCompare(b.at)||a.runId.localeCompare(b.runId)).slice(0,100);
const boardEntry=(entries,entry,metric)=>rankBoard([...entries.filter(v=>v.runId!==entry.runId),entry],metric);
const boardUpdate=(board,entry)=>({entries:boardEntry(board?.entries||[],entry,'score'),
 levels:boardEntry(board?.levels||board?.entries||[],entry,'level'),
 lives:boardEntry(board?.lives||[],entry,'life')});
const allBoardEntries=board=>[...(board?.entries||[]),...(board?.levels||[]),...(board?.lives||[])];
const publicBoard=(entries=[])=>entries.slice(0,20).map(({nickname,score,level,at,longestLifeTicks},i)=>({rank:i+1,nickname,score,level,at,...(Number.isSafeInteger(longestLifeTicks)?{longestLifeTicks}:{})}));
export async function arcadeWrite(db,input,{network=null,now=Date.now()}={}){
 check(input&&['start','finish','nickname','offer','share','lead'].includes(input.operation)&&slug(input.campaign)&&id(input.requestId));
 const allowed={start:['visitorId','traveler','scoringVersion'],finish:['runId','token','ticks','inputs','score','level'],nickname:['runId','token','nickname'],offer:[],share:[],lead:['name','email','interest','contactConsent','marketingConsent','revision']};
 check(Object.keys(input).every(k=>['operation','campaign','requestId',...allowed[input.operation]].includes(k)));
 const fp=hash(JSON.stringify(input)),rid=randomUUID(),token=randomBytes(32).toString('hex');
 // A committed shared attempt budget also counts invalid replays; failed verification cannot roll it back.
 if(input.operation==='finish')await db.runTransaction(async tx=>{const ctx=await context(tx,input.campaign);const reserve=await publicWriteBudget(tx,ctx.path,'arcade-score-'+input.campaign,'view',{network,now});reserve();});
 return db.runTransaction(async tx=>{
  const ctx=await context(tx,input.campaign),base=campaignPath(ctx,input.campaign),receiptPath=base+'/events/'+input.requestId,receipt=await tx.get(receiptPath);
  if(receipt){check(receipt.fingerprint===fp,'arcade-event-conflict',409);return receipt.result;}
  const reserve=await publicWriteBudget(tx,ctx.path,'arcade-'+input.campaign,input.operation==='lead'?'submit':'view',{network,now});
  const stats=await tx.get(base+'/stats/current')||{uniquePlayers:0,starts:0,completions:0,offers:0,shares:0,leads:0,consentedLeads:0};let result={ok:true},writes=[];
  if(input.operation==='start'){
   check(id(input.visitorId)&&['kai','maya'].includes(input.traveler));
   check(input.scoringVersion===undefined||[2,3,SCORING_VERSION].includes(input.scoringVersion),'invalid-scoring-version');
   const vp=base+'/players/'+hash(input.visitorId),visitor=await tx.get(vp);if(!visitor)stats.uniquePlayers++;
   stats.starts++;writes.push([vp,{firstSeen:visitor?.firstSeen||stamp(now),lastSeen:stamp(now),expiresAt:stamp(now+90*86400000)}]);
   writes.push([base+'/runs/'+rid,{tokenHash:hash(token),startedAt:now,status:'playing',traveler:input.traveler,scoringVersion:input.scoringVersion??1,expiresAt:stamp(now+7*86400000)}]);result={runId:rid,token,startedAt:now};
  }
  if(['finish','nickname'].includes(input.operation)){
   check(id(input.runId)&&typeof input.token==='string'&&/^[a-f0-9]{64}$/.test(input.token));
   const rp=base+'/runs/'+input.runId,run=await tx.get(rp);check(run&&timingSafeEqual(Buffer.from(run.tokenHash),Buffer.from(hash(input.token))),'run-unavailable',404);
   if(input.operation==='finish'){
    const trace=hash(JSON.stringify({ticks:input.ticks,inputs:input.inputs,score:input.score,level:input.level}));
    if(run.status==='verified'){check(run.trace===trace,'run-already-finished',409);return {verified:true,score:run.score,level:run.level,...(Number.isSafeInteger(run.longestLifeTicks)?{longestLifeTicks:run.longestLifeTicks}:{})};}
    const score=verifyReplay(input,run,now);stats.completions++;writes.push([rp,{...run,...score,trace,status:'verified',finishedAt:stamp(now)}]);result={verified:true,...score};
   }else{
    check(ctx.data.leaderboard,'leaderboard-disabled',409);check(run.status==='verified'&&!run.nickname,'score-not-eligible',409);const name=nickname(input.nickname),entry={runId:input.runId,nickname:name,score:run.score,level:run.level,at:run.finishedAt,...(Number.isSafeInteger(run.longestLifeTicks)?{longestLifeTicks:run.longestLifeTicks}:{})};
    const wp=base+'/boards/'+week(Date.parse(run.finishedAt)),ap=base+'/boards/all',wb=await tx.get(wp),ab=await tx.get(ap);
    writes.push([wp,boardUpdate(wb,entry)],[ap,boardUpdate(ab,entry)],[rp,{...run,nickname:name}]);
   }
  }
  if(input.operation==='offer')stats.offers++;if(input.operation==='share'){check(ctx.data.sharing,'sharing-disabled',409);stats.shares++;}
  let enqueue=()=>{};
  if(input.operation==='lead'){
   check(input.revision===ctx.revision,'campaign-publication-changed',409);check(input.contactConsent===true&&typeof input.marketingConsent==='boolean','contact-consent-required');
   check(typeof input.name==='string'&&input.name.trim()&&input.name.length<=100&&!/[<>\x00-\x1f]/.test(input.name)&&typeof input.email==='string'&&input.email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())&&typeof input.interest==='string'&&['Caribbean resort','Cruise','Family vacation','Not sure yet'].includes(input.interest),'invalid-contact');
   const lid='arcade-'+hash(input.campaign+'/'+input.email.trim().toLowerCase()),lp=ctx.path+'/members/'+ctx.ownerUid+'/leads/'+lid,existing=await tx.get(lp);
   // Repeat inquiries are acknowledged without changing an existing subscriber lead or consent history.
   if(!existing){const lead={ownerUid:ctx.ownerUid,name:input.name.trim(),email:input.email.trim(),phone:'',type:'Traveler',quiz:'Coconut Escape',quizId:'arcade-'+input.campaign,result:input.interest,status:'New',notes:'',follow:'',revision:0,createdAt:stamp(now),date:stamp(now).slice(0,10),source:'Coconut Escape',consent:['Email'],contactConsent:true,marketingConsent:input.marketingConsent,consentAt:stamp(now),noticeVersion:'tpx-arcade-contact-v1',campaignId:input.campaign,publicationRevision:ctx.revision,responses:[{question:'Travel interests',answer:input.interest}]};enqueue=await prepareKitLead(tx,ctx,lead,lid);writes.push([lp,lead]);stats.leads++;if(input.marketingConsent)stats.consentedLeads++;}
   result={ok:true};
  }
  reserve();for(const [p,v]of writes)tx.set(p,v);enqueue();tx.set(base+'/stats/current',stats);tx.set(receiptPath,{fingerprint:fp,result,expiresAt:stamp(now+7*86400000)},true);return result;
 });
}
export async function arcadeMetrics(db,uid,key){check(slug(key));return db.runTransaction(async tx=>{const ctx=await owner(tx,uid),row=await tx.get(campaignPath(ctx,key));check(row?.ownerUid===uid&&row.workspaceId===ctx.workspaceId,'campaign-not-found',404);const base=campaignPath(ctx,key),stats=await tx.get(base+'/stats/current')||{uniquePlayers:0,starts:0,completions:0,offers:0,shares:0,leads:0,consentedLeads:0},all=await tx.get(base+'/boards/all'),weekly=await tx.get(base+'/boards/'+week(Date.now()));return {...stats,moderation:[...new Map([...allBoardEntries(all),...allBoardEntries(weekly)].map(e=>[e.runId,e])).values()]};});}

export async function arcadeModerate(db,uid,input){check(slug(input.id)&&id(input.runId)&&id(input.requestId)&&Object.keys(input).every(k=>['operation','id','runId','requestId'].includes(k)));return db.runTransaction(async tx=>{const ctx=await owner(tx,uid),base=campaignPath(ctx,input.id),campaign=await tx.get(base),run=await tx.get(base+'/runs/'+input.runId);check(campaign?.ownerUid===uid&&campaign.workspaceId===ctx.workspaceId&&run?.nickname,'score-not-found',404);const wp=base+'/boards/'+week(Date.parse(run.finishedAt)),ap=base+'/boards/all',wb=await tx.get(wp),ab=await tx.get(ap),auditPath=ctx.path+'/arcadeModeration/'+input.requestId,old=await tx.get(auditPath);if(old){check(old.runId===input.runId&&old.campaignId===input.id,'arcade-operation-conflict',409);return {ok:true};}for(const[p,b]of [[wp,wb],[ap,ab]])if(b)tx.set(p,{entries:(b.entries||[]).filter(v=>v.runId!==input.runId),levels:rankBoard((b.levels||b.entries||[]).filter(v=>v.runId!==input.runId),'level'),lives:(b.lives||[]).filter(v=>v.runId!==input.runId)});tx.set(base+'/runs/'+input.runId,{...run,moderatedAt:stamp(Date.now())});tx.set(auditPath,{actorUid:uid,campaignId:input.id,runId:input.runId,action:'remove-public-nickname',at:stamp(Date.now())},true);return {ok:true};});}

