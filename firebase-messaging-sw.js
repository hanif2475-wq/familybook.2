// Dedicated push worker: does not replace the existing offline PWA worker.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const appURL = new URL('./index.html', self.location.href).href;
self.addEventListener('notificationclick', event => {
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    const base = new URL('./', appURL);
    const existing = windows.find(c => {const u=new URL(c.url); return u.origin===base.origin && (u.pathname===base.pathname || u.pathname===new URL(appURL).pathname) && !u.searchParams.has('family');});
    if(existing){try {await existing.focus(); return;} catch(e){console.warn('Focus failed',e);}}
    const opened = await self.clients.openWindow(appURL);
    if(opened) await opened.focus();
  })());
});
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:'AIzaSyBXifBSxCK5qP0MyioRmQ_Dzm-dokY0dE8',authDomain:'wealth360-app.firebaseapp.com',projectId:'wealth360-app',storageBucket:'wealth360-app.firebasestorage.app',messagingSenderId:'22005486700',appId:'1:22005486700:web:ee7bf54291fc082342f449'});
firebase.messaging().onBackgroundMessage(payload=>self.registration.showNotification('FamilyBook',{body:payload.data?.body||'নতুন নোটিফিকেশন',tag:'familybook-test',silent:false,data:{url:appURL}}));
