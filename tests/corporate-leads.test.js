import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {AuditStore} from './integration-fixture.js';
import {captureCorporateLead,corporateLeadDirectory,updateCorporateLead} from '../server/corporate-leads.js';
import {flightQuestions,recommendFlight} from '../src/config/flightQuiz.js';

const budget=()=>({network:'192.0.2.1',now:Date.now()});
const fixture=()=>{const db=new AuditStore();db.docs.set('platformAdmins/owner',{active:true,role:'super-admin'});return db;};
const input=(overrides={})=>({eventId:randomUUID(),name:'Synthetic Prospect',email:'prospect@example.invalid',answers:flightQuestions.map(()=>0),contactConsent:true,...overrides});
test('corporate quiz uses server scoring, private storage and idempotent receipt',async()=>{
 const db=fixture(),lead=input();
 assert.deepEqual(await captureCorporateLead(db,lead,budget()),{ok:true,duplicate:false});
 assert.deepEqual(await captureCorporateLead(db,lead,budget()),{ok:true,duplicate:true});
 const {leads}=await corporateLeadDirectory(db,'owner');
 assert.equal(leads.length,1);assert.equal(leads[0].plan,recommendFlight(lead.answers).id);
 assert.equal(leads[0].answers.length,flightQuestions.length);assert.equal(leads[0].contactConsent,true);
 assert.equal(Object.hasOwn(leads[0],'fingerprint'),false);
 assert.ok([...db.docs.keys()].every(k=>!k.startsWith('workspaces/')));
 await assert.rejects(captureCorporateLead(db,{...lead,name:'Changed'},budget()),/corporate-lead-conflict/);
});
test('corporate lead management denies other roles and blocks stale revisions',async()=>{
 const db=fixture(),lead=input();await captureCorporateLead(db,lead,budget());
 db.docs.set('platformAdmins/editor',{active:true,role:'blog-editor'});
 await assert.rejects(corporateLeadDirectory(db,'editor'),/super-admin-required/);
 await assert.rejects(updateCorporateLead(db,'editor',{id:lead.eventId,status:'Contacted',notes:'',revision:0}),/super-admin-required/);
 await updateCorporateLead(db,'owner',{id:lead.eventId,status:'Follow-up',notes:'Synthetic note',revision:0});
 assert.equal((await corporateLeadDirectory(db,'owner')).leads[0].status,'Follow-up');
 await assert.rejects(updateCorporateLead(db,'owner',{id:lead.eventId,status:'New',notes:'',revision:0}),/corporate-lead-conflict/);
});
test('no-consent lead cannot be marked for email follow-up; malformed submissions rejected',async()=>{
 const db=fixture(),lead=input({contactConsent:false});await captureCorporateLead(db,lead,budget());
 const [saved]=(await corporateLeadDirectory(db,'owner')).leads;assert.equal(saved.consentAt,null);
 await assert.rejects(updateCorporateLead(db,'owner',{id:lead.eventId,status:'Contacted',notes:'',revision:0}),/corporate-contact-not-authorized/);
 await assert.rejects(captureCorporateLead(db,input({answers:[]}),budget()),/invalid-corporate-lead/);
 await assert.rejects(captureCorporateLead(db,input({email:'invalid'}),budget()),/invalid-corporate-lead/);
});
