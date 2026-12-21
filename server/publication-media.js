import {createHash} from 'node:crypto';
import {HttpError} from './http.js';

const sharedStorageBase='https://ny.storage.bunnycdn.com/travelprox-media';
const sharedCdnBase='https://images.travelprox.com';
const imagePattern=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const types={
 jpeg:{extension:'jpg',check:bytes=>bytes.length>=4&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff},
 png:{extension:'png',check:bytes=>bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))},
 webp:{extension:'webp',check:bytes=>bytes.length>=16&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'}
};

export function publicationMedia({
 password=process.env.BUNNY_STORAGE_PASSWORD,request=fetch,storageBase=sharedStorageBase,cdnBase=sharedCdnBase,
 requireHosting=false
}={}){
 const uploads=new Map();
 return async (workspaceId,area,value)=>{
  if(typeof value!=='string')return value;
  const match=value.match(imagePattern);
  if(!match)return value;
  if(!password||!storageBase||!cdnBase){
   if(requireHosting)throw new HttpError(503,'blog-image-hosting-unavailable');
   return value;
  }
  const [,format,encoded]=match;
  const bytes=Buffer.from(encoded,'base64'),type=types[format];
  // Legacy publication snapshots may contain images saved before validation.
  if(!type.check(bytes)){
   if(requireHosting)throw new HttpError(400,'invalid-blog-image');
   return value;
  }
  const workspace=createHash('sha256').update(workspaceId).digest('hex').slice(0,32);
  const digest=createHash('sha256').update(bytes).digest('hex');
  const path='tpx-preview/'+workspace+'/'+area+'/'+digest+'.'+type.extension;
  // Firestore may retry its transaction. Reuse this request's upload promise.
  if(!uploads.has(path))uploads.set(path,(async()=>{
   try{
    const response=await request(storageBase+'/'+path,{
     method:'PUT',headers:{AccessKey:password,'Content-Type':'image/'+format},
     body:bytes,redirect:'error',signal:AbortSignal.timeout(5500)
    });
    if(!response.ok)throw new Error('bunny-upload-failed');
    return cdnBase+'/'+path;
   }catch{throw new HttpError(503,'image-hosting-unavailable');}
  })());
  return uploads.get(path);
 };
}

export function blogPublicationMedia({env=process.env,request=fetch}={}){
 if(env.VERCEL_ENV!=='preview')return publicationMedia({password:env.BUNNY_STORAGE_PASSWORD||'',request});
 const zone=env.BUNNY_BLOG_STORAGE_ZONE||'';
 const cdn=env.BUNNY_BLOG_CDN_HOSTNAME||'';
 const configured=/^[a-z0-9][a-z0-9-]{1,62}$/.test(zone)&&zone!=='travelprox-media'&&
  /^[a-z0-9][a-z0-9-]{1,62}\.b-cdn\.net$/.test(cdn);
 return publicationMedia({
  password:configured?env.BUNNY_BLOG_STORAGE_PASSWORD||'':'',
  request,
  storageBase:configured?'https://ny.storage.bunnycdn.com/'+zone:'',
  cdnBase:configured?'https://'+cdn:'',
  requireHosting:true
 });
}

export async function publishWebsiteMedia(website,workspaceId,upload){
 if(!website)return website;
 const {photo,backgroundPhoto,sections}=website;
 const [logo,hero,destination]=await Promise.all([
  upload(workspaceId,'funnel',photo),upload(workspaceId,'funnel',backgroundPhoto),
  upload(workspaceId,'funnel',sections?.destinationImage)
 ]);
 return {...website,
  ...(logo!==photo?{photo:logo}:{}),
  ...(hero!==backgroundPhoto?{backgroundPhoto:hero}:{}),
  ...(destination!==sections?.destinationImage?{sections:{...sections,destinationImage:destination}}:{})
 };
}
