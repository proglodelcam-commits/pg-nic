const CACHE='pg-tienda-establecimientos-cancelar-v10';
const FILES=["./index.html", "./public/img/nutricion-infografia.svg", "./logo.png", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./favicon-32x32.png", "./pg-web.css", "./pg-web.js", "./pg-anuncios.js", "./pg-consulta-club.js", "./pg-bot-conocimiento.json"];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim());});
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(event.request.method!=='GET'||u.origin!==self.location.origin)return;
 const root=new URL('./',self.location.href).pathname;
 if(!u.pathname.startsWith(root))return;
 if(!FILES.some(f=>new URL(f,self.location.href).pathname===u.pathname))return;
 event.respondWith(fetch(event.request).then(r=>{if(r.ok){const copy=r.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(event.request,copy)));}return r;}).catch(()=>caches.open(CACHE).then(c=>c.match(event.request,{ignoreSearch:true})).then(r=>r||Response.error())));
});
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting();});
