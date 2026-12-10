const CACHE='familybook-offline-v11';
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
  event.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(r,{cache:u.searchParams.has('_fbrefresh')?'reload':'no-cache'});if(res.ok){await c.put(shell,res.clone());return res}return (await c.match(shell))||res}catch{return (await c.match(shell))||Response.error()}})());return;
 }
 if(u.origin==='https://www.gstatic.com'&&u.pathname.startsWith('/firebasejs/12.6.0/')&&r.destination==='script'){
  event.respondWith((async()=>{const c=await caches.open(CACHE);const old=await c.match(r);if(old)return old;const res=await fetch(r);if(res.ok)await c.put(r,res.clone());return res})());
 }
});

// Shared durable outbox, scoped to this installation path.
const FB_SYNC_TAG='familybook-expenses-v1';
const FB_SCOPE=new URL('./',globalThis.location.href).pathname;
const FB_DB='familybook-outbox-v1:'+FB_SCOPE;
const FB_API='https://firestore.googleapis.com/v1/';
const FB_BASE='projects/familybook-d2df3/databases/(default)/documents';
const FB_KEY='AIzaSyDKyt6SkFUjU-qXSWCO-TePk0vD4xq0fRo';
function fbOpen(){return new Promise((resolve,reject)=>{const r=indexedDB.open(FB_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('jobs',{keyPath:'key'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function fbStore(mode,operation){const d=await fbOpen();try{return await new Promise((resolve,reject)=>{const tx=d.transaction('jobs',mode),s=tx.objectStore('jobs');let r;try{r=operation(s)}catch(e){tx.abort();reject(e);return}tx.oncomplete=()=>resolve(r?.result);tx.onabort=tx.onerror=()=>reject(tx.error||Error('Outbox error'))})}finally{d.close()}}
const fbAll=()=>fbStore('readonly',s=>s.getAll());
const fbPut=j=>fbStore('readwrite',s=>s.put(j));
const fbGet=k=>fbStore('readonly',s=>s.get(k));
const fbRemove=k=>fbStore('readwrite',s=>s.delete(k));
const fbLock=(fn)=>globalThis.navigator?.locks?globalThis.navigator.locks.request(FB_DB,fn):fn();
const fbString=x=>({stringValue:String(x)}),fbInt=x=>({integerValue:String(x)});
async function fbToken(j){const r=await fetch('https://securetoken.googleapis.com/v1/token?key='+FB_KEY,{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',refresh_token:j.refresh}),cache:'no-store'});const d=await r.json();if(!r.ok||d.user_id!==j.uid||!d.id_token)throw Error('Authentication unavailable');if(d.refresh_token&&d.refresh_token!==j.refresh){j.refresh=d.refresh_token;await fbPut(j)}return d.id_token}
async function fbDeliver(j){const e=j.expense;if(!/^[A-Za-z0-9_-]{1,150}$/.test(j.mid)||!/^[a-f0-9]{48}$/.test(e.id)||!Number.isSafeInteger(e.amount)||e.amount<=0)throw Error('Invalid expense');const parent=FB_BASE+'/familyMembers/'+j.mid,entry=parent+'/entries/'+e.id;const token=await fbToken(j),headers={Authorization:'Bearer '+token};const exists=async()=>{const r=await fetch(FB_API+entry,{headers,cache:'no-store'});if(r.status===404)return false;if(!r.ok)throw Error('Read '+r.status);const d=await r.json();if(d.fields?.uid?.stringValue!==j.uid||d.fields?.kind?.stringValue!=='expense')throw Error('Expense ID conflict');return true};if(await exists())return;const fields={kind:fbString('expense'),amount:fbInt(e.amount),date:fbString(e.date),category:fbString(e.category),items:fbString(e.items),note:fbString(e.note||''),uid:fbString(j.uid)};const writes=[{update:{name:parent,fields:{lastExpense:fbString(e.id)}},updateMask:{fieldPaths:['lastExpense']},currentDocument:{exists:true},updateTransforms:[{fieldPath:'balance',increment:fbInt(-e.amount)},{fieldPath:'spent',increment:fbInt(e.amount)}]},{update:{name:entry,fields},currentDocument:{exists:false},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}];const r=await fetch(FB_API+FB_BASE+':commit',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({writes}),cache:'no-store'});if(!r.ok){if(await exists())return;throw Error('Firestore '+r.status)} }
async function fbDrain(filter=()=>true){return fbLock(async()=>{let failed=0;for(const j of (await fbAll()).filter(filter)){try{await fbDeliver(j);await fbRemove(j.key)}catch(e){failed++}}if(failed)throw Error('Pending expenses: '+failed)})}

self.addEventListener('sync',event=>{if(event.tag!==FB_SYNC_TAG)return;event.waitUntil((async()=>{try{if(!self.navigator.locks)throw Error('Background locking unavailable');await fbDrain()}finally{for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))c.postMessage({type:'FB_OUTBOX_CHANGED'})}})())});
