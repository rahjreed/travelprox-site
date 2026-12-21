import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareArticleForSave} from '../public/member/blog-article-fields.js';

const draft={title:'Cruise guide',body:'A sample article.',image:'data:image/jpeg;base64,/9j/2Q==',imageAlt:'A beach'};

test('saves pictured drafts with blank offer fields or a pasted web address',()=>{
 const blank=prepareArticleForSave({...draft,url:'   '}).article;
 assert.equal(blank.image,draft.image);
 assert.equal(blank.imageAlt,draft.imageAlt);
 assert.equal(blank.url,'');
 const ready=prepareArticleForSave({...draft,url:' example.com/trips?source=blog '}).article;
 assert.equal(ready.url,'https://example.com/trips?source=blog');
});

test('identifies invalid fields and rejects unsafe or unencrypted links',()=>{
 assert.equal(prepareArticleForSave({...draft,title:' '}).issue.field,'title');
 assert.equal(prepareArticleForSave({...draft,image:'bad'}).issue.field,'image');
 for(const url of ['just some text','http://example.com','javascript:alert(1)','https://name:pass@example.com']){
  assert.equal(prepareArticleForSave({...draft,url}).issue.field,'url');
 }
});
