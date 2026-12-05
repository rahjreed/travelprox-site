import {HttpError} from './http.js';
const reserved=new Set('www preview api app admin super-admin dashboard auth login register signup billing account mail email smtp imap pop ftp ns ns1 ns2 dns status support help docs blog assets static cdn media images files downloads dev staging stage test demo localhost travelprox callista security abuse legal privacy terms autodiscover autoconfig mta-sts _domainkey'.split(' '));
export function subscriberLabel(value){
 if(typeof value!=='string')throw new HttpError(400,'invalid-subdomain');
 const label=value.trim().toLowerCase();
 if(!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(label)||label.startsWith('xn--')||reserved.has(label))throw new HttpError(400,'invalid-subdomain');
 return label;
}
export function isSubscriberHostname(host){
 if(typeof host!=='string'||!host.endsWith('.travelprox.com'))return false;
 const label=host.slice(0,-'.travelprox.com'.length);try{return subscriberLabel(label)===label;}catch{return false;}
}
