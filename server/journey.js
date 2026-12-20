import {memberContext,validateQuizzes} from './member.js';
import {rewardState,award} from './rewards.js';
import {checks} from './activity.js';
import {HttpError} from './http.js';
export const destinationChecks={
 quiz:{tip:'A useful quiz helps visitors identify their interests and invites them to share contact information voluntarily.',question:'What is the primary purpose of a marketing quiz?',options:['Guarantee a sale','Identify prospects’ interests and invite relevant follow-up','Replace every customer conversation','Collect contact information without consent'],answer:1},
 website:{tip:'Give visitors a clear reason to explore your brand, with a relevant quiz and a clear invitation to take it.',question:'What should your marketing website make easy for visitors?',options:['Find unrelated offers','Navigate as many pages as possible','Understand your offer and find the relevant quiz','Read a lengthy sales pitch before seeing any options'],answer:2},
 publish:{tip:'Publishing makes your saved work accessible. Test the public website and connected quiz as a visitor before sharing.',question:'What should you do before promoting your published funnel?',options:['Open the public link and test the connected quiz','Assume saving a draft makes it public','Share only the dashboard editing link','Delete your quiz after publishing'],answer:0},
 script:{tip:'A focused prompt should request truthful, useful travel content with a natural invitation to take your quiz. Review AI output before using it.',question:'Which prompt is most useful for your marketing?',options:['Write anything that goes viral','Promise everyone a guaranteed discount','Copy another creator’s claims','Explain a specific travel topic and invite viewers to a relevant quiz'],answer:3},
 record:{tip:'Use your teleprompter to deliver a reviewed script naturally. Check sound, framing and clarity before saving your video.',question:'What should you do before sharing a recorded marketing video?',options:['Skip reviewing the recording','Review the recording for clear sound, accurate claims and a useful invitation','Add unverified promises to increase views','Remove the invitation to your quiz'],answer:1},
 links:{tip:'Smart Marketing Links attribute visits to a campaign or platform and should lead to a published destination.',question:'Why create a separate Smart Marketing Link for a campaign?',options:['To guarantee followers','To change your membership level','To measure where visitors come from','To collect personal information without consent'],answer:2}
};
export const journeySteps=['brief','quiz','website','publish','script','record','links'];
export async function journey(db,uid,input={}) {
  if(Object.keys(input).some(k=>!['action','operation','lesson','answer'].includes(k))||(input.operation!==undefined&&!['celebrate','check','confirm-recording'].includes(input.operation))||(input.operation!=='check'&&(input.lesson!==undefined||input.answer!==undefined)))throw new HttpError(400,'invalid-action');
  return db.runTransaction(async tx=>{
    const {path,workspaceId,entitlements}=await memberContext(tx,uid);
    const [old,quizzes,savedWebsite,links,ledger,funnelManifest]=await Promise.all([
      tx.get(path+'/state/journey'),tx.get(path+'/state/quizzes'),tx.get(path+'/state/website'),
      tx.get(path+'/state/links'),rewardState(tx,path),tx.get(path+'/publishing/current')
    ]);
    const quizIds=(quizzes?.data||[]).map(q=>q.id);
    const [publications,{evidence:funnelEvidence,published:funnelPublished}]=await Promise.all([
      Promise.all(['site',...quizIds].map(id=>tx.get('published/'+workspaceId+'_'+id))),
      readFunnelEvidence(tx,path,uid,workspaceId,funnelManifest,entitlements.funnels)
    ]);
    const website=funnelEvidence?{data:funnelEvidence.draft.website}:savedWebsite;
    const before=JSON.stringify(ledger),now=new Date().toISOString(),business=entitlements.funnels>0;
    const eligible=journeySteps.filter(id=>business||!['quiz','website','publish','links'].includes(id));
    const siteLive=funnelManifest?(funnelPublished?{data:website.data}:null):publications[0],quizLive=funnelPublished||publications.slice(1).some(Boolean),connected=!!funnelEvidence||quizIds.includes(website?.data?.quiz);
    // Only the old server-observed milestones carry forward. Self-reported claims remain archived.
    if(!ledger.migrated){
      ledger.legacy=old||{};ledger.migrated=true;
      for(const [previous,key]of [['quiz','quiz'],['website','website'],['publish','quizPublished'],['links','links']])if(old?.completed?.[previous]&&!ledger.achievements[key]){const xp=old.rewards?.[previous]||0;ledger.achievements[key]={at:old.completed[previous],xp};ledger.xp+=xp;}
      if(old?.completed?.publish)ledger.achievements.sitePublished ||= {at:old.completed.publish,xp:0};
    }
    if(business){
      try{if(quizIds.length){validateQuizzes(quizzes.data,entitlements.funnels);award(ledger,'quiz',now);}}catch{}
      if(funnelEvidence){validateQuizzes([funnelEvidence.draft.quiz],1);award(ledger,'quiz',now);}
      if(website?.data?.brandName?.trim())award(ledger,'website',now);
      if(quizLive)award(ledger,'quizPublished',now);
      if(siteLive)award(ledger,'sitePublished',now);
      if((links?.data||[]).some(link=>link.type==='site'?!!siteLive:publications[quizIds.indexOf(link.quizId)+1]&&quizIds.includes(link.quizId)))award(ledger,'links',now);
    }
    const completed=Object.fromEntries(Object.entries(ledger.achievements).map(([id,data])=>[id,data.at]));
    // The website mission includes connecting a saved quiz; XP remains governed by the existing award rules.
    if(!connected||!website?.data?.brandName?.trim())delete completed.website;
    if(ledger.achievements.quizPublished&&ledger.achievements.sitePublished&&connected&&(funnelPublished||publications[quizIds.indexOf(website.data.quiz)+1]&&siteLive?.data?.quiz===website.data.quiz))completed.publish=ledger.achievements.sitePublished.at;
    // Existing confirmed milestones are grandfathered on migration. Future itinerary
    // destinations require both the server-scored knowledge check and real activity.
    if(!ledger.destinationChecks){ledger.destinationChecks={};for(const id of eligible)if(destinationChecks[id]&&completed[id])ledger.destinationChecks[id]=completed[id];}
    if(input.operation==='check'){
      const id=input.lesson,check=Object.hasOwn(destinationChecks,id)?destinationChecks[id]:null;
      if(!check||!eligible.includes(id)||!Number.isInteger(input.answer)||input.answer<0||input.answer>=check.options.length)throw new HttpError(400,'invalid-knowledge-check');
      if(input.answer!==check.answer)throw new HttpError(400,'try-another-answer');
      ledger.destinationChecks[id] ||= now;
    }
    // Recording is the sole manual itinerary exception. Keep its confirmation separate
    // from verified achievements, recording receipts, and XP.
    if(input.operation==='confirm-recording'){
      if(!eligible.includes('record')||!ledger.destinationChecks.record)throw new HttpError(409,'recording-knowledge-check-required');
      ledger.recordingConfirmedAt ||= now;
    }
    if(ledger.recordingConfirmedAt&&!completed.record)completed.record=ledger.recordingConfirmedAt;
    for(const id of eligible)if(destinationChecks[id]&&!ledger.destinationChecks[id])delete completed[id];
    const today=ledger.days[now.slice(0,10)]||{};
    let celebration=null;
    if(input.operation==='celebrate'){
      const previous=ledger.presentation;
      const observed={xp:ledger.xp,achievements:Object.keys(ledger.achievements),missions:eligible.filter(id=>completed[id]&&(id!=='record'||ledger.achievements.record))};
      // Establish a baseline on first use. Historic awards are never replayed.
      if(previous){
        const achievements=observed.achievements.filter(id=>!previous.achievements.includes(id));
        const missions=observed.missions.filter(id=>!previous.missions.includes(id));
        const earnedXP=Math.max(0,ledger.xp-previous.xp);
        if(earnedXP||achievements.length||missions.length)celebration={fromXP:previous.xp,toXP:ledger.xp,earnedXP,achievements,missions,kind:ledger.latestAward?.kind||null};
      }
      // Atomic delivery receipt: concurrent tabs and reloads cannot claim the same award twice.
      ledger.presentation={xp:Math.max(previous?.xp||0,observed.xp),achievements:[...new Set([...(previous?.achievements||[]),...observed.achievements])],missions:[...new Set([...(previous?.missions||[]),...observed.missions])]};
    }
    if(JSON.stringify(ledger)!==before)tx.set(path+'/state/accomplishments',ledger);
    return {achievements:Object.keys(ledger.achievements),completed,eligible,next:eligible.find(id=>!completed[id])||null,xp:ledger.xp,celebration,recordingConfirmed:!!ledger.recordingConfirmedAt,recordingVerified:!!ledger.achievements.record,destinationPassed:Object.keys(ledger.destinationChecks),destinationChecks:Object.fromEntries(Object.entries(destinationChecks).map(([id,{tip,question,options}])=>[id,{tip,question,options}])),publication:{connected,quizLive:connected&&!!publications[quizIds.indexOf(website.data.quiz)+1],siteLive:!!siteLive&&connected&&siteLive.data?.quiz===website.data.quiz},lessons:ledger.lessons||{travel:[],business:[]},today,checks:Object.fromEntries(Object.entries(checks).map(([id,{question,options}])=>[id,{question,options}]))};
  },{batchReads:true});
}

async function readFunnelEvidence(tx,path,uid,workspaceId,manifest,limit){
  if(!manifest)return {evidence:null,published:false};
  const folder=path+'/funnels';
  const rows=await tx.list(folder,{limit:25});
  const drafts=await Promise.all(rows
    .filter(row=>row.data.ownerUid===uid&&row.data.workspaceId===workspaceId)
    .map(async row=>({id:row.id,draft:await tx.get(folder+'/'+row.id+'/content/draft')})));
  const ready=drafts.filter(row=>row.draft?.website&&row.draft?.quiz);
  const publishedIds=manifest.publishedIds.slice(0,limit);
  const evidence=ready.find(row=>publishedIds.includes(row.id))||ready[0];
  if(!evidence||!publishedIds.includes(evidence.id))return {evidence,published:false};
  const publication=await tx.get(folder+'/'+evidence.id+'/publications/current');
  return {evidence,published:!!publication?.website&&!!publication?.quiz};
}
