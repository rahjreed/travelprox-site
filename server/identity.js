import {createRemoteJWKSet, jwtVerify} from 'jose';
import {HttpError} from './http.js';

const project = 'travel-pro-x-dev';
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
// Firebase web API key is public project configuration, never a privileged credential.
const webKey = 'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U';

export function createIdentityVerifier({verify = token => jwtVerify(token, keys, {
  issuer:'https://securetoken.google.com/' + project, audience:project, algorithms:['RS256'], requiredClaims:['exp','iat','auth_time','sub']
}), request = fetch} = {}) {
  return async req => {
    const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization || '');
    if (!match || match[1].length > 16384) throw new HttpError(401, 'authentication-required');
    let claims;
    try { ({payload:claims} = await verify(match[1])); } catch { throw new HttpError(401, 'invalid-token'); }
    const now = Math.floor(Date.now()/1000);
    if (typeof claims.sub !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(claims.sub) || typeof claims.iat !== 'number' || typeof claims.auth_time !== 'number' || claims.iat > now || claims.auth_time > now || !['password','google.com'].includes(claims.firebase?.sign_in_provider)) throw new HttpError(401, 'invalid-token');
    // Consult the live account so disabled/revoked users cannot rely on a still-valid JWT.
    const response = await request('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + webKey, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({idToken:match[1]}), signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) {
      if (response.status >= 500 || response.status === 429) throw new Error('identity-unavailable');
      throw new HttpError(401, 'invalid-token');
    }
    const user = (await response.json()).users?.find(user => user.localId === claims.sub);
    if (!user || user.disabled || Number(user.validSince || 0) > claims.auth_time) throw new HttpError(401, 'invalid-token');
    if (claims.email_verified !== true || user.emailVerified !== true) throw new HttpError(403, 'email-verification-required');
    return {uid:claims.sub, email:user.email, name:user.displayName || '',authTime:claims.auth_time};
  };
}

export const authenticate = createIdentityVerifier();
