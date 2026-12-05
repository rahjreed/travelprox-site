import {lookup} from 'node:dns/promises';
import {connect,checkServerIdentity} from 'node:tls';
import {BlockList,isIP} from 'node:net';
import {normalizeCustomDomain} from './domain-names.js';
import {isSubscriberHostname} from './subdomain-names.js';

const blocked=new BlockList();
for(const [network,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]])blocked.addSubnet(network,prefix,'ipv4');
for(const [network,prefix] of [['2001::',23],['2001:db8::',32],['2002::',16],['3ffe::',16],['3fff::',20]])blocked.addSubnet(network,prefix,'ipv6');
const globalV6=new BlockList();globalV6.addSubnet('2000::',3,'ipv6');
export function publicTlsAddress(address){
  if(typeof address!=='string')return false;
  const family=isIP(address);return family===4?!blocked.check(address,'ipv4'):family===6&&globalV6.check(address,'ipv6')&&!blocked.check(address,'ipv6');
}
export function tlsReadiness({resolve=host=>lookup(host,{all:true,verbatim:true}),dial=connect,now=Date.now,timeoutMs=3500}={}){
  return async hostname=>{
    hostname=isSubscriberHostname(hostname)?hostname:normalizeCustomDomain(hostname);let records,timer;
    try{records=await Promise.race([resolve(hostname),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),timeoutMs);})]);}
    catch{return {tlsReady:false,failure:'tls-dns-unavailable'};}finally{clearTimeout(timer);}
    if(!Array.isArray(records)||!records.length||records.length>16||records.some(row=>!row||!publicTlsAddress(row.address)))return {tlsReady:false,failure:'tls-address-rejected'};
    // Pin the chosen public address: no second DNS lookup and no HTTP redirects,
    // response bodies, credentials, custom ports or private-network connections.
    const {address}=records[0];
    return new Promise(resolveResult=>{
      let socket,finished=false;
      const finish=result=>{if(finished)return;finished=true;clearTimeout(timer);socket?.destroy();resolveResult(result);};
      timer=setTimeout(()=>finish({tlsReady:false,failure:'tls-timeout'}),timeoutMs);
      try{
        socket=dial({host:address,port:443,servername:hostname,family:isIP(address),rejectUnauthorized:true,minVersion:'TLSv1.2',checkServerIdentity},()=>{
         try{
          const cert=socket.getPeerCertificate(),expiresAt=Date.parse(cert.valid_to),beginsAt=Date.parse(cert.valid_from);
          if(!socket.authorized||checkServerIdentity(hostname,cert)||!Number.isFinite(expiresAt)||!Number.isFinite(beginsAt)||beginsAt>now()||expiresAt<=now()+900000)return finish({tlsReady:false,failure:'tls-certificate-not-ready'});
          finish({tlsReady:true,tlsExpiresAt:expiresAt,tlsCheckedAt:now()});
         }catch{finish({tlsReady:false,failure:'tls-certificate-not-ready'});}
        });
        socket.once('error',()=>finish({tlsReady:false,failure:'tls-certificate-not-ready'}));
      }catch{finish({tlsReady:false,failure:'tls-certificate-not-ready'});}
    });
  };
}
export const verifyTls=tlsReadiness();
