import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {leadCsv} from '../public/member/lead-export.js';

test('provider-neutral CSV preserves separate marketing consent, timestamps and contact eligibility',()=>{
  const rows=[
    {name:'Opted in',email:'yes@example.invalid',contactConsent:true,marketingConsent:true,consentAt:'2026-12-01T10:00:00.000Z'},
    {name:'Contact only',email:'contact@example.invalid',contactConsent:true,marketingConsent:false,consentAt:'2026-12-01T11:00:00.000Z'},
    {name:'Legacy email permission',email:'legacy@example.invalid',consent:['Email']},
    {name:'No permission',email:'private@example.invalid',contactConsent:false,marketingConsent:false}
  ];
  const before=structuredClone(rows),csv=leadCsv(rows);
  assert.equal(csv.split('\r\n').length,4);
  assert.match(csv,/"true","2026-12-01T10:00:00.000Z"/);
  assert.match(csv,/"false","2026-12-01T11:00:00.000Z"/);
  assert.ok(csv.includes('legacy@example.invalid'));assert.ok(!csv.includes('private@example.invalid'));
  assert.deepEqual(rows,before);
});
test('provider-neutral CSV retains quoting and spreadsheet formula protection',()=>{
  const csv=leadCsv([{name:' =HYPERLINK("example")',email:'a@example.invalid',quiz:'Cruise, "style"',contactConsent:true}]);
  assert.ok(csv.includes('"\' =HYPERLINK(""example"")"'));
  assert.ok(csv.includes('"Cruise, ""style"""'));
  assert.equal(leadCsv([]),'name,email,quiz,result,source,marketingConsent,consentAt,createdAt');
});
test('CSV has no Kit prerequisite and public demo does not mount authenticated Kit controls',async()=>{
  const [client,page]=await Promise.all([readFile('public/member/leads.js','utf8'),readFile('public/dashboard-preview/business/leads/index.html','utf8')]);
  assert.ok(client.includes('mountKit'));assert.ok(client.includes('leadCsv(rows)'));
  assert.ok(!page.includes('kit-settings.js'));assert.ok(!page.includes('id="kitSettings"'));
  assert.ok(page.includes('marketingConsent'));assert.ok(page.includes('No provider is connected here.'));
});
