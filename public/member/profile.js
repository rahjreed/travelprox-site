import {request,ready} from './client.js';
const account=await ready,main=document.querySelector('main');
const section=document.createElement('section');section.className='panel';
const title=document.createElement('h2');title.textContent='Your profile and membership';section.append(title);
const member=document.createElement('p');member.textContent=account.entitlements.plan+' · '+(account.entitlements.lifetime?'Lifetime complimentary · No payment required':account.entitlements.source+' · '+account.entitlements.validUntil);section.append(member);
const form=document.createElement('form'),fields={};
for(const [name,label,max]of[['name','Name',100],['company','Travel company or agency',120],['objective','Marketing objective',200]]){const l=document.createElement('label');l.textContent=label;const input=document.createElement('input');input.name=name;input.value=account.profile[name]||'';input.maxLength=max;input.required=name==='name';l.append(input);form.append(l);fields[name]=input;}
const email=document.createElement('p');email.textContent='Verified sign-in email: '+account.profile.email;form.append(email);
const button=document.createElement('button');button.textContent='Save profile';const status=document.createElement('p');status.role='status';form.append(button,status);
form.onsubmit=async event=>{event.preventDefault();button.disabled=true;try{await request('/api/member',{action:'profile',...Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value]))});status.textContent='Profile saved.';}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};
section.append(form);main.replaceChildren(main.querySelector('header'),section);
