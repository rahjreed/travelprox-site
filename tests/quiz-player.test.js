import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {auditQuiz} from './integration-fixture.js';
class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.dataset={};this.style={setProperty(){}};this.classList={add:()=>{}};}
 append(...nodes){for(const n of nodes){const node=typeof n==='string'?Object.assign(new Element('#text'),{textContent:n}):n;node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){for(const child of this.children)child.parent=null;this.children=[];this.append(...nodes);}
 set textContent(value){this.text=String(value);this.children=[];}get textContent(){return(this.text||'')+this.children.map(n=>n.textContent).join('');}
 setAttribute(k,v){this.attrs[k]=v;}get isConnected(){return this.tagName==='root'||!!this.parent?.isConnected;}
 querySelectorAll(selector){const out=[];for(const n of this.children){if(selector.startsWith('.')?(n.className||'').split(' ').includes(selector.slice(1)):n.tagName===selector)out.push(n);out.push(...n.querySelectorAll(selector));}return out;}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 reportValidity(){return this.querySelectorAll('input').every(i=>!i.required||i.type==='checkbox'?(!i.required||i.checked):!!i.value?.trim()&&(i.type!=='email'||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.value)));}
}
async function player(){const root=new Element('root'),window={};const ctx={window,URL,document:{createElement:tag=>new Element(tag),createTextNode:text=>Object.assign(new Element('#text'),{textContent:text})},setTimeout:fn=>fn(),matchMedia:()=>({matches:true}),fetch:()=>{throw Error('preview-network-forbidden');},localStorage:{setItem:()=>{throw Error('preview-storage-forbidden');}}};for(const name of['universal-quiz','quiz-player'])runInNewContext(await readFile('public/member/'+name+'.js','utf8'),ctx);window.tpxQuizPlayer(root,auditQuiz(2));return root;}
const click=(root,text)=>{const n=root.querySelectorAll('button').find(n=>n.textContent===text);assert.ok(n,text);n.onclick();};
test('preview player shows progress, retains previous selection and gates results on required contact fields',async()=>{
 const root=await player();click(root,'Beach›');
 assert.equal(root.querySelectorAll('div').find(n=>n.attrs.role==='progressbar').attrs['aria-valuenow'],'1');
 click(root,'‹ Previous question');assert.equal(root.querySelectorAll('button').find(n=>n.attrs['aria-pressed']==='true').textContent,'Beach✓');
 click(root,'Beach✓');click(root,'Beach›');assert.equal(root.textContent.includes('Audit result 1'),false);
 const form=root.querySelector('form');form.onsubmit({preventDefault(){}});assert.equal(root.textContent.includes('Audit result 1'),false);
 const inputs=form.querySelectorAll('input');assert.equal(inputs[3].required,false);inputs[0].value='Audit';inputs[1].value='audit@example.invalid';inputs[2].checked=true;form.onsubmit({preventDefault(){}});
 assert.ok(root.textContent.includes('Audit result 1'));assert.ok(root.textContent.includes('Preview only. No information was sent or saved.'));assert.equal(root.querySelector('iframe').src,'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');assert.equal(root.querySelector('a').href,'https://example.com/audit-referral');
});
