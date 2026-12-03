// R6 — cache somente estaticos; Auth e dados Firebase nunca sao armazenados pelo PWA.
const CACHE='varal-r6-firebase-1';
const STATIC=['./','./index.html','./style.css','./icons.js','./online.js','./config.js','./manifest.json','./icons/varal-192.png','./icons/varal-512.png','./img/logo-site.png','./img/logo-app.png'];
const allowed = new Set(STATIC.map(p=>new URL(p,self.registration.scope).pathname));
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(STATIC)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||!allowed.has(u.pathname)||u.pathname.startsWith('/api/'))return;
 e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{
   if(r.ok&&r.type==='basic'){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}
   return r;
 }).catch(()=>caches.match(e.request)));
});
