import {memberContext,validateQuizzes} from './member.js';
import {rewardState,award} from './rewards.js';
import {checks} from './activity.js';
import {HttpError} from './http.js';
export const journeySteps=['brief','quiz','website','publish','script','record','links'];
export async function journey(db,uid,input={}) {
  if(Object.keys(input).some(k=>!['action','operation'].includes(k))||(input.operation!==undefined&&input.operation!=='celebrate'))throw new HttpError(400,'invalid-action');
  return db.runTransaction(async tx=>{
    const {path,workspaceId,entitlements}=await memberContext(tx,uid);
    const [old,quizzes,website,links,ledger]=await Promise.all([tx.get(path+'/state/journey'),tx.get(path+'/state/quizzes'),tx.get(path+'/state/website'),tx.get(path+'/state/links'),rewardState(tx,path)]);
    const before=JSON.stringify(ledger),now=new Date().toISOString(),business=entitlements.funnels>0;
    const eligible=journeySteps.filter(id=>business||!['quiz','website','publish','links'].includes(id));
    const quizIds=(quizzes?.data||[]).map(q=>q.id);
    const publications=await Promise.all(['site',...quizIds].map(id=>tx.get('published/'+workspaceId+'_'+id)));
    const siteLive=publications[0],quizLive=publications.slice(1).some(Boolean),connected=quizIds.includes(website?.data?.quiz);
    // Only the old server-observed milestones carry forward. Self-reported claims remain archived.
    if(!ledger.migrated){
      ledger.legacy=old||{};ledger.migrated=true;
      for(const [previous,key]of [['quiz','quiz'],['website','website'],['publish','quizPublished'],['links','links']])if(old?.completed?.[previous]&&!ledger.achievements[key]){const xp=old.rewards?.[previous]||0;ledger.achievements[key]={at:old.completed[previous],xp};ledger.xp+=xp;}
      if(old?.completed?.publish)ledger.achievements.sitePublished ||= {at:old.completed.publish,xp:0};
    }
    if(business){
      try{if(quizIds.length){validateQuizzes(quizzes.data,entitlements.funnels);award(ledger,'quiz',now);}}catch{}
      if(website?.data?.brandName?.trim())award(ledger,'website',now);
      if(quizLive)award(ledger,'quizPublished',now);
      if(siteLive)award(ledger,'sitePublished',now);
      if((links?.data||[]).some(link=>link.type==='site'?!!siteLive:publications[quizIds.indexOf(link.quizId)+1]&&quizIds.includes(link.quizId)))award(ledger,'links',now);
    }
    const completed=Object.fromEntries(Object.entries(ledger.achievements).map(([id,data])=>[id,data.at]));
    // The website mission includes connecting a saved quiz; XP remains governed by the existing award rules.
    if(!connected||!website?.data?.brandName?.trim())delete completed.website;
    if(ledger.achievements.quizPublished&&ledger.achievements.sitePublished&&connected&&publications[quizIds.indexOf(website.data.quiz)+1]&&siteLive?.data?.quiz===website.data.quiz)completed.publish=ledger.achievements.sitePublished.at;
    const today=ledger.days[now.slice(0,10)]||{};
    let celebration=null;
    if(input.operation==='celebrate'){
      const previous=ledger.presentation;
      const observed={xp:ledger.xp,achievements:Object.keys(ledger.achievements),missions:eligible.filter(id=>completed[id])};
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
    return {completed,eligible,next:eligible.find(id=>!completed[id])||null,xp:ledger.xp,celebration,publication:{connected,quizLive:connected&&!!publications[quizIds.indexOf(website.data.quiz)+1],siteLive:!!siteLive&&connected&&siteLive.data?.quiz===website.data.quiz},lessons:ledger.lessons||{travel:[],business:[]},today,checks:Object.fromEntries(Object.entries(checks).map(([id,{question,options}])=>[id,{question,options}]))};
  });
}
