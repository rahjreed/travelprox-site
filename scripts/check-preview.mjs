import {readFile, mkdir, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin = new URL(process.argv[2]);
assert.equal(origin.protocol,'https:');
assert.ok(origin.hostname.endsWith('.vercel.app'));
const secret = (await readFile('.env.diagnostic.local','utf8')).trim();
const evidence = {preview:origin.origin, checkedAt:new Date().toISOString(), checks:[]};
async function check(name, url, options, expected) {
  const response = await fetch(url,{...options, signal:AbortSignal.timeout(60000)});
  let body; try { body = await response.json(); } catch { body = null; }
  evidence.checks.push({name,status:response.status,body});
  console.log(name, response.status, JSON.stringify(body));
  assert.ok(expected.includes(response.status),name + ' unexpected status');
  return body;
}
try {
  await check('diagnostic rejects missing credential',new URL('/api/backend-health',origin),{},[401]);
  await check('diagnostic rejects forged credential',new URL('/api/backend-health',origin),{headers:{Authorization:'Bearer invalid'}},[401]);
  const health = await check('keyless Firestore write/read/delete',new URL('/api/backend-health',origin),{method:'POST',headers:{Authorization:'Bearer ' + secret}},[200]);
  assert.equal(health.cleanup,true);
  assert.equal(health.provisioning.concurrentProvisioning,true);
  for (const route of ['/api/account','/api/workspace?id=unknown','/api/organization?id=unknown','/api/leads?workspaceId=unknown&id=unknown']) {
    await check('API rejects missing identity ' + route,new URL(route,origin),{},[401]);
    await check('API rejects forged identity ' + route,new URL(route,origin),{headers:{Authorization:'Bearer forged.jwt.token'}},[401]);
  }
  await check('seat API rejects missing identity',new URL('/api/seats',origin),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},[401]);
  const firestore = 'https://firestore.googleapis.com/v1/projects/travel-pro-x-dev/databases/(default)/documents/_systemChecks/connectivity';
  await check('Firestore rejects unauthenticated read',firestore,{},[401,403]);
  await check('Firestore rejects unauthenticated write',firestore,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{test:{booleanValue:true}}})},[401,403]);
  await check('Firestore rejects forged token',firestore,{headers:{Authorization:'Bearer forged'}},[401,403]);
} finally {
  await mkdir('artifacts',{recursive:true});
  await writeFile('artifacts/connectivity.json',JSON.stringify(evidence,null,2));
}
