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


test('private workspace appearance is applied before bootstrap and excluded from customer/demo/arcade pages',async()=>{
 for(const route of ['','account/','business/website/','business/funnels/','business/leads/','business/analytics/','studio/prompts/','studio/academy/','missions/','passport/']){
  const html=await readFile('dist/dashboard/'+route+'index.html','utf8');
  assert.ok(html.includes('<body class="dx2-workspace">'),route);
  assert.ok(html.indexOf('/member/workspace-theme.js')<html.indexOf('/member/dashboard.js'),route);
  assert.ok(html.includes('href="/member/workspace.css"'),route);
 }
 for(const file of ['dist/dashboard-preview/index.html','dist/dashboard/business/website/preview/index.html','dist/dashboard/studio/coconut-escape/index.html']){
  const html=await readFile(file,'utf8');assert.equal(html.includes('/member/workspace'),false,file);
 }
 const account=await readFile('dist/dashboard/account/index.html','utf8');
 assert.ok(account.indexOf('/member/account.css')<account.indexOf('/member/workspace.css'));
 const recorder=await readFile('dist/prompterson/index.html','utf8');assert.ok(recorder.includes('/member/workspace-theme.js'));
});

test('built member pages show a public navigation frame while the protected workspace starts',async()=>{
 for(const page of ['','account/','passport/']){
  const html=await readFile('dist/dashboard/'+page+'index.html','utf8');
  assert.match(html,/<html data-tpx-boot/);
  assert.match(html,/html\[data-tpx-boot\] body > :not\(#tpx-member-loading\)/);
  assert.match(html,/#tpx-member-loading\{visibility:visible/);
  assert.match(html,/<section id="tpx-member-loading"/);
  assert.match(html,/Loading your workspace…/);
 }
 const arcade=await readFile('dist/coconut-escape/index.html','utf8');
 assert.doesNotMatch(arcade,/tpx-member-loading|data-tpx-boot/);
});
