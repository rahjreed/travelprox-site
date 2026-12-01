import {createHash} from 'node:crypto';

export const digest=value=>createHash('sha256').update(value).digest('hex');
export const points={brief:25,quiz:25,website:25,quizPublished:25,sitePublished:25,script:25,record:50,links:25,lead:25};
export const dailyLimits={script:3,record:1,lead:3};
export async function rewardState(tx,path){return await tx.get(path+'/state/accomplishments')||{version:2,achievements:{},xp:0,days:{}};}
export function award(data,kind,now,{repeat=false}={}){
  const day=now.slice(0,10),counts=data.days[day]||{};
  if(!repeat&&data.achievements[kind])return false;
  if(dailyLimits[kind]&&(counts[kind]||0)>=dailyLimits[kind])return false;
  const first=!data.achievements[kind],xp=first?points[kind]:({script:5,record:10,lead:5})[kind];
  if(!xp)return false;
 data.achievements[kind] ||= {at:now,xp};data.xp+=xp;data.latestAward={kind,at:now};counts[kind]=(counts[kind]||0)+1;data.days[day]=counts;
  for(const old of Object.keys(data.days).sort().slice(0,-14))delete data.days[old];
  return true;
}
