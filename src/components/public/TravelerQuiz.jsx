import React, {useEffect, useRef, useState} from 'react';
import {Plane, X, Check, MoveRight} from 'lucide-react';
import {flightQuestions, recommendFlight} from '../../config/flightQuiz.js';

export default function TravelerQuiz({onClose}) {
  const [step,setStep]=useState(0);
  const [answers,setAnswers]=useState([]);
  const [name,setName]=useState('');
  const [email,setEmail]=useState('');
  const [contactConsent,setContactConsent]=useState(false);
  const [saved,setSaved]=useState(false);
  const [saving,setSaving]=useState(false);
  const [saveError,setSaveError]=useState('');
  const eventId=useRef(null);
  const pending=useRef(false);
  const dialog=useRef(null);
  const heading=useRef(null);
  const complete=step===flightQuestions.length;
  const result=complete?recommendFlight(answers):null;

  useEffect(()=>{
    const element=dialog.current;
    const previous=document.activeElement;
    const oldOverflow=document.body.style.overflow;
    element.showModal();
    document.body.style.overflow='hidden';
    return ()=>{
      element.close();
      document.body.style.overflow=oldOverflow;
      if(previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  },[]);
  useEffect(()=>{heading.current?.focus({preventScroll:true});dialog.current?.scrollTo(0,0);},[step,saved]);

  function choose(index){
    setAnswers(prev=>{const next=prev.slice(0,step);next[step]=index;return next;});
    setStep(step+1);
  }
  function reset(){setAnswers([]);setStep(0);setSaved(false);setSaveError('');setName('');setEmail('');setContactConsent(false);eventId.current=null;}
  async function capture(event){
    event.preventDefault();
    if(pending.current)return;
    if(!name.trim()||!email.trim()){setSaveError('Enter your name and email address.');return;}
    pending.current=true;setSaving(true);setSaveError('');
    try{
      if(!eventId.current)eventId.current=crypto.randomUUID();
      const response=await fetch('/api/public?resource=corporate-flight',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId:eventId.current,name:name.trim(),email:email.trim(),answers,contactConsent}),signal:AbortSignal.timeout(20000)});
      if(!response.ok){const data=await response.json().catch(()=>({}));if(data.error==='corporate-lead-conflict')eventId.current=null;throw new Error('capture-failed');}
      const data=await response.json();if(data.ok!==true)throw new Error('capture-failed');
      setSaved(true);
    }catch{setSaveError('We could not confirm that your information was saved. Your answers are still here. Try again, or continue to your recommendation without a confirmed save.');}
    finally{pending.current=false;setSaving(false);}
  }
  function showPackage(event,id){
    const target=document.getElementById(id);
    if(!target)return;
    event.preventDefault();
    onClose();
    requestAnimationFrame(()=>{window.history.replaceState(null,'',window.location.pathname+window.location.search+'#'+id);target.scrollIntoView({behavior:'smooth',block:'start'});});
  }

  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();onClose();}} aria-labelledby="flight-quiz-title" className="fixed inset-0 m-auto w-[calc(100%-1.5rem)] max-w-3xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl bg-white text-slate-950 shadow-2xl backdrop:bg-slate-950/90">
    <div className="flex justify-between items-center gap-4 px-5 sm:px-10 py-5 border-b border-slate-200">
      <div className="flex items-center gap-3"><Plane aria-hidden="true" className="w-7 h-7 text-amber-600 shrink-0"/><div><p className="text-xs font-black uppercase tracking-widest text-amber-700">Travel Pro X</p><p id="flight-quiz-title" className="font-black uppercase text-sm">Find your marketing flight plan</p></div></div>
      <button type="button" aria-label="Close flight plan quiz" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X className="w-6 h-6 text-slate-600"/></button>
    </div>
    <div className="p-5 sm:p-10">
      {!complete?<div key={step}>
        <p className="text-amber-700 text-xs font-black uppercase tracking-widest mb-3">Question {step+1} of {flightQuestions.length}</p>
        <div role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={flightQuestions.length} aria-valuenow={step+1} className="w-full h-2 rounded-full bg-slate-100 mb-6"><div className="h-2 rounded-full bg-amber-400 transition-all" style={{width:((step+1)/flightQuestions.length*100)+'%'}}/></div>
        <h2 ref={heading} tabIndex={-1} className="text-2xl sm:text-3xl font-black tracking-tight mb-6 focus:outline-none">{flightQuestions[step].title}</h2>
        <div className="grid sm:grid-cols-2 gap-3">{flightQuestions[step].options.map((opt,i)=><button key={i} type="button" onClick={()=>choose(i)} className="text-left border-2 border-slate-200 hover:border-amber-400 focus-visible:ring-2 focus-visible:ring-amber-500 bg-slate-50 rounded-2xl p-4 font-bold text-slate-800">{opt.label}</button>)}</div>
        {step>0&&<button type="button" className="mt-5 text-slate-600 font-bold text-sm underline" onClick={()=>setStep(step-1)}>← Previous question</button>}
        <p className="mt-5 text-xs text-slate-500">Let's discover what your travel business needs to reach its next destination. At the end, enter your name and email to view your personalized recommendation.</p>
      </div>:!saved?<div>
        <p className="text-amber-700 text-xs font-black uppercase tracking-widest mb-3">Final step · Your flight plan is ready</p>
        <div role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={flightQuestions.length} aria-valuenow={flightQuestions.length} className="w-full h-2 rounded-full bg-amber-400 mb-6"/>
        <h2 ref={heading} tabIndex={-1} className="text-2xl sm:text-3xl font-black tracking-tight mb-3 focus:outline-none">Your next destination awaits.</h2>
        <p className="text-slate-600 mb-6">You've completed all {flightQuestions.length} questions. Enter your details to view your personalized marketing flight plan.</p>
        <form onSubmit={capture} className="space-y-4">
          <label className="block text-sm font-bold text-slate-800">Full name<input autoComplete="name" required maxLength={150} disabled={saving} value={name} onChange={e=>setName(e.target.value)} className="mt-2 block w-full rounded-xl border-2 border-slate-200 p-3 text-base" placeholder="Your name"/></label>
          <label className="block text-sm font-bold text-slate-800">Email address<input autoComplete="email" type="email" required maxLength={254} disabled={saving} value={email} onChange={e=>setEmail(e.target.value)} className="mt-2 block w-full rounded-xl border-2 border-slate-200 p-3 text-base" placeholder="you@example.com"/></label>
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700"><input type="checkbox" checked={contactConsent} disabled={saving} onChange={e=>setContactConsent(e.target.checked)} className="mt-1 shrink-0"/><span>Yes, Travel Pro X may email me about my recommended membership and answer questions about getting started. Optional.</span></label>
          <p className="text-xs text-slate-600">Travel Pro X stores your contact details, quiz answers and recommendation in its private corporate lead directory. This does not enroll you in a membership or subscribe you to a newsletter. No follow-up email is authorized unless you select the checkbox.</p>
          <button type="submit" disabled={saving} className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 text-slate-950 font-black uppercase text-sm px-4 py-4 disabled:opacity-60">{saving?'Preparing your flight plan…':'Reveal my flight plan'}<MoveRight aria-hidden="true" className="w-5 h-5"/></button>
          {saveError&&<div role="alert" className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-sm text-slate-800"><p>{saveError}</p><button type="button" disabled={saving} className="mt-2 font-bold underline" onClick={()=>setSaved(true)}>Continue to my recommendation</button></div>}
        </form>
        <button type="button" disabled={saving} className="mt-5 text-slate-600 font-bold text-sm underline" onClick={()=>{setStep(step-1);eventId.current=null;setSaveError('');}}>← Previous question</button>
      </div>:<>
        <div className="rounded-3xl bg-slate-950 text-white p-5 sm:p-7">
          <p className="text-amber-400 font-black uppercase text-xs tracking-widest mb-3">Your recommended flight plan</p>
          <h2 ref={heading} tabIndex={-1} className="text-3xl sm:text-4xl font-black uppercase tracking-tight focus:outline-none">{result.name}</h2>
          <p className="text-3xl font-black text-amber-400 my-3">${result.monthlyCents/100}<span className="text-sm text-slate-300">/month</span></p>
          <p className="text-slate-200 leading-relaxed mb-5">{result.description}</p>
          <ul className="space-y-3">{result.benefits.map(item=><li key={item} className="flex items-start gap-2 text-sm"><Check aria-hidden="true" className="w-5 h-5 text-amber-400 shrink-0"/>{item}</li>)}</ul>
          <a href={result.href} className="flex items-center justify-center gap-2 mt-6 rounded-xl bg-amber-400 text-slate-950 font-black uppercase text-sm px-4 py-4">{'Board '+result.name}<MoveRight aria-hidden="true" className="w-5 h-5"/></a>
          {result.trialDays&&<p className="text-xs text-slate-300 mt-3 text-center">Planned {result.trialDays}-day trial · Review enrollment availability on the registration page.</p>}
        </div>
        {result.privateJet&&<aside className="mt-5 rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 sm:p-6"><p className="text-xs font-black uppercase tracking-widest text-amber-800 mb-2">For organization leaders</p><h3 className="text-xl font-black text-slate-950 mb-2">Your next destination: Private Jet</h3><p className="text-sm text-slate-700 leading-relaxed">{result.privateJet.description}</p><p className="mt-3 text-sm font-bold text-slate-950">Separate team membership from ${result.privateJet.monthlyCents/100}/month for {result.privateJet.seats} seats.</p><a href={result.privateJet.href} onClick={event=>showPackage(event,'private-jet')} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-black text-amber-400">Explore Private Jet <MoveRight aria-hidden="true" className="w-4 h-4"/></a></aside>}
        <div className="mt-6 rounded-2xl bg-slate-50 border border-slate-200 p-5"><h3 className="font-black text-lg mb-3">Here's what we learned about your business</h3><dl className="space-y-3">{result.insights.map(item=><div key={item.label}><dt className="text-xs uppercase font-black tracking-wide text-amber-700">{item.label}</dt><dd className="text-sm text-slate-700">{item.value}</dd></div>)}</dl><p className="mt-4 text-sm text-slate-600">{result.nextStep}</p></div>
        <div className="mt-6"><h3 className="font-black text-xl mb-2">You just experienced Travel Pro X in action.</h3><p className="text-slate-600 leading-relaxed">Imagine using this same marketing approach to connect with travel prospects, discover their needs and recommend the right travel opportunities.</p></div>
        <div className="mt-5 flex flex-wrap gap-4 items-center"><a href="#pricing" onClick={event=>showPackage(event,'pricing')} className="text-sm font-bold underline text-slate-700">Compare other memberships</a><button type="button" onClick={reset} className="text-sm font-bold underline text-slate-700">Retake quiz</button></div>
      </>}
    </div>
  </dialog>;
}
