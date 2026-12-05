import {domainToASCII} from 'node:url';
import {isIP} from 'node:net';
import {parse} from 'tldts';
import {HttpError} from './http.js';
import {isControlledTestHost} from './domain-test-scope.js';
export const domainTxtPrefix='_tpx-verify';
const reserved=['travelprox.com','callistadigital.com'];
export function normalizeCustomDomain(value){
  if(typeof value!=='string'||value.length>1024)throw new HttpError(400,'invalid-domain');
  let host=value.trim();
  if(!host||/[\s\p{Cc}\p{Cf}]/u.test(host)||/[\/:@?#%\\*\[\]]/.test(host))throw new HttpError(400,'invalid-domain');
  if(host.endsWith('.'))host=host.slice(0,-1);
  try{host=domainToASCII(host).toLowerCase();}catch{throw new HttpError(400,'invalid-domain');}
  const labels=host.split('.'),parsed=parse(host,{allowPrivateDomains:true});
  if(!host||host.length+domainTxtPrefix.length+1>253||isIP(host)||labels.length<2||labels.some(label=>label.length>63||! /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))||!parsed.domain||parsed.isIcann!==true||parsed.isPrivate===true)throw new HttpError(400,'invalid-domain');
  if(reserved.some(domain=>host===domain||host.endsWith('.'+domain))&&!isControlledTestHost(host))throw new HttpError(400,'reserved-domain');
  return host;
}
