const V='hens-10',BIG='hens-model-4';
const SMALL=['./','index.html','style.css','config.js','sweep.js','store.js','app.js','offline.js','detector.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','CREDITS.md','vendor/ort.webgpu.min.js','vendor/ort-wasm-simd-threaded.jsep.mjs'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(SMALL.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('hens-')&&n!==V&&n!==BIG).map(n=>caches.delete(n)))).then(()=>clients.claim())));
const iso=r=>{if(!r||r.status===0)return r;const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','same-origin');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;const big=/\.(onnx|wasm)$/.test(u.pathname);
  e.respondWith((async()=>{const c=await caches.open(big?BIG:V),hit=await c.match(e.request,{ignoreSearch:true});if(hit)return iso(hit);const r=await fetch(e.request);if(big&&r.status===200){const k=r.clone();e.waitUntil(c.put(u.pathname,k).catch(()=>{}))}return iso(r)})())});
