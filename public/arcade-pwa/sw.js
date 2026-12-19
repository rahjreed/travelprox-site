const PREFIX='tpx-coconut-arcade-',CACHE=PREFIX+'__ARCADE_REVISION__';
const FILES=['./','./index.html','./game.css','./game.js','./gamepad.js','./engine.js','./maze.js','./render.js','./sprites.js','./scenery.js','./characters.js','./audio.js','./cabinet.woff','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./pwa.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const allowed=new Set(FILES.map(f=>new URL(f,self.registration.scope).href));
// Desktop-only, static artwork is cached on first use; never cache a live offer.
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==location.origin||u.pathname!=='/signature/assets/resort-desktop.webp')return;
 event.respondWith(caches.open(CACHE).then(async c=>{
  const hit=await c.match(event.request);if(hit)return hit;
  const response=await fetch(event.request);if(response.ok)await c.put(event.request,response.clone());return response;
 }));
});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const url=new URL(e.request.url);if(!allowed.has(url.href)&&!(e.request.mode==='navigate'&&url.origin===self.location.origin&&url.pathname===new URL(self.registration.scope).pathname))return;e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(e.request,{ignoreSearch:true});if(hit)return hit;try{return await fetch(e.request)}catch(error){if(e.request.mode==='navigate')return (await c.match(new URL('./',self.registration.scope)))||Response.error();throw error;}}));});

self.addEventListener('message',e=>{if(e.data?.type==='ACTIVATE_ARCADE_UPDATE')e.waitUntil(self.skipWaiting());});
