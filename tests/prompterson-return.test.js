import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('member recording workspace offers a fixed same-origin dashboard return independent of guide state',async()=>{
  const source=await readFile(new URL('../public/member/recording.js',import.meta.url),'utf8');
  assert.match(source,/get\('itinerary'\)==='1'/);
  assert.match(source,/dashboardLink\.href='\/dashboard\/'/);
  assert.match(source,/Back to Dashboard/);
  assert.ok(source.indexOf('document.body.prepend(dashboardReturn)')<source.indexOf("import('./client.js')"));
  const guide=await readFile(new URL('../public/member/itinerary.js',import.meta.url),'utf8');
  assert.match(guide,/dashboardReturn\.after\(banner\);else main\.prepend\(banner\)/);
  const css=await readFile(new URL('../public/member/itinerary.css',import.meta.url),'utf8');
  assert.match(css,/body:has\(\.app\.camera-mode\)>\.tpx-prompterson-return\{display:none\}/);
});
