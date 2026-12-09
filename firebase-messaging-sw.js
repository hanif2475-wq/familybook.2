// Dedicated push worker: does not replace the existing offline PWA worker.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick',e=>{e.notification.close();const url=new URL('../',self.registration.scope).href;e.waitUntil((async()=>{const list=await clients.matchAll({type:'window',includeUncontrolled:true});const target=list.find(c=>c.url===url);if(target)return target.focus();return clients.openWindow(url);})());});
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js','https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');
firebase.initializeApp({apiKey:'AIzaSyBXifBSxCK5qP0MyioRmQ_Dzm-dokY0dE8',authDomain:'wealth360-app.firebaseapp.com',projectId:'wealth360-app',storageBucket:'wealth360-app.firebasestorage.app',messagingSenderId:'22005486700',appId:'1:22005486700:web:ee7bf54291fc082342f449'});
firebase.messaging().onBackgroundMessage(payload=>self.registration.showNotification('FamilyBook',{body:payload.data?.body||'নতুন নোটিফিকেশন',tag:'familybook-test'}));
