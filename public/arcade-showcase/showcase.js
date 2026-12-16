import {Game} from '/signature/runtime/engine.js';
import {createRenderer} from '/signature/runtime/render.js';
const play=()=>location.assign('/coconut-escape/');
document.querySelectorAll('[data-page="game"],[data-pick]').forEach(b=>b.addEventListener('click',play));
document.querySelectorAll('[data-demo-install]').forEach(b=>b.addEventListener('click',play));
document.querySelectorAll('[data-period]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-period]').forEach(n=>n.classList.toggle('on',n===b));}));
document.querySelectorAll('[data-lead]').forEach(b=>b.addEventListener('click',()=>{const d=document.createElement('dialog');const h=document.createElement('h2');h.textContent='Sample travel inquiry';const p=document.createElement('p');p.textContent='In a published subscriber campaign, visitors can send a travel inquiry to their host. This showcase does not collect or send personal information.';const close=document.createElement('button');close.textContent='Close';close.onclick=()=>d.close();d.append(h,p,close);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();}));
try{const canvas=document.getElementById('heroBoard');createRenderer(canvas)(new Game(),'man',0);}catch(e){console.warn('Maze illustration unavailable',e);}
