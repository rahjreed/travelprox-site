import {createHash} from 'node:crypto';
import {HttpError} from './http.js';
import {requireSuperAdmin,audit,validId} from './admin.js';
import {publicWriteBudget} from './public-rate-limit.js';
import {flightQuestions,recommendFlight} from '../src/config/flightQuiz.js';

const root='platformWorkspaces/corporate-flight-plan',collection=root+'/leads';
const statuses=['New','Contacted','Interested','Follow-up','Converted','Not interested'];
const text=(v,max)=>typeof v==='string'&&v.length<=max;
const digest=v=>createHash('sha256').update(v).digest('hex');

export async function captureCorporateLead(db,input,budget){
 if(!input||!/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.test(input.eventId||'')||!text(input.name,150)||!input.name.trim()||!text(input.email,254)||!/^\S+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())||input.email.trim().split('@').length!==2||typeof input.contactConsent!=='boolean'||!Array.isArray(input.answers)||input.answers.length!==flightQuestions.length||!flightQuestions.every((q,i)=>Number.isInteger(input.answers[i])&&!!q.options[input.answers[i]]))throw new HttpError(400,'invalid-corporate-lead');
 const result=recommendFlight(input.answers),name=input.name.trim(),email=input.email.trim().toLowerCase(),eventId=input.eventId.toLowerCase();
 const fingerprint=digest(JSON.stringify([name,email,input.answers,input.contactConsent]));
 return db.runTransaction(async tx=>{
  const path=collection+'/'+eventId,existing=await tx.get(path);
  if(existing){if(existing.fingerprint!==fingerprint)throw new HttpError(409,'corporate-lead-conflict');return {ok:true,duplicate:true};}
  const reserve=await publicWriteBudget(tx,root,'flight-plan','submit',budget);
  const at=new Date(budget.now).toISOString();
  reserve();
  tx.set(path,{name,email,plan:result.id,planName:result.name,privateJet:!!result.privateJet,answers:flightQuestions.map((q,i)=>({question:q.title,answer:q.options[input.answers[i]].label})),source:'Corporate Flight Plan Quiz',contactConsent:input.contactConsent,consentAt:input.contactConsent?at:null,noticeVersion:'tpx-corporate-flight-v1',status:'New',notes:'',revision:0,createdAt:at,updatedAt:at,fingerprint},true);
  return {ok:true,duplicate:false};
 });
}
export async function corporateLeadDirectory(db,uid,after=''){
 if(after&&!validId(after))throw new HttpError(400,'invalid-cursor');
 return db.runTransaction(async tx=>{
  await requireSuperAdmin(tx,uid);
  const rows=await tx.list(collection,{limit:51,after});
  return {leads:rows.slice(0,50).map(({id,data})=>{const {fingerprint,...safe}=data;return {id,...safe};}),next:rows.length>50?rows[49].id:null};
 });
}
export async function updateCorporateLead(db,uid,input){
 if(!input||!validId(input.id)||!statuses.includes(input.status)||!text(input.notes,2000)||!Number.isSafeInteger(input.revision)||input.revision<0)throw new HttpError(400,'invalid-corporate-lead-update');
 return db.runTransaction(async tx=>{
  await requireSuperAdmin(tx,uid);const path=collection+'/'+input.id,current=await tx.get(path);
  if(!current)throw new HttpError(404,'corporate-lead-not-found');
  if(current.revision!==input.revision)throw new HttpError(409,'corporate-lead-conflict');
  if(!current.contactConsent&&['Contacted','Follow-up'].includes(input.status))throw new HttpError(403,'corporate-contact-not-authorized');
  const updated={...current,status:input.status,notes:input.notes.trim(),revision:current.revision+1,updatedAt:new Date().toISOString()};
  tx.set(path,updated);audit(tx,uid,'corporate-lead-updated',input.id,{status:input.status,revision:updated.revision});
  return {ok:true};
 });
}
