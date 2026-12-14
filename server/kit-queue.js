import {kitConfigured} from './kit-provider.js';

export const emptyKitSettings=()=>({scope:'off',quizIds:[],tagIds:[]});
export const kitLeadEligible=(lead,settings)=>lead?.contactConsent===true&&lead.marketingConsent===true&&typeof lead.consentAt==='string'&&!!lead.noticeVersion&&(settings?.scope==='travel'&&lead.type==='Traveler'||settings?.scope==='selected'&&Array.isArray(settings.quizIds)&&settings.quizIds.includes(lead.quizId));
// Prepare all reads before the lead transaction writes. Queue contains references only, never copied contact data.
export async function prepareKitLead(tx,context,lead,id){
  if(!kitConfigured()||!lead?.marketingConsent)return ()=>{};
  const path=context.path,connection=await tx.get(path+'/integrations/kit');
  if(connection?.status!=='connected'||!connection.connectionId||!connection.accountId||!kitLeadEligible(lead,connection.settings))return ()=>{};
  const queue=await tx.get(path+'/kitQueue/current')||{jobs:{}};
  const full=Object.keys(queue.jobs).length>=200,job={leadId:id,connectionId:connection.connectionId,settingsRevision:connection.settingsRevision,attempts:0,createdAt:Date.now(),status:full?'failed':'pending',error:full?'queue-full':'',nextAt:Date.now()};
  if(!full)queue.jobs[id]=true;else{queue.overflow=(queue.overflow||0)+1;queue.overflowAt=Date.now();}
  return ()=>{tx.set(path+'/kitJobs/'+id,job,true);tx.set(path+'/kitQueue/current',queue);};
}
