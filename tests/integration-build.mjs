import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
test('built dedicated quiz preview loads the shared player and authenticated adapter without legacy result bypass',async()=>{
 const html=await readFile('dist/dashboard/business/funnels/index.html','utf8'),builder=await readFile('dist/dashboard/business/funnels/builder.js','utf8');
 assert.ok(html.includes('/member/quiz-player.js'));assert.ok(html.includes('/member/universal-quiz.js'));assert.ok(builder.includes('window.tpxQuizPlayer'));assert.ok(builder.includes('window.tpxMemberStorage.setItem'));assert.equal(builder.includes('Simulate lead submission'),false);assert.ok((await stat('dist/member/quiz-player.js')).size>0);
 const brand=await readFile('dist/dashboard/business/website/index.html','utf8');assert.equal(brand.includes('Publish Website (coming soon)'),false);assert.equal(brand.includes('Domain setup and publishing are not connected.'),false);
});

test('built demo and legacy routes distinguish public resources from subscriber sign-in',async()=>{
 const pages=['','account/','business/','business/analytics/','business/funnels/','business/leads/','business/website/','missions/','passport/','studio/','studio/academy/','studio/prompterson/','studio/prompts/'];
 for(const page of pages){
  const sample=await readFile('dist/dashboard-preview/'+page+'index.html','utf8');
  assert.match(sample,/Public demo dashboard/);
  assert.match(sample,/href="\/login\/">Sign in to your subscriber account/);
  assert.doesNotMatch(sample,/src="\/member\/dashboard\.js"/);
  const member=await readFile('dist/dashboard/'+page+'index.html','utf8');
  assert.match(member,/src="\/member\/dashboard\.js"/);
  assert.match(member,/Your private Travel Pro X workspace/);
  assert.doesNotMatch(member,/data-demo-only|Public demo dashboard/);
 }
 for(const [route,label] of [
  ['dashboard-preview/business/website/preview/','Public demo · Local website preview'],
  ['dashboard/business/website/preview/','Private website preview'],
  ['login/','Legacy shared-code resource library'],
  ['legacy-member-access/','Open legacy resources'],
  ['marketing-hub/','url=/login/']
 ])assert.ok((await readFile('dist/'+route+'index.html','utf8')).includes(label),route);
 const archive=await readFile('dist/legacy-member-access/index.html','utf8');
 assert.match(archive,/noindex,nofollow/);
 assert.doesNotMatch(archive,/Enter My Back Office|Secret access code/);
});
