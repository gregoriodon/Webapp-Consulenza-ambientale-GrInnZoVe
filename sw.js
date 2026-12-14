const PREFIX="grinnzove-pages:"+self.registration.scope+":";
const CACHE=PREFIX+"v25";
const ASSETS=["./","./index.html","./styles.css","./app.js","./manifest.webmanifest","./grinnzove-logo.png","./unicarve-logo.jpg","./dafnae-logo.png","./cow.jpg","./icon-192.png","./icon-512.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith(PREFIX)).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(fetch(e.request).then(resp=>{if(resp.ok){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}return resp;}).catch(async()=>await caches.match(e.request)||(e.request.mode==="navigate"?await caches.match("./index.html"):Response.error())));});
