import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
test('built dedicated quiz preview loads the shared player and authenticated adapter without legacy result bypass',async()=>{
 const html=await readFile('dist/dashboard/business/funnels/index.html','utf8'),builder=await readFile('dist/dashboard/business/funnels/builder.js','utf8');
 assert.ok(html.includes('/member/quiz-player.js'));assert.ok(html.includes('/member/universal-quiz.js'));assert.ok(builder.includes('window.tpxQuizPlayer'));assert.ok(builder.includes('window.tpxMemberStorage.setItem'));assert.equal(builder.includes('Simulate lead submission'),false);assert.ok((await stat('dist/member/quiz-player.js')).size>0);
 const brand=await readFile('dist/dashboard/business/website/index.html','utf8');assert.equal(brand.includes('Publish Website (coming soon)'),false);assert.equal(brand.includes('Domain setup and publishing are not connected.'),false);
});
