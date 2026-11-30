import {createHash, timingSafeEqual, randomUUID} from 'node:crypto';
import {previewAccessToken, checkFirestore} from '../server/gcp-preview.js';
import {checkProvisioning} from '../server/preview-checks.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (process.env.VERCEL_ENV !== 'preview') return res.status(404).end();
  if (!['GET','POST'].includes(req.method)) return res.status(405).end();
  if (process.env.TPX_ENABLE_BACKEND_HEALTH !== 'true') return res.status(404).end();
  const expires = Date.parse(process.env.TPX_DIAGNOSTIC_EXPIRES_AT || '');
  if (!Number.isFinite(expires) || expires <= Date.now()) return res.status(404).end();
  const secret = process.env.TPX_DIAGNOSTIC_SECRET;
  const digest = value => createHash('sha256').update(value).digest();
  if (!secret || secret.length < 32 || !timingSafeEqual(digest(req.headers.authorization || ''), digest('Bearer ' + secret))) return res.status(401).json({ok:false});
  try {
    const token = await previewAccessToken();
    await checkFirestore(token);
    if (req.method === 'GET') return res.status(200).json({ok:true, federation:true, impersonation:true, firestoreRead:true});
    const url = 'https://firestore.googleapis.com/v1/projects/travel-pro-x-dev/databases/(default)/documents/_systemChecks/probe-' + randomUUID();
    const headers = {Authorization:'Bearer ' + token, 'Content-Type':'application/json'};
    const marker = randomUUID();
    const write = await fetch(url + '?currentDocument.exists=false', {method:'PATCH', headers, body:JSON.stringify({fields:{marker:{stringValue:marker}}}), signal:AbortSignal.timeout(10000)});
    if (!write.ok) throw new Error('firestore-write:' + write.status);
    try {
      const read = await fetch(url, {headers, signal:AbortSignal.timeout(10000)});
      if (!read.ok || (await read.json()).fields?.marker?.stringValue !== marker) throw new Error('firestore-readback');
    } finally {
      const cleanup = await fetch(url, {method:'DELETE', headers, signal:AbortSignal.timeout(10000)});
      if (!cleanup.ok) throw new Error('firestore-cleanup:' + cleanup.status);
    }
    const provisioning = await checkProvisioning(token);
    return res.status(200).json({ok:true, federation:true, impersonation:true, firestoreRead:true, firestoreWrite:true, readback:true, provisioning, cleanup:true});
  } catch(error) {
    console.error('TPX backend health:', /^[a-z-]+(?::[0-9]{3})?$/.test(error.message) ? error.message : 'unexpected');
    return res.status(503).json({ok:false,stage:/^[a-z-]+(?::[0-9]{3})?$/.test(error.message) ? error.message : 'unexpected'});
  }
}
