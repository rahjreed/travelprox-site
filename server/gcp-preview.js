// Server only. Resolve the platform token inside each request context.
import {getVercelOidcToken} from '@vercel/oidc';
const project = 'travel-pro-x-dev';
const audience = '//iam.googleapis.com/projects/52799505075/locations/global/workloadIdentityPools/travel-pro-x-vercel/providers/vercel-preview';
const account = 'travel-pro-x-backend@travel-pro-x-dev.iam.gserviceaccount.com';
async function request(url, options, stage) {
  const response = await fetch(url, {...options, signal: AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(stage + ':' + response.status);
  return response.json();
}
export async function previewAccessToken() {
  if (process.env.VERCEL_ENV !== 'preview') throw new Error('preview-only');
  const token = await getVercelOidcToken();
  if (!token) throw new Error('missing-runtime-oidc');
  const exchange = await request('https://sts.googleapis.com/v1/token', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({audience, grantType:'urn:ietf:params:oauth:grant-type:token-exchange', requestedTokenType:'urn:ietf:params:oauth:token-type:access_token', subjectTokenType:'urn:ietf:params:oauth:token-type:jwt', subjectToken:token, scope:'https://www.googleapis.com/auth/cloud-platform'})
  }, 'sts');
  const result = await request('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+account+':generateAccessToken', {
    method:'POST', headers:{Authorization:'Bearer '+exchange.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({scope:['https://www.googleapis.com/auth/datastore'], lifetime:'600s'})
  }, 'impersonation');
  if (!result.accessToken) throw new Error('missing-access-token');
  return result.accessToken;
}
export async function checkFirestore(token) {
  // Read a reserved, non-customer document. A 404 proves authorized read of a missing document.
  const response = await fetch('https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/_systemChecks/connectivity', {headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if (response.status !== 404 && !response.ok) throw new Error('firestore:'+response.status);
}
