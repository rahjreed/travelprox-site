import {readFile, mkdir, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';

const origin = new URL(process.argv[2]);
assert.equal(origin.protocol,'https:');
assert.ok(origin.hostname.endsWith('.vercel.app') || origin.hostname === 'preview.travelprox.com');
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
  assert.equal(health.provisioning.superAdminGuard,true);
  assert.equal(health.provisioning.blogPublishUnpublish,true);
  assert.equal(health.provisioning.lifetimeMembership,true);
  assert.equal(health.provisioning.persistentQuizPublication,true);
  assert.equal(health.provisioning.idempotentConsentedLeads,true);
  await check('public blog published projection',new URL('/api/blog',origin),{},[200]);
  await check('admin API rejects missing identity',new URL('/api/admin',origin),{},[401]);
  await check('admin API rejects forged identity',new URL('/api/admin',origin),{headers:{Authorization:'Bearer forged.jwt.token'}},[401]);
  for (const route of ['/api/account','/api/workspace?id=unknown','/api/organization?id=unknown','/api/leads?workspaceId=unknown&id=unknown']) {
    await check('API rejects missing identity ' + route,new URL(route,origin),{},[401]);
    await check('API rejects forged identity ' + route,new URL(route,origin),{headers:{Authorization:'Bearer forged.jwt.token'}},[401]);
  }
  await check('seat API rejects missing identity',new URL('/api/seats',origin),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},[401]);
  const firestore = 'https://firestore.googleapis.com/v1/projects/travel-pro-x-dev/databases/(default)/documents/_systemChecks/connectivity';
  await check('Firestore rejects unauthenticated read',firestore,{},[401,403]);
  await check('Firestore rejects unauthenticated write',firestore,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({fields:{test:{booleanValue:true}}})},[401,403]);
  await check('Firestore rejects forged token',firestore,{headers:{Authorization:'Bearer forged'}},[401,403]);
  const identityEndpoint = 'https://identitytoolkit.googleapis.com/v1/';
  const webKey = 'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U';
  const signup = await fetch(identityEndpoint + 'accounts:signUp?key=' + webKey,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'preview-check-' + randomUUID() + '@example.invalid',password:randomBytes(24).toString('base64url'),returnSecureToken:true}),signal:AbortSignal.timeout(15000)});
  assert.equal(signup.status,200,'temporary Firebase test account creation');
  const account = await signup.json();
  try {
    await check('API rejects a real signed but unverified Firebase account',new URL('/api/account',origin),{method:'POST',headers:{Authorization:'Bearer ' + account.idToken,'Content-Type':'application/json'},body:'{}'},[403]);
    await check('Firestore rejects unverified Firebase identity',firestore,{headers:{Authorization:'Bearer ' + account.idToken}},[403]);
  } finally {
    const removed = await fetch(identityEndpoint + 'accounts:delete?key=' + webKey,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:account.idToken}),signal:AbortSignal.timeout(15000)});
    assert.equal(removed.status,200,'temporary Firebase account cleanup');
    evidence.checks.push({name:'temporary Firebase account removed',status:removed.status});
    console.log('temporary Firebase account removed',removed.status);
  }
} finally {
  await mkdir('artifacts',{recursive:true});
  await writeFile('artifacts/connectivity.json',JSON.stringify(evidence,null,2));
}
