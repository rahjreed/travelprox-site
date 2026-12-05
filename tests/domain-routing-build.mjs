import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat,readdir} from 'node:fs/promises';
import {domainAssets,customerRoute} from '../server/domain-hosts.js';

test('built customer shells reference only allowlisted public assets and never member/dashboard bootstraps',async()=>{
  for(const directory of ['domain-site','domain-quiz','domain-link']){
    const html=await readFile('dist/'+directory+'/index.html','utf8');
    assert.equal(/(?:src|href)="\/(?:dashboard|member|auth|super-admin)\//.test(html),false);
    for(const match of html.matchAll(/(?:src|href)="(\/domain-assets\/[^"?]+)(?:\?[^\"]*)?"/g)){
      assert.equal(customerRoute(match[1],'GET').kind,'asset');assert.ok((await stat('dist'+match[1])).size>0);
    }
  }
  for(const file of domainAssets)assert.ok((await stat('dist/domain-assets/'+file)).size>0);
  const script=await readFile('dist/domain-assets/public-site.js','utf8');assert.ok(script.includes('asset.publicationId||id'));
  assert.ok((await readFile('dist/p/index.html','utf8')).includes('/member/public-site.js'));
  assert.ok((await readFile('dist/q/index.html','utf8')).includes('/member/public-quiz.js'));
  const routing=JSON.parse(await readFile('vercel.json','utf8'));
  assert.deepEqual(routing.rewrites,[{source:'/api/blog',destination:'/api/public?resource=blog'}]);
  assert.equal((await readdir('api')).filter(file=>file.endsWith('.js')).length+1,12);
});
