import test from 'node:test';
import assert from 'node:assert/strict';
import {canonical,fixtureIntact} from '../public/acceptance/lr3b/integrity.js';

test('Firestore map order cannot change the canonical comparison; values and array order can',()=>{
 assert.equal(JSON.stringify(canonical({b:{d:2,c:1},a:[{z:3,x:4}]})),JSON.stringify(canonical({a:[{x:4,z:3}],b:{c:1,d:2}})));
 assert.notEqual(JSON.stringify(canonical({a:[1,2]})),JSON.stringify(canonical({a:[2,1]})));
 assert.notEqual(JSON.stringify(canonical({a:1})),JSON.stringify(canonical({a:2})));
});
test('disposable integrity rejects the exact possible foreign write effects',()=>{
 const ref={funnel:'funnel-id',lead:'lead-id',workspace:'workspace-id'},uid='owner';
 const funnel={selected:{id:ref.funnel,ownerUid:uid,workspaceId:ref.workspace,name:'LR3B Disposable Isolation Draft',slug:'lr3b-isolation-probe',root:false,status:'draft',revision:0,createdAt:'stamp',updatedAt:'stamp'},draft:{website:null,quiz:null,revision:0,updatedAt:'stamp'}};
 const lead={id:ref.lead,ownerUid:uid,name:'LR3B Disposable Isolation Lead',email:'lr3b-isolation@example.invalid',notes:'Disposable isolation baseline; no subscriber content.'};
 assert.equal(fixtureIntact(funnel,lead,ref,uid),true);
 assert.equal(fixtureIntact({...funnel,selected:{...funnel.selected,revision:1}},lead,ref,uid),false);
 assert.equal(fixtureIntact(funnel,{...lead,notes:'LR3B forbidden update',revision:1},ref,uid),false);
 assert.equal(fixtureIntact({...funnel,draft:{...funnel.draft,website:{brandName:'changed'}}},lead,ref,uid),false);
 assert.equal(fixtureIntact(funnel,lead,ref,'other-owner'),false);
});
