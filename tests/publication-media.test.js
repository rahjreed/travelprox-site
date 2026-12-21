import test from 'node:test';
import assert from 'node:assert/strict';
import {blogPublicationMedia,publicationMedia,publishWebsiteMedia} from '../server/publication-media.js';

const photo='data:image/jpeg;base64,/9j/2Q==';

test('published uploads use regional Bunny Storage and return a tenant-scoped CDN URL',async()=>{
 const calls=[];
 const upload=publicationMedia({password:'zone-credential',request:async (...args)=>{
  calls.push(args);
  return {ok:true};
 }});
 const [first,again]=await Promise.all([upload('tenant-a','blog',photo),upload('tenant-a','blog',photo)]);
 assert.equal(first,again);
 assert.equal(calls.length,1);
 assert.match(first,/^https:\/\/images\.travelprox\.com\/tpx-preview\/[a-f0-9]{32}\/blog\/[a-f0-9]{64}\.jpg$/);
 assert.notEqual(await upload('tenant-b','blog',photo),first);
 assert.equal(calls[0][0],first.replace('https://images.travelprox.com','https://ny.storage.bunnycdn.com/travelprox-media'));
 assert.equal(calls[0][1].method,'PUT');
 assert.equal(calls[0][1].headers.AccessKey,'zone-credential');
 assert.equal(calls[0][1].headers['Content-Type'],'image/jpeg');
 assert.deepEqual(calls[0][1].body,Buffer.from('/9j/2Q==','base64'));
});

test('only uploaded media is replaced and the funnel draft stays intact',async()=>{
 const website={backgroundPhoto:photo,photo,sections:{destinationImage:'https://example.test/photo.jpg',other:true}};
 const upload=publicationMedia({password:'zone-credential',request:async()=>({ok:true})});
 const published=await publishWebsiteMedia(website,'tenant-a',upload);
 assert.match(published.photo,/\/funnel\//);
 assert.equal(published.backgroundPhoto,published.photo);
 assert.deepEqual(published.sections,website.sections);
 assert.equal(website.photo,photo);
});

test('disabled Bunny keeps legacy images and a failed upload stops publication',async()=>{
 const disabled=publicationMedia({password:'',request:async()=>assert.fail('unexpected upload')});
 assert.equal(await disabled('tenant-a','blog',photo),photo);
 const failing=publicationMedia({password:'zone-credential',request:async()=>({ok:false})});
 await assert.rejects(failing('tenant-a','blog',photo),{status:503,message:'image-hosting-unavailable'});
});

test('Preview Blog publication uses its own storage credential for article and profile images',async()=>{
 const calls=[];
 const upload=blogPublicationMedia({env:{
  VERCEL_ENV:'preview',BUNNY_STORAGE_PASSWORD:'shared-password',
  BUNNY_BLOG_STORAGE_ZONE:'tpx-blog-preview-media',BUNNY_BLOG_STORAGE_PASSWORD:'blog-only',
  BUNNY_BLOG_CDN_HOSTNAME:'tpx-blog-preview-media.b-cdn.net'
 },request:async(...args)=>{calls.push(args);return {ok:true};}});
 assert.match(await upload('tenant-a','blog',photo),/^https:\/\/tpx-blog-preview-media\.b-cdn\.net\/tpx-preview\//);
 await upload('tenant-a','blog-profile',photo);
 assert.equal(calls.length,2);
 for(const [url,init] of calls){
  assert.match(url,/^https:\/\/ny\.storage\.bunnycdn\.com\/tpx-blog-preview-media\//);
  assert.equal(init.headers.AccessKey,'blog-only');
 }
});

test('Preview Blog fails closed without a dedicated Bunny zone and preserves existing references',async()=>{
 const base={VERCEL_ENV:'preview',BUNNY_STORAGE_PASSWORD:'shared-password'};
 for(const overrides of [{},{
  BUNNY_BLOG_STORAGE_ZONE:'travelprox-media',BUNNY_BLOG_STORAGE_PASSWORD:'shared-password',
  BUNNY_BLOG_CDN_HOSTNAME:'existing.b-cdn.net'
 },{
  BUNNY_BLOG_STORAGE_ZONE:'tpx-blog-preview-media',BUNNY_BLOG_STORAGE_PASSWORD:'blog-only',
  BUNNY_BLOG_CDN_HOSTNAME:'existing.b-cdn.net/invalid'
 }]){
  const upload=blogPublicationMedia({env:{...base,...overrides},request:async()=>assert.fail('unexpected upload')});
  await assert.rejects(upload('tenant-a','blog',photo),{status:503,message:'blog-image-hosting-unavailable'});
  const previous='https://images.travelprox.com/existing.jpg';
  assert.equal(await upload('tenant-a','blog-profile',previous),previous);
  assert.equal(await upload('tenant-a','blog',''),'');
 }
});
