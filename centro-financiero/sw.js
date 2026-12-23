/* Permite abrir la app sin internet. Archivos propios: primero la red. Librerías: primero la copia. */
const V='finanzas-v1',CDN='https://cdnjs.cloudflare.com/ajax/libs/';
const PROPIOS=['./','index.html','app.css','core.js','store.js','ui.js','modulos.js','informes.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const LIBS=['Chart.js/4.4.1/chart.umd.js','xlsx/0.18.5/xlsx.full.min.js','jspdf/2.5.1/jspdf.umd.min.js','jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'].map(x=>CDN+x);
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(async c=>{await c.addAll(PROPIOS);await Promise.all(LIBS.map(u=>c.add(u).catch(()=>{})))}).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const guardar=res=>{if(res.ok||res.type==='opaque'){const copia=res.clone();caches.open(V).then(c=>c.put(r,copia))}return res};
  if(new URL(r.url).origin===location.origin)e.respondWith(fetch(r).then(guardar).catch(()=>caches.match(r,{ignoreSearch:true})));
  else e.respondWith(caches.match(r.url).then(hit=>hit||fetch(r).then(guardar)));
});
