/* сторінка й шрифти відкриваються навіть без інтернету */
/* з кожним випуском піднімати номер: так відкритий додаток дізнається про нову версію */
const C="virshi-v3";
const FILES=["./","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png"];
const FONTS="https://fonts.googleapis.com/css2?family=Bad+Script&family=Caveat:wght@500;700&family=Pangolin&family=Cormorant+Garamond:wght@500;700&family=Golos+Text:wght@400;500;600;700&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;0,7..72,700;1,7..72,400&display=swap";
async function warm(){
  const c=await caches.open(C),r=await fetch(FONTS);
  if(!r.ok)return;
  await c.put(FONTS,r.clone());
  /* лише кирилиця й латиниця */
  const urls=[...(await r.text()).matchAll(/\/\* (?:cyrillic|cyrillic-ext|latin) \*\/[^}]*?url\((https:[^)]+)\)/g)].map(m=>m[1]);
  await Promise.all([...new Set(urls)].map(u=>c.add(u).catch(()=>{})));
}
/* reload: беремо свіжі файли з сервера, а не з кешу браузера */
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload"})))).then(()=>warm().catch(()=>{})).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith("virshi-")&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET")return;
  if(e.request.mode==="navigate"&&u.origin===location.origin){
    const net=fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put("./",k)));}return r;});
    const slow=new Promise(r=>setTimeout(r,4000)).then(()=>caches.match("./")).then(r=>r||net);
    e.respondWith(Promise.race([net,slow]).catch(()=>caches.match("./").then(r=>r||Response.error())));
  }else if(u.origin===location.origin){
    /* маніфест та іконки: з мережі, а без неї з кешу. Ключ сюди не потрапляє: частина адреси після # не передається */
    e.respondWith(fetch(e.request).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||Response.error())));
  }else if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(r=>{const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)));return r;})));
  }
});
