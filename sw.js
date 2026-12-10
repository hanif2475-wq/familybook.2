const CACHE='familybook-offline-v6';
const root=new URL('./',self.location.href);
const shell=new URL('index.html',root).href;
const sdk=["https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js", "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js", "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js"];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await c.addAll([new Request(shell,{cache:'reload'}),...sdk.map(u=>new Request(u,{mode:'cors',cache:'reload'}))]);
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const k of await caches.keys())if(k!==CACHE&&(k.startsWith('familybook-offline-')||k.startsWith('familybook-fresh-')))await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request;if(r.method!=='GET')return;
 const u=new URL(r.url);
 if(r.mode==='navigate'&&u.origin===root.origin&&(u.pathname===root.pathname||u.pathname===new URL(shell).pathname)){
  event.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(r,{cache:'no-cache'});if(res.ok){await c.put(shell,res.clone());return res}return (await c.match(shell))||res}catch{return (await c.match(shell))||Response.error()}})());return;
 }
 if(u.origin==='https://www.gstatic.com'&&u.pathname.startsWith('/firebasejs/12.6.0/')&&r.destination==='script'){
  event.respondWith((async()=>{const c=await caches.open(CACHE);const old=await c.match(r);if(old)return old;const res=await fetch(r);if(res.ok)await c.put(r,res.clone());return res})());
 }
});
