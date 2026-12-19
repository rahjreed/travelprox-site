// Campaign-scoped public assets only. Never cache APIs, contact data, live offers or authenticated pages.
const revision='__SIGNATURE_REVISION__',scope=new URL(self.registration.scope).pathname;
const cacheName='tpx-signature-'+scope+'-'+revision;
const runtime=scope.includes('/coconut-escape/')?scope+'runtime/':scope+'coconut-escape/runtime/';
const assets=['/signature/index.html','/signature/signature.css','/signature/integration.css','/signature/app.js','/signature/registry.js',...['engine.js','maze.js','render.js','sprites.js','scenery.js','characters.js','audio.js'].map(f=>'/signature/runtime/'+f),runtime+'index.html',...['game.css','game.js','gamepad.js','engine.js','maze.js','render.js','sprites.js','scenery.js','characters.js','audio.js','cabinet.woff','bridge.js'].map(f=>runtime+f),...['asset-01.jpg',...Array.from({length:8},(_,i)=>'asset-'+String(i+2).padStart(2,'0')+'.webp')].map(f=>'/signature/assets/'+f),...['180','192','512','maskable-512'].map(s=>'/signature/icons/icon-'+s+'.png')];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tpx-signature-'+scope+'-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Desktop-only, static artwork is cached on first use; never cache a live offer.
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==location.origin||u.pathname!=='/signature/assets/resort-desktop.webp')return;
 event.respondWith(caches.open(cacheName).then(async c=>{
  const hit=await c.match(event.request);if(hit)return hit;
  const response=await fetch(event.request);if(response.ok)await c.put(event.request,response.clone());return response;
 }));
});
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET'||u.origin!==location.origin)return;if(u.pathname.startsWith('/api/')||u.pathname.includes('manifest.webmanifest'))return;
 if(event.request.mode==='navigate'&&[scope,scope+'coconut-escape/',scope.replace(/coconut-escape\/$/,'')].includes(u.pathname)){event.respondWith(fetch(event.request).catch(()=>caches.open(cacheName).then(c=>c.match('/signature/index.html'))));return;}
 if(assets.includes(u.pathname))event.respondWith(caches.open(cacheName).then(c=>c.match(u.pathname)).then(r=>r||fetch(event.request)));
});
