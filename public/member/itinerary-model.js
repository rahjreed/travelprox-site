export const missions={
  brief:{title:'Marketing Brief',objective:'Pass the five knowledge checks in either Marketing Brief track.',route:'studio/marketing-checkpoint/',message:'Your marketing flight plan is ready. You know how to attract, educate and recommend.'},
  quiz:{title:'Quiz Builder',objective:'Create and save your first quiz. Existing saved quizzes count automatically.',route:'business/funnels/',message:'Curiosity has a destination. Your first quiz is saved and ready to connect.'},
  website:{title:'Website Builder',objective:'Save your branded website with a saved quiz selected.',route:'business/website/',message:'Your brand has a home. Your website and quiz are connected.'},
  publish:{title:'Publishing',objective:'Publish the connected quiz, then publish your website with that quiz selected.',route:'business/website/',message:'Cleared for launch! Your website and connected quiz are live.'},
  script:{title:'Prompt Studio',objective:'Generate a marketing prompt with a specific topic, then review and personalize it.',route:'studio/prompts/',message:'Your next story has a direction. A specific marketing prompt is ready to make your own.'},
  record:{title:'Mr. Prompterson',objective:'Record and successfully save a verified video of at least 30 seconds.',route:'studio/prompterson/',message:'Camera confidence unlocked. Your qualifying recording is verified and saved.'},
  links:{title:'Smart Marketing Links',objective:'Save a campaign link pointing to your own published website or quiz.',route:'business/links/',message:'Ready to share! Your trackable marketing link leads to a live destination.'}
};
export const ranks=[['Rookie Explorer',0],['Content Creator',500],['Frequent Flyer',1500],['Business Class',3000],['Travel Marketing Captain',5000]];
export function passport(xp){
  const index=ranks.findLastIndex(([,floor])=>xp>=floor),[name,floor]=ranks[Math.max(0,index)],next=ranks[index+1];
  return {name,floor,next:next?.[0]||null,ceiling:next?.[1]||floor,percent:next?Math.min(100,Math.max(0,(xp-floor)/(next[1]-floor)*100)):100};
}
export function destination(journey,id=journey.next){
  if(!id||!journey.eligible.includes(id))return '/dashboard/';
  if(id==='record')return '/prompterson/?itinerary=1';
  if(id==='publish'&&journey.publication?.connected&&!journey.publication.quizLive)return '/dashboard/business/funnels/';
  return '/dashboard/'+missions[id].route;
}
export function currentTool(path){return Object.keys(missions).find(id=>id!=='publish'&&path.includes('/'+missions[id].route))||(path==='/prompterson/'?'record':null);}
export function achievementCopy(award){
  const id=award.missions.at(-1)||award.achievements.at(-1)||award.kind;
  if(missions[id])return {title:missions[id].title,message:missions[id].message};
  return ({quizPublished:{title:'Quiz airborne',message:'Your quiz is live. Publish your connected website to complete Publishing.'},sitePublished:{title:'Website airborne',message:'Your website is live. Keep its connected quiz published to complete your launch.'},lead:{title:'A new connection',message:'A qualifying prospect has reached your private lead dashboard.'}})[id]||{title:'Flight progress earned',message:'Your confirmed marketing activity is moving your Passport forward.'};
}
