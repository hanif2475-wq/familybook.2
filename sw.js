const CACHE='familybook-offline-v36';
const root=new URL('./',self.location.href);
const shell=new URL('index.html',root).href;
const assets=['manifest.json','member.webmanifest','icon-192.png','icon-512.png'].map(p=>new URL(p,root).href);
const sdk=["https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js", "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js", "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js"];
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await c.addAll([new Request(shell,{cache:'reload'}),...assets.map(u=>new Request(u,{cache:'reload'})),...sdk.map(u=>new Request(u,{mode:'cors',cache:'reload'}))]);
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
  event.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(r,{cache:u.searchParams.has('_fbrefresh')?'no-store':'no-cache'});if(res.ok){await c.put(shell,res.clone());return res}return (await c.match(shell))||res}catch{return (await c.match(shell))||Response.error()}})());return;
 }
 if(u.origin===root.origin&&u.pathname===new URL('member.webmanifest',root).pathname&&u.searchParams.has('member')){
  const id=u.searchParams.get('member'), name=(u.searchParams.get('name')||'FamilyBook').trim().slice(0,100)||'FamilyBook';
  if(/^[A-Za-z0-9]{20}$/.test(id)){
   const start='./index.html?member='+encodeURIComponent(id);
   const manifest={id:start,name,short_name:name,start_url:start,scope:root.href,display:'standalone',background_color:'#f3f5ed',theme_color:'#43552e',icons:[192,512].map(n=>({src:new URL('icon-'+n+'.png',root).href,sizes:n+'x'+n,type:'image/png',purpose:'any'}))};
   event.respondWith(Promise.resolve(new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/manifest+json','Cache-Control':'no-store'}})));return;
  }
 }
 if(assets.includes(u.href)){event.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(r,{cache:'no-cache'});if(res.ok){await c.put(r,res.clone());return res}return (await c.match(r))||res}catch{return (await c.match(r))||Response.error()}})());return;}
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
async function fbDeliver(j){
 const e=j.expense;if(!/^[A-Za-z0-9_-]{1,150}$/.test(j.mid)||!/^[a-f0-9]{48}$/.test(e.id)||!Number.isSafeInteger(e.amount)||e.amount<=0)throw Error('Invalid expense');
 const parent=FB_BASE+'/familyMembers/'+j.mid,entry=parent+'/entries/'+e.id,pending=parent+'/pendingExpenses/'+e.id;
 const token=await fbToken(j),headers={Authorization:'Bearer '+token};
 async function get(path){const r=await fetch(FB_API+path,{headers,cache:'no-store'});if(r.status===404)return null;if(!r.ok)throw Error('Read '+r.status);return r.json()}
 async function already(){const d=await get(entry)||await get(pending);if(!d)return false;if(d.fields?.uid?.stringValue!==j.uid||d.fields?.kind?.stringValue!=='expense')throw Error('Expense ID conflict');return true}
 if(await get(parent+'/deletedEntries/'+e.id))return 'deleted';
 if(await already())return 'known';
 const account=await get(parent);if(!account||account.fields?.maintenance?.booleanValue||account.fields?.active?.booleanValue!==true)throw Error('Account unavailable');
 const epoch=String(account.fields?.syncEpoch?.stringValue||'');if(String(j.syncEpoch||'')!==epoch)return 'obsolete';
 const balance=Number(account.fields?.balance?.integerValue);if(!Number.isSafeInteger(balance))throw Error('Balance unavailable');
 const f={kind:fbString('expense'),amount:fbInt(e.amount),date:fbString(e.date),category:fbString(e.category),items:fbString(e.items),note:fbString(e.note||''),uid:fbString(j.uid),syncEpoch:fbString(epoch)};
 const r0=await fetch(FB_API+parent+'/pendingExpenses?pageSize=1',{headers,cache:'no-store'});if(!r0.ok)throw Error('Queue '+r0.status);const waiting=(await r0.json()).documents?.length>0;
 const hold=balance<e.amount||waiting;
 const writes=hold?[{update:{name:pending,fields:f},currentDocument:{exists:false},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}]:[{update:{name:parent,fields:{lastExpense:fbString(e.id)}},updateMask:{fieldPaths:['lastExpense']},currentDocument:{updateTime:account.updateTime},updateTransforms:[{fieldPath:'balance',increment:fbInt(-e.amount)},{fieldPath:'spent',increment:fbInt(e.amount)}]},{update:{name:entry,fields:{...f,balanceAfter:fbInt(balance-e.amount)}},currentDocument:{exists:false},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}]}];
 const r=await fetch(FB_API+FB_BASE+':commit',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({writes}),cache:'no-store'});
 if(!r.ok){if(await get(parent+'/deletedEntries/'+e.id))return 'deleted';if(await already())return 'known';throw Error('Firestore '+r.status)}return hold?'waiting':'accepted';
}
async function fbDrain(filter=()=>true){return fbLock(async()=>{let failed=0,held=0;const blocked=new Set();for(const j of (await fbAll()).filter(filter).sort((a,b)=>(a.queuedAt||0)-(b.queuedAt||0)||a.key.localeCompare(b.key))){if(blocked.has(j.mid)){failed++;continue}try{const result=await fbDeliver(j);if(result==='waiting'||result==='known')held++;await fbRemove(j.key)}catch(e){blocked.add(j.mid);failed++}}if(failed)throw Error('Pending expenses: '+failed);return {held}})}


self.addEventListener('sync',event=>{if(event.tag!==FB_SYNC_TAG)return;event.waitUntil((async()=>{try{if(!self.navigator.locks)throw Error('Background locking unavailable');await fbDrain()}finally{for(const c of await self.clients.matchAll({type:'window',includeUncontrolled:true}))c.postMessage({type:'FB_OUTBOX_CHANGED'})}})())});
