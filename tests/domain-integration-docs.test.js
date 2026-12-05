import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
const root='public/integrations/tpx-domain-manager';
const pages=['index.html','eula/index.html','privacy/index.html'];
test('integration documents are public static pages with accessible navigation and working local resources',async()=>{
  for(const page of pages){
    const html=await readFile(root+'/'+page,'utf8');
    assert.match(html,/<html lang="en">/);assert.match(html,/name="viewport"/);assert.match(html,/<h1>/);assert.match(html,/id="content"/);assert.match(html,/aria-label="Integration documentation"/);
    assert.ok(!/<script\b|<form\b/i.test(html),'documentation must not run authentication or mutate the integration');
    const base='https://preview.travelprox.com/integrations/tpx-domain-manager/'+page;
    for(const [,value]of html.matchAll(/(?:href|src)="([^"]+)"/g)){
      if(value.startsWith('#')||value.startsWith('mailto:')||value.startsWith('https:'))continue;
      const url=new URL(value,base);let file=path.join('public',url.pathname);if(url.pathname.endsWith('/'))file=path.join(file,'index.html');
      if(url.pathname==='/')file='index.html';
      assert.ok((await stat(file)).isFile(),file);
    }
  }
});
test('legal drafts disclose review status, current automation boundary and expiry without promising deletion',async()=>{
  const [docs,eula,privacy]=await Promise.all(pages.map(page=>readFile(root+'/'+page,'utf8')));
  for(const html of [eula,privacy]){assert.match(html,/Draft — owner and legal review required/);assert.match(html,/not adopted terms/);assert.match(html,/hello@callistadigital\.com/);assert.match(html,/Before adoption/);}
  assert.match(docs,/domain automation disabled/i);assert.match(docs,/Integration Configuration: Read/);assert.match(docs,/Projects: Read\/Write/);assert.match(docs,/Domains: Read\/Write/);
  assert.match(privacy,/AES-256-GCM/);assert.match(privacy,/not automatic database-deletion schedules/);assert.match(privacy,/Platform request logs may capture/);assert.match(privacy,/Google Public DNS/);
  assert.match(eula,/does not purchase domains, collect payments/);
});
test('featured asset meets current Vercel gallery dimensions and opaque PNG format',async()=>{
  const png=await readFile(root+'/assets/featured.png');
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),1920);assert.equal(png.readUInt32BE(20),1080);
  assert.equal(png[25],2,'RGB image with no alpha channel');assert.equal(png.includes(Buffer.from('tRNS')),false,'no transparency chunk');
});
