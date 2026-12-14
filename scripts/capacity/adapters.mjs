import {Firestore,root} from '../../server/firestore.js';
import {createIdentityVerifier} from '../../server/identity.js';
import {decodeJwt,decodeProtectedHeader} from 'jose';
export const project='demo-tpx-capacity';
export const firestoreOrigin='http://127.0.0.1:8087';
export const authOrigin='http://127.0.0.1:9097';
export const localRoot='projects/'+project+'/databases/(default)/documents';

export function localOnlyUrl(value,ports){
  const url=new URL(value);
  if(url.protocol!=='http:'||url.hostname!=='127.0.0.1'||!ports.includes(url.port)||url.username||url.password)throw Error('capacity-external-network-denied');
  return url;
}

export function emulatorAdapters(request){
  if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8087'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9097'||process.env.GCLOUD_PROJECT!==project)throw Error('capacity-emulator-environment-required');
  const db=new Firestore('owner',async(url,options)=>{
    const prefix='https://firestore.googleapis.com/v1/'+root;
    if(!url.startsWith(prefix)||!['/',':','?'].includes(url.slice(prefix.length)[0]||''))throw Error('capacity-firestore-path-rejected');
    const resource=value=>{if(!value.startsWith(root+'/'))throw Error('capacity-foreign-resource-rejected');return localRoot+value.slice(root.length);};
    if(options.body){
      const body=JSON.parse(options.body);
      if(body.documents)body.documents=body.documents.map(resource);
      for(const write of body.writes||[]){if(write.update)write.update.name=resource(write.update.name);if(write.delete)write.delete=resource(write.delete);}
      for(const value of body.structuredQuery?.startAt?.values||[])if(value.referenceValue)value.referenceValue=resource(value.referenceValue);
      options={...options,body:JSON.stringify(body)};
    }
    const local=new URL(firestoreOrigin+'/v1/'+localRoot+url.slice(prefix.length));
    // Emulator 1.22.0 cannot parse a protobuf bytes transaction in GET query
    // parameters (Unmapped JavaType: BYTE_STRING). Preserve the same snapshot
    // using the equivalent batchGet request-body transaction, not a plain GET.
    if((options.method||'GET')==='GET'&&local.searchParams.has('transaction')){
      const response=await request(firestoreOrigin+'/v1/'+localRoot+':batchGet',{...options,method:'POST',body:JSON.stringify({documents:[local.pathname.slice(4)],transaction:local.searchParams.get('transaction')})});
      if(!response.ok)return response;
      const rows=await response.json(),found=rows.find(row=>row.found)?.found;
      return new Response(JSON.stringify(found||{}),{status:found?200:404,headers:{'content-type':'application/json'}});
    }
    const response=await request(local.href,options);
    if(local.pathname.endsWith(':batchGet')&&response.ok){
      const rows=await response.json(),restore=value=>{if(!value.startsWith(localRoot+'/'))throw Error('capacity-foreign-resource-rejected');return root+value.slice(localRoot.length);};
      for(const row of rows){if(row.found)row.found.name=restore(row.found.name);if(row.missing)row.missing=restore(row.missing);}
      return new Response(JSON.stringify(rows),{status:response.status,headers:{'content-type':'application/json'}});
    }
    return response;
  });
  const identity=createIdentityVerifier({verify:async token=>{
    const payload=decodeJwt(token);
    if(decodeProtectedHeader(token).alg!=='none'||payload.aud!==project||payload.iss!=='https://securetoken.google.com/'+project)throw Error('capacity-wrong-emulator-token');
    return {payload};
  },request:(_url,options)=>request(authOrigin+'/identitytoolkit.googleapis.com/v1/accounts:lookup?key=local-capacity',options)});
  return {db,identity};
}
