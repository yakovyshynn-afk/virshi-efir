/* сторінка й шрифти відкриваються навіть без інтернету */
const C="virshi-v1";
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.add("./")).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET")return;
  if(e.request.mode==="navigate"&&u.origin===location.origin){
    const net=fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put("./",k)));}return r;});
    const slow=new Promise(r=>setTimeout(r,4000)).then(()=>caches.match("./")).then(r=>r||net);
    e.respondWith(Promise.race([net,slow]).catch(()=>caches.match("./").then(r=>r||Response.error())));
  }else if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(r=>{const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)));return r;})));
  }
});
