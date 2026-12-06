import {randomUUID} from 'node:crypto';
import {memberContext} from './member.js';
import {HttpError} from './http.js';
import {award,rewardState,digest} from './rewards.js';
import {generatePrompt} from './prompt.js';

export const checks={
  a:{question:'Which opening earns attention responsibly?',options:['A truthful, specific question','A guaranteed savings promise','An invented testimonial','A vague pitch with no useful information'],answer:0},
  e:{question:'How should you educate with curiosity?',options:['Hide essential costs','Teach a useful fact and invite exploration','Promise an effortless outcome','Repeat a slogan without explaining anything'],answer:1},
  r:{question:'What is a good recommendation?',options:['Pressure everyone to buy','Promise guaranteed earnings','Offer a relevant, voluntary quiz','Send an unrelated generic sales pitch'],answer:2},
  record:{question:'What should you do before recording a generated script?',options:['Publish it without reading','Verify the facts and make it your own','Add unverified prices','Skip checking whether the advice is relevant'],answer:1},
  list:{question:'What is required before marketing follow-up?',options:['Respect consent and opt-outs','Subscribe every visitor automatically','Ignore the prospect’s interests','Continue sending messages after an opt-out'],answer:0},
  relationship:{question:'How should you use automation in a relationship-first travel business?',options:['Replace every personal conversation with the same automated pitch','Prepare content and organize leads, then personalize follow-up using the prospect’s interests and permission','Send unsolicited promotions to everyone who visits your website','Promise results before learning what the prospect needs'],answer:1}
};
export async function activity(db,uid,input,{now=Date.now()}={}){
  const {operation,kind}=input;
  if(!['begin','finish','generate'].includes(operation)||!['lesson','record','script'].includes(kind)||((operation==='generate')!==(kind==='script')))throw new HttpError(400,'invalid-activity');
  if(kind==='lesson'&&(!Object.hasOwn(checks,input.lesson)||!['travel','business'].includes(input.track)))throw new HttpError(400,'invalid-lesson');
  if(operation==='finish'&&(typeof input.token!=='string'||!/^[a-f0-9-]{36}$/.test(input.token)))throw new HttpError(400,'invalid-session');
  const generated=kind==='script'?generatePrompt(input.fields):null;
  return db.runTransaction(async tx=>{
    const context=await memberContext(tx,uid),{path}=context,at=new Date(now).toISOString();
    const ledger=await rewardState(tx,path);
    if(kind==='script'){
      const key=digest(JSON.stringify(generated.canonical)),receiptPath=path+'/activityReceipts/prompt-'+key,receipt=await tx.get(receiptPath);
      if(!receipt&&generated.qualifies&&award(ledger,'script',at,{repeat:true})){tx.set(receiptPath,{at,kind:'script'});tx.set(path+'/state/accomplishments',ledger);}
      return {prompt:generated.prompt,xp:ledger.xp};
    }
    const sessionPath=path+'/activitySessions/'+(kind==='lesson'?input.track+'-'+input.lesson:'record'),session=await tx.get(sessionPath);
    if(operation==='begin'){
      if(kind==='lesson'&&ledger.lessons?.[input.track]?.includes(input.lesson))return {completed:true,check:{question:checks[input.lesson].question,options:checks[input.lesson].options}};
      if(session&&!session.used&&now-session.startedAt<7200000)return {token:session.token,notBefore:session.startedAt+(kind==='record'?30000:0)};
      const attempts=ledger.attempts?.day===at.slice(0,10)?ledger.attempts:{day:at.slice(0,10),count:0};
      if(attempts.count>=30)throw new HttpError(429,'activity-limit');
      attempts.count++;ledger.attempts=attempts;
      const token=randomUUID();tx.set(sessionPath,{token,startedAt:now,used:false});tx.set(path+'/state/accomplishments',ledger);
      return {token,notBefore:now+(kind==='record'?30000:0)};
    }
    if(!session||session.token!==input.token||now-session.startedAt>7200000)throw new HttpError(409,'activity-session-expired');
    if(session.used)return {completed:true,xp:ledger.xp};
    if(now-session.startedAt<(kind==='record'?30000:0))throw new HttpError(409,'activity-too-early');
    if(kind==='lesson'){
      if(input.answer!==checks[input.lesson].answer)throw new HttpError(400,'try-another-answer');
      ledger.lessons ||= {travel:[],business:[]};if(!ledger.lessons[input.track].includes(input.lesson))ledger.lessons[input.track].push(input.lesson);
      if(Object.values(ledger.lessons).some(items=>Object.keys(checks).every(id=>items.includes(id))))award(ledger,'brief',at);
    }else{
      const v=input.recording;
      if(!v||Object.keys(v).some(k=>!['id','duration','bytes','width','height','verified','needsRepair'].includes(k))||typeof v.id!=='string'||!/^[a-f0-9-]{36}$/.test(v.id)||!Number.isFinite(v.duration)||v.duration<30||v.duration>(now-session.startedAt)/1000+5||!Number.isSafeInteger(v.bytes)||v.bytes<30000||!Number.isSafeInteger(v.width)||!Number.isSafeInteger(v.height)||v.width<100||v.height<100||v.verified!==true||v.needsRepair!==false)throw new HttpError(400,'recording-not-qualified');
      const receiptPath=path+'/activityReceipts/record-'+v.id,receipt=await tx.get(receiptPath);
      if(!receipt&&award(ledger,'record',at,{repeat:true}))tx.set(receiptPath,{at,kind:'record',duration:v.duration});
    }
    tx.set(sessionPath,{...session,used:true});tx.set(path+'/state/accomplishments',ledger);
    return {completed:true,xp:ledger.xp};
  });
}
